// content.js
// Inyecta un botón y colecciona URLs usando el código de ejemplo del usuario.

const pause = ms => new Promise(r => setTimeout(r, ms));

// Reintentar enviar mensaje al background si chrome.runtime aún no está listo
async function sendMessageWithRetry(message, {maxRetries = 12, delayMs = 500} = {}) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
        return new Promise((resolve) => {
          chrome.runtime.sendMessage(message, response => {
            resolve({ ok: true, response });
          });
        });
      }
    } catch (err) {
      console.warn('sendMessage intento fallido:', err);
    }

    // esperar y reintentar
    await pause(delayMs);
  }

  return { ok: false };
}

async function ensureAllItemsLoaded({maxScrolls = 60, pauseMs = 700, stableRounds = 6} = {}) {
  // Versión robusta: intenta varias estrategias para forzar carga adicional
  let prevCount = 0;
  let stable = 0;

  function findScrollContainer() {
    const main = document.querySelector('main') || document.querySelector('[role="main"]');
    if (main) return main;
    if (document.scrollingElement) return document.scrollingElement;
    return window;
  }

  const container = findScrollContainer();

  function clickLoadMoreButtons() {
    const texts = ['Mostrar más', 'Cargar más', 'Ver más', 'Show more', 'Load more', 'More results'];
    const btns = [...document.querySelectorAll('button, a')].filter(el => {
      const t = (el.textContent || '').trim();
      return texts.some(tt => t.indexOf(tt) !== -1);
    });
    btns.forEach(b => { try { b.click(); } catch (e) {} });
    return btns.length;
  }

  function dispatchWheelMultiple(times = 3, deltaY = 1200) {
    for (let i = 0; i < times; i++) {
      try {
        const ev = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true });
        (container === window ? document.scrollingElement || document.body : container).dispatchEvent(ev);
      } catch (e) {}
    }
  }

  function clickLastDetailLink() {
    try {
      const all = [...document.querySelectorAll('a.WFTFcf')].filter(a => a.textContent && a.textContent.trim() === 'Detalles');
      const fallback = [...document.querySelectorAll('a')].filter(a => a.textContent && a.textContent.trim() === 'Detalles');
      const list = all.length ? all : fallback;
      const last = list[list.length - 1];
      if (last) {
        try { last.scrollIntoView({ block: 'end', behavior: 'instant' }); } catch (e) {}
        try { last.click(); } catch (e) {}
        return true;
      }
    } catch (e) {}
    return false;
  }

  // Observador de mutaciones para detectar añadidos
  let mutationObserved = false;
  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.addedNodes && m.addedNodes.length) {
        mutationObserved = true;
        break;
      }
    }
  });
  try { observer.observe(document.body, { childList: true, subtree: true }); } catch (e) {}

  for (let i = 0; i < maxScrolls; i++) {
    // 1) scroll to bottom
    try {
      if (container === window) {
        window.scrollTo({ top: document.body.scrollHeight || document.documentElement.scrollHeight, behavior: 'smooth' });
      } else if (container === document.scrollingElement) {
        container.scrollTop = container.scrollHeight;
      } else {
        container.scrollTop = container.scrollHeight;
      }
    } catch (e) { try { window.scrollTo(0, document.body.scrollHeight); } catch (e) {} }

    // 2) dispatch wheel events to trigger lazy-load
    dispatchWheelMultiple(4, 1400);

    // 3) click possible load-more elements
    try { clickLoadMoreButtons(); } catch (e) {}

    // 4) try clicking last detail link (may trigger additional items)
    try { clickLastDetailLink(); } catch (e) {}

    await pause(pauseMs);

    // Si hubo mutación reciente, dar una ronda extra
    if (mutationObserved) {
      mutationObserved = false;
      // dar un poco más de tiempo para que termine de cargar
      await pause(pauseMs / 2);
    }

    // contar enlaces "Detalles"
    let count = document.querySelectorAll('a.WFTFcf').length;
    if (!count) count = [...document.querySelectorAll('a')].filter(a => a.textContent && a.textContent.trim() === 'Detalles').length;

    console.log('ensureAllItemsLoaded: round', i + 1, 'detected', count, 'detail links');

    if (count === prevCount) {
      stable += 1;
    } else {
      stable = 0;
      prevCount = count;
    }

    // Si vemos que el conteo se estanca en 100 repetidamente, dar estrategias extra
    if (stable > 4 && prevCount === 100) {
      console.warn('Contador estancado en 100 — intentando estrategias adicionales (scroll profundo, clicks extra).');
      // intentar scroll incremental desde top con pausas largas
      for (let j = 0; j < 6; j++) {
        try { window.scrollBy({ top: (j + 1) * 2000, behavior: 'smooth' }); } catch (e) {}
        await pause(300);
        try { clickLoadMoreButtons(); } catch (e) {}
      }
      // intentar click en últimos 5 items
      const allLinks = [...document.querySelectorAll('a.WFTFcf')].filter(a => a.textContent && a.textContent.trim() === 'Detalles');
      for (let k = Math.max(0, allLinks.length - 5); k < allLinks.length; k++) {
        try { allLinks[k].scrollIntoView({ block: 'center' }); await pause(120); allLinks[k].click(); await pause(200); const close = document.querySelector('div[role="dialog"] button[aria-label^="Cerrar"]'); if (close) close.click(); } catch (e) {}
      }
    }

    if (stable >= stableRounds) break;
  }

  try { observer.disconnect(); } catch (e) {}
  return prevCount;
}

