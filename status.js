// status.js - muestra estado de gemini_download_state_v1 y permite reintentos
const STORAGE_KEY = 'gemini_download_state_v1';
const LOG_KEY = 'gemini_download_logs';

const stateBody = document.getElementById('stateBody');
const btnRefresh = document.getElementById('btnRefresh');
const btnClearCompleted = document.getElementById('btnClearCompleted');

function fmtDate(ts) {
  const d = new Date(ts);
  return d.toLocaleString();
}

function renderTable(items) {
  stateBody.innerHTML = '';
  const keys = Object.keys(items || {});
  keys.sort((a,b)=> (items[b].ts||0)-(items[a].ts||0));
  let i = 0;
  for (const url of keys) {
    i++;
    const e = items[url];
    const tr = document.createElement('tr');
    const tdIdx = document.createElement('td'); tdIdx.textContent = i;
    // preview column
    const tdPreview = document.createElement('td'); tdPreview.className = 'preview-col';
    const previewUrl = (e && e.candidates && e.candidates[0]) ? e.candidates[0] : url;
    const img = document.createElement('img'); img.src = previewUrl; img.alt = 'preview';
    img.onerror = () => { try { img.style.display = 'none'; } catch(e){} };
    tdPreview.appendChild(img);
    // click to open modal preview
    img.style.cursor = 'pointer';
    img.addEventListener('click', () => { showImageModal(previewUrl); });

    // URL cell with clickable link
    const tdUrl = document.createElement('td');
    const a = document.createElement('a'); a.href = previewUrl; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = previewUrl;
    a.style.maxWidth = '420px'; a.style.display = 'inline-block'; a.style.wordBreak = 'break-all';
    tdUrl.appendChild(a);

    const tdStatus = document.createElement('td'); tdStatus.textContent = e.status; tdStatus.className = `status-${e.status}`;
    const tdTs = document.createElement('td'); tdTs.textContent = e.ts ? fmtDate(e.ts) : '-';
    const tdActions = document.createElement('td');

    const btnRetry = document.createElement('button'); btnRetry.textContent = 'Reintentar'; btnRetry.className='btn';
    btnRetry.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'retryDownload', url }, resp => {
        if (resp && resp.ok) showStatusToast('Reintento solicitado para: ' + url);
        else showStatusToast('No se pudo solicitar reintento: ' + (resp && resp.error));
      });
    });

    const btnExclude = document.createElement('button'); btnExclude.textContent = 'Excluir'; btnExclude.className='btn';
    btnExclude.style.marginLeft='8px';
    btnExclude.addEventListener('click', () => {
      chrome.storage.local.get([STORAGE_KEY], data => {
        const map = data[STORAGE_KEY] || {};
        delete map[url];
        const payload = {}; payload[STORAGE_KEY] = map;
        chrome.storage.local.set(payload, () => { loadAndRender(); });
      });
    });

    btnRetry.className='btn btn-primary';
    tdActions.appendChild(btnRetry);
    tdActions.appendChild(btnExclude);

    tr.appendChild(tdIdx);
    tr.appendChild(tdPreview);
    tr.appendChild(tdUrl);
    tr.appendChild(tdStatus);
    tr.appendChild(tdTs);
    tr.appendChild(tdActions);

    stateBody.appendChild(tr);
  }
}

// Modal image preview for status page
function showImageModal(url) {
  try {
    // create backdrop
    let back = document.getElementById('status-image-backdrop');
    if (back) back.remove();
    back = document.createElement('div'); back.id = 'status-image-backdrop';
    Object.assign(back.style, { position: 'fixed', inset: '0', background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2147483647 });
    const box = document.createElement('div');
    Object.assign(box.style, { maxWidth: '90vw', maxHeight: '90vh', padding: '8px' });
    const im = document.createElement('img'); im.src = url; im.alt = 'preview large';
    Object.assign(im.style, { maxWidth: '100%', maxHeight: '100%', borderRadius: '8px', boxShadow: '0 20px 50px rgba(0,0,0,0.6)' });
    box.appendChild(im);
    back.appendChild(box);
    back.addEventListener('click', () => { try { back.remove(); } catch(e){} });
    document.body.appendChild(back);
    // close on ESC
    function onKey(e) { if (e.key === 'Escape') { try { back.remove(); document.removeEventListener('keydown', onKey); } catch(e){} } }
    document.addEventListener('keydown', onKey);
  } catch (e) { console.warn('showImageModal error', e); }
}

function loadAndRender() {
  chrome.storage.local.get([STORAGE_KEY], data => {
    const map = data[STORAGE_KEY] || {};
    renderTable(map);
  });
}

function loadAndRenderLogs() {
  try {
    const area = document.getElementById('logArea');
    if (!area) return;
    area.textContent = '';
    chrome.storage.local.get([LOG_KEY], data => {
      const arr = data[LOG_KEY] || [];
      // show last 200 entries (most recent last)
      const slice = arr.slice(-200);
      for (const e of slice.reverse()) {
        const div = document.createElement('div');
        const d = e.ts ? new Date(e.ts).toLocaleString() : '-';
        div.textContent = `${d} — ${e.text}`;
        div.style.padding = '6px 4px';
        div.style.borderBottom = '1px solid #f3f4f6';
        area.appendChild(div);
      }
    });
  } catch (e) { console.warn('loadAndRenderLogs error', e); }
}

// Simple toast for this status page
function showStatusToast(msg, timeout = 3000) {
  try {
    let t = document.getElementById('status-toast');
    if (!t) {
      t = document.createElement('div'); t.id = 'status-toast';
      Object.assign(t.style, { position: 'fixed', right: '20px', bottom: '20px', background: '#111827', color: '#fff', padding: '10px 14px', borderRadius: '8px', zIndex: 9999 });
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    setTimeout(() => { try { t.style.opacity = '0'; } catch(e){} }, timeout);
  } catch (e) { console.warn('showStatusToast error', e); }
}

btnRefresh.addEventListener('click', loadAndRender);
btnClearCompleted.addEventListener('click', () => {
  chrome.storage.local.get([STORAGE_KEY], data => {
    const map = data[STORAGE_KEY] || {};
    for (const k of Object.keys(map)) {
      if (map[k].status === 'complete') delete map[k];
    }
    const payload = {}; payload[STORAGE_KEY] = map;
    chrome.storage.local.set(payload, () => { loadAndRender(); });
  });
});

// Load on start
loadAndRender();
loadAndRenderLogs();

// Also listen for storage changes to update live
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) {
    loadAndRender();
  }
  if (area === 'local' && changes[LOG_KEY]) {
    loadAndRenderLogs();
  }
});
