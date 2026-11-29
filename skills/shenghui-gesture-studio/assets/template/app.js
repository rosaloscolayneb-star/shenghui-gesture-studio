(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const modes = {
    music: { hint: '点击粒子试散开 · 点击明信片看细节', live: '张掌散开 · 捏合查看明信片', surface: '按回车聚合或散开粒子' },
    instrument: { hint: '按住画面，左右调音量、上下调频率', live: '左手指距调音量 · 右手指距调频率', surface: '按住回车演奏，A S D F 打鼓' },
    video: { hint: '移动鼠标擦雾 · 按住蓄雪，松开发射', live: '食指擦雾 · 握拳蓄雪 · 张掌发射', surface: '按住回车蓄雪，松开发射' },
  };
  const fingerHints = { hint: '点琴键或按数字键 1–5 试弹', live: '伸出手指发声 · 多指可以合奏', surface: '按回车试音，数字键 1 到 5 弹奏' };
  const fingerIntervals = [0, 2, 4, 7, 9];
  const fingerFlashDuration = 230;
  const app = byId('app');
  const hero = byId('top');
  const heroPlay = byId('hero-play');
  const heroPlayTitle = byId('hero-play-title') || heroPlay?.querySelector('span');
  const heroTransport = byId('hero-transport');
  const heroAudioStatus = byId('hero-audio-status');
  const stageFrame = byId('stage-frame');
  const stage = byId('stage');
  const canvas = byId('stage-canvas');
  const surface = byId('stage-input');
  const camera = byId('camera-preview');
  const cameraButton = byId('camera-button');
  const beatButton = byId('beat-button');
  const fullscreenButton = byId('fullscreen');
  const micButton = byId('mic-button');
  const recordButton = byId('record');
  const photoButton = byId('photo');
  const spreadButton = byId('tree-spread');
  const memoryButton = byId('memory');
  const snowButton = byId('snow-toggle');
  const frostButton = byId('frost-toggle');
  const resetButton = byId('snow-reset');
  const mirrorButton = byId('mirror');
  const gestureStatus = byId('gesture-status');
  const shapeButtons = Array.from(document.querySelectorAll('[data-tree-shape]'));
  const pads = Array.from(document.querySelectorAll('[data-pad]'));
  const fingerKeys = Array.from(document.querySelectorAll('[data-finger-key]'));
  const fingerNotes = fingerKeys.map((key) => key.querySelector('b').textContent);
  const instrumentButtons = Array.from(document.querySelectorAll('[data-instrument-style]'));
  const instrumentGuides = Array.from(document.querySelectorAll('[data-instrument-guide]'));
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const guides = Array.from(document.querySelectorAll('[data-mode-guide]'));
  const meters = Array.from(byId('performance').children);
  const audio = new window.SoundAudio();
  const demoBpm = 104;
  const holidayLoopSeconds = 60 * 32 / demoBpm;
  const renderer = new window.SoundStage(canvas);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0.5, y: 0.55, dx: 0, dy: 0, active: false, down: false, since: 0, vectorAt: -Infinity, treeTap: null };
  const motion = { x: 0.5, y: 0.55, dx: 0, dy: 0, speed: 0, tracked: false, at: 0, vectorAt: -Infinity, cameraSpace: true };
  let mode = 'music';
  let instrumentMode = 'fingers';
  let fingerInputRevision = 0;
  const heldFingerNotes = new Map();
  const keyFlashUntil = new Float64Array(5);
  let cameraState = 'off';
  let beat = false;
  let beatRequested = false;
  let beatRevision = 0;
  let beatPending = false;
  let beatMode = 'music';
  let holidayStartedAt = 0;
  let holidayPulse = 0;
  let holidayEnergy = 0;
  let lastHoliday = 0;
  let micPending = false;
  let recording = false;
  let recordingPending = false;
  let scattered = false;
  let memory = null;
  let memorySource = null;
  let lastMemory = -1;
  let snowEnabled = true;
  let frostEnabled = true;
  let mirrorCamera = true;
  let snowReset = 0;
  let charge = 0;
  let chargeStart = null;
  let chargeLastFist = -Infinity;
  let burst = 0;
  let launch = null;
  let launchId = 0;
  let lastFrame = 0;
  let frameRequest = null;
  let lastPaint = 0;
  let nextPaint = 0;
  let paintCost = 0;
  let slowerPaint = false;
  let lastUI = 0;
  let noticeTimer = 0;
  let stageVisible = !('IntersectionObserver' in window);
  let heroVisible = Boolean(hero);
  let runtimeRequested = false;
  const hands = new window.SoundHands(camera, { onStatus: updateCamera });

  if ('IntersectionObserver' in window) {
    const viewObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === stage) {
          if (stageVisible && !entry.isIntersecting) pauseStageInput();
          stageVisible = entry.isIntersecting;
        } else if (entry.target === hero) {
          heroVisible = entry.isIntersecting;
        }
      }
      if (stageVisible && !runtimeRequested && !navigator.connection?.saveData) {
        prepareCamera();
      }
      requestFrame();
    });
    viewObserver.observe(stage);
    if (hero) viewObserver.observe(hero);
  }

  function prepareCamera() {
    if (runtimeRequested || !window.isSecureContext) return;
    runtimeRequested = true;
    const prepare = () => { void hands.prepareRuntime().then((loaded) => { runtimeRequested = loaded; }); };
    if (window.requestIdleCallback) window.requestIdleCallback(prepare, { timeout: 1000 });
    else setTimeout(prepare, 150);
  }

  function notice(message = '', { error = false, sticky = false } = {}) {
    clearTimeout(noticeTimer);
    const messageEl = byId('stage-message');
    messageEl.textContent = message;
    messageEl.dataset.tone = error ? 'error' : 'info';
    messageEl.hidden = !message;
    if (message && !sticky) noticeTimer = setTimeout(() => { messageEl.hidden = true; }, 4500);
  }

  function updateCamera(state, message) {
    cameraState = state;
    const live = Boolean(camera.srcObject) && (state === 'ready' || state === 'loading' || state === 'preview');
    const active = live || state === 'requesting';
    stage.dataset.camera = live ? 'on' : 'off';
    cameraButton.setAttribute('aria-pressed', String(active));
    byId('camera-label').textContent = live ? '关闭摄像头' : active ? '取消开启' : '开启摄像头';
    byId('camera-icon').setAttribute('href', active ? '#i-camera-off' : '#i-camera');
    byId('live-pill').dataset.state = state;
    const labels = { ready: '实时摄像头', requesting: '正在开启摄像头', loading: '实时 · 手势正在加载', preview: '实时 · 手势未启用' };
    byId('live-label').textContent = labels[state] ?? '预览模式';
    if (state === 'requesting') notice(message, { sticky: true });
    else if (state === 'preview') notice(message, { error: true });
    else if (state === 'error') notice(message, { error: true, sticky: true });
    else notice();
    if (state === 'off' || state === 'error') {
      heldFingerNotes.clear();
      if (memorySource === 'camera') setMemory(null);
      resetSnow();
    }
    updateControls();
  }

  function updateControls() {
    byId('drum-pads').hidden = instrumentMode !== 'glide';
    byId('finger-keys').hidden = instrumentMode !== 'fingers';
    for (const button of instrumentButtons) button.setAttribute('aria-pressed', String(button.dataset.instrumentStyle === instrumentMode));
    for (const guide of instrumentGuides) guide.hidden = guide.dataset.instrumentGuide !== instrumentMode;
    recordButton.hidden = mode !== 'instrument';
    photoButton.hidden = mode !== 'video';
    photoButton.disabled = stage.dataset.camera !== 'on';
    if (memoryButton) {
      memoryButton.hidden = mode !== 'music';
      memoryButton.setAttribute('aria-pressed', String(memory !== null));
      const label = memoryButton.querySelector('span');
      if (label) label.textContent = memory === null ? '查看明信片' : '关闭明信片';
    }
    for (const [button, active] of [[snowButton, snowEnabled], [frostButton, frostEnabled], [mirrorButton, mirrorCamera]]) {
      if (!button) continue;
      button.hidden = mode !== 'video';
      button.setAttribute('aria-pressed', String(active));
    }
    if (resetButton) resetButton.hidden = mode !== 'video';
    for (const group of document.querySelectorAll('[data-mode-tools]')) group.hidden = group.dataset.modeTools !== mode;
    beatButton.disabled = beatPending;
    beatButton.setAttribute('aria-pressed', String(beat));
    beatButton.setAttribute('aria-busy', String(beatPending));
    beatButton.title = beat ? '关闭节拍' : mode === 'music' ? '播放圣诞节拍' : '播放内置节拍';
    beatButton.querySelector('span').textContent = beat ? '关闭节拍' : mode === 'music' ? '圣诞节拍' : '示例节拍';
    const holidayPlaying = beat && beatMode === 'music';
    if (heroPlay) {
      heroPlay.disabled = beatPending;
      heroPlay.setAttribute('aria-busy', String(beatPending));
      heroPlay.setAttribute('aria-pressed', String(holidayPlaying));
      heroPlay.querySelector('[data-hero-icon]')?.setAttribute('href', holidayPlaying ? '#i-stop' : '#i-play');
      if (heroPlayTitle) heroPlayTitle.textContent = holidayPlaying ? '停止试听' : '试听圣诞节拍';
    }
    if (heroTransport) {
      heroTransport.dataset.playing = String(holidayPlaying);
      if (!holidayPlaying) heroTransport.style.setProperty('--hero-track-progress', '0');
    }
    if (hero) {
      hero.dataset.music = holidayPlaying ? 'playing' : 'stopped';
      if (!holidayPlaying) {
        holidayPulse = holidayEnergy = 0;
        hero.style.setProperty('--holiday-pulse', '0');
        hero.style.setProperty('--holiday-energy', '0');
      }
    }
    micButton.disabled = micPending;
    const microphone = audio.isMicrophoneActive();
    micButton.setAttribute('aria-pressed', String(microphone));
    micButton.querySelector('span').textContent = micPending ? '正在开启…' : microphone ? '关闭收音' : '现场收音';
  }

  function updateHolidayPulse(metrics, now, dt) {
    if (!hero || !beat || beatMode !== 'music') return;
    const nextEnergy = clamp(metrics.energy ?? 0);
    holidayPulse = Math.max(clamp(metrics.hit ?? 0), holidayPulse * Math.exp(-dt * 7));
    holidayEnergy += (nextEnergy - holidayEnergy) * (1 - Math.exp(-dt * (nextEnergy > holidayEnergy ? 16 : 4)));
    if (now - lastHoliday < 28) return;
    hero.style.setProperty('--holiday-pulse', holidayPulse.toFixed(3));
    hero.style.setProperty('--holiday-energy', holidayEnergy.toFixed(3));
    if (heroTransport) {
      const elapsed = Math.max(0, (audio.context?.currentTime ?? holidayStartedAt) - holidayStartedAt);
      heroTransport.style.setProperty('--hero-track-progress', ((elapsed % holidayLoopSeconds) / holidayLoopSeconds).toFixed(4));
    }
    lastHoliday = now;
  }

  function activateCamera() {
    if (cameraState === 'requesting' || cameraState === 'loading' || hands.previewing) return;
    void hands.start();
    if (mode === 'instrument') startSound();
  }

  function navigateToSection(event, section, heading) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const hash = `#${section.id}`;
    if (window.location.hash !== hash) window.history.pushState(null, '', hash);
    heading?.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: reduced.matches ? 'instant' : 'smooth', block: 'start' });
  }

  function setHeroAudioNotice(message = '') {
    if (!heroAudioStatus) return;
    heroAudioStatus.hidden = !message;
    heroAudioStatus.textContent = message;
  }

  async function setBeat(next, view = mode, fromHero = false) {
    const revision = ++beatRevision;
    beatRequested = next;
    beatPending = true;
    setHeroAudioNotice();
    updateControls();
    try {
      await audio.setLoop(next, demoBpm, view);
      if (beatRevision === revision) {
        beat = next;
        beatMode = view;
        holidayStartedAt = audio.context?.currentTime ?? 0;
      }
    } catch (error) {
      if (beatRevision === revision) {
        beat = beatRequested = false;
        const message = error.message || '示例节拍暂时无法播放。';
        if (fromHero && heroAudioStatus) setHeroAudioNotice(message);
        else notice(message, { error: true });
      }
    } finally {
      if (beatRevision === revision) {
        beatPending = false;
        updateControls();
        requestFrame();
      }
    }
  }

  async function toggleMic() {
    if (micPending) return;
    if (audio.isMicrophoneActive()) {
      audio.stopMicrophone();
      updateControls();
      notice();
      return;
    }
    micPending = true;
    updateControls();
    try {
      if (await audio.startMicrophone()) notice('现场收音已开启。身边的音乐或拍手会驱动粒子。');
    } catch (error) {
      if (error.name === 'NotAllowedError') notice('麦克风权限未开启。可以用示例节拍。', { error: true });
      else notice(error.message || '无法开启麦克风。', { error: true });
    } finally {
      micPending = false;
      updateControls();
    }
  }

  function switchMode(next) {
    if (next === mode) return true;
    if (recording || recordingPending) {
      notice('请先结束录制，再切换效果。');
      return false;
    }
    audio.voice({ midi: 60, volume: 0, active: false });
    fingerInputRevision++;
    heldFingerNotes.clear();
    keyFlashUntil.fill(0);
    mode = next;
    if (next === 'instrument' && (camera.srcObject || cameraState === 'requesting')) startSound();
    app.dataset.mode = next;
    stage.setAttribute('aria-labelledby', `tab-${next}`);
    surface.setAttribute('aria-label', next === 'instrument' && instrumentMode === 'fingers' ? fingerHints.surface : modes[next].surface);
    for (const tab of tabs) {
      const selected = tab.dataset.mode === next;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    for (const guide of guides) guide.hidden = guide.dataset.modeGuide !== next;
    pointer.down = false;
    pointer.treeTap = null;
    setMemory(null);
    resetSnow();
    if (cameraState !== 'error' && cameraState !== 'requesting' && cameraState !== 'loading') notice();
    if (beatRequested) void setBeat(true, next);
    updateControls();
    return true;
  }

  function positionFromEvent(event) {
    const area = surface.getBoundingClientRect();
    const x = clamp((event.clientX - area.left) / area.width);
    const y = clamp((event.clientY - area.top) / area.height);
    if (pointer.active) {
      const dx = x - pointer.x;
      const dy = y - pointer.y;
      if (Math.hypot(dx, dy) > 0.003) { pointer.dx = dx; pointer.dy = dy; pointer.vectorAt = performance.now(); }
    }
    Object.assign(pointer, { x, y, active: true });
    if (pointer.treeTap && event.pointerId === pointer.treeTap.id) {
      const tap = pointer.treeTap;
      if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8) tap.moved = true;
    }
  }

  function startSound() {
    void audio.enable().catch((error) => notice(error.message || '无法启用声音。', { error: true }));
  }

  function triggerPad(track) {
    void audio.tap(track).catch(() => notice('无法发声，请再点击鼓垫。', { error: true }));
    const pad = pads[track];
    if (pad) {
      pad.classList.add('flash');
      setTimeout(() => pad.classList.remove('flash'), 130);
    }
    burst = 0.92;
  }

  async function triggerFingerKey(finger) {
    if (mode !== 'instrument' || instrumentMode !== 'fingers') return;
    const revision = fingerInputRevision;
    const pitch = 67 + fingerIntervals[finger];
    try {
      if (!audio.fingerNote(pitch)) {
        await audio.enable();
        if (revision !== fingerInputRevision || !audio.fingerNote(pitch)) return;
      }
      keyFlashUntil[finger] = performance.now() + fingerFlashDuration;
    } catch {
      if (revision === fingerInputRevision) notice('无法播放音符，请再点一次琴键。', { error: true });
    }
  }

  function switchInstrumentStyle(next) {
    if (next === instrumentMode) return;
    instrumentMode = next;
    fingerInputRevision++;
    heldFingerNotes.clear();
    keyFlashUntil.fill(0);
    pointer.down = false;
    audio.voice({ midi: 60, volume: 0, active: false });
    if (camera.srcObject) startSound();
    surface.setAttribute('aria-label', next === 'fingers' ? fingerHints.surface : modes.instrument.surface);
    updateControls();
  }

  function scatter(next = !scattered) {
    if (scattered === next) return;
    scattered = next;
    burst = 0.88;
    spreadButton.dataset.state = scattered ? 'open' : 'closed';
    spreadButton.querySelector('span').textContent = scattered ? '聚合' : '散开';
  }

  function setMemory(index, source = null) {
    if (memory === index && memorySource === source) return;
    memory = index;
    memorySource = source;
    if (index !== null) lastMemory = index;
    updateControls();
  }

  function nextMemory(direction = 1) {
    const count = renderer.memoryCount;
    if (count > 0) setMemory((lastMemory + direction + count) % count, 'pointer');
  }

  function touchTree() {
    if (memory !== null) { setMemory(null); return; }
    const hit = renderer.pickMemory?.(pointer.x, pointer.y);
    if (Number.isInteger(hit)) setMemory(hit, 'pointer');
    else scatter();
  }

  function resetSnow() {
    charge = 0;
    chargeStart = null;
    chargeLastFist = -Infinity;
    burst = 0;
    launch = null;
    snowReset++;
  }

  function fire(origin) {
    if (charge < 0.025) return;
    const moving = performance.now() - origin.vectorAt < 425;
    launch = { x: origin.x, y: origin.y, dx: moving ? origin.dx : 0, dy: moving ? origin.dy : 0,
      cameraSpace: Boolean(origin.cameraSpace), id: ++launchId, strength: charge, active: true, pinch: 0.2 };
    burst = 1;
    charge = 0;
    chargeStart = null;
    chargeLastFist = -Infinity;
  }

  function playFingers(left, right, now, speed) {
    const fingers = [];
    for (const [hand, root] of [[left, 55], [right, 67]]) {
      if (!hand) continue;
      for (const [finger, interval] of fingerIntervals.entries()) {
        const key = hand.trackId * fingerIntervals.length + finger;
        const active = Boolean(hand.fingerMask & (1 << finger));
        fingers.push({ hand, finger, active, note: fingerNotes[finger] });
        if (!active) {
          heldFingerNotes.delete(key);
          continue;
        }
        if (!heldFingerNotes.has(key)) {
          if (!audio.fingerNote(root + interval)) continue;
          keyFlashUntil[finger] = now + fingerFlashDuration;
        }
        heldFingerNotes.set(key, now);
      }
    }
    // A brief tracking dropout does not replay a held chord.
    for (const [key, seen] of heldFingerNotes) if (now - seen > 140) heldFingerNotes.delete(key);
    return { instrumentMode: 'fingers', fingers, speed };
  }

  function playInstrument(cameraHand, now) {
    const [screenLeft, screenRight] = [...cameraHand.hands].sort((a, b) => a.x - b.x);
    const right = cameraHand.hands.find((hand) => hand.side === 'right') ?? screenRight;
    const left = cameraHand.hands.find((hand) => hand !== right && hand.side === 'left')
      ?? (screenLeft === right ? screenRight : screenLeft);
    if (instrumentMode === 'fingers') return playFingers(left, right, now, motion.speed);
    const active = Boolean(pointer.down || (left && right && !left.fist && !right.fist));
    const volume = !active ? 0 : pointer.down ? pointer.x : Math.pow(clamp((left.pinch - 0.025) / 0.89), 1.15);
    const frequency = !active ? 0 : 155 * 2 ** (3 * (pointer.down ? 1 - pointer.y : right.pinch));
    const midi = frequency ? 69 + 12 * Math.log2(frequency / 440) : 60;
    const speed = pointer.down
      ? clamp(Math.hypot(pointer.dx, pointer.dy) * 18) * Math.exp(-(performance.now() - pointer.vectorAt) / 230)
      : motion.speed;
    audio.voice({ midi, volume, active });
    return { instrumentMode: 'glide', volume, frequency, speed, volumeHand: left, frequencyHand: right };
  }

  function cancelStagePointer() {
    pointer.down = false;
    pointer.active = false;
    pointer.treeTap = null;
    charge = 0;
    chargeStart = null;
    chargeLastFist = -Infinity;
    if (mode === 'instrument' && instrumentMode === 'glide') {
      audio.voice({ midi: 60, volume: 0, active: false });
    }
  }

  function pauseStageInput() {
    cancelStagePointer();
    fingerInputRevision++;
    motion.tracked = false;
    motion.speed = 0;
    lastPaint = nextPaint = 0;
  }

  function stopFrames() {
    if (frameRequest !== null) cancelAnimationFrame(frameRequest);
    frameRequest = null;
    lastFrame = 0;
  }

  function requestFrame() {
    const needed = !document.hidden && (stageVisible || (heroVisible && beat && beatMode === 'music'));
    if (!needed) {
      stopFrames();
      return;
    }
    if (frameRequest === null) frameRequest = requestAnimationFrame(drawFrame);
  }

  function drawFrame(now) {
    frameRequest = null;
    if (document.hidden) return;
    requestFrame();
    const dt = Math.min(0.05, (now - (lastFrame || now - 16)) / 1000);
    lastFrame = now;
    if (!stageVisible) {
      if (heroVisible && beat && beatMode === 'music') updateHolidayPulse(audio.analyze(), now, dt);
      return;
    }
    const cameraHand = hands.sample(now);
    let control = cameraHand.active ? cameraHand : pointer;
    if (cameraHand.active && cameraHand.fresh) {
      const dx = cameraHand.x - motion.x;
      const dy = cameraHand.y - motion.y;
      const elapsed = Math.max(24, now - motion.at);
      motion.speed = motion.tracked ? motion.speed * 0.66 + clamp(Math.hypot(dx, dy) * 800 / elapsed) * 0.34 : 0;
      if (motion.tracked && Math.hypot(dx, dy) > 0.008) { motion.dx = dx; motion.dy = dy; motion.vectorAt = now; }
      Object.assign(motion, { x: cameraHand.x, y: cameraHand.y, at: now, tracked: true });
    } else if (!cameraHand.active) {
      Object.assign(motion, { speed: 0, tracked: false });
    }

    let frostClear = null;
    let instrumentMetrics = null;
    let memoryCursor = null;
    const activeHints = mode === 'instrument' && instrumentMode === 'fingers' ? fingerHints : modes[mode];
    let hint = cameraState === 'ready' ? activeHints.live : activeHints.hint;
    if (mode === 'music') {
      if (cameraHand.newOpen && !cameraHand.pinched) {
        if (memorySource === 'camera') setMemory(null);
        if (memory === null) scatter(true);
      }
      if (cameraHand.newFist && !cameraHand.pinched) { setMemory(null); scatter(false); }
      if (cameraHand.active && (cameraHand.pinched || (!cameraHand.fist && !cameraHand.open)) && memorySource !== 'pointer') {
        memoryCursor = { x: cameraHand.pinchX, y: cameraHand.pinchY };
        const hit = renderer.pickMemory?.(memoryCursor.x, memoryCursor.y);
        memoryCursor.hot = Number.isInteger(hit);
        if (cameraHand.newPinch && memoryCursor.hot) setMemory(hit, 'camera');
      }
      if (memorySource === 'camera' && !cameraHand.pinched) setMemory(null);
      if (memory !== null) hint = memorySource === 'camera' ? '松开指尖返回' : '点击画面或按退出键返回 · 左右键翻看';
      else if (cameraHand.active && cameraHand.pinched) hint = '在明信片上方捏合';
      else if (scattered) hint = cameraState === 'ready' ? '握拳聚合 · 捏合查看明信片' : '再次点击聚合 · 点击明信片放大';
    } else if (mode === 'video') {
      if (cameraHand.active) control = { ...cameraHand, cameraSpace: true };
      if (pointer.down) {
        charge = clamp((now - pointer.since) / 1300 + 0.09);
        control = pointer;
      } else if (cameraHand.fist) {
        chargeStart = chargeStart ?? now;
        chargeLastFist = now;
        charge = clamp((now - chargeStart) / 1300 + 0.09);
      } else if (cameraHand.open && chargeStart !== null && now - chargeLastFist < 750) {
        fire(motion);
      } else if (chargeStart !== null && now - chargeLastFist >= 750) {
        chargeStart = null;
        charge = 0;
      }
      if (frostEnabled && cameraHand.point && !pointer.down) frostClear = { x: cameraHand.indexX, y: cameraHand.indexY, cameraSpace: true };
      else if (frostEnabled && !cameraHand.active && pointer.active && !pointer.down) frostClear = pointer;
      if (launch && burst > 0.7) control = launch;
      if (charge >= 1) hint = '蓄雪完成 · 张掌发射';
      else if (charge > 0) hint = `正在蓄雪 · ${Math.round(charge * 100)}%`;
      else if (burst > 0.3) hint = '雪球已发射';
    } else {
      instrumentMetrics = playInstrument(cameraHand, now);
      if (pointer.down) control = pointer;
      if (cameraState === 'ready' && instrumentMode === 'fingers' && !cameraHand.hands.length) hint = '让手掌面对镜头，再伸出任意手指';
      if (cameraState === 'ready' && instrumentMode === 'glide' && cameraHand.hands.length < 2 && !pointer.down) hint = '请将双手的拇指与食指对准镜头';
    }

    const metrics = audio.analyze();
    if (now + 0.75 >= nextPaint) {
      const started = performance.now();
      const paintDt = lastPaint ? Math.min(0.08, (now - lastPaint) / 1000) : dt;
      renderer.draw({ mode, time: now / 1000, dt: paintDt, audio: metrics, gesture: control, charge, burst, scattered, hands: cameraHand.hands,
        camera: camera.srcObject ? camera : null, intensity: 0.87, reduceMotion: reduced.matches, frostClear, instrumentMetrics,
        memory, memoryCursor, snowEnabled, frostEnabled, mirrorCamera, snowReset });
      paintCost += (performance.now() - started - paintCost) * 0.16;
      slowerPaint = paintCost > (slowerPaint ? 7 : 12);
      const interval = slowerPaint ? 1000 / 30 : 1000 / 60;
      nextPaint = lastPaint ? Math.max(now, nextPaint + interval) : now + interval;
      lastPaint = now;
    }
    if (heroVisible) updateHolidayPulse(metrics, now, dt);
    burst = Math.max(0, burst - dt * 2.9);
    if (burst === 0) launch = null;
    if (now - lastUI > 54) {
      if (gestureStatus.textContent !== hint) gestureStatus.textContent = hint;
      const hideHint = cameraState === 'ready' && hint === activeHints.live;
      if (gestureStatus.hidden !== hideHint) gestureStatus.hidden = hideHint;
      if (cameraState === 'ready') {
        const count = cameraHand.hands.length;
        const status = count ? `实时 · ${count} 只手` : '实时 · 请把手移入画面';
        if (byId('live-label').textContent !== status) byId('live-label').textContent = status;
      }
      meters.forEach((bar, index) => {
        const volume = clamp(metrics.bands[Math.floor(index / meters.length * metrics.bands.length)] || 0);
        bar.style.setProperty('--level', `${3 + volume * 13}px`);
        bar.style.setProperty('--bright', `${0.31 + volume * 0.69}`);
      });
      if (mode === 'instrument' && instrumentMode === 'fingers') {
        fingerKeys.forEach((key, finger) => key.classList.toggle('flash', now < keyFlashUntil[finger]
          || instrumentMetrics.fingers.some((item) => item.finger === finger && item.active)));
      }
      lastUI = now;
    }
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const item = document.createElement('a');
    item.href = url;
    item.download = filename;
    item.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }

  async function toggleRecord() {
    if (recordingPending) return;
    recordingPending = true;
    recordButton.disabled = true;
    try {
      if (recording) {
        const blob = await audio.stopRecording();
        recording = false;
        if (!blob.size) { notice('这次没有录到声音，多演奏几秒再结束。', { error: true }); return; }
        const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
        download(blob, `声绘-手势音色.${ext}`);
        notice('录音已生成。');
      } else {
        await audio.startRecording();
        recording = true;
        notice('开始录音。演奏完成后可停止并下载。');
      }
    } catch (error) {
      recording = false;
      notice(error.message || '无法录制音色。', { error: true });
    } finally {
      recordingPending = false;
      recordButton.disabled = false;
      recordButton.setAttribute('aria-pressed', String(recording));
      recordButton.querySelector('span').textContent = recording ? '停止并下载' : '录制音色';
    }
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => switchMode(tab.dataset.mode));
    tab.addEventListener('keydown', (event) => {
      const keys = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 };
      const next = tabs[keys[event.key]];
      if (!next) return;
      event.preventDefault();
      if (switchMode(next.dataset.mode)) next.focus();
    });
  }
  cameraButton.addEventListener('pointerenter', prepareCamera, { once: true });
  cameraButton.addEventListener('focus', prepareCamera, { once: true });
  for (const button of shapeButtons) {
    button.addEventListener('click', () => {
      renderer.setTreeShape(button.dataset.treeShape);
      for (const shapeButton of shapeButtons) shapeButton.setAttribute('aria-pressed', String(shapeButton === button));
      setMemory(null);
      scatter(false);
    });
  }
  cameraButton.addEventListener('click', () => {
    if (hands.previewing || cameraState === 'requesting' || cameraState === 'loading') hands.stop();
    else activateCamera();
  });
  const navigation = [
    { section: byId('studio'), heading: byId('studio-heading'), links: [byId('hero-start')] },
    { section: hero, heading: byId('hero-title'), links: [byId('studio-home'), hero?.querySelector('a[href="#top"]')] },
  ];
  for (const { section, heading, links } of navigation) {
    if (!section) continue;
    if (heading) heading.tabIndex = -1;
    for (const link of links) link?.addEventListener('click', (event) => navigateToSection(event, section, heading));
  }
  window.addEventListener('hashchange', () => {
    const hash = window.location.hash || '#top';
    navigation.find(({ section }) => section && `#${section.id}` === hash)?.heading?.focus({ preventScroll: true });
  });
  heroPlay?.addEventListener('click', () => { if (!beatPending) void setBeat(!(beat && beatMode === 'music'), 'music', true); });
  beatButton.addEventListener('click', () => { if (!beatPending) void setBeat(!beat); });
  micButton.addEventListener('click', () => { void toggleMic(); });
  fullscreenButton.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (stageFrame.requestFullscreen) await stageFrame.requestFullscreen();
      else notice('当前浏览器无法全屏显示。');
    } catch { notice('当前预览无法进入全屏。'); }
  });
  document.addEventListener('fullscreenchange', () => {
    const label = document.fullscreenElement === stageFrame ? '退出全屏' : '全屏';
    fullscreenButton.setAttribute('aria-label', label);
    fullscreenButton.title = label;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pauseStageInput();
      queueMicrotask(updateControls);
    }
    requestFrame();
  });
  window.addEventListener('blur', cancelStagePointer);
  window.addEventListener('pagehide', () => {
    pauseStageInput();
    stopFrames();
    beatRevision++;
    beat = beatRequested = beatPending = false;
    void audio.setLoop(false);
    updateControls();
  });
  window.addEventListener('pageshow', requestFrame);
  pads.forEach((pad, index) => pad.addEventListener('click', () => triggerPad(index)));
  fingerKeys.forEach((key, index) => key.addEventListener('click', () => { void triggerFingerKey(index); }));
  instrumentButtons.forEach((button) => button.addEventListener('click', () => switchInstrumentStyle(button.dataset.instrumentStyle)));
  recordButton.addEventListener('click', () => { void toggleRecord(); });
  spreadButton.addEventListener('click', () => { setMemory(null); scatter(); });
  memoryButton?.addEventListener('click', () => { if (memory === null) nextMemory(); else setMemory(null); });
  snowButton?.addEventListener('click', () => { snowEnabled = !snowEnabled; updateControls(); });
  frostButton?.addEventListener('click', () => { frostEnabled = !frostEnabled; updateControls(); });
  mirrorButton?.addEventListener('click', () => { mirrorCamera = !mirrorCamera; resetSnow(); updateControls(); });
  resetButton?.addEventListener('click', resetSnow);
  photoButton.addEventListener('click', () => {
    if (stage.dataset.camera !== 'on') return;
    canvas.toBlob((photo) => {
      if (photo) { download(photo, '声绘-实景雪境.jpg'); notice('照片已生成。'); }
    }, 'image/jpeg', 0.92);
  });

  surface.addEventListener('pointermove', positionFromEvent);
  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    positionFromEvent(event);
    if (mode === 'music') {
      pointer.treeTap = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      return;
    }
    if (mode === 'instrument' && instrumentMode === 'fingers') {
      void triggerFingerKey(Math.min(4, Math.floor(pointer.x * 5)));
      return;
    }
    surface.setPointerCapture(event.pointerId);
    Object.assign(pointer, { down: true, since: performance.now(), dx: 0, dy: 0, vectorAt: -Infinity });
    chargeStart = null;
    charge = 0;
    if (mode === 'instrument') startSound();
  });
  surface.addEventListener('pointerleave', () => { if (!pointer.down) { pointer.active = false; pointer.treeTap = null; } });
  surface.addEventListener('pointerup', (event) => {
    if (pointer.treeTap && pointer.treeTap.id === event.pointerId) {
      positionFromEvent(event);
      if (!pointer.treeTap.moved) touchTree();
      pointer.treeTap = null;
      if (event.pointerType === 'touch') pointer.active = false;
      return;
    }
    if (!pointer.down) return;
    positionFromEvent(event);
    if (mode === 'video') { charge = Math.max(charge, 0.085); fire(pointer); }
    pointer.down = false;
    if (event.pointerType === 'touch') pointer.active = false;
  });
  surface.addEventListener('pointercancel', cancelStagePointer);
  surface.addEventListener('lostpointercapture', () => { if (pointer.down) cancelStagePointer(); });
  surface.addEventListener('keydown', (event) => {
    if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat) return;
    event.preventDefault();
    if (mode === 'music') { if (memory !== null) setMemory(null); else scatter(); return; }
    if (mode === 'instrument' && instrumentMode === 'fingers') { void triggerFingerKey(2); return; }
    Object.assign(pointer, { active: true, down: true, x: 0.5, y: 0.55, dx: 0, dy: 0, since: performance.now(), vectorAt: -Infinity });
    chargeStart = null;
    charge = 0;
    if (mode === 'instrument') startSound();
  });
  surface.addEventListener('keyup', (event) => {
    if ((event.key !== 'Enter' && event.key !== ' ') || !pointer.down) return;
    if (mode === 'video') { charge = Math.max(charge, 0.085); fire(pointer); }
    pointer.down = false;
  });
  surface.addEventListener('blur', () => { if (pointer.down) cancelStagePointer(); });
  document.addEventListener('keydown', (event) => {
    if (mode === 'music' && memory !== null && event.target.closest?.('#studio')) {
      if (event.key === 'Escape') { setMemory(null); return; }
      const targetAllowsNavigation = event.target === surface || event.target === memoryButton;
      if (targetAllowsNavigation && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        nextMemory(event.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
    }
    if (event.defaultPrevented || event.target.closest?.('input, textarea, select, [contenteditable]') || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (mode !== 'instrument' || !stageVisible || event.key.length !== 1) return;
    const finger = '12345'.indexOf(event.key);
    if (instrumentMode === 'fingers' && finger >= 0) {
      event.preventDefault();
      void triggerFingerKey(finger);
      return;
    }
    if (event.target.closest?.('button')) return;
    const pad = 'asdf'.indexOf(event.key.toLowerCase());
    if (pad >= 0) triggerPad(pad);
  });
  updateControls();
  requestFrame();
})();
