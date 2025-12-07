// background.js (service worker MV3)
// Maneja descargas con fallback de resoluciones, persistencia y reportes al content script.

const downloadsMap = {}; // downloadId -> { original, candidates, candidateIndex }
let currentSession = null; // { tabId, total, started, success, failed }

const STORAGE_KEY = 'gemini_download_state_v1';

function persistDownloadState(url, status, candidates) {
  try {
    chrome.storage.local.get([STORAGE_KEY], data => {
      const map = data[STORAGE_KEY] || {};
      map[url] = { status, ts: Date.now(), candidates: candidates || map[url]?.candidates || null };
      const payload = {};
      payload[STORAGE_KEY] = map;
      chrome.storage.local.set(payload, () => {});
    });
  } catch (e) {
    console.warn('persistDownloadState error:', e);
  }
}

function sendProgressToTab(tabId, payload) {
  if (!tabId) return;
  try {
    chrome.tabs.sendMessage(tabId, payload);
  } catch (e) {
    console.warn('sendProgressToTab failed:', e);
  }
}

async function startDownloadForItem(item, tabId) {
  // item can be string URL or { original, candidates }
  const original = typeof item === 'string' ? item : (item.original || item.candidates && item.candidates[0]);
  const candidates = typeof item === 'string' ? [item] : (item.candidates || [item.original]);

  // Persist pending with candidates
  persistDownloadState(original, 'pending', candidates);

  for (let ci = 0; ci < candidates.length; ci++) {
    const candidateUrl = candidates[ci];
    // build filename
    const filename = `gemini/gemini_img_${Date.now()}_${Math.floor(Math.random()*100000)}.jpg`;

    try {
      chrome.downloads.download({ url: candidateUrl, filename }, downloadId => {
        if (chrome.runtime.lastError || !downloadId) {
          console.warn('download start failed for', candidateUrl, chrome.runtime.lastError && chrome.runtime.lastError.message);
          // try next candidate automatically by continuing loop
          // but we should report that attempt started failed
          sendProgressToTab(tabId, { type: 'downloadProgress', started: currentSession?.started || 0, success: currentSession?.success || 0, failed: (currentSession?.failed || 0) + 1, total: currentSession?.total || 0, url: candidateUrl, state: 'start_error' });
        } else {
          // register mapping
          downloadsMap[downloadId] = { original, candidates, candidateIndex: ci };
          // increment started
          if (currentSession) currentSession.started += 1;
          sendProgressToTab(tabId, { type: 'downloadProgress', started: currentSession.started, success: currentSession.success, failed: currentSession.failed, total: currentSession.total, url: candidateUrl, downloadId, state: 'started' });
        }
      });
    } catch (e) {
      console.warn('exception starting download', e);
    }

    // wait a bit before starting next candidate to avoid hammering
    await new Promise(r => setTimeout(r, 150));

    // Note: we don't block waiting for completion here. onChanged will handle success/interrupted.
    // If this candidate fails to start (no downloadId), loop continues to try next candidate.
    // If a downloadId was created, and later it fails (interrupted), onChanged will try next candidate.
    break; // start only the first candidate now; further fallbacks handled on failure
  }
}

