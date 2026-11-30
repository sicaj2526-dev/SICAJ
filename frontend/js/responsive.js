/* ================================================================
   TABLAS EN CELULAR
   En pantallas pequeñas cada fila de una tabla se muestra como una tarjeta
   (etiqueta: valor), sin tener que desplazarse de lado. Funciona solo con
   las tablas que ya existen y con las que se llenan después por JavaScript.
   El calendario de horarios se queda como tabla con desplazamiento horizontal.
================================================================= */
function prepararTabla(t) {
    if (t.dataset.responsive === 'no' || t.classList.contains('aq-detalle')) return;
    // Calendarios y tablas anchas: se quedan como tabla, con desplazamiento horizontal
    if (t.closest('#horarios')) {
        if (t.parentElement && !t.parentElement.classList.contains('tabla-scroll')) t.parentElement.style.overflowX = 'auto';
        return;
    }
    const encabezado = Array.from(t.rows).find(r => r.querySelector('th'));
    if (!encabezado) return;
    const etiquetas = Array.from(encabezado.cells).map(c => c.textContent.trim());
    t.classList.add('tabla-datos');
    encabezado.classList.add('fila-encabezado');
    Array.from(t.rows).forEach(fila => {
        if (fila === encabezado) return;
        let i = 0;
        Array.from(fila.cells).forEach(celda => {
            if (celda.tagName === 'TD') celda.setAttribute('data-label', celda.colSpan > 1 ? '' : (etiquetas[i] || ''));
            i += celda.colSpan || 1;
        });
    });
}

function prepararTablas() {
    document.querySelectorAll('table').forEach(prepararTabla);
}

(function iniciarTablasResponsivas() {
    let pendiente = false;
    const programar = () => {
        if (pendiente) return;
        pendiente = true;
        setTimeout(() => { pendiente = false; prepararTablas(); }, 30);
    };
    new MutationObserver(programar).observe(document.body, { childList: true, subtree: true });
    prepararTablas();
})();
