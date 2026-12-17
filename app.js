(() => {
  const STORAGE_KEY = 'flipflap_photo_names_v1';

  // Domyslne podpisy zdjec (mozna tu wpisac wlasne przed wyslaniem prezentu
  // lub edytowac bezposrednio w aplikacji w zakladce Photos -> Edit)
  const DEFAULT_NAMES = ['', '', '', '', '', '', '', '', '', ''];

  const state = {
    connected: false,
    photo: 1,
    interval: 60,
    moving: false,
    demo: false,
    remaining: 0,
    editMode: false,
    names: loadNames()
  };

  // Elementy UI
  const els = {
    titleTrigger: document.getElementById('titleTrigger'),
    connectBtn: document.getElementById('connectBtn'),
    connectText: document.getElementById('connectText'),
    flapDisplay: document.getElementById('flapDisplay'),
    flapTopNum: document.getElementById('flapTopNum'),
    flapBottomNum: document.getElementById('flapBottomNum'),
    photoCaption: document.getElementById('photoCaption'),
    photoCounter: document.getElementById('photoCounter'),
    timerStatus: document.getElementById('timerStatus'),
    flipBtn: document.getElementById('flipBtn'),
    flipBtnLabel: document.getElementById('flipBtnLabel'),
    photosBtn: document.getElementById('photosBtn'),
    demoBtn: document.getElementById('demoBtn'),
    demoBtnLabel: document.getElementById('demoBtnLabel'),
    intervalPills: document.querySelectorAll('.int-pill'),
    backdrop: document.getElementById('backdrop'),
    photosSheet: document.getElementById('photosSheet'),
    progSheet: document.getElementById('progSheet'),
    photoGrid: document.getElementById('photoGrid'),
    editNamesBtn: document.getElementById('editNamesBtn'),
    jogBtns: document.querySelectorAll('.jog-btn'),
    saveProgBtn: document.getElementById('saveProgBtn'),
    toast: document.getElementById('toast')
  };

  let toastTimer = null;
  let lastRenderedPhoto = 1;

  function loadNames() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(saved) && saved.length === 10) return saved;
    } catch (_) {}
    return [...DEFAULT_NAMES];
  }

  function saveNames() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.names));
    } catch (_) {}
  }

  function pad(num) {
    return String(num).padStart(2, '0');
  }

  function formatTime(sec) {
    if (sec >= 3600) {
      const h = Math.floor(sec / 3600);
      const m = Math.floor((sec % 3600) / 60);
      return `${h}h ${m}m`;
    }
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function vibrate(ms = 14) {
    if (navigator.vibrate) navigator.vibrate(ms);
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2100);
  }

  function requireConnection() {
    if (!state.connected) {
      showToast('Tap Connect first');
      return false;
    }
    return true;
  }

  // Animacja klapki przy zmianie numeru
  function animateFlap(newPhoto) {
    const formatted = pad(newPhoto);
    if (newPhoto === lastRenderedPhoto) {
      els.flapTopNum.textContent = formatted;
      els.flapBottomNum.textContent = formatted;
      return;
    }

    lastRenderedPhoto = newPhoto;
    els.flapDisplay.classList.remove('animate');
    void els.flapDisplay.offsetWidth; // reset animacji CSS
    els.flapDisplay.classList.add('animate');

    setTimeout(() => {
      els.flapTopNum.textContent = formatted;
      els.flapBottomNum.textContent = formatted;
    }, 180);
  }

  function renderPhotoGrid() {
    els.photoGrid.innerHTML = '';
    for (let i = 1; i <= 10; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'photo-tile';
      if (i === state.photo) btn.classList.add('active');
      if (state.editMode) btn.classList.add('editing');

      const label = state.names[i - 1] || '';
      btn.innerHTML = `<span class="num">${pad(i)}</span>${label ? `<span class="tag">${escapeHtml(label)}</span>` : ''}`;

      btn.addEventListener('click', () => handleTileClick(i));
      els.photoGrid.appendChild(btn);
    }
  }

  function escapeHtml(text) {
    return text.replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function renderUI() {
    // Przycisk Connect
    els.connectBtn.classList.toggle('connected', state.connected);
    els.connectText.textContent = state.connected ? 'Connected' : 'Connect';

    // Wizualizacja klapki
    animateFlap(state.photo);
    els.photoCounter.textContent = `${pad(state.photo)} / 10`;
    els.photoCaption.textContent = state.names[state.photo - 1] || '';

    // Status timera
    if (!state.connected) {
      els.timerStatus.textContent = 'Offline';
    } else if (state.moving) {
      els.timerStatus.textContent = 'Flipping...';
    } else if (state.demo) {
      els.timerStatus.textContent = 'Demo active';
    } else if (state.interval === 0) {
      els.timerStatus.textContent = 'Paused';
    } else {
      els.timerStatus.textContent = `Next ${formatTime(state.remaining)}`;
    }

    // Przycisk FLIP
    els.flipBtn.classList.toggle('busy', state.moving);
    els.flipBtnLabel.textContent = state.moving ? 'FLIPPING...' : 'FLIP';

    // Przycisk Demo
    els.demoBtn.classList.toggle('active', state.demo);
    els.demoBtnLabel.textContent = state.demo ? 'Stop' : 'Demo';

    // Przyciski interwalu
    els.intervalPills.forEach((pill) => {
      pill.classList.toggle('active', Number(pill.dataset.sec) === state.interval);
    });

    // Siatka zdjec (jesli otwarta)
    if (els.photosSheet.classList.contains('open')) {
      renderPhotoGrid();
    }
  }

  // Obsluga wysuwanych paneli
  function openSheet(sheetEl) {
    closeSheets();
    els.backdrop.classList.add('open');
    sheetEl.classList.add('open');
    sheetEl.setAttribute('aria-hidden', 'false');
    if (sheetEl === els.photosSheet) renderPhotoGrid();
  }

  function closeSheets() {
    els.backdrop.classList.remove('open');
    [els.photosSheet, els.progSheet].forEach((s) => {
      s.classList.remove('open');
      s.setAttribute('aria-hidden', 'true');
    });
    state.editMode = false;
    els.editNamesBtn.classList.remove('active');
    els.editNamesBtn.textContent = 'Edit';
  }

  function handleTileClick(photoNum) {
    vibrate(10);
    if (state.editMode) {
      const current = state.names[photoNum - 1] || '';
      const next = prompt(`Name for #${pad(photoNum)} (max 16 chars):`, current);
      if (next !== null) {
        state.names[photoNum - 1] = next.trim().slice(0, 16);
        saveNames();
        renderUI();
        renderPhotoGrid();
      }
      return;
    }

    if (!requireConnection()) return;
    if (state.moving) return;

    window.frameBLE.send(`GOTO:${photoNum}`);
    closeSheets();
  }

  // ===================== ZDARZENIA =====================
  els.connectBtn.addEventListener('click', async () => {
    vibrate();
    if (state.connected) {
      window.frameBLE.disconnect();
      return;
    }
    try {
      els.connectText.textContent = 'Pairing...';
      await window.frameBLE.connect();
      showToast('Connected');
    } catch (err) {
      els.connectText.textContent = 'Connect';
      if (err && err.name !== 'NotFoundError') {
        showToast(err.message || 'Connection failed');
      }
    }
  });

  els.flipBtn.addEventListener('click', () => {
    vibrate(18);
    if (!requireConnection() || state.moving) return;
    window.frameBLE.send('FLIP');
  });

  els.photosBtn.addEventListener('click', () => {
    vibrate(10);
    openSheet(els.photosSheet);
  });

  els.demoBtn.addEventListener('click', () => {
    vibrate(12);
    if (!requireConnection()) return;
    window.frameBLE.send(state.demo ? 'DEMO:0' : 'DEMO:1');
  });

  els.intervalPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      vibrate(10);
      if (!requireConnection()) return;
      const sec = Number(pill.dataset.sec);
      state.interval = sec;
      state.remaining = sec;
      renderUI();
      window.frameBLE.send(`INT:${sec}`);
    });
  });

  els.editNamesBtn.addEventListener('click', () => {
    vibrate(8);
    state.editMode = !state.editMode;
    els.editNamesBtn.classList.toggle('active', state.editMode);
    els.editNamesBtn.textContent = state.editMode ? 'Done' : 'Edit';
    renderPhotoGrid();
  });

  // Panel PROG: przytrzymanie tytulu 2.5s lub 5 szybkich klikniec
  let holdTimer = null;
  let tapCount = 0;
  let tapReset = null;

  const startHold = () => {
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      vibrate(25);
      openSheet(els.progSheet);
    }, 2500);
  };
  const cancelHold = () => clearTimeout(holdTimer);

  els.titleTrigger.addEventListener('pointerdown', startHold);
  els.titleTrigger.addEventListener('pointerup', cancelHold);
  els.titleTrigger.addEventListener('pointerleave', cancelHold);
  els.titleTrigger.addEventListener('click', () => {
    tapCount++;
    clearTimeout(tapReset);
    if (tapCount >= 5) {
      tapCount = 0;
      vibrate(25);
      openSheet(els.progSheet);
      return;
    }
    tapReset = setTimeout(() => { tapCount = 0; }, 1200);
  });

  els.jogBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      vibrate(10);
      if (!requireConnection() || state.moving) return;
      window.frameBLE.send(`JOG:${btn.dataset.deg}`);
    });
  });

  els.saveProgBtn.addEventListener('click', () => {
    vibrate(20);
    if (!requireConnection()) return;
    window.frameBLE.send('SAVE');
    showToast('Position saved');
    closeSheets();
  });

  els.backdrop.addEventListener('click', closeSheets);
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', closeSheets);
  });

  // ===================== CALLBACKI BLE =====================
  window.frameBLE.onConnectionChange = (isConnected) => {
    state.connected = isConnected;
    if (!isConnected) {
      state.moving = false;
      state.demo = false;
    }
    renderUI();
  };

  window.frameBLE.onState = (next) => {
    state.photo = next.photo;
    state.interval = next.interval;
    state.moving = next.moving;
    state.demo = next.demo;
    state.remaining = next.remaining;
    renderUI();
  };

  // Plynne odliczanie sekund miedzy synchronizacjami z ESP32
  setInterval(() => {
    if (state.connected && !state.moving && !state.demo && state.interval > 0 && state.remaining > 0) {
      state.remaining--;
      els.timerStatus.textContent = `Next ${formatTime(state.remaining)}`;
    }
  }, 1000);

  renderUI();
})();