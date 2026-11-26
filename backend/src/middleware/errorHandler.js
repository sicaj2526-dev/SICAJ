function errorHandler(err, req, res, next) {
  // Errores de subida de archivos: mensajes claros en lugar de un 500
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'El archivo es demasiado pesado (máximo 4 MB)' });
  }
  if (err && err.name === 'MulterError') {
    return res.status(400).json({ error: 'No se pudo recibir el archivo adjunto' });
  }
  console.error(err);
  res.status(err.status || 500).json({
    error: err.message || 'Error interno del servidor'
  });
}

module.exports = errorHandler;
