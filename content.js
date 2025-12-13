// content.js
// Inyecta un botón y colecciona URLs usando el código de ejemplo del usuario.

console.log('GeminiDownloader content script loaded');

const pause = ms => new Promise(r => setTimeout(r, ms));

// --- Small UI utilities: modal confirm / alert and toast notifications ---
function ensureModalRoot() {
  if (document.getElementById('gemini-ui-root')) return document.getElementById('gemini-ui-root');
  const root = document.createElement('div');
  root.id = 'gemini-ui-root';
  root.style.zIndex = 20000;
  document.body.appendChild(root);

  // Try to inject shared theme CSS from the extension first (non-blocking), then append local overrides
  (async () => {
    try {
      // Only attempt to fetch the extension CSS if runtime id is valid. Some contexts
      // may expose chrome.runtime.getURL but the generated URL can be "chrome-extension://invalid/..."
      // which causes a network error. Guard against that by checking chrome.runtime.id.
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
        try {
          const url = chrome.runtime.getURL('shared-theme.css');
          // Validate the generated URL: it should contain the runtime id and not the literal 'invalid'
          const runtimeId = (chrome.runtime && chrome.runtime.id) ? String(chrome.runtime.id) : '';
          const okUrl = typeof url === 'string' && url.length > 0 && runtimeId && url.indexOf(runtimeId) !== -1 && url.indexOf('invalid') === -1;
          if (okUrl) {
            try {
              const resp = await fetch(url);
              if (resp && resp.ok) {
                const txt = await resp.text();
                const shared = document.createElement('style');
                shared.textContent = txt;
                document.head.appendChild(shared);
              }
            } catch (e) {
              // fetch may still fail due to CSP or network — ignore silently to avoid console noise
            }
          }
        } catch (e) { /* ignore */ }
      }
    } catch (e) { /* ignore */ }
  })();

  const css = document.createElement('style');
  css.textContent = `
    #gemini-ui-root { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Arial; }
    /* Centered compact modal - polished style */
    #gemini-ui-root .gemini-modal-backdrop{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:18px;z-index:2147483647;pointer-events:auto;background:rgba(6,10,16,0.55);backdrop-filter:blur(4px)}
    #gemini-ui-root .gemini-modal{background:linear-gradient(180deg, rgba(6,12,22,0.96), rgba(4,8,16,0.95));color:var(--gd-text, #ffffff);border-radius:12px;width:min(480px,84vw);max-width:84vw;padding:12px 14px;box-shadow:0 20px 40px rgba(2,6,23,0.7);font-family:inherit;border:1px solid rgba(255,255,255,0.04);max-height:68vh;overflow:auto;font-size:13px;transform:translateY(8px) scale(.996);opacity:0;transition:transform .18s cubic-bezier(.2,.9,.2,1),opacity .18s ease}
    #gemini-ui-root .gemini-modal.show{transform:none;opacity:1}
    #gemini-ui-root .gemini-modal .gemini-header{display:flex;align-items:center;justify-content:space-between;gap:10px}
    #gemini-ui-root .gemini-modal .gemini-row{display:flex;gap:10px;align-items:center}
    #gemini-ui-root .gemini-modal .gemini-icon{width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:linear-gradient(180deg,#11324a,#072232);color:#cfeeff;font-weight:700;font-size:16px;box-shadow:inset 0 -4px 10px rgba(0,0,0,0.25)}
    #gemini-ui-root .gemini-modal h3{margin:0;font-size:15px;color:var(--gd-text, #ffffff);letter-spacing:0.1px}
    #gemini-ui-root .gemini-modal .gemini-sub{margin-top:4px;margin-bottom:0;font-size:12px;color:var(--gd-muted, #aeb9c7)}
    #gemini-ui-root .gemini-modal .gemini-content{margin-top:10px;font-size:13px;color:var(--gd-muted, #dbefff);line-height:1.45;padding:6px 2px}
    #gemini-ui-root .gemini-modal .gemini-content p{margin:0;text-align:justify}
    #gemini-ui-root .gemini-modal .gd-highlight{font-weight:700;color:#ffd54f;background:rgba(255,213,79,0.08);padding:2px 6px;border-radius:6px}
    /* Inline 'Detalles' styled like a chip/button; add .interactive to make it look clickable */
    #gemini-ui-root .gemini-modal .gd-detail-btn{display:inline-block;margin-left:6px;padding:4px 8px;background:rgba(255,255,255,0.02);color:#e6f0ff;border-radius:8px;border:1px solid rgba(255,255,255,0.04);font-weight:700;font-size:13px;box-shadow:0 6px 14px rgba(0,0,0,0.28);cursor:default}
    #gemini-ui-root .gemini-modal .gd-detail-btn.interactive{cursor:pointer}
    #gemini-ui-root .gemini-modal .gd-detail-btn.interactive:hover{transform:translateY(-2px);box-shadow:0 10px 30px rgba(0,0,0,0.45)}

    /* simple show animation for backdrop + modal */
    #gemini-ui-root .gemini-modal-backdrop{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:20px;z-index:2147483647;pointer-events:auto;background:rgba(0,0,0,0.35);opacity:0;transition:opacity .18s ease}
    #gemini-ui-root .gemini-modal-backdrop.show{opacity:1}
    #gemini-ui-root .gemini-modal{transform:translateY(6px) scale(.992);opacity:0;transition:transform .16s cubic-bezier(.2,.9,.2,1),opacity .16s ease}
    #gemini-ui-root .gemini-modal.show{transform:none;opacity:1}
    #gemini-ui-root .gemini-modal .gemini-actions{display:flex;gap:10px;justify-content:flex-end;margin-top:12px}
    #gemini-ui-root .gemini-btn{padding:8px 12px;border-radius:10px;border:none;cursor:pointer;font-weight:700;font-size:13px}
    #gemini-ui-root .gemini-btn.primary{background:linear-gradient(180deg,#2670b7,#1d63aa);color:#fff;box-shadow:0 8px 20px rgba(38,112,183,0.18)}
    #gemini-ui-root .gemini-btn.ghost{background:transparent;border:1px solid rgba(255,255,255,0.06);color:var(--gd-muted, #bfcbd9)}
    #gemini-ui-root .gemini-close{background:transparent;border:none;color:var(--gd-muted,#cbd5e1);font-size:14px;cursor:pointer;width:32px;height:32px;display:inline-flex;align-items:center;justify-content:center;border-radius:8px}
    #gemini-ui-root .gemini-close:hover{background:rgba(255,255,255,0.02)}
    /* Toasts remain top-right */
    #gemini-ui-root .gemini-toast-container{position:fixed;right:20px;bottom:84px;display:flex;flex-direction:column;gap:8px;z-index:2147483648}
    #gemini-ui-root .gemini-toast{background:var(--gd-surface, #03121a);color:var(--gd-text, #ffffff);padding:10px 14px;border-radius:12px;min-width:180px;box-shadow:0 12px 36px rgba(0,0,0,0.95);transform:translateX(20px);opacity:0;transition:transform .14s ease,opacity .14s ease}
    #gemini-ui-root .gemini-toast.show{transform:translateX(0);opacity:1}
    #gemini-ui-root .gemini-modal .small-preview{max-width:110px;max-height:70px;border-radius:8px;object-fit:cover;border:1px solid rgba(255,255,255,0.06)}
  `;
  document.head.appendChild(css);

  try {
    const live = document.createElement('div');
    live.id = 'gemini-aria-live';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.style.position = 'absolute';
    live.style.left = '-9999px';
    root.appendChild(live);
  } catch (e) { /* ignore */ }

  return root;
}



