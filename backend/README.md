# SICE - Backend

API REST para el Sistema de Control Escolar. Reemplaza toda la lógica simulada que tenía el frontend (login falso, datos inventados) por una base de datos MySQL real, autenticación con JWT y permisos por rol.

## 1. Requisitos

- Node.js 18 o superior
- MySQL 8 (o MariaDB 10.6+)

## 2. Instalación

```bash
cd backend
npm install
cp .env.example .env
```

Edita `.env` con los datos de tu base de datos y **cambia `JWT_SECRET`** por una cadena larga y aleatoria (por ejemplo, generada con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).

## 3. Crear la base de datos

```bash
mysql -u root -p --default-character-set=utf8mb4 < sql/schema.sql
mysql -u root -p --default-character-set=utf8mb4 < sql/seed.sql
```

> ⚠️ **Importante:** el flag `--default-character-set=utf8mb4` no es opcional. Sin él, el cliente de `mysql` puede usar otra codificación por default (varía según tu sistema operativo) y los acentos/eñes se guardan corruptos desde el primer momento (ej. "Matemáticas" queda como "MatemÃ¡ticas"), aunque las tablas estén bien definidas como utf8mb4. Si ya cargaste los datos sin este flag y ves los acentos mal, borra la base y vuelve a cargar el schema y el seed con el flag correcto.
>
> Si usas un proveedor en la nube (Aiven, Railway, etc.) con host/puerto/usuario propios, usa `sql/schema_aiven.sql` en vez de `schema.sql` (no intenta crear una base nueva) y agrega tus datos de conexión:
> ```bash
> mysql --host=TU_HOST --port=TU_PUERTO --user=TU_USUARIO -p --ssl-mode=REQUIRED --default-character-set=utf8mb4 TU_BASE -e "source sql/schema_aiven.sql"
> mysql --host=TU_HOST --port=TU_PUERTO --user=TU_USUARIO -p --ssl-mode=REQUIRED --default-character-set=utf8mb4 TU_BASE -e "source sql/seed.sql"
> ```

Esto crea todas las tablas del diagrama y deja precargado:
- Los 6 roles del sistema (Administrador, Docente, Administrativo, Directivo, Alumno, Padre_Tutor).
- Un usuario administrador de prueba: **usuario `admin`, contraseña `Admin123`**.
- Un ciclo escolar, el catálogo de grados (1°, 2°, 3°), 5 grupos y 5 materias de ejemplo.

> ⚠️ Antes de entregar el proyecto, cambia la contraseña del admin o crea uno nuevo y borra este de prueba.

## 4. Correr el servidor

```bash
npm run dev     # con recarga automática (nodemon)
# o
npm start       # producción
```

Por defecto corre en `http://localhost:4000`. Prueba que esté vivo:

```bash
curl http://localhost:4000/api/health
```

## 5. Probar el login

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"identificador":"admin","password":"Admin123"}'
```

Te regresa un `token`. Úsalo en cada petición siguiente:

```bash
curl http://localhost:4000/api/personal \
  -H "Authorization: Bearer TU_TOKEN_AQUI"
