const fs = require('fs');
const path = require('path');
const pool = require('../config/db');
const { genFolio } = require('../utils/generators');
const { registrarBitacora } = require('../middleware/bitacora');
const { permisosEfectivos } = require('../utils/permisos');

const CARPETA_EVIDENCIAS = path.join(__dirname, '..', '..', 'uploads', 'justificantes');
const EXTENSIONES_EVIDENCIA = ['.pdf', '.jpg', '.jpeg', '.png'];

/**
 * Verifica que la fecha de inicio esté dentro de las últimas 72 horas,
 * comparando SOLO fechas de calendario (sin componente de hora) para evitar
 * el bug de zona horaria: "new Date('2026-09-19')" se interpreta como
 * medianoche UTC, lo que podía rechazar por error el día de hoy dependiendo
 * de la zona horaria del servidor.
 */
function dentroDe72Horas(fechaInicioStr) {
  const hoyUTC = new Date();
  const hoy = new Date(Date.UTC(hoyUTC.getFullYear(), hoyUTC.getMonth(), hoyUTC.getDate()));
  const [y, m, d] = fechaInicioStr.split('-').map(Number);
  const fecha = new Date(Date.UTC(y, m - 1, d));
  const limite = new Date(hoy.getTime() - 3 * 24 * 60 * 60 * 1000); // 72h = 3 días de calendario
  return fecha >= limite && fecha <= hoy;
}

async function listar(req, res) {
  const orden = req.query.orden === 'antiguos' ? 'ASC' : 'DESC';   // por defecto: los más recientes primero
  let query = `SELECT j.id_justificante, j.folio, j.id_alumno,
                      DATE_FORMAT(j.fecha_inicio, '%Y-%m-%d') AS fecha_inicio,
                      DATE_FORMAT(j.fecha_fin, '%Y-%m-%d') AS fecha_fin,
                      j.motivo, j.estatus, j.comentario_resolucion,
                      DATE_FORMAT(j.fecha_creacion, '%Y-%m-%d %H:%i:%s') AS fecha_creacion,
                      DATE_FORMAT(j.fecha_resolucion, '%Y-%m-%d %H:%i:%s') AS fecha_resolucion,
                      a.nombres, a.apellido_paterno, a.numero_control
               FROM justificante j
               JOIN alumno a ON a.id_alumno = j.id_alumno`;
  const params = [];

  if (req.user.nombre_rol === 'Alumno') {
    query += ' WHERE a.id_usuario = ?';
    params.push(req.user.id_usuario);
  } else if (req.user.nombre_rol === 'Padre_Tutor') {
    query += ` JOIN alumno_padre ap ON ap.id_alumno = a.id_alumno
               JOIN padre_tutor pt ON pt.id_padre = ap.id_padre
               WHERE pt.id_usuario = ?`;
    params.push(req.user.id_usuario);
  } else if (req.user.nombre_rol === 'Docente') {
    query += ` WHERE a.id_grupo IN (
                 SELECT DISTINCT h.id_grupo FROM horario_clase h
                 JOIN personal p ON p.id_personal = h.id_docente
                 WHERE p.id_usuario = ?
               )`;
    params.push(req.user.id_usuario);
  } else if (req.query.estatus) {
    query += ' WHERE j.estatus = ?';
    params.push(req.query.estatus);
  }

  query += ` ORDER BY j.fecha_creacion ${orden}, j.id_justificante ${orden}`;
  const [rows] = await pool.query(query, params);

  // ¿Quien consulta puede abrir la evidencia (archivo adjunto)?
  const rol = req.user.nombre_rol;
  const permisos = await permisosEfectivos(req.user);
  const puedeEvidencia = ['Alumno', 'Padre_Tutor'].includes(rol) || permisos.has('justificantes.resolver') || permisos.has('justificantes.evidencia');

  res.json(rows.map(r => {
    const fila = { ...r, puede_ver_evidencia: puedeEvidencia };
    // El Docente ve el motivo solo de los justificantes APROBADOS de sus grupos (el resto es información privada)
    if (rol === 'Docente') {
      if (r.estatus !== 'Aprobado') fila.motivo = null;
      fila.comentario_resolucion = null;
    }
    return fila;
  }));
}