function showConfirmModal(message, {title = 'Confirmar', primaryLabel = 'Aceptar', secondaryLabel = 'Cancelar', primaryValue = true, secondaryValue = false} = {}) {
  // returns primaryValue or secondaryValue depending on click
  return new Promise(resolve => {
    const root = ensureModalRoot();
    const backdrop = document.createElement('div'); backdrop.className = 'gemini-modal-backdrop';
    const box = document.createElement('div'); box.className = 'gemini-modal';

    box.innerHTML = `
      <div class="gemini-header">
        <div style="display:flex;align-items:center;gap:12px">
          <div class="gemini-icon">?</div>
          <div><h3>${title}</h3><div class="gemini-sub">Confirmación requerida</div></div>
        </div>
        <button class="gemini-close" aria-label="Cerrar">✕</button>
      </div>
      <div class="gemini-content">${message}</div>
      <div class="gemini-actions">
        <button class="gemini-btn ghost">${secondaryLabel}</button>
        <button class="gemini-btn primary">${primaryLabel}</button>
      </div>
    `;

    // attach handlers
    const btnSecondary = box.querySelector('.gemini-btn.ghost');
    const btnPrimary = box.querySelector('.gemini-btn.primary');
    const btnClose = box.querySelector('.gemini-close');

    function cleanup(result) {
      try { document.removeEventListener('keydown', onKey); } catch (e) {}
      try { backdrop.remove(); } catch (e) {}
      resolve(result);
    }

    btnSecondary.addEventListener('click', () => cleanup(secondaryValue));
    btnPrimary.addEventListener('click', () => cleanup(primaryValue));
    btnClose.addEventListener('click', () => cleanup(secondaryValue));

    backdrop.appendChild(box);
    root.appendChild(backdrop);

    // small entrance animation
    try { requestAnimationFrame(() => { backdrop.classList.add('show'); box.classList.add('show'); }); } catch (e) {}

    // close on ESC -> secondary
    function onKey(e) { if (e.key === 'Escape') cleanup(secondaryValue); }
    document.addEventListener('keydown', onKey);
  });
}
// convenience wrappers to mimic alert/confirm behaviour
async function uiAlert(msg) { await showAlertModal(msg, { title: 'Aviso' }); }
async function uiConfirm(msg) { const res = await showConfirmModal(msg, { title: 'Confirmar', primaryLabel: 'Aceptar', secondaryLabel: 'Cancelar', primaryValue: true, secondaryValue: false }); return !!res; }
function setMainButtonHtml(btnOrText) {
  try {
    let btn = null;
    let label = '';
    if (typeof btnOrText === 'string') {
      btn = document.getElementById('gemini-auto-download-btn');
      label = btnOrText;
    } else {
      btn = btnOrText;
      label = (btnOrText && btnOrText.label) ? btnOrText.label : '';
    }
    if (!btn) return;
    btn.innerHTML = _mainButtonHtml(label);
  } catch (e) { console.warn('setMainButtonHtml error', e); }
}