// Listener para cambios de estado en downloads (complete / interrupted)
chrome.downloads.onChanged.addListener(delta => {
  try {
    if (!delta || !delta.id) return;
    const info = downloadsMap[delta.id];
    if (!info) return;

    if (delta.state && delta.state.current) {
      const state = delta.state.current; // 'complete' | 'interrupted'
      const original = info.original;
      const candidates = info.candidates || [info.original];
      const ci = info.candidateIndex || 0;

      if (state === 'complete') {
        // success
        if (currentSession) currentSession.success += 1;
        persistDownloadState(original, 'complete', candidates);
        sendProgressToTab(currentSession?.tabId, { type: 'downloadProgress', started: currentSession.started, success: currentSession.success, failed: currentSession.failed, total: currentSession.total, url: original, downloadId: delta.id, state: 'complete' });
      } else if (state === 'interrupted') {
        // try next candidate if any
        const nextCi = ci + 1;
        if (nextCi < candidates.length) {
          // start next candidate
          (async () => {
            try {
              // attempt next candidate
              const candidateUrl = candidates[nextCi];
              const filename = `gemini/gemini_img_${Date.now()}_${Math.floor(Math.random()*100000)}.jpg`;
              chrome.downloads.download({ url: candidateUrl, filename }, newId => {
                if (chrome.runtime.lastError || !newId) {
                  console.warn('Failed to start fallback candidate', candidateUrl, chrome.runtime.lastError && chrome.runtime.lastError.message);
                  // mark failed attempt
                  if (currentSession) currentSession.failed += 1;
                  persistDownloadState(original, 'interrupted', candidates);
                  sendProgressToTab(currentSession?.tabId, { type: 'downloadProgress', started: currentSession.started, success: currentSession.success, failed: currentSession.failed, total: currentSession.total, url: candidateUrl, state: 'error' });
                } else {
                  // map new id to same original but next candidateIndex
                  downloadsMap[newId] = { original, candidates, candidateIndex: nextCi };
                  sendProgressToTab(currentSession?.tabId, { type: 'downloadProgress', started: currentSession.started, success: currentSession.success, failed: currentSession.failed, total: currentSession.total, url: candidateUrl, downloadId: newId, state: 'started' });
                }
              });
            } catch (e) {
              console.warn('Exception starting fallback candidate', e);
            }
          })();
        } else {
          // no more candidates -> mark interrupted
          if (currentSession) currentSession.failed += 1;
          persistDownloadState(original, 'interrupted', candidates);
          sendProgressToTab(currentSession?.tabId, { type: 'downloadProgress', started: currentSession.started, success: currentSession.success, failed: currentSession.failed, total: currentSession.total, url: original, downloadId: delta.id, state: 'interrupted' });
        }
      }
    }
  } catch (e) {
    console.error('downloads.onChanged error:', e);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'downloadImages' && Array.isArray(message.urls)) {
    const items = message.urls;
    const spacingMs = (message.options && message.options.spacingMs) || 300;
    const tabId = sender && sender.tab ? sender.tab.id : null;

    currentSession = { tabId, total: items.length, started: 0, success: 0, failed: 0 };

    // persist initial states and candidates
    try {
      chrome.storage.local.get([STORAGE_KEY], data => {
        const map = data[STORAGE_KEY] || {};
        for (const it of items) {
          const original = typeof it === 'string' ? it : (it.original || (it.candidates && it.candidates[0]));
          const candidates = typeof it === 'string' ? [it] : (it.candidates || [original]);
          map[original] = { status: 'pending', ts: Date.now(), candidates };
        }
        const payload = {};
        payload[STORAGE_KEY] = map;
        chrome.storage.local.set(payload, () => {});
      });
    } catch (e) { console.warn('persist initial states failed', e); }

    // reply quickly
    try { sendResponse({ ok: true, count: items.length }); } catch (e) { }

    // start downloads sequentially (start only first candidate; fallback on failures handled by onChanged)
    (async () => {
      for (let i = 0; i < items.length; i++) {
        try {
          await startDownloadForItem(items[i], tabId);
        } catch (e) {
          console.warn('startDownloadForItem error', e);
        }
        await new Promise(r => setTimeout(r, spacingMs));
      }
      // notify started all
      sendProgressToTab(tabId, { type: 'downloadsStarted', total: items.length });
    })();

    return true;
  }

  if (message.type === 'retryDownload' && message.url) {
    // retry a given original url; read candidates from storage and requeue
    chrome.storage.local.get([STORAGE_KEY], data => {
      const map = data[STORAGE_KEY] || {};
      const entry = map[message.url];
      if (entry && entry.candidates) {
        // queue a new download for these candidates
        (async () => {
          await startDownloadForItem({ original: message.url, candidates: entry.candidates }, null);
        })();
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false, error: 'No candidates found in storage' });
      }
    });

    return true;
  }

  // default
  return true;
});
