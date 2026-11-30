const pool = require('../config/db');
const crearCrudSimple = require('../utils/simpleCrud');
const { fechaValida } = require('../utils/fechas');
const { registrarBitacora } = require('../middleware/bitacora');

const base = crearCrudSimple({
  tabla: 'ciclo_escolar',
  idCampo: 'id_ciclo',
  camposPermitidos: ['nombre', 'fecha_inicio', 'fecha_fin'],
  etiqueta: 'CICLO'
});

/** El nombre es un ciclo de dos años consecutivos ("2025-2026"), no texto libre. Devuelve el error o null. */
function validarCiclo({ nombre, fecha_inicio, fecha_fin }) {
  const m = /^(\d{4})-(\d{4})$/.exec(String(nombre || '').trim());
  if (!m) return 'El ciclo escolar debe elegirse de la lista (por ejemplo 2025-2026)';
  const a = Number(m[1]), b = Number(m[2]);
  if (b !== a + 1 || a < 2000 || a > 2100) return 'El ciclo escolar debe ser de dos años consecutivos (por ejemplo 2025-2026)';
  if (!fechaValida(fecha_inicio) || !fechaValida(fecha_fin)) return 'Las fechas del ciclo no son válidas';
  if (fecha_fin <= fecha_inicio) return 'La fecha de fin debe ser posterior a la fecha de inicio';
  if (Number(fecha_inicio.slice(0, 4)) !== a) return `La fecha de inicio debe ser del año ${a}`;
  if (Number(fecha_fin.slice(0, 4)) !== b) return `La fecha de fin debe ser del año ${b}`;
  return null;
}

async function crear(req, res) {
  const error = validarCiclo(req.body);
  if (error) return res.status(400).json({ error });
  const nombre = req.body.nombre.trim();
  const [dup] = await pool.query('SELECT id_ciclo FROM ciclo_escolar WHERE nombre = ?', [nombre]);
  if (dup.length > 0) return res.status(409).json({ error: `El ciclo escolar ${nombre} ya está registrado` });
  const [r] = await pool.query('INSERT INTO ciclo_escolar (nombre, fecha_inicio, fecha_fin) VALUES (?, ?, ?)',
    [nombre, req.body.fecha_inicio, req.body.fecha_fin]);
  await registrarBitacora(req.user.id_usuario, 'CREAR_CICLO', `Creó ciclo ${nombre}`);
  res.status(201).json({ id_ciclo: r.insertId, nombre, fecha_inicio: req.body.fecha_inicio, fecha_fin: req.body.fecha_fin });
}

async function actualizar(req, res) {
  const [actual] = await pool.query('SELECT nombre, fecha_inicio, fecha_fin FROM ciclo_escolar WHERE id_ciclo = ?', [req.params.id]);
  if (actual.length === 0) return res.status(404).json({ error: 'No encontrado' });
  const iso = d => (d instanceof Date ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : String(d).slice(0, 10));
  const datos = {
    nombre: req.body.nombre !== undefined ? req.body.nombre : actual[0].nombre,
    fecha_inicio: req.body.fecha_inicio !== undefined ? req.body.fecha_inicio : iso(actual[0].fecha_inicio),
    fecha_fin: req.body.fecha_fin !== undefined ? req.body.fecha_fin : iso(actual[0].fecha_fin)
  };
  const error = validarCiclo(datos);
  if (error) return res.status(400).json({ error });
  const [dup] = await pool.query('SELECT id_ciclo FROM ciclo_escolar WHERE nombre = ? AND id_ciclo <> ?', [datos.nombre.trim(), req.params.id]);
  if (dup.length > 0) return res.status(409).json({ error: `El ciclo escolar ${datos.nombre} ya está registrado` });
  await pool.query('UPDATE ciclo_escolar SET nombre = ?, fecha_inicio = ?, fecha_fin = ? WHERE id_ciclo = ?',
    [datos.nombre.trim(), datos.fecha_inicio, datos.fecha_fin, req.params.id]);
  await registrarBitacora(req.user.id_usuario, 'ACTUALIZAR_CICLO', `Actualizó ciclo id ${req.params.id}`);
  res.json({ mensaje: 'Actualizado correctamente' });
}

module.exports = { ...base, crear, actualizar, validarCiclo };
