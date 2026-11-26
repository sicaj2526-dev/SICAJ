/**
 * Envío de correos (recuperación de contraseña). Tres modos, en este orden:
 *  1) Brevo por HTTPS (BREVO_API_KEY + BREVO_REMITENTE): gratis (300 correos al día) y funciona en hostings
 *     gratuitos como Render, que BLOQUEAN el SMTP. Es el recomendado para internet.
 *  2) SMTP (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM): para tu computadora o un hosting de paga.
 *  3) Sin configurar: el mensaje (con el código) se imprime en la consola del servidor (solo para pruebas).
 */
let nodemailer = null;
try { nodemailer = require('nodemailer'); } catch (e) { /* se avisa al enviar */ }

async function enviarPorBrevo({ para, asunto, texto }) {
  const remitente = process.env.BREVO_REMITENTE;
  if (!remitente) throw new Error('Falta BREVO_REMITENTE (el correo que verificaste en Brevo)');
  const respuesta = await fetch(process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: process.env.BREVO_NOMBRE || 'SICAJ', email: remitente },
      to: [{ email: para }],
      subject: asunto,
      textContent: texto
    })
  });
  if (!respuesta.ok) throw new Error(`Brevo respondió ${respuesta.status}: ${(await respuesta.text()).slice(0, 200)}`);
  return { enviado: true, modo: 'brevo' };
}

async function enviarCorreo({ para, asunto, texto }) {
  if (process.env.BREVO_API_KEY) return enviarPorBrevo({ para, asunto, texto });
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM, SMTP_SECURE } = process.env;
  if (!SMTP_HOST || !nodemailer) {
    console.log(`\n[CORREO SIN CONFIGURAR${nodemailer ? '' : ' / falta instalar nodemailer'}] Para: ${para}\nAsunto: ${asunto}\n${texto}\n`);
    return { enviado: false, modo: 'consola' };
  }
  const puerto = Number(SMTP_PORT) || 587;
  const transporte = nodemailer.createTransport({
    host: SMTP_HOST,
    port: puerto,
    secure: SMTP_SECURE === 'true' || puerto === 465,
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined
  });
  await transporte.sendMail({ from: SMTP_FROM || SMTP_USER, to: para, subject: asunto, text: texto });
  return { enviado: true, modo: 'smtp' };
}

module.exports = { enviarCorreo };