function setStatusButtonHtml() {
  try {
    const statusBtn = document.getElementById('gemini-open-status-btn');
    if (!statusBtn) return;
    statusBtn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" style="vertical-align:middle;margin-right:6px"><path d="M3 12h18" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 6h18" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M3 18h18" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span style="vertical-align:middle">Estado</span>`;
  } catch (e) { console.warn('setStatusButtonHtml error', e); }

}


// Busy/spinner helper for main button
function setMainButtonBusy(isBusy, label) {
  try {
    const btn = document.getElementById('gemini-auto-download-btn');
    if (!btn) return;
    if (isBusy) {
      // small spinner SVG + label
      btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 50 50" style="vertical-align:middle;margin-right:8px"><circle cx="25" cy="25" r="20" stroke="#ffffff" stroke-width="5" stroke-linecap="round" stroke-dasharray="31.4 31.4" fill="none"><animateTransform attributeName="transform" type="rotate" from="0 25 25" to="360 25 25" dur="1s" repeatCount="indefinite"/></circle></svg><span style="vertical-align:middle">${label || 'Trabajando...'}</span>`;
      btn.classList.add('busy');
    } else {
      setMainButtonState('idle');
      btn.classList.remove('busy');
    }
  } catch (e) { console.warn('setMainButtonBusy error', e); }
}