```

## 6. Endpoints disponibles

| Módulo | Ruta base | Quién puede leer | Quién puede escribir |
|---|---|---|---|
| Auth | `/api/auth/login`, `/api/auth/me` | público / cualquier logueado | — |
| Personal | `/api/personal` | Administrador | Administrador |
| Alumnos | `/api/alumnos` | Administrador, Docente*, Alumno (solo el suyo), Padre_Tutor (solo sus tutorados) | Administrador |
| Grupos | `/api/grupos` | cualquier logueado | Administrador |
| Grados | `/api/grados` | cualquier logueado | Administrador |
| Ciclos escolares | `/api/ciclos` | cualquier logueado | Administrador |
| Materias | `/api/materias` | cualquier logueado | Administrador |
| Horarios | `/api/horarios` | Administrador (todos), Docente (solo el suyo) | Administrador |
| Asistencia (historial y fotos) | `/api/asistencia`, `/api/asistencia/foto/:id/:tipo` | Docente y Administrativo (solo lo suyo); el resto con el permiso `asistencia.ver` | — |
| Asistencia (monitor QR) | `/api/asistencia/qr-monitor` (+ `/stream`, tiempo real) | Administrador o permiso `asistencia.monitor` | — |
| Asistencia (registro) | `POST /api/asistencia/registrar-qr` | **Solo `Docente` y `Administrativo`** (403 para cualquier otro rol, incluido el Administrador) | Docente y Administrativo |
| Justificantes | `/api/justificantes` | Administrador/Directivo (todos), Docente (de sus grupos, solo lectura), Alumno (los suyos), Padre_Tutor (de sus tutorados, solo lectura) | Alumno (solicita con evidencia), Administrador/Directivo (aprueban o rechazan) |

*El filtrado real por rol pasa siempre dentro del controlador en el backend, nunca solo en el frontend — así nadie puede saltárselo manipulando el navegador.

## 7. Cómo funciona la autenticación por rol

1. El login busca al usuario en la tabla `usuario`, compara la contraseña con `bcrypt`, y si es correcta genera un **JWT** que incluye `id_usuario` e `id_rol` / `nombre_rol`.
2. Cada petición protegida debe mandar `Authorization: Bearer <token>`.
3. El middleware `verifyToken` valida el token y pone la info del usuario en `req.user`.
4. El middleware `requireRole('Administrador', 'Docente', ...)` bloquea con `403` a quien no tenga ese rol.
5. Dentro de cada controlador que necesita filtrar por "solo lo mío" (alumnos, horarios, asistencia, justificantes) se usa `req.user.id_usuario` para acotar la consulta SQL — no se confía en nada que mande el cliente en el body.

## 8. Registro de alumnos y personal

Al crear un **alumno** (`POST /api/alumnos`), el backend automáticamente:
1. Genera su número de control y una contraseña temporal, crea su `usuario` y su fila en `alumno`.
2. Busca si el tutor ya existe por CURP; si no, lo crea también con su propio `usuario` y contraseña.
3. Vincula alumno y tutor en `alumno_padre`.
4. Regresa ambas contraseñas generadas **una sola vez** en la respuesta — el sistema no las vuelve a mostrar, así que hay que entregárselas al alumno/tutor en ese momento.

Al crear **personal** (`POST /api/personal`) pasa lo mismo: se genera clave de empleado y contraseña temporal, y se crea su acceso según el rol elegido (Docente, Administrativo o Directivo).

## 9.1 Asistencia por código QR (reemplaza a la huella digital)

1. **Monitor** (Administrador o permiso `asistencia.monitor`): muestra un QR de un solo uso que cambia al instante cuando alguien se registra (SSE + respaldo por consulta cada 2 s) y expira a los 60 s (`QR_VIGENCIA_SEG`).
2. **Celular** (solo `Docente` y `Administrativo`, 403 para cualquier otro rol): abre la cámara trasera, escanea el QR y la asistencia se registra al instante (`POST /api/asistencia/registrar-qr`, JSON `{ token }`, **sin selfie**).
3. **Reglas:** primer registro del día = ENTRADA (A tiempo hasta 15 min después de su primera hora, si no Retardo); segundo (5 min después como mínimo) = SALIDA (cumplida/anticipada según su última hora). Si algo falla, el QR no se quema; si se registra, el token se invalida y se crea el nuevo en la misma transacción.
4. **Inasistencias automáticas:** se calculan cruzando `horario_clase` contra `asistencia_docente` (`src/utils/incidencias.js`): jornada programada + pasó la tolerancia (o terminó la jornada) sin escanear = Inasistencia; si escanea fuera de tolerancia pasa a Retardo. No cuentan fines de semana, suspensiones de clases, días futuros ni días anteriores a que existiera el horario. Alimentan el Panel, el historial y los reportes.
5. **Docente:** panel con SUS estadísticas y el aviso de justificantes aprobados de sus grupos, horario propio en solo lectura, lista de alumnos en solo lectura e historial propio (filtrado por el `id_personal` del token).

**Importante:** la cámara del celular solo funciona en páginas **HTTPS** (túnel ngrok/Cloudflare, hosting con HTTPS, o `SSL_KEY_PATH` y `SSL_CERT_PATH` en el `.env`). El personal **Administrativo** también necesita jornada (se le asigna en *Horarios de Clase*, sin materia ni grupo). Migración: `backend/sql/migracion_qr.sql` (el servidor agrega solo lo que falte; solo `DROP COLUMN huella_id` es manual).

## 9.1b Recuperación de contraseña

Enlace "¿Olvidaste tu contraseña?" en el login: código de 6 dígitos al correo (vale 15 min, 5 intentos, 3 códigos por hora por usuario; Alumno: llega al correo de su tutor). Configura `SMTP_*` en el `.env`; sin SMTP el código solo se imprime en la consola del servidor. Requiere `npm install` (nodemailer).

## 9.1c Reportes PDF

Encabezado institucional con el logo de `backend/assets/logo-escuela.png` (si no existe se dibuja un recuadro), nombre de la escuela, título, fecha de generación, periodo, pie "Página X de Y" y espacio para la firma de Dirección.

## 9.2 Justificantes: solicitud con evidencia y aprobación

Este flujo cambió por completo respecto a la primera versión:

1. **Solo el Alumno solicita su propio justificante** (`POST /api/justificantes`), como `multipart/form-data` con los campos `fecha_inicio`, `fecha_fin`, `motivo` y el archivo en el campo `evidencia` (PDF, JPG o PNG, máx. 5MB). El backend valida que la fecha de inicio esté dentro de las últimas 72 horas.
2. El justificante queda en estatus **Pendiente**.
3. El **Administrador o Directivo** ("Encargado" — la institución aún no define exactamente cuál de los dos, así que el sistema permite a ambos) lo aprueba o rechaza con `PUT /api/justificantes/:id/resolver`, mandando `{ "estatus": "Aprobado" | "Rechazado", "comentario": "..." }`.
4. La evidencia se descarga con `GET /api/justificantes/:id/evidencia` — solo puede verla el Alumno dueño del justificante y el Encargado, ni el Docente ni el Padre/Tutor (ellos solo ven el estatus).
5. Los archivos se guardan en `backend/uploads/justificantes/` — esa carpeta **no se sube a git** (`.gitignore`), así que en cada entorno nuevo donde despliegues el backend se crea sola la primera vez que llega un archivo.

> Nota: la validación de "72 horas" se calcula con horas de calendario normales, no horas hábiles excluyendo fines de semana. Si la institución necesita esa precisión, hay que ajustar `dentroDe72Horas()` en `justificanteController.js`.

## 9.3 Catálogo de Grados

Antes, "grado" era solo un número dentro de Materia y Grupo. Ahora es su propio catálogo (`/api/grados`, solo Administrador puede crear/editar/borrar) del que dependen Materia y Grupo mediante `id_grado`. Hay que registrar los grados (1°, 2°, 3°...) antes de poder crear materias o grupos.

## 9. Conectar con el frontend

En el frontend, define la URL base de la API (por ejemplo en `js/config.js`):

```js
const API_BASE_URL = 'http://localhost:4000/api';
```

Y en cada función que antes simulaba datos, cambia la lógica por un `fetch` real, por ejemplo:

```js
const res = await fetch(`${API_BASE_URL}/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ identificador, password })
});
const data = await res.json();
if (!res.ok) throw new Error(data.error);
localStorage.setItem('token', data.token);
```

## 10. Desplegar

- **Backend**: Railway, Render o Fly.io (todos tienen plan gratuito). Configura ahí las mismas variables de `.env`.
- **Base de datos**: Railway MySQL, PlanetScale o Clever Cloud.
- **Frontend**: GitHub Pages, Vercel o Netlify. Solo asegúrate de que `API_BASE_URL` apunte a la URL pública de tu backend desplegado, no a `localhost`.
- Activa HTTPS en producción (los servicios anteriores lo dan por default) para no mandar contraseñas en texto plano por la red.
