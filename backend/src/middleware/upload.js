const multer = require('multer');
const path = require('path');

// La evidencia se recibe en memoria y se guarda en la base de datos (tabla justificante_archivo):
// los hostings gratuitos borran los archivos del disco cada vez que reinician.
const storage = multer.memoryStorage();

const EXTENSIONES_PERMITIDAS = ['.pdf', '.jpg', '.jpeg', '.png'];

function filtroArchivo(req, file, cb) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!EXTENSIONES_PERMITIDAS.includes(ext)) {
    return cb(Object.assign(new Error('Solo se permiten archivos PDF, JPG o PNG'), { status: 400 }));
  }
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter: filtroArchivo,
  limits: { fileSize: 4 * 1024 * 1024 }
});

module.exports = upload;