// Ensure button-specific styles for animations are injected once
function ensureButtonStyles() {
  if (document.getElementById('gemini-btn-styles')) return;
  try {
    const s = document.createElement('style'); s.id = 'gemini-btn-styles';
    s.textContent = `
      /* Scoped Uiverse-like button styles for gemini button */
      #gemini-auto-download-btn.Btn {
        width: 50px;
        height: 50px;
        border: none;
        border-radius: 50%;
        background-color: rgb(27, 27, 27);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        position: relative;
        transition-duration: .3s;
        box-shadow: 2px 2px 10px rgba(0, 0, 0, 0.11);
        color: inherit;
      }

      #gemini-auto-download-btn.Btn .svgIcon { fill: rgb(214, 178, 255); width:18px; height:18px }

      #gemini-auto-download-btn.Btn .icon2 {
        width: 18px;
        height: 5px;
        border-bottom: 2px solid rgb(182, 143, 255);
        border-left: 2px solid rgb(182, 143, 255);
        border-right: 2px solid rgb(182, 143, 255);
      }

      #gemini-auto-download-btn .tooltip {
        position: absolute;
        right: -105px;
        opacity: 0;
        background-color: rgb(12, 12, 12);
        color: white;
        padding: 5px 10px;
        border-radius: 5px;
        display: flex;
        align-items: center;
        justify-content: center;
        transition-duration: .2s;
        pointer-events: none;
        letter-spacing: 0.5px;
        font-size: 13px;
        white-space: nowrap;
        transform: translateY(-2px);
      }

      #gemini-auto-download-btn .tooltip::before {
        position: absolute;
        content: "";
        width: 10px;
        height: 10px;
        background-color: rgb(12, 12, 12);
        transform: rotate(45deg);
        left: -5%;
      }

      #gemini-auto-download-btn.Btn:hover { background-color: rgb(150, 94, 255); }
      #gemini-auto-download-btn.Btn:hover .icon2 { border-bottom: 2px solid rgb(235,235,235); border-left:2px solid rgb(235,235,235); border-right:2px solid rgb(235,235,235); }
      #gemini-auto-download-btn.Btn:hover .svgIcon { fill: rgb(255,255,255); animation: slide-in-top 0.6s cubic-bezier(0.250,0.460,0.450,0.940) both; }
      #gemini-auto-download-btn.Btn:hover .tooltip { opacity: 1; }

      @keyframes slide-in-top { 0% { transform: translateY(-10px); opacity: 0; } 100% { transform: translateY(0px); opacity: 1; } }

      /* Additional helpers */
      #gemini-auto-download-btn { display:flex; align-items:center; justify-content:center; }
      #gemini-auto-download-btn .gemini-link-icon { width:18px; height:18px; display:inline-block; transition:transform .18s ease, opacity .18s ease; }
      #gemini-auto-download-btn .gemini-link-icon.tick { transform: scale(1.22); }
      #gemini-auto-download-btn .gemini-badge { font-size:11px; margin-left:6px; color: #fff; }
      #gemini-auto-download-btn.icon-only { width:50px; height:50px; padding:6px; border-radius:999px; }
    `;
    document.head.appendChild(s);
  } catch (e) { /* ignore */ }
}

// Set main button into small state machine: idle | loading | analyzing | progress
function setMainButtonState(state, data) {
  try {
    const btn = document.getElementById('gemini-auto-download-btn');
    if (!btn) return;
    // ensure styles
    ensureButtonStyles();
    btn.classList.add('icon-only');

    if (state === 'loading') {
      btn.innerHTML = `<svg class="gemini-spinner" width="20" height="20" viewBox="0 0 50 50" style="vertical-align:middle"><circle cx="25" cy="25" r="20" stroke="#ffffff" stroke-width="4" stroke-linecap="round" stroke-dasharray="31.4 31.4" fill="none"><animateTransform attributeName="transform" type="rotate" from="0 25 25" to="360 25 25" dur="1s" repeatCount="indefinite"/></circle></svg><span class="tooltip">Preparando...</span>`;
      btn.title = 'Preparando...';
      return;
    }

    if (state === 'analyzing') {
      const count = (typeof data === 'number') ? data : (data && data.count) || '';
      btn.innerHTML = `<svg class="svgIcon" viewBox="0 0 384 512" height="1em" xmlns="http://www.w3.org/2000/svg"><path d="M169.4 470.6c12.5 12.5 32.8 12.5 45.3 0l160-160c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L224 370.8 224 64c0-17.7-14.3-32-32-32s-32 14.3-32 32l0 306.7L54.6 265.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l160 160z"></path></svg><span class="icon2"></span><span class="gemini-badge">${count}</span><span class="tooltip">Analizando</span>`;
      btn.title = `Analizando (${count})`;
      return;
    }

    if (state === 'progress') {
      const started = (data && data.started) || 0;
      const total = (data && data.total) || 0;
      btn.innerHTML = `<svg class="svgIcon" viewBox="0 0 384 512" height="1em" xmlns="http://www.w3.org/2000/svg"><path d="M169.4 470.6c12.5 12.5 32.8 12.5 45.3 0l160-160c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L224 370.8 224 64c0-17.7-14.3-32-32-32s-32 14.3-32 32l0 306.7L54.6 265.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l160 160z"></path></svg><span class="gemini-badge">${started}/${total}</span><span class="tooltip">Descargas: ${started}/${total}</span>`;
      btn.title = `Descargas: ${started}/${total}`;
      return;
    }

    // default idle (Uiverse markup)
    btn.innerHTML = `<svg class="svgIcon" viewBox="0 0 384 512" height="1em" xmlns="http://www.w3.org/2000/svg"><path d="M169.4 470.6c12.5 12.5 32.8 12.5 45.3 0l160-160c12.5-12.5 12.5-32.8 0-45.3s-32.8-12.5-45.3 0L224 370.8 224 64c0-17.7-14.3-32-32-32s-32 14.3-32 32l0 306.7L54.6 265.4c-12.5-12.5-32.8-12.5-45.3 0s-12.5 32.8 0 45.3l160 160z"></path></svg><span class="icon2"></span><span class="tooltip">Descargar</span>`;
    btn.title = 'Iniciar análisis y extraer imágenes';
  } catch (e) { console.warn('setMainButtonState error', e); }
}

