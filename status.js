// status.js - muestra estado de gemini_download_state_v1 y permite reintentos
const STORAGE_KEY = 'gemini_download_state_v1';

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
    const tdUrl = document.createElement('td'); tdUrl.textContent = url; tdUrl.style.maxWidth = '420px'; tdUrl.style.wordBreak='break-all';
    const tdStatus = document.createElement('td'); tdStatus.textContent = e.status; tdStatus.className = `status-${e.status}`;
    const tdTs = document.createElement('td'); tdTs.textContent = e.ts ? fmtDate(e.ts) : '-';
    const tdActions = document.createElement('td');

    const btnRetry = document.createElement('button'); btnRetry.textContent = 'Reintentar'; btnRetry.className='btn';
    btnRetry.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'retryDownload', url }, resp => {
        if (resp && resp.ok) alert('Reintento solicitado para: ' + url);
        else alert('No se pudo solicitar reintento: ' + (resp && resp.error));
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

    tdActions.appendChild(btnRetry);
    tdActions.appendChild(btnExclude);

    tr.appendChild(tdIdx);
    tr.appendChild(tdUrl);
    tr.appendChild(tdStatus);
    tr.appendChild(tdTs);
    tr.appendChild(tdActions);

    stateBody.appendChild(tr);
  }
}

function loadAndRender() {
  chrome.storage.local.get([STORAGE_KEY], data => {
    const map = data[STORAGE_KEY] || {};
    renderTable(map);
  });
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

// Also listen for storage changes to update live
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) {
    loadAndRender();
  }
});