async function crear(req, res) {
  const { fecha_inicio, fecha_fin, motivo } = req.body;

  if (!fecha_inicio || !fecha_fin) {
    return res.status(400).json({ error: 'Seleccione un rango de fechas válido' });
  }
  if (!motivo || !motivo.trim()) {
    return res.status(400).json({ error: 'Ingrese el motivo de la solicitud' });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'Adjunte evidencia en PDF, JPG o PNG' });
  }
  const ext = path.extname(req.file.originalname).toLowerCase();
  if (!EXTENSIONES_EVIDENCIA.includes(ext)) {
    return res.status(400).json({ error: 'Adjunte evidencia en PDF, JPG o PNG' });
  }
  if (fecha_fin < fecha_inicio) {
    return res.status(400).json({ error: 'Seleccione un rango de fechas válido' });
  }
  if (!dentroDe72Horas(fecha_inicio)) {
    return res.status(400).json({ error: 'No es posible justificar, no hay inasistencia reciente' });
  }

  const [alumnoRows] = await pool.query('SELECT id_alumno FROM alumno WHERE id_usuario = ?', [req.user.id_usuario]);
  if (alumnoRows.length === 0) {
    return res.status(404).json({ error: 'No se encontró el registro de alumno asociado a su cuenta' });
  }
  const idAlumno = alumnoRows[0].id_alumno;

  // El folio debe ser único: se genera de nuevo si ya existiera
  let folio = genFolio();
  for (let intento = 0; intento < 8; intento++) {
    const [existe] = await pool.query('SELECT 1 FROM justificante WHERE folio = ?', [folio]);
    if (existe.length === 0) break;
    folio = genFolio();
  }
  const nombreArchivo = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
  const tipoMime = ext === '.pdf' ? 'application/pdf' : ext === '.png' ? 'image/png' : 'image/jpeg';
  const conn = await pool.getConnection();
  let result;
  try {
    await conn.beginTransaction();
    // Se bloquea al alumno mientras se revisa: dos envíos al mismo tiempo no pueden pasar los dos
    await conn.query('SELECT id_alumno FROM alumno WHERE id_alumno = ? FOR UPDATE', [idAlumno]);
    const [traslapado] = await conn.query(
      `SELECT folio, DATE_FORMAT(fecha_inicio, '%d/%m/%Y') AS ini, DATE_FORMAT(fecha_fin, '%d/%m/%Y') AS fin, estatus
       FROM justificante
       WHERE id_alumno = ? AND estatus IN ('Pendiente', 'Aprobado') AND fecha_inicio <= ? AND fecha_fin >= ?
       ORDER BY fecha_creacion DESC LIMIT 1`,
      [idAlumno, fecha_fin, fecha_inicio]
    );
    if (traslapado.length > 0) {
      await conn.rollback();
      const t = traslapado[0];
      return res.status(409).json({
        error: `Ya tienes un justificante ${t.estatus.toLowerCase()} (folio ${t.folio}) que cubre esas fechas (${t.ini} al ${t.fin}). Solo se permite un justificante por fecha.`,
        codigo: 'JUSTIFICANTE_TRASLAPADO'
      });
    }
    [result] = await conn.query(
      `INSERT INTO justificante (folio, id_alumno, fecha_inicio, fecha_fin, motivo, archivo_adjunto, id_usuario_creador)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [folio, idAlumno, fecha_inicio, fecha_fin, motivo, nombreArchivo, req.user.id_usuario]
    );
    await conn.query(
      'INSERT INTO justificante_archivo (id_justificante, tipo_mime, datos) VALUES (?, ?, ?)',
      [result.insertId, tipoMime, req.file.buffer]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }

  await registrarBitacora(req.user.id_usuario, 'SOLICITAR_JUSTIFICANTE', `Folio ${folio}`);
  res.status(201).json({ id_justificante: result.insertId, folio, estatus: 'Pendiente' });
}

/**
 * El "Encargado" (Administrador, Director o Subdirector) aprueba (✓) o
 * rechaza (✗) la solicitud. El comentario es opcional en ambos casos.
 * A diferencia de la versión anterior, esto YA PERMITE corregir una
 * resolución previa (por si el Encargado se equivocó al aprobar/rechazar):
 * basta con volver a llamar este mismo endpoint con el estatus correcto.
 */
async function resolver(req, res) {
  const { estatus, comentario } = req.body;
  if (!['Aprobado', 'Rechazado'].includes(estatus)) {
    return res.status(400).json({ error: 'El estatus debe ser "Aprobado" o "Rechazado"' });
  }

  const [actual] = await pool.query('SELECT id_justificante, id_alumno, fecha_inicio, fecha_fin FROM justificante WHERE id_justificante = ?', [req.params.id]);
  if (actual.length === 0) return res.status(404).json({ error: 'Justificante no encontrado' });

  // Al aprobar (o volver a aprobar uno rechazado) no puede haber otro justificante vigente para las mismas fechas
  if (estatus === 'Aprobado') {
    const [otro] = await pool.query(
      `SELECT folio FROM justificante
       WHERE id_alumno = ? AND id_justificante <> ? AND estatus IN ('Pendiente', 'Aprobado')
         AND fecha_inicio <= ? AND fecha_fin >= ? LIMIT 1`,
      [actual[0].id_alumno, actual[0].id_justificante, actual[0].fecha_fin, actual[0].fecha_inicio]);
    if (otro.length > 0) {
      return res.status(409).json({ error: `El alumno ya tiene otro justificante (folio ${otro[0].folio}) para esas fechas. Rechaza uno de los dos antes de aprobar.` });
    }
  }

  await pool.query(
    `UPDATE justificante
     SET estatus = ?, comentario_resolucion = ?, id_usuario_resolutor = ?, fecha_resolucion = NOW()
     WHERE id_justificante = ?`,
    [estatus, comentario || null, req.user.id_usuario, req.params.id]
  );

  await registrarBitacora(req.user.id_usuario, 'RESOLVER_JUSTIFICANTE', `Justificante id ${req.params.id} → ${estatus}`);
  res.json({ mensaje: `Justificante ${estatus.toLowerCase()} correctamente` });
}

async function obtenerEvidencia(req, res) {
  const [rows] = await pool.query(
    `SELECT j.archivo_adjunto, a.id_usuario AS id_usuario_alumno, a.id_alumno, a.id_grupo
     FROM justificante j
     JOIN alumno a ON a.id_alumno = j.id_alumno
     WHERE j.id_justificante = ?`,
    [req.params.id]
  );
  if (rows.length === 0) return res.status(404).json({ error: 'Justificante no encontrado' });

  // Quién puede ver la evidencia:
  //  - el alumno dueño y su tutor
  //  - los encargados de resolver justificantes (permiso justificantes.resolver)
  //  - quien tenga el permiso justificantes.evidencia (un Docente solo de alumnos de SUS grupos)
  const rol = req.user.nombre_rol;
  let permitido = rows[0].id_usuario_alumno === req.user.id_usuario;
  if (!permitido && rol === 'Padre_Tutor') {
    const [t] = await pool.query(
      `SELECT 1 FROM alumno_padre ap JOIN padre_tutor pt ON pt.id_padre = ap.id_padre
       WHERE ap.id_alumno = ? AND pt.id_usuario = ?`, [rows[0].id_alumno, req.user.id_usuario]);
    permitido = t.length > 0;
  }
  if (!permitido && !['Alumno', 'Padre_Tutor'].includes(rol)) {
    const permisos = await permisosEfectivos(req.user);
    if (permisos.has('justificantes.resolver')) {
      permitido = true;
    } else if (permisos.has('justificantes.evidencia')) {
      if (rol === 'Docente') {
        const [da] = await pool.query(
          `SELECT 1 FROM horario_clase h JOIN personal p ON p.id_personal = h.id_docente
           WHERE p.id_usuario = ? AND h.id_grupo = ? LIMIT 1`, [req.user.id_usuario, rows[0].id_grupo]);
        permitido = da.length > 0;
      } else {
        permitido = true;
      }
    }
  }
  if (!permitido) {
    return res.status(403).json({ error: 'No tiene permiso para ver esta evidencia' });
  }

  // Evidencias nuevas: se leen de la base de datos
  const [guardado] = await pool.query('SELECT tipo_mime, datos FROM justificante_archivo WHERE id_justificante = ?', [req.params.id]);
  if (guardado.length > 0) {
    res.set('Content-Type', guardado[0].tipo_mime);
    res.set('Content-Disposition', 'inline');
    res.set('Cache-Control', 'private, no-store');
    return res.send(guardado[0].datos);
  }

  // Evidencias antiguas (anteriores a este cambio): estaban en el disco
  const rutaArchivo = path.join(CARPETA_EVIDENCIAS, path.basename(rows[0].archivo_adjunto));
  if (!fs.existsSync(rutaArchivo)) {
    return res.status(404).json({ error: 'El archivo de evidencia ya no está disponible' });
  }
  res.sendFile(rutaArchivo);
}

module.exports = { listar, crear, resolver, obtenerEvidencia };