// Variante que fuerza scroll hasta el fondo (document.body / container) repetidamente
// y espera a que el número de botones "Detalles" se estabilice. Devuelve el conteo final.
async function ensureAllItemsLoadedFull({maxRounds = 80, pauseMs = 900, stableRounds = 6} = {}) {
  let prevCount = 0;
  let stable = 0;

  function findScrollContainer() {
    const main = document.querySelector('main') || document.querySelector('[role="main"]');
    if (main) return main;
    if (document.scrollingElement) return document.scrollingElement;
    return window;
  }

  const container = findScrollContainer();

  function clickLoadMoreButtons() {
    const texts = ['Mostrar más', 'Cargar más', 'Ver más', 'Show more', 'Load more', 'More results'];
    const btns = [...document.querySelectorAll('button, a')].filter(el => {
      const t = (el.textContent || '').trim();
      return texts.some(tt => t.indexOf(tt) !== -1);
    });
    btns.forEach(b => { try { b.click(); } catch (e) {} });
    return btns.length;
  }

  for (let round = 0; round < maxRounds; round++) {
    try {
      // Force scroll to absolute bottom of container/page
      if (container === window) {
        window.scrollTo({ top: document.body.scrollHeight || document.documentElement.scrollHeight, behavior: 'smooth' });
      } else if (container === document.scrollingElement) {
        container.scrollTop = container.scrollHeight;
      } else {
        try { container.scrollTop = container.scrollHeight; } catch (e) { window.scrollTo(0, document.body.scrollHeight); }
      }
    } catch (e) {
      try { window.scrollTo(0, document.body.scrollHeight); } catch (e) {}
    }

    // Intentar pulsar botones de carga que aparezcan
    try { clickLoadMoreButtons(); } catch (e) {}

    await pause(pauseMs);

    // Contar enlaces "Detalles"
    let count = document.querySelectorAll('a.WFTFcf').length;
    if (!count) count = [...document.querySelectorAll('a')].filter(a => a.textContent && a.textContent.trim() === 'Detalles').length;

    console.log('ensureAllItemsLoadedFull: round', round + 1, 'detected', count, 'detail links');

    if (count === prevCount) {
      stable += 1;
    } else {
      stable = 0;
      prevCount = count;
    }

    if (stable >= stableRounds) break;
  }

  return prevCount;
}

