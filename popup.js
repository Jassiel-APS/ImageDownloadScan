document.addEventListener('DOMContentLoaded', async () => {
  const saveBtn = document.getElementById('saveBtn');
  const statusBox = document.getElementById('statusBox');
  const rememberChk = document.getElementById('rememberChoice');
  const testChk = document.getElementById('testMode');
  const testInput = document.getElementById('testLimit');
  const autoDownloadChk = document.getElementById('autoDownload');
  const notifyChk = document.getElementById('notifyOnFinish');
  const autoRetriesChk = document.getElementById('autoRetries');
  const lastRunEl = document.getElementById('lastRun');
  const qualitySelect = document.getElementById('qualitySelect');
  const qualityDesc = document.getElementById('qualityDesc');
  const fancyQuality = document.getElementById('fancyQuality');
  const fancySelected = document.getElementById('fancySelected');
  const fancyOptions = document.getElementById('fancyQualityList');

  // load preference and UI state
  chrome.storage.local.get(['gemini_quality_pref', 'gemini_download_state_v1', 'gemini_remember_choice', 'gemini_test_limit'], data => {
    const q = data.gemini_quality_pref || '8,4,2';
    if (qualitySelect) {
      qualitySelect.value = q;
      updateQualityDesc(q);
    }

    const map = data.gemini_download_state_v1 || {};
    const values = Object.values(map || {});
    let completed = 0, pending = 0, inprogress = 0, failed = 0;
    values.forEach(v => {
      // v can be a string status or an object with .status
      const s = (v && typeof v === 'object') ? (v.status || '') : (typeof v === 'string' ? v : '');
      const st = (s || '').toString().toLowerCase();
      if (st === 'completed' || st === 'done' || st === 'finished') completed++;
      else if (st === 'failed' || st === 'error') failed++;
      else if (st === 'in_progress' || st === 'inprogress' || st === 'running') inprogress++;
      else pending++;
    });
    const total = values.length;
    statusBox.textContent = `Elementos en estado: ${total}`;
    const cEl = document.getElementById('completedCount');
    const pEl = document.getElementById('pendingCount');
    const ipEl = document.getElementById('progressCount');
    const fEl = document.getElementById('failedCount');
    if(cEl) cEl.textContent = completed;
    if(pEl) pEl.textContent = pending;
    if(ipEl) ipEl.textContent = inprogress;
    if(fEl) fEl.textContent = failed;

    rememberChk.checked = !!data.gemini_remember_choice;
    if (data.gemini_test_limit) {
      testChk.checked = true;
      testInput.value = data.gemini_test_limit;
      testInput.disabled = false;
    } else {
      testChk.checked = false;
      testInput.disabled = true;
    }
    // other prefs
    if(autoDownloadChk) autoDownloadChk.checked = !!data.gemini_auto_download;
    if(notifyChk) notifyChk.checked = !!data.gemini_notify_on_finish;
    if(autoRetriesChk) autoRetriesChk.checked = !!data.gemini_auto_retries;
    if(lastRunEl) lastRunEl.textContent = data.gemini_last_run || '—';
  });

  function updateQualityDesc(val){
    if(!qualityDesc) return;
    const map = {
      '8,4,2': 'El máximo nivel de calidad disponible',
      '4,2': 'Calidad media, más rápido',
      '2': 'Descargas rápidas, menor peso'
    };
    qualityDesc.textContent = map[val] || '';
  }

  // initialize fancy select UI
  function initFancySelect(){
    if(!fancyQuality || !fancyOptions || !qualitySelect) return;
    // set initial display
    const cur = qualitySelect.value || '8,4,2';
    const selectedLi = fancyOptions.querySelector('li[data-value="'+cur+'"]');
    if(selectedLi){
      fancySelected.childNodes[0].nodeValue = selectedLi.textContent + ' ';
      // mark aria-selected
      fancyOptions.querySelectorAll('li').forEach(li=>li.setAttribute('aria-selected','false'));
      selectedLi.setAttribute('aria-selected','true');
    }

    // toggle open/close
    fancyQuality.addEventListener('click', (e)=>{
      const open = fancyQuality.classList.toggle('open');
      fancyQuality.setAttribute('aria-expanded', open ? 'true' : 'false');
      fancyOptions.setAttribute('aria-hidden', open ? 'false' : 'true');
    });

    // option click
    fancyOptions.querySelectorAll('li').forEach(li=>{
      li.addEventListener('click', (e)=>{
        const v = li.getAttribute('data-value');
        // update native select and description
        qualitySelect.value = v;
        updateQualityDesc(v);
        // update displayed text
        fancySelected.childNodes[0].nodeValue = li.textContent + ' ';
        fancyOptions.querySelectorAll('li').forEach(x=>x.setAttribute('aria-selected','false'));
        li.setAttribute('aria-selected','true');
        // close
        fancyQuality.classList.remove('open');
        fancyQuality.setAttribute('aria-expanded','false');
        fancyOptions.setAttribute('aria-hidden','true');
        savePreferences(false);
      });
    });

    // close when clicking outside
    document.addEventListener('click', (ev)=>{
      if (!fancyQuality.contains(ev.target)){
        if (fancyQuality.classList.contains('open')){
          fancyQuality.classList.remove('open');
          fancyQuality.setAttribute('aria-expanded','false');
          fancyOptions.setAttribute('aria-hidden','true');
        }
      }
    });
  }

  // accessibility: manage the inline "Límite" container visibility for screen readers
  const testInline = document.querySelector('.test-inline');
  if (testInline) testInline.setAttribute('aria-hidden', testChk.checked ? 'false' : 'true');

  function savePreferences(showStatus=true){
    const selEl = document.getElementById('qualitySelect');
    const val = selEl ? selEl.value : '8,4,2';
    const rememberVal = !!rememberChk.checked;
    // Ensure test limit has a sensible default when test mode is enabled
    let testVal = '';
    if (testChk.checked) {
      const raw = (testInput && typeof testInput.value === 'string') ? testInput.value.trim() : '';
      // fallback to placeholder or 10 if empty
      testVal = raw || (testInput && testInput.placeholder) || '10';
      // clamp to minimum of 1
      try {
        const num = parseInt(String(testVal), 10);
        if (isNaN(num) || num < 1) testVal = '1'; else testVal = String(num);
      } catch (e) { testVal = '1'; }
    } else {
      testVal = '';
    }
    const toSave = { gemini_quality_pref: val, gemini_remember_choice: rememberVal };
    if(autoDownloadChk) toSave.gemini_auto_download = !!autoDownloadChk.checked;
    if(notifyChk) toSave.gemini_notify_on_finish = !!notifyChk.checked;
    if(autoRetriesChk) toSave.gemini_auto_retries = !!autoRetriesChk.checked;
    if(testVal) toSave.gemini_test_limit = testVal; else toSave.gemini_test_limit = '';
    chrome.storage.local.set(toSave, () => {
      if(showStatus) statusBox.textContent = 'Preferencias guardadas';
    });
    // propagate to page so content scripts detect the limit immediately (only the specific key)
    try { propagateTestLimitToPage(testVal); } catch (e) { /* ignore */ }
  }

  // Ensure page-level fallbacks: write gemini_test_limit to the active tab's localStorage
  // and set a data-attribute so content scripts or page scripts can detect it immediately.
  async function propagateTestLimitToPage(limitVal) {
    try {
      const tabs = await new Promise(r => chrome.tabs.query({ active: true, currentWindow: true }, r));
      if (!tabs || !tabs.length) return;
      const tabId = tabs[0].id;
      const code = limitVal && String(limitVal).length
        ? `try{ localStorage.setItem('gemini_test_limit', ${JSON.stringify(String(limitVal))}); document.documentElement.setAttribute('data-gemini-test-limit', ${JSON.stringify(String(limitVal))}); }catch(e){}`
        : `try{ localStorage.removeItem('gemini_test_limit'); document.documentElement.removeAttribute('data-gemini-test-limit'); }catch(e){}`;
      if (chrome.scripting && chrome.scripting.executeScript) {
        // Run a function in the page context that directly sets/removes the key without using eval.
        const fn = (val) => {
          try {
            if (val && String(val).length) {
              localStorage.setItem('gemini_test_limit', String(val));
              document.documentElement.setAttribute('data-gemini-test-limit', String(val));
            } else {
              localStorage.removeItem('gemini_test_limit');
              document.documentElement.removeAttribute('data-gemini-test-limit');
            }
          } catch (e) { /* ignore */ }
        };
        await chrome.scripting.executeScript({ target: { tabId }, func: fn, args: [limitVal ? String(limitVal) : ''] });
      } else {
        // Older fallback: try to run a small script string. Note: this may be blocked by page CSP.
        const fallbackCode = limitVal && String(limitVal).length
          ? `try{ localStorage.setItem('gemini_test_limit', ${JSON.stringify(String(limitVal))}); document.documentElement.setAttribute('data-gemini-test-limit', ${JSON.stringify(String(limitVal))}); }catch(e){}`
          : `try{ localStorage.removeItem('gemini_test_limit'); document.documentElement.removeAttribute('data-gemini-test-limit'); }catch(e){}`;
        try {
          await new Promise((resolve) => chrome.tabs.executeScript(tabId, { code: fallbackCode }, resolve));
        } catch (e) {
          console.warn('Could not inject test limit via fallback executeScript (CSP may block eval/inline scripts)', e);
        }
      }
    } catch (e) {
      console.warn('Could not propagate test limit to page:', e);
    }
  }

  saveBtn.addEventListener('click', () => {
    savePreferences(true);
  });

  // wire quality select change
  if (qualitySelect){
    qualitySelect.addEventListener('change', ()=>{
      updateQualityDesc(qualitySelect.value);
      savePreferences(false);
    });
  }

  // initialize fancy select after DOM ready
  initFancySelect();

  // 'Debug avanzado' button removed from popup — advanced debug available on the status page

  const openStatusLink = document.getElementById('openStatusLink');
  if(openStatusLink) openStatusLink.addEventListener('click', (e)=>{ e.preventDefault(); const url = chrome.runtime.getURL('status.html'); window.open(url); });

  const retryBtn = document.getElementById('retryFailedBtn');
  if(retryBtn) retryBtn.addEventListener('click', ()=>{
    chrome.runtime.sendMessage({ action: 'retry_failed' });
  });

  const clearBtn = document.getElementById('clearCompletedBtn');
  if(clearBtn) clearBtn.addEventListener('click', ()=>{
    chrome.storage.local.get(['gemini_download_state_v1'], data => {
      const map = data.gemini_download_state_v1 || {};
      const keys = Object.keys(map || {});
      for(const k of keys){
        const v = map[k];
        const s = (v && typeof v === 'object') ? (v.status || '') : (typeof v === 'string' ? v : '');
        const st = (s || '').toString().toLowerCase();
        if(st === 'completed' || st === 'done' || st === 'finished') delete map[k];
      }
      chrome.storage.local.set({ gemini_download_state_v1: map }, ()=>{
        // update UI counts quickly
        const cEl = document.getElementById('completedCount'); if(cEl) cEl.textContent = '0';
      });
    });
  });

  // remember / test handlers
  rememberChk.addEventListener('change', () => savePreferences(false));
  testChk.addEventListener('change', () => {
    testInput.disabled = !testChk.checked;
    if(!testChk.checked) testInput.value = '';
    // update aria-hidden for the inline limit container
    if (testInline) testInline.setAttribute('aria-hidden', testChk.checked ? 'false' : 'true');
    savePreferences(false);
  });
  testInput.addEventListener('input', () => savePreferences(false));
  // allow quick save with Enter inside the test limit input
  testInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      savePreferences(true);
    }
  });
  if(autoDownloadChk) autoDownloadChk.addEventListener('change', ()=> savePreferences(false));
  if(notifyChk) notifyChk.addEventListener('change', ()=> savePreferences(false));
  if(autoRetriesChk) autoRetriesChk.addEventListener('change', ()=> savePreferences(false));

});