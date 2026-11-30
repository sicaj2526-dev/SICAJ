function genNumeroControl() {
  const year = new Date().getFullYear();
  const seq = String(Math.floor(Math.random() * 9000) + 1000);
  return `${year}${seq}`;
}

function genClaveEmpleado() {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const prefix = letters[Math.floor(Math.random() * 26)] + letters[Math.floor(Math.random() * 26)];
  const seq = String(Math.floor(Math.random() * 9000) + 1000);
  return `EMP-${prefix}-${seq}`;
}

function genPassword(base) {
  const num = String(Math.floor(Math.random() * 900) + 100);
  return `${base}${num}`;
}

// Folio corto y fácil de dictar o buscar: JUS-7K3QXD (sin letras ni números que se confunden: 0/O, 1/I/L)
const ALFABETO_FOLIO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function genFolio() {
  const crypto = require('crypto');
  let codigo = '';
  for (let i = 0; i < 6; i++) codigo += ALFABETO_FOLIO[crypto.randomInt(ALFABETO_FOLIO.length)];
  return `JUS-${codigo}`;
}

function genIdentificadorTutor() {
  return `T${Date.now().toString().slice(-8)}`;
}

module.exports = { genNumeroControl, genClaveEmpleado, genPassword, genFolio, genIdentificadorTutor };