async function collectGeminiImageUrls(options = {}) {
  const {
    limit = Infinity,
    autoScroll = true,
    clickDelay = 1400,
    betweenDelay = 400
  } = options;

  if (autoScroll) {
    console.log('Auto-scroll para cargar todos los items (puede tardar) ...');
    // Primero: forzar scroll hasta el fondo y esperar a que la carga se estabilice
    const estimated = await ensureAllItemsLoadedFull({ maxRounds: 100, pauseMs: 900, stableRounds: 6 });
    addLogLine(`Carga completa estimada: ${estimated} botones 'Detalles' detectados.`);

    // Mostrar estimado y pedir confirmación antes de abrir cada item
    try {
      const proceed = confirm(`Se detectaron aproximadamente ${estimated} botones "Detalles".\nIniciar análisis de URLs y descargas ahora?`);
      if (!proceed) {
        console.log('Usuario canceló el análisis tras ver el estimado.');
        const btn = document.getElementById('gemini-auto-download-btn');
        if (btn) btn.textContent = '⬇️ Descargar imágenes Gemini';
        return [];
      }
    } catch (e) {
      // si confirm no está disponible en este contexto, continuar
      console.warn('No se pudo mostrar confirm (continuando automáticamente):', e);
    }

    // A estas alturas ya se cargó todo; dejamos que la extracción proceda sobre el DOM estabilizado
  }

  // Genera candidatos por resolución (intenta 7680 -> 4096 -> 2048).
  // No incluimos =s0 para respetar mínimo de 2048 solicitado.
  function generateCandidates(raw) {
    if (!raw || typeof raw !== 'string') return [raw];
    const base = raw.replace(/=s\d+(-[a-z]+)?/i, '');
    // Leer preferencia de la UI (select) si existe
    let qualities = null;
    try {
      const sel = document.getElementById('gemini-quality-select');
      if (sel && sel.value) qualities = sel.value.split(',').map(s => s.trim()).filter(Boolean).map(n => parseInt(n, 10));
    } catch (e) { qualities = null; }

    // mapping quality -> =s param
    const map = { 8: '7680', 4: '4096', 2: '2048' };
    const defaultOrder = [8,4,2];
    const order = Array.isArray(qualities) && qualities.length ? qualities : defaultOrder;

    const candidates = [];
    for (const q of order) {
      const s = map[q];
      if (s) candidates.push(base + `=s${s}`);
    }

    // Deduplicate and return only candidates >= 2048 as requested
    return [...new Set(candidates)].filter(u => !!u);
  }

  // Intentar seleccionar enlaces "Detalles" de forma robusta (post-scroll)
  let allLinks = [...document.querySelectorAll('a.WFTFcf')].filter(a => a.textContent && a.textContent.trim() === 'Detalles');
  if (!allLinks.length) {
    allLinks = [...document.querySelectorAll('a')].filter(a => a.textContent && a.textContent.trim() === 'Detalles');
  }

  console.log('Enlaces "Detalles" encontrados (post-scroll):', allLinks.length);

  const urls = [];

  // Si limit es Infinity, procesaremos todos los enlaces detectados.
  // Ordenamos los enlaces de abajo hacia arriba (stable counting) usando su posición en la página.
  try {
    allLinks = allLinks.slice().sort((a, b) => {
      try {
        return b.getBoundingClientRect().top - a.getBoundingClientRect().top;
      } catch (e) { return 0; }
    });
  } catch (e) { /* ignore */ }

  const total = Math.min(limit, allLinks.length || Infinity);

  let extractedCount = 0;
  for (let i = 0; i < total; i++) {
    // actualizar botón de progreso si existe
    const btn = document.getElementById('gemini-auto-download-btn');
    if (btn) btn.textContent = `Buscando imágenes... (${i + 1}/${total})`;

    const link = allLinks[i];
    if (!link) {
      console.log(`Enlace ${i + 1} no encontrado (skip)`);
      continue;
    }

    try {
      // Intentar abrir desde abajo hacia arriba: scroll al link y click
      link.scrollIntoView({ behavior: 'smooth', block: 'center' });
      await pause(300);
      link.click();
    } catch (e) {
      console.warn('No se pudo hacer click en el enlace:', e);
      continue;
    }

    await pause(clickDelay);

    const dialog = document.querySelector('div[role="dialog"]') || document.querySelector('div[aria-modal="true"]');

    if (!dialog) {
      console.log('⚠️ No encontré dialog para este item');
    } else {
      let imgs = [...dialog.querySelectorAll('img')].filter(img => img.src && img.src.includes('lh3.googleusercontent.com'));

      if (!imgs.length) {
        console.log('→ Sin imágenes en este item');
      } else {
        for (const img of imgs) {
          let url = img.src;

          if (url.includes('/ogw/')) {
            console.log('Saltando avatar/foto de perfil:', url);
            continue;
          }

          // Generar candidatos para cada imagen (fallbacks)
          const candidates = generateCandidates(url);
          urls.push({ id: extractedCount + 1, original: url, candidates });
          extractedCount += 1;
          console.log(`${extractedCount} / ${total} URL encontrada: ✅`, candidates[0]);
          // Añadir línea al overlay de logs (mostramos breve historial)
          addLogLine(`${extractedCount} / ${total} URL encontrada:✅\n${candidates[0]}\nModal cerrado ✅`);
        }
      }

      const closeBtn = dialog.querySelector('button[aria-label^="Cerrar"]') || dialog.querySelector('button[aria-label*="Cerrar este cuadro de diálogo"]');
      if (closeBtn) {
        closeBtn.click();
        console.log('Modal cerrado ✅');
      } else {
        console.log('⚠️ No encontré botón de cerrar en este item');
      }
    }

    await pause(betweenDelay);
    // Actualizar contador de URLs encontradas en el botón
    const btnProg = document.getElementById('gemini-auto-download-btn');
    if (btnProg) btnProg.textContent = `Buscando imágenes... (${i + 1}/${total}) — URLs: ${extractedCount}`;
  }

  // Restaurar texto del botón
  const btnEnd = document.getElementById('gemini-auto-download-btn');
  if (btnEnd) btnEnd.textContent = '⬇️ Descargar imágenes Gemini';

  // Guardar en window para depuración y posible interacción manual
  window.geminiImageUrls = urls;
  console.log('Total URLs encontradas:', urls.length);
  return urls;
}

function injectButton() {
  const existing = document.getElementById('gemini-auto-download-btn');
  if (existing) return;

  const btn = document.createElement('button');
  btn.id = 'gemini-auto-download-btn';
  btn.textContent = '⬇️ Descargar imágenes Gemini';
  Object.assign(btn.style, {
    position: 'fixed',
    bottom: '20px',
    right: '20px',
    zIndex: 9999,
    padding: '8px 14px',
    borderRadius: '999px',
    border: 'none',
    background: '#2563eb',
    color: '#f9fafb',
    fontSize: '12px',
    fontFamily: 'system-ui, sans-serif',
    boxShadow: '0 10px 25px rgba(15,23,42,0.4)',
    cursor: 'pointer'
  });

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Preparando (esto puede tardar)...';

    try {
      // Por defecto intentamos procesar todos los items y auto-scroll para cargar todo
      const urls = await collectGeminiImageUrls({ limit: Infinity, autoScroll: true, clickDelay: 1300, betweenDelay: 450 });
      if (!urls.length) {
        alert('No se encontraron imágenes en estos items.');
      } else {
        // Preguntar al usuario cómo quiere descargar: una por una o todas
        const oneByOne = confirm('¿Quieres descargar una por una ahora?\nAceptar = Sí (descarga secuencial por cada URL).\nCancelar = No (iniciar todas las descargas).');

        if (oneByOne) {
          // preguntar si manual (confirmar por cada) o automático
          const manualEach = confirm('Modo una por una: ¿Quieres confirmar cada descarga?\nAceptar = Manual (confirmar por cada), Cancelar = Automático (sin confirmaciones)');
          const manualMode = manualEach;
          // Enviar cada URL por separado para descargar secuencialmente desde el background
          for (let i = 0; i < urls.length; i++) {
            const item = urls[i];
            try { window.geminiLastSent = { index: i+1, total: urls.length }; } catch(e){}

            if (manualMode) {
              const ok = confirm(`Descargar ${i+1}/${urls.length}?\n${item.candidates && item.candidates[0] ? item.candidates[0] : item.original}`);
              if (!ok) continue;
            }

            const single = [item];
            const res = await sendMessageWithRetry({ type: 'downloadImages', urls: single, options: { spacingMs: 200 } }, { maxRetries: 8, delayMs: 400 });
            if (!res.ok) {
              alert('Error iniciando descarga para: ' + (item.original || item.candidates && item.candidates[0]) + '\nRevisa la consola o recarga la extensión.');
              break;
            }
            await pause(250);
          }
        } else {
          // Enviar todas en bloque
          const result = await sendMessageWithRetry({ type: 'downloadImages', urls, options: { spacingMs: 150 } }, { maxRetries: 18, delayMs: 500 });
          if (result.ok) {
            const response = result.response;
            if (response && response.ok) {
              alert(`Descargas iniciadas (${response.count} imágenes). Revisa tu carpeta de descargas.`);
            } else {
              alert('Descargas solicitadas, pero el background respondió con error. Revisa la consola del service worker.');
            }
          } else {
            console.error('No se pudo comunicar con el background tras varios intentos.');
            alert('No se pudo iniciar las descargas desde la extensión (API no disponible). Recarga la extensión en chrome://extensions/ y vuelve a intentarlo. Las URLs detectadas se han guardado en `window.geminiImageUrls`.');
            console.log('URLs detectadas (window.geminiImageUrls):', window.geminiImageUrls || []);
          }
        }
      }
    } catch (e) {
      console.error(e);
      alert('Error al recolectar URLs. Mira la consola para más detalles.');
    } finally {
      btn.disabled = false;
      btn.textContent = '⬇️ Descargar imágenes Gemini';
    }
  });

  document.body.appendChild(btn);

  // Botón pequeño para abrir la página de estado (status.html)
  const statusBtn = document.createElement('button');
  statusBtn.id = 'gemini-open-status-btn';
  statusBtn.textContent = 'Estado';
  Object.assign(statusBtn.style, {
    position: 'fixed',
    bottom: '20px',
    right: '120px',
    zIndex: 9999,
    padding: '6px 10px',
    borderRadius: '8px',
    border: 'none',
    background: '#111827',
    color: '#fff',
    fontSize: '12px',
    cursor: 'pointer'
  });

  statusBtn.addEventListener('click', () => {
    try {
      const url = chrome.runtime.getURL('status.html');
      window.open(url, '_blank');
    } catch (e) {
      // fallback: informar
      alert('No se pudo abrir la página de estado. Abre chrome://extensions/ y usa "Inspect views" o recarga la extensión.');
    }
  });

  document.body.appendChild(statusBtn);

  // Select para preferencia de calidad
  const sel = document.createElement('select');
  sel.id = 'gemini-quality-select';
  Object.assign(sel.style, {
    position: 'fixed',
    bottom: '20px',
    right: '220px',
    zIndex: 9999,
    padding: '6px 8px',
    borderRadius: '8px',
    border: 'none',
    background: '#fff',
    color: '#111827',
    fontSize: '12px',
    cursor: 'pointer'
  });
  const opt1 = document.createElement('option'); opt1.value = '8,4,2'; opt1.text = '8K → 4K → 2K (recomendado)';
  const opt2 = document.createElement('option'); opt2.value = '4,2'; opt2.text = '4K → 2K';
  const opt3 = document.createElement('option'); opt3.value = '2'; opt3.text = '2K solo';
  sel.appendChild(opt1); sel.appendChild(opt2); sel.appendChild(opt3);
  sel.value = '8,4,2';
  document.body.appendChild(sel);
}