// Briefly animate the link icon to give per-link feedback
function animateLinkTick() {
  try {
    const btn = document.getElementById('gemini-auto-download-btn');
    if (!btn) return;
    const icon = btn.querySelector('.gemini-link-icon');
    if (!icon) return;
    icon.classList.add('tick');
    setTimeout(() => { try { icon.classList.remove('tick'); } catch (e) {} }, 260);
  } catch (e) { /* ignore */ }
}
// Reintentar enviar mensaje al background si chrome.runtime aún no está listo
async function sendMessageWithRetry(message, {maxRetries = 12, delayMs = 500} = {}) {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function') {
        // Wrap sendMessage with callback and check chrome.runtime.lastError to avoid
        // "Could not establish connection. Receiving end does not exist." unhandled rejections.
        const res = await new Promise((resolve) => {
          try {
            chrome.runtime.sendMessage(message, (response) => {
              const le = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError) ? chrome.runtime.lastError : null;
              if (le) {
                resolve({ ok: false, error: le.message || String(le) });
              } else {
                resolve({ ok: true, response });
              }
            });
          } catch (ex) {
            resolve({ ok: false, error: ex && ex.message ? ex.message : String(ex) });
          }
        });

        if (res && res.ok) return res;
        // otherwise log and fallthrough to retry
        console.warn('sendMessageWithRetry: sendMessage returned error, will retry:', res.error);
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
    const estimated = await ensureAllItemsLoadedFull();
    addLogLine(`Carga completa estimada: ${estimated} botones 'Detalles' detectados.`);
    // Mostrar estimado y pedir confirmación antes de abrir cada item
    try {
        // show a small test-note in the modal if a test limit is set (check storage, data-attribute, localStorage, page var)
        let testNote = '';
        try {
          // Prefer value saved in chrome.storage.local (set by popup). Fallbacks: data-attr, localStorage, window var.
          let t = undefined;
          let src = 'none';
          try {
            if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
              const res = await new Promise(r => chrome.storage.local.get(['gemini_test_limit'], r));
              if (res && res.gemini_test_limit) { t = res.gemini_test_limit; src = 'chrome.storage.local'; }
            }
          } catch (e) { console.warn('Error reading chrome.storage for gemini_test_limit', e); }

          try {
            if (!t) {
              const ds = document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute('data-gemini-test-limit');
              if (ds) { t = ds; src = 'data-attribute'; }
            }
          } catch (e) { console.warn('error reading data-attribute', e); }

          try {
            if (!t && window.localStorage) {
              const ls = localStorage.getItem('gemini_test_limit');
              if (ls) { t = ls; src = 'localStorage'; }
            }
          } catch (e) { console.warn('error reading localStorage', e); }

          try { if (!t) { t = (window && window.gemini_test_limit); if (t) src = 'window.var'; } } catch(e) { }

          // Diagnostic log to help track source of test limit
          console.log('GeminiDownloader: detect test limit:', { raw: t, source: src });

          if (t && Number.isFinite(Number(t)) && Number(t) > 0) {
            testNote = `<div class="gemini-sub" style="margin-top:8px">Modo prueba: limitando a los primeros <span class="gd-highlight">${Number(t)}</span> elementos.</div>`;
          }
        } catch (e) { console.warn('Error determining testNote limit', e); }

        const messageHtml = `Se detectaron aproximadamente <span class="gd-highlight">${estimated}</span> botones <span class="gd-detail-btn">Detalles</span>.${testNote}<br><br>¿Deseas iniciar ahora el análisis de URLs y comenzar las descargas?`;
      const proceed = await uiConfirm(messageHtml);
      if (!proceed) {
        console.log('Usuario canceló el análisis tras ver el estimado.');
        const btn = document.getElementById('gemini-auto-download-btn');
        if (btn) setMainButtonState('idle');
        return [];
      }
    } catch (e) {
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

  // Read persisted download state to avoid collecting URLs already completed.
  const STORAGE_KEY = 'gemini_download_state_v1';
  let persistedMap = {};
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      const res = await new Promise(r => chrome.storage.local.get([STORAGE_KEY], r));
      persistedMap = res && res[STORAGE_KEY] ? res[STORAGE_KEY] : {};
    }
  } catch (e) {
    console.warn('No se pudo leer el estado persistido para evitar duplicados:', e);
    persistedMap = {};
  }

  // Si limit es Infinity, procesaremos todos los enlaces detectados.
  // Ordenamos los enlaces de abajo hacia arriba (stable counting) usando su posición en la página.
  try {
    allLinks = allLinks.slice().sort((a, b) => {
      try {
        return b.getBoundingClientRect().top - a.getBoundingClientRect().top;
      } catch (e) { return 0; }
    });
  } catch (e) { /* ignore */ }

  // Respect optional test limit saved in chrome.storage.local or set on page (multiple fallbacks)
  let effectiveLimit = limit;
  try {
    let t = undefined;
    let src = 'none';
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        const res = await new Promise(r => chrome.storage.local.get(['gemini_test_limit'], r));
        if (res && res.gemini_test_limit) { t = res.gemini_test_limit; src = 'chrome.storage.local'; }
      }
    } catch (e) { console.warn('Error reading chrome.storage for gemini_test_limit', e); }

    try {
      if (!t) {
        const ds = document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute('data-gemini-test-limit');
        if (ds) { t = ds; src = 'data-attribute'; }
      }
    } catch (e) { console.warn('error reading data-attribute', e); }

    try {
      if (!t && window.localStorage) {
        const ls = localStorage.getItem('gemini_test_limit');
        if (ls) { t = ls; src = 'localStorage'; }
      }
    } catch (e) { console.warn('error reading localStorage', e); }

    try { if (!t) { t = (window && window.gemini_test_limit); if (t) src = 'window.var'; } } catch(e) {}

    // Diagnostic log to track which source provided the test limit
    console.log('GeminiDownloader: effective test limit raw:', { raw: t, source: src });

    if (t && Number.isFinite(Number(t)) && Number(t) > 0) {
      effectiveLimit = Math.min(limit, Number(t));
      console.log('GeminiDownloader: modo prueba activo — limitando a', effectiveLimit, 'elementos.');
    }
  } catch (e) {}

  const total = Math.min(effectiveLimit, allLinks.length || Infinity);

  let extractedCount = 0;
  for (let i = 0; i < total; i++) {
    // actualizar botón de progreso si existe (usando icon-only state)
    const btn = document.getElementById('gemini-auto-download-btn');
    if (btn) { setMainButtonState('analyzing', i + 1); }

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

          // If this original URL already exists in persisted state as completed, skip it.
          try {
            const existing = persistedMap[url] || persistedMap[url.replace(/=s\d+(-[a-z]+)?/i, '')];
            const status = existing && existing.status ? String(existing.status).toLowerCase() : '';
            if (status === 'complete' || status === 'completed' || status === 'done' || status === 'finished') {
              console.log('Omitiendo URL ya descargada (según estado persistido):', url);
              addLogLine(`Omitida (ya descargada): ${url}`);
              continue;
            }
          } catch (e) { /* ignore and proceed */ }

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
    // Actualizar contador de URLs encontradas en el botón (icon-only badge)
    const btnProg = document.getElementById('gemini-auto-download-btn');
    if (btnProg) { setMainButtonState('analyzing', i + 1); animateLinkTick(); }
  }

  // Restaurar estado idle del botón
  const btnEnd = document.getElementById('gemini-auto-download-btn');
  if (btnEnd) setMainButtonState('idle');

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
  btn.title = 'Iniciar análisis y extraer imágenes';
  btn.setAttribute('aria-label', 'Iniciar análisis y extraer imágenes');
  // initial HTML will be set by the icon-only state helper after insertion
  try { btn.innerHTML = ''; } catch (e) { /* ignore */ }
  // Use CSS classes for visual styling; keep minimal positioning inline
  btn.classList.add('Btn');
  Object.assign(btn.style, {
    position: 'fixed',
    bottom: '20px',
    right: '20px',
    zIndex: 2147483647,
    padding: '6px',
    borderRadius: '999px',
    border: 'none',
    fontSize: '12px',
    fontFamily: 'system-ui, sans-serif',
    cursor: 'pointer',
    pointerEvents: 'auto'
  });

  // Inject a critical CSS rule to help override page styles that might hide the button
  try {
    if (!document.getElementById('gemini-critical-style')) {
      const s = document.createElement('style'); s.id = 'gemini-critical-style';
      s.textContent = `#gemini-auto-download-btn, #gemini-open-status-btn { position: fixed !important; z-index: 2147483647 !important; pointer-events: auto !important; transform: none !important; opacity: 1 !important; } #gemini-auto-download-btn[disabled] { filter: grayscale(0.03) opacity(0.95); }`;
      document.head.appendChild(s);
    }
  } catch (e) { console.warn('Could not inject critical CSS', e); }

  btn.addEventListener('click', async () => {
    btn.disabled = true;
    setMainButtonState('loading');

    try {
      // Por defecto intentamos procesar todos los items y auto-scroll para cargar todo
      const urls = await collectGeminiImageUrls({ limit: Infinity, autoScroll: true, clickDelay: 1300, betweenDelay: 450 });
      if (!urls.length) {
        await uiAlert('No se encontraron imágenes en estos items.');
      } else {
        // Preguntar al usuario cómo quiere descargar: presentar opciones explícitas
        const modeMessage = `
          <div>¿Quieres descargar las imágenes una por una ahora?</div>
          <div class="gemini-sub" style="margin-top:8px;font-size:12px">1 por 1 = descarga secuencial por cada URL.<br>Automática = iniciar todas las descargas de forma automática.</div>
        `;
        const mode = await showConfirmModal(modeMessage, { title: 'Modo de descarga', primaryLabel: '1 por 1', secondaryLabel: 'Automática', primaryValue: 'oneByOne', secondaryValue: 'auto' });
        const oneByOne = (mode === 'oneByOne');

        if (oneByOne) {
          // preguntar si confirmar cada descarga (manual) o descargar sin preguntar (automático)
          const manualMsg = `
            <div>Modo "1 por 1": ¿Quieres confirmar cada descarga?</div>
            <div class="gemini-sub" style="margin-top:8px;font-size:12px">Confirmar cada = pedir confirmación antes de descargar cada imagen.<br>Descargar sin preguntar = iniciar las descargas una tras otra sin pedir confirmación.</div>
          `;
          const manualChoice = await showConfirmModal(manualMsg, { title: 'Modo 1 por 1', primaryLabel: 'Confirmar cada', secondaryLabel: 'Descargar sin preguntar', primaryValue: 'manual', secondaryValue: 'auto' });
          const manualMode = (manualChoice === 'manual');
          // Enviar cada URL por separado para descargar secuencialmente desde el background
          for (let i = 0; i < urls.length; i++) {
            const item = urls[i];
            try { window.geminiLastSent = { index: i+1, total: urls.length }; } catch(e){}

            if (manualMode) {
              const ok = await uiConfirm(`Descargar ${i+1}/${urls.length}?\n${item.candidates && item.candidates[0] ? item.candidates[0] : item.original}`);
              if (!ok) continue;
            }

            const single = [item];
            const res = await sendMessageWithRetry({ type: 'downloadImages', urls: single, options: { spacingMs: 200 } }, { maxRetries: 8, delayMs: 400 });
            if (!res.ok) {
              await uiAlert('Error iniciando descarga para: ' + (item.original || (item.candidates && item.candidates[0])) + '\nRevisa la consola o recarga la extensión.');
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
              await showToast(`Descargas iniciadas (${response.count} imágenes).`);
            } else {
              await uiAlert('Descargas solicitadas, pero el background respondió con error. Revisa la consola del service worker.');
            }
          } else {
            console.error('No se pudo comunicar con el background tras varios intentos.');
            await uiAlert('No se pudo iniciar las descargas desde la extensión (API no disponible). Recarga la extensión en chrome://extensions/ y vuelve a intentarlo. Las URLs detectadas se han guardado en `window.geminiImageUrls`.');
            console.log('URLs detectadas (window.geminiImageUrls):', window.geminiImageUrls || []);
          }
        }
      }
    } catch (e) {
      console.error(e);
      await uiAlert('Error al recolectar URLs. Mira la consola para más detalles.');
    } finally {
      btn.disabled = false;
      setMainButtonState('idle');
    }
  });

  document.body.appendChild(btn);

  // Ensure button styles and set to idle (icon-only)
  try { setMainButtonState('idle'); } catch (e) {}

  // The status page will be opened from the persistent GeminiDL panel

  // Read stored quality preference once and cache in window
  window.gemini_quality_pref = '8,4,2';
  try {
    chrome.storage.local.get(['gemini_quality_pref'], data => {
      if (data && data.gemini_quality_pref) window.gemini_quality_pref = data.gemini_quality_pref;
    });
  } catch (e) {
    console.warn('No storage available for quality pref, using default');
  }
}

