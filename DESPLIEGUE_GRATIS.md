# Publicar SICAJ en internet GRATIS (sin depender de tu computadora)

Datos verificados en noviembre de 2026. Los planes gratuitos cambian seguido: revisa los límites vigentes antes de empezar.

## Qué vas a usar (todo sin tarjeta de crédito)

| Pieza | Servicio gratis | Para qué |
|---|---|---|
| Código | GitHub (repositorio privado) | Guardar el proyecto y que Render lo tome |
| Servidor + página | **Render** (Web Service gratis) | Corre el backend y sirve el frontend, con HTTPS automático (necesario para la cámara del celular) |
| Base de datos | **TiDB Cloud Starter** (compatible con MySQL, 5 GiB) | Guarda usuarios, horarios, asistencias, justificantes |
| Correo de recuperación | **Brevo** (300 correos al día) | Enviar el código para recuperar contraseña |

## ⚠️ URGENTE: tu base de datos de Aiven

Aiven **retira su plan gratis de MySQL**: desde el 6 de noviembre de 2026 ya no se pueden crear servicios nuevos y el **21 de diciembre de 2026 los servicios gratis existentes se apagan y sus datos y respaldos se borran**.
Si tu base de Aiven es del plan gratis, haz primero el respaldo (paso 1) y pasa a TiDB (paso 2). (La otra opción en Aiven es el plan Developer, de pago: unos 5 USD al mes.)

---

## Paso 1. Respaldar tu base actual (Aiven)

En tu computadora (necesitas `mysqldump`, viene con MySQL Installer / Workbench). Los datos de conexión están en el panel de Aiven (o en tu `backend/.env`):

```
mysqldump -h TU_HOST -P TU_PUERTO -u avnadmin -p --ssl-mode=REQUIRED --single-transaction --no-tablespaces --set-gtid-purged=OFF defaultdb > respaldo_sicaj.sql
```

(Si te marca error por `--set-gtid-purged` o `--ssl-mode`, quita esa opción.) Guarda `respaldo_sicaj.sql` en un lugar seguro: es TODA tu información.

Si empiezas desde cero, no necesitas respaldo: usa `backend/sql/schema_aiven.sql` y `backend/sql/seed.sql` en el paso 2.

## Paso 2. Crear la base gratis en TiDB Cloud

1. Entra a https://tidbcloud.com y crea tu cuenta (sin tarjeta).
2. Crea un **cluster / instancia "Starter"** (el plan gratis). Elige la región más cercana.
3. Pulsa **Connect**: ahí aparecen **host, puerto (4000), usuario (algo como `abc123.root`) y contraseña**. Guárdalos.
4. Conéctate con un cliente MySQL (el mismo que usaste arriba) y crea la base:
   ```
   mysql -h HOST -P 4000 -u USUARIO -p --ssl-mode=REQUIRED -e "CREATE DATABASE sicaj CHARACTER SET utf8mb4;"
   ```
5. Carga tus datos:
   - Con respaldo: `mysql -h HOST -P 4000 -u USUARIO -p --ssl-mode=REQUIRED sicaj < respaldo_sicaj.sql`
   - Desde cero: carga `backend/sql/schema_aiven.sql` y luego `backend/sql/seed.sql` en la base `sicaj` (el usuario inicial es `admin` / `Admin123`: **cámbiale la contraseña de inmediato**).
6. El servidor crea solo las tablas nuevas (QR, permisos, suspensiones, recuperación de contraseña) la primera vez que arranca.

Límites del plan gratis: 5 GiB de almacenamiento y 50 millones de "Request Units" al mes. Si se agotan, se bloquean las conexiones nuevas hasta el mes siguiente. Para una secundaria es de sobra.

## Paso 3. Subir el proyecto a GitHub

1. Crea una cuenta en https://github.com y un repositorio **privado** (por ejemplo `sicaj`).
2. Sube la carpeta del proyecto (`backend`, `frontend`, `render.yaml`, `.gitignore`). El archivo `.gitignore` ya evita subir `node_modules` y tu `.env` (**nunca subas el `.env`: tiene tus contraseñas**).
3. Pon tu logo en `backend/assets/logo-escuela.png` ANTES de subir (para los reportes PDF).

## Paso 4. Correo de recuperación con Brevo

Render gratis **bloquea el SMTP** (puertos 25, 465 y 587), por eso el sistema usa la API de Brevo por HTTPS.

1. Crea tu cuenta en https://www.brevo.com (gratis).
2. En **Senders / Remitentes** agrega el correo desde el que se enviarán los códigos y **verifícalo** (te llega un correo de confirmación).
3. En **SMTP & API → API keys** crea una clave y cópiala.

## Paso 5. Publicar en Render

1. Crea tu cuenta en https://render.com con tu usuario de GitHub (sin tarjeta).
2. **New → Blueprint** y elige tu repositorio (Render lee `render.yaml`). 
   *(Si prefieres hacerlo a mano: New → Web Service, Runtime Node, Build Command `cd backend && npm install`, Start Command `cd backend && npm start`, Instance Type **Free**.)*
3. Escribe las variables que te pide:

| Variable | Valor |
|---|---|
| `DB_HOST` | el host de TiDB |
| `DB_PORT` | `4000` |
| `DB_USER` | el usuario de TiDB (con prefijo, ej. `abc123.root`) |
| `DB_PASSWORD` | la contraseña de TiDB |
| `DB_NAME` | `sicaj` |
| `DB_SSL` | `true` |
| `BREVO_API_KEY` | la clave de Brevo |
| `BREVO_REMITENTE` | el correo que verificaste en Brevo |

   (`JWT_SECRET`, `TZ`, `TRUST_PROXY` y `NODE_VERSION` ya vienen en `render.yaml`.)
4. Espera a que termine el despliegue. Tu sistema quedará en una dirección `https://sicaj-xxxx.onrender.com`.
5. Abre esa dirección: inicia sesión, revisa que carguen los datos, y prueba **¿Olvidaste tu contraseña?** con tu propio correo.

A partir de aquí: en el monitor de la escuela abre esa dirección → *Asistencia (QR)* → *Iniciar monitor*. En el celular, abre la misma dirección (HTTPS, la cámara funciona).

---

## Lo que tienes que saber (límites reales del plan gratis)

- **Se duerme tras 15 minutos sin visitas** y tarda cerca de **1 minuto** en despertar. Mientras el monitor esté abierto no se duerme (consulta al servidor cada 2 segundos). Por la mañana, abre el monitor unos minutos antes de la hora de entrada.
- **750 horas al mes** de servidor gratis. Si estuviera encendido las 24 horas consumiría casi todo el mes; con el sueño nocturno normal alcanza.
- Un servicio gratis puede reiniciarse en cualquier momento. Por eso las evidencias de los justificantes ya se guardan **en la base de datos** y no en el disco.
- Es un plan para proyectos escolares y pruebas, **no tiene garantías de disponibilidad**. Si la escuela lo va a usar a diario, considera pagar Render (unos 7 USD al mes, sin sueño).
- Haz **respaldos** de tu base cada cierto tiempo (el mismo `mysqldump`, apuntando a TiDB).
- No pude probar el despliegue real en Render ni TiDB desde aquí: lo probé en local con MariaDB. Si algo falla al desplegar, revisa los *Logs* de Render y mándame el error.
