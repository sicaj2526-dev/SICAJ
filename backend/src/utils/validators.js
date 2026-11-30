// Validar texto alfabético estricto (solo letras, espacios, acentos, diéresis y eñes)
function validarTexto(texto, min = 2, max = 50) {
  if (!texto || typeof texto !== 'string') return false;
  const regex = /^[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]+$/;
  const limpio = texto.trim();
  return regex.test(limpio) && limpio.length >= min && limpio.length <= max;
}

// CURP oficial mexicana (18 caracteres). Devuelve null si es válida, o el motivo concreto por el que no lo es.
// Estructura: 4 letras · 6 dígitos de fecha (AAMMDD) · sexo H/M/X · 2 letras de entidad · 3 consonantes internas
//             · 1 carácter de homoclave (letra o número) · 1 dígito verificador.
function motivoCurpInvalida(curp) {
  if (!curp || typeof curp !== 'string') return 'Escribe la CURP';
  const c = curp.trim().toUpperCase();
  if (c.length !== 18) return `La CURP debe tener 18 caracteres (escribiste ${c.length})`;
  if (!/^[A-Z0-9]+$/.test(c)) return 'La CURP solo puede tener letras y números (sin espacios, guiones ni la letra Ñ)';
  if (!/^[A-Z]{4}$/.test(c.slice(0, 4))) return 'Los primeros 4 caracteres de la CURP deben ser letras';
  const fecha = c.slice(4, 10);
  if (!/^\d{6}$/.test(fecha)) return 'Los caracteres 5 al 10 de la CURP son la fecha de nacimiento (AAMMDD) y deben ser números';
  const mes = Number(fecha.slice(2, 4)), dia = Number(fecha.slice(4, 6));
  const diasMes = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (mes < 1 || mes > 12 || dia < 1 || dia > diasMes[mes - 1]) return 'La fecha de nacimiento dentro de la CURP (caracteres 5 al 10) no es válida';
  if (!/^[HMX]$/.test(c[10])) return 'El carácter 11 de la CURP es el sexo y debe ser H, M o X';
  if (!/^[A-Z]{2}$/.test(c.slice(11, 13))) return 'Los caracteres 12 y 13 de la CURP son la entidad de nacimiento y deben ser letras (por ejemplo TL)';
  if (!/^[B-DF-HJ-NP-TV-Z]{3}$/.test(c.slice(13, 16))) return 'Los caracteres 14 al 16 de la CURP deben ser consonantes (no pueden ser A, E, I, O ni U)';
  if (!/^[A-Z0-9]$/.test(c[16])) return 'El carácter 17 de la CURP debe ser una letra o un número';
  if (!/^\d$/.test(c[17])) return 'El último carácter de la CURP (dígito verificador) debe ser un número';
  return null;
}
function validarCurp(curp) {
  return motivoCurpInvalida(curp) === null;
}

// Correo electrónico estándar
function validarCorreo(correo) {
  if (!correo || typeof correo !== 'string') return false;
  const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return regex.test(correo.trim()) && correo.trim().length <= 60;
}

// Teléfono a 10 dígitos exactos
function validarTelefono(tel) {
  if (!tel) return false;
  const regex = /^\d{10}$/;
  return regex.test(String(tel).trim());
}

// Código Postal mexicano (5 dígitos numéricos)
function validarCodigoPostal(cp) {
  if (!cp) return false;
  const regex = /^\d{5}$/;
  return regex.test(String(cp).trim());
}

// Número exterior (números y posibles letras como 12-A, Mz 4, s/n)
function validarNumeroExterior(num) {
  if (!num) return false;
  const regex = /^[a-zA-Z0-9\s\-\#\/]+$/;
  return regex.test(String(num).trim()) && String(num).trim().length <= 10;
}

// Fecha en formato válido YYYY-MM-DD y que no sea fecha futura
function validarFechaPasada(fechaStr) {
  if (!fechaStr) return false;
  const fecha = new Date(fechaStr);
  if (isNaN(fecha.getTime())) return false;
  const hoy = new Date();
  return fecha <= hoy;
}

module.exports = {
  validarTexto,
  validarCurp,
  motivoCurpInvalida,
  validarCorreo,
  validarTelefono,
  validarCodigoPostal,
  validarNumeroExterior,
  validarFechaPasada
};