// Ejecutar la inyección al cargar
try {
  injectButton();
} catch (e) {
  console.error('Error inyectando el botón:', e);
}

// Ensure the button remains present even if the page re-renders or removes it.
// Some dynamic pages replace body content; use a MutationObserver to re-add if missing.
(function ensureButtonPresence() {
  try {
    let attempts = 0;
    const maxAttempts = 60; // try for ~30s (if interval 500ms)

    const check = () => {
      const existing = document.getElementById('gemini-auto-download-btn');
      if (!existing) {
        try { injectButton(); console.log('GeminiDL: reinjected button'); } catch(e) { console.warn('reinject failed', e); }
      }
      attempts += 1;
      if (attempts >= maxAttempts) clearInterval(iv);
    };

    const iv = setInterval(check, 500);

    // Also observe for removals
    const obs = new MutationObserver(muts => {
      const hasBtn = !!document.getElementById('gemini-auto-download-btn');
      if (!hasBtn) {
        try { injectButton(); console.log('GeminiDL: re-added by observer'); } catch(e) { console.warn('observer reinject failed', e); }
      }
    });
    try { obs.observe(document.body, { childList: true, subtree: true }); } catch(e){}
  } catch (e) { console.warn('ensureButtonPresence error', e); }
})();

// debug helper removed (console used instead)