// Ejecutar la inyección al cargar
try {
  injectButton();
} catch (e) {
  console.error('Error inyectando el botón:', e);
}

// Helper para mostrar log lines en overlay (mantiene las últimas 12)
function addLogLine(text) {
  try {
    let log = document.getElementById('gemini-log-list');
    if (!log) {
      const ov = document.createElement('div');
      ov.id = 'gemini-log-box';
      Object.assign(ov.style, {
        position: 'fixed',
        bottom: '140px',
        right: '20px',
        zIndex: 10000,
        background: 'rgba(0,0,0,0.7)',
        color: '#fff',
        padding: '8px 10px',
        borderRadius: '10px',
        fontSize: '12px',
        maxWidth: '420px',
        maxHeight: '260px',
        overflow: 'auto',
        fontFamily: 'system-ui, sans-serif'
      });
      log = document.createElement('div');
      log.id = 'gemini-log-list';
      ov.appendChild(log);
      document.body.appendChild(ov);
    }
    const entry = document.createElement('div');
    entry.style.marginBottom = '8px';
    entry.textContent = text;
    log.appendChild(entry);
    // mantener solo últimas 12
    while (log.children.length > 12) log.removeChild(log.firstChild);
  } catch (e) {
    console.warn('No se pudo añadir log line:', e);
  }
}

// Escuchar mensajes del background con progreso de descarga
try {
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender) => {
      if (!message || !message.type) return;
      if (message.type === 'downloadProgress') {
        const btn = document.getElementById('gemini-auto-download-btn');
        const started = message.started || 0;
        const total = message.total || 0;
        const success = message.success || 0;
        const failed = message.failed || 0;

        // actualizar texto del botón
        if (btn) btn.textContent = `Descargando ${started}/${total}  OK:${success} ⨯:${failed}`;

        // actualizar overlay detallado
        let overlay = document.getElementById('gemini-download-overlay');
        if (!overlay) {
          overlay = document.createElement('div');
          overlay.id = 'gemini-download-overlay';
          Object.assign(overlay.style, {
            position: 'fixed',
            bottom: '70px',
            right: '20px',
            zIndex: 10000,
            background: 'rgba(17,24,39,0.9)',
            color: '#fff',
            padding: '8px 12px',
            borderRadius: '12px',
            fontSize: '12px',
            fontFamily: 'system-ui, sans-serif'
          });
          document.body.appendChild(overlay);
        }

        overlay.textContent = `Descargas: ${started}/${total} — OK: ${success} — Err: ${failed}`;
      }
      if (message.type === 'downloadsStarted') {
        const btn = document.getElementById('gemini-auto-download-btn');
        if (btn) btn.textContent = `Descargas iniciadas (${message.total || 0})`;
      }
      if (message.type === 'downloadComplete') {
        const btn = document.getElementById('gemini-auto-download-btn');
        if (btn) btn.textContent = '⬇️ Descargar imágenes Gemini';
        alert(`Descargas completadas: ${message.total || 0}`);
        const overlay = document.getElementById('gemini-download-overlay');
        if (overlay) {
          setTimeout(() => overlay.remove(), 3000);
        }
      }
    });
  }
} catch (e) {
  console.warn('No se pudo registrar listener onMessage en content script:', e);
}