// Persistent panel removed per user request — only the analysis button remains in-page.

// Helper para registrar líneas de log: ahora guarda en chrome.storage.local
function addLogLine(text) {
  try {
    // keep an in-memory cache for quick access
    if (!window.gemini_download_logs) window.gemini_download_logs = [];
    const entry = { ts: Date.now(), text: String(text) };
    window.gemini_download_logs.push(entry);
    // cap entries to last 500
    if (window.gemini_download_logs.length > 500) window.gemini_download_logs.splice(0, window.gemini_download_logs.length - 500);

    // persist to chrome.storage.local under key 'gemini_download_logs'
    try {
      const key = 'gemini_download_logs';
      const payload = {};
      // read existing and append quickly
      chrome.storage.local.get([key], data => {
        const arr = (data && data[key]) ? data[key].slice() : [];
        arr.push(entry);
        if (arr.length > 500) arr.splice(0, arr.length - 500);
        payload[key] = arr;
        chrome.storage.local.set(payload, () => { /* silent */ });
      });
    } catch (e) {
      // If storage fails, keep in window only
      console.warn('No se pudo persistir logs en chrome.storage:', e);
    }
  } catch (e) {
    console.warn('addLogLine error:', e);
  }
}

// Escuchar mensajes del background con progreso de descarga
try {
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, sender) => {
      if (!message || !message.type) return;
      if (message.type === 'downloadProgress') {
        const started = message.started || 0;
        const total = message.total || 0;
        const success = message.success || 0;
        const failed = message.failed || 0;

        // actualizar botón con estado progress
        setMainButtonState('progress', { started, total, success, failed });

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
        setMainButtonState('progress', { started: 0, total: message.total || 0 });
      }
      if (message.type === 'downloadComplete') {
        setMainButtonState('idle');
        try { showToast(`Descargas completadas: ${message.total || 0}`); } catch(e){}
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
