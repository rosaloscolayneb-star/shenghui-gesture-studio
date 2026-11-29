(() => {
  'use strict';

  const byId = (id) => document.getElementById(id);
  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
  const modes = {
    music: { hint: '点击粒子试散开 · 点击明信片看细节', live: '张掌散开 · 捏合查看明信片', surface: '按回车聚合或散开粒子' },
    instrument: { hint: '按住画面，左右调音量、上下调音高', live: '左手合拢静音 · 右手张开升高音', surface: '按住回车演奏，A S D F 打鼓' },
    video: { hint: '移动鼠标擦雾 · 按住蓄雪，松开发射', live: '食指擦雾 · 握拳蓄雪 · 张掌发射', surface: '按住回车蓄雪，松开发射' },
  };
  const fingerHints = { hint: '点琴键或按数字键 1–4 试弹', live: '伸出食指到小指 · 多指可以合奏', surface: '按回车试音，数字键 1 到 4 弹奏' };
  const fingerIntervals = [0, 2, 4, 7];
  const bellPhrase = [2, 2, 2, 2, 2, 2, 2, 3, 0, 1, 2];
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
  const memoryCount = byId('memory-count');
  const memoryNavigation = byId('memory-navigation');
  const previousCard = byId('memory-previous');
  const followingCard = byId('memory-next');
  const snowButton = byId('snow-toggle');
  const bellGameButton = byId('snow-bell-game');
  const bellScore = byId('snow-bell-score');
  const bellTargets = [
    { x: 0.50, y: 0.52, label: '中间', first: true },
    { x: 0.72, y: 0.46, label: '右侧' },
    { x: 0.52, y: 0.27, label: '上方' },
  ];
  const frostButton = byId('frost-toggle');
  const resetButton = byId('snow-reset');
  const mirrorButton = byId('mirror');
  const gestureStatus = byId('gesture-status');
  const shapeButtons = Array.from(document.querySelectorAll('[data-tree-shape]'));
  const pads = Array.from(document.querySelectorAll('[data-pad]'));
  const fingerKeys = Array.from(document.querySelectorAll('[data-finger-key]'));
  const fingerNotes = fingerKeys.map((key) => key.querySelector('b').textContent);
  const melodyToggle = byId('melody-toggle');
  const melodyScore = byId('melody-score');
  const melodyReplay = byId('melody-replay');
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
  let melodyPosition = null;
  let fingerInputRevision = 0;
  const heldFingerNotes = new Map();
  const keyFlashUntil = new Float64Array(fingerIntervals.length);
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
  const discoveredMemories = new Set();
  const memoryHoldDuration = 110;
  let memoryAim = null;
  let memoryPinchUsed = false;
  let lastMemoryHold = -Infinity;
  let snowEnabled = true;
  let frostEnabled = true;
  let mirrorCamera = true;
  let snowReset = 0;
  let bellHits = null;
  let bellInFlight = false;
  let snowGrip = null;
  let charge = 0;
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
      memoryAim = null;
      memoryPinchUsed = false;
      if (memorySource === 'camera') setMemory(null);
      resetSnow();
    }
    updateControls();
  }

  function updateControls() {
    byId('drum-pads').hidden = instrumentMode !== 'glide';
    byId('finger-keys').hidden = instrumentMode !== 'fingers';
    melodyToggle.hidden = instrumentMode !== 'fingers';
    for (const button of instrumentButtons) button.setAttribute('aria-pressed', String(button.dataset.instrumentStyle === instrumentMode));
    for (const guide of instrumentGuides) guide.hidden = guide.dataset.instrumentGuide !== instrumentMode;
    recordButton.hidden = mode !== 'instrument';
    photoButton.hidden = mode !== 'video';
    photoButton.disabled = stage.dataset.camera !== 'on';
    updateMemoryControls();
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
    if (melodyPosition !== null) setMelody(null);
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
    if (bellHits !== null) setBellGame(false);
    else resetSnow();
    if (cameraState !== 'error' && cameraState !== 'requesting' && cameraState !== 'loading') notice();
    if (beatRequested) void setBeat(true, next);
    updateControls();
    return true;
  }

  function positionFromEvent(event) {
    if (pointer.down && pointer.owner !== event.pointerId) return;
    if (pointer.treeTap && pointer.treeTap.id !== event.pointerId) return;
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
    if (mode !== 'instrument' || instrumentMode !== 'glide') return;
    void audio.tap(track).catch(() => notice('无法发声，请再点击鼓垫。', { error: true }));
    const pad = pads[track];
    if (pad) {
      pad.classList.add('flash');
      setTimeout(() => pad.classList.remove('flash'), 130);
    }
    burst = 0.92;
  }

  function setMelody(position) {
    melodyPosition = position;
    const active = position !== null;
    const finished = position === bellPhrase.length;
    melodyScore.hidden = !active;
    melodyToggle.setAttribute('aria-expanded', String(active));
    melodyToggle.textContent = active ? '退出跟弹' : '跟弹《铃儿响叮当》';
    melodyReplay.hidden = !finished;
    const target = active && !finished ? bellPhrase[position] : -1;
    fingerKeys.forEach((key, finger) => key.classList.toggle('melody-next', finger === target));
    if (!active) return;
    const notes = byId('melody-notes');
    if (!notes.children.length) {
      for (const finger of bellPhrase) {
        const note = document.createElement('span');
        note.textContent = fingerNotes[finger];
        notes.appendChild(note);
      }
    }
    Array.from(notes.children).forEach((note, index) => {
      note.dataset.step = index < position ? 'played' : index === position ? 'next' : 'waiting';
    });
    byId('melody-count').textContent = `${position} / ${bellPhrase.length}`;
    const repeatTip = position > 0 && bellPhrase[position - 1] === target && cameraState === 'ready' ? '，收回再伸' : '';
    byId('melody-cue').textContent = finished ? '弹完了！可以再来一次。'
      : `第 ${position + 1} 音 · ${fingerNotes[target]}（${fingerKeys[target].querySelector('span').textContent}）${repeatTip}`;
  }

  function matchMelody(onsets) {
    if (melodyPosition === null || melodyPosition >= bellPhrase.length || !onsets) return;
    const target = bellPhrase[melodyPosition];
    if (onsets === (1 << target)) setMelody(melodyPosition + 1);
    else byId('melody-cue').textContent = `试试单独弹 ${fingerNotes[target]}（${fingerKeys[target].querySelector('span').textContent}）· 第 ${melodyPosition + 1} 音`;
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
      matchMelody(1 << finger);
    } catch {
      if (revision === fingerInputRevision) notice('无法播放音符，请再点一次琴键。', { error: true });
    }
  }

  function switchInstrumentStyle(next) {
    if (next === instrumentMode) return;
    if (melodyPosition !== null) setMelody(null);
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
    updateMemoryControls();
  }

  function updateMemoryControls() {
    if (!memoryButton) return;
    memoryButton.hidden = mode !== 'music';
    memoryButton.setAttribute('aria-pressed', String(memory !== null));
    const label = memoryButton.querySelector('span');
    if (label) label.textContent = memory === null ? '查看明信片' : '关闭明信片';
    memoryNavigation.hidden = mode !== 'music' || memory === null;
    const total = renderer.memoryCount;
    memoryCount.hidden = !total || (!scattered && !discoveredMemories.size);
    if (!memoryCount.hidden) {
      memoryCount.textContent = discoveredMemories.size === total
        ? `已集齐 ${total}/${total}` : `已发现 ${discoveredMemories.size}/${total}`;
    }
  }

  function setMemory(index, source = null) {
    memoryAim = null;
    if (memory === index && memorySource === source) return;
    memory = index;
    memorySource = source;
    if (index !== null) {
      lastMemory = index;
      discoveredMemories.add(index);
      const card = renderer.memories[index];
      const progress = discoveredMemories.size === renderer.memoryCount ? '圣诞明信片已全部集齐。' : `已发现 ${discoveredMemories.size} 张。`;
      byId('memory-narration').textContent = `${card.title}。${card.line}${progress}`;
    } else {
      byId('memory-narration').textContent = '';
      if (document.activeElement === previousCard || document.activeElement === followingCard) memoryButton.focus({ preventScroll: true });
    }
    nextPaint = 0;
    updateMemoryControls();
  }

  function trackMemoryAim(hand, now) {
    if (hand.active && hand.fresh && !hand.pinched && hand.pinch > 0.32) memoryPinchUsed = false;
    if (!hand.active || (!hand.pinched && (hand.open || hand.fist)) || memory !== null) {
      memoryAim = null;
      return null;
    }

    const { pinchX: x, pinchY: y } = hand;
    const index = renderer.pickMemory?.(x, y, 'camera');
    const hot = Number.isInteger(index);
    if (!hot || !hand.pinched || memoryPinchUsed) {
      if (hand.fresh) memoryAim = null;
      return { x, y, hot, index, progress: 0 };
    }

    if (hand.fresh) {
      if (memoryAim?.index !== index || memoryAim.trackId !== hand.trackId || now - memoryAim.seenAt > 160
        || Math.hypot(x - memoryAim.x, y - memoryAim.y) > 0.028) {
        memoryAim = { index, trackId: hand.trackId, x, y, since: now, seenAt: now, frames: 0 };
      }
      memoryAim.seenAt = now;
      memoryAim.frames++;
      if (memoryAim.frames >= 3 && now - memoryAim.since >= memoryHoldDuration) {
        memoryPinchUsed = true;
        lastMemoryHold = now;
        setMemory(index, 'camera');
        return null;
      }
    }
    const progress = memoryAim?.index === index && now - memoryAim.seenAt <= 160
      ? Math.min(0.98, (memoryAim.seenAt - memoryAim.since) / memoryHoldDuration) : 0;
    return { x, y, hot, index, progress };
  }

  function nextMemory(direction = 1, preferUnread = false) {
    const count = renderer.memoryCount;
    if (!count) return;
    let next = (lastMemory + direction + count) % count;
    if (preferUnread && discoveredMemories.size < count) {
      while (discoveredMemories.has(next)) next = (next + direction + count) % count;
    }
    setMemory(next, 'pointer');
  }

  function touchTree() {
    if (memory !== null) { setMemory(null); return; }
    const hit = renderer.pickMemory?.(pointer.x, pointer.y);
    if (Number.isInteger(hit)) setMemory(hit, 'pointer');
    else scatter();
  }

  function resetSnow() {
    bellInFlight = false;
    clearSnowCharge();
    burst = 0;
    launch = null;
    snowReset++;
  }

  function setBellGame(enabled) {
    resetSnow();
    bellHits = enabled ? 0 : null;
    bellGameButton.setAttribute('aria-pressed', String(enabled));
    bellGameButton.textContent = enabled ? '退出投铃' : '雪球投铃';
    bellScore.hidden = !enabled;
    bellScore.textContent = enabled ? '0 / 3 · 瞄准中间的铃铛' : '';
    resetButton.querySelector('span').textContent = enabled ? '重新投铃' : '重来';
    if (mode !== 'video') return;
    surface.setAttribute('aria-label', enabled ? '方向键移动准星，按住回车或空格蓄雪，松开投铃' : modes.video.surface);
    if (enabled) {
      Object.assign(pointer, { x: 0.5, y: 0.65, dx: 0, dy: 0, down: false });
      startSound();
    }
  }

  function onBellImpact(hit, direction) {
    if (!bellInFlight || bellHits === null) return;
    bellInFlight = false;
    if (hit) {
      audio.fingerNote([79, 83, 86][bellHits]);
      bellHits++;
    }
    if (bellHits === bellTargets.length) {
      bellScore.textContent = '三只铃铛都响了';
      resetButton.querySelector('span').textContent = '再玩一轮';
    } else {
      const progress = `${bellHits} / 3`;
      bellScore.textContent = hit ? `命中 · ${progress} · 瞄准${bellTargets[bellHits].label}铃铛`
        : `投偏了 · ${progress} · 往${direction}移再投`;
    }
  }

  function clearSnowCharge() {
    snowGrip = null;
    charge = 0;
  }

  function fire(origin, now = performance.now()) {
    if (charge < 0.025 || bellInFlight || bellHits === bellTargets.length) return;
    bellInFlight = Boolean(bellTargets[bellHits]);
    const moving = now - origin.vectorAt < 260;
    launch = { x: origin.x, y: origin.y, dx: moving ? origin.dx : 0, dy: moving ? origin.dy : 0,
      cameraSpace: Boolean(origin.cameraSpace), trackId: origin.trackId, releasedAt: now / 1000,
      id: ++launchId, strength: charge, active: true, pinch: 0.2 };
    burst = 1;
    clearSnowCharge();
  }

  function trackSnowGrip(frame, now) {
    if (snowGrip && now - snowGrip.at > 420) clearSnowCharge();
    const hand = snowGrip && snowGrip.trackId !== frame.trackId
      ? frame.hands.find((item) => item.trackId === snowGrip.trackId)
      : frame.active ? frame : null;

    if (frame.fresh && hand) {
      const pose = hand.poseCandidate ?? (hand.fist ? 'fist' : hand.open ? 'open' : 'idle');
      if (pose === 'fist') {
        snowGrip ??= { trackId: hand.trackId, since: now, x: hand.x, y: hand.y,
          dx: 0, dy: 0, vectorAt: -Infinity, openSince: null, confirmed: false, cameraSpace: true, active: true };
        const dx = hand.x - snowGrip.x;
        const dy = hand.y - snowGrip.y;
        if (Math.hypot(dx, dy) > 0.008) Object.assign(snowGrip, { dx, dy, vectorAt: now });
        Object.assign(snowGrip, { x: hand.x, y: hand.y, at: now, openSince: null });
        snowGrip.confirmed ||= hand.fist || now - snowGrip.since >= 26;
        charge = snowGrip.confirmed ? clamp((now - snowGrip.since) / 1300 + 0.09) : 0;
      } else if (snowGrip?.confirmed && pose === 'open') {
        // Opening the fingers can shift the observed palm. Launch from the last fist position.
        snowGrip.openSince ??= now;
        if (hand.open || now - snowGrip.openSince >= 26) fire(snowGrip, now);
      } else if (snowGrip) {
        snowGrip.openSince = null;
        if (!snowGrip.confirmed) clearSnowCharge();
      }
    } else if (frame.fresh && snowGrip) {
      snowGrip.openSince = null;
    }

    return snowGrip ?? (hand && { ...hand, cameraSpace: true, active: true });
  }

  function playFingers(left, right, now, speed) {
    const fingers = [];
    let onsets = 0;
    for (const [hand, root] of [[left, 55], [right, 67]]) {
      if (!hand) continue;
      for (const [keyIndex, interval] of fingerIntervals.entries()) {
        const finger = keyIndex + 1;
        const key = hand.trackId * fingerIntervals.length + keyIndex;
        const active = Boolean(hand.fingerMask & (1 << finger));
        fingers.push({ hand, finger, active, note: fingerNotes[keyIndex] });
        if (!active) {
          heldFingerNotes.delete(key);
          continue;
        }
        if (!heldFingerNotes.has(key)) {
          if (!audio.fingerNote(root + interval)) continue;
          onsets |= 1 << keyIndex;
          keyFlashUntil[keyIndex] = now + fingerFlashDuration;
        }
        heldFingerNotes.set(key, now);
      }
    }
    // A brief tracking dropout does not replay a held chord.
    for (const [key, seen] of heldFingerNotes) if (now - seen > 140) heldFingerNotes.delete(key);
    matchMelody(onsets);
    return { instrumentMode: 'fingers', fingers, speed };
  }

  function playInstrument(cameraHand, now) {
    const [screenLeft, screenRight] = [...cameraHand.hands].sort((a, b) => a.x - b.x);
    const right = cameraHand.hands.find((hand) => hand.side === 'right') ?? screenRight;
    const left = cameraHand.hands.find((hand) => hand !== right && hand.side === 'left')
      ?? (screenLeft === right ? screenRight : screenLeft);
    if (instrumentMode === 'fingers') return playFingers(left, right, now, motion.speed);
    if (cameraHand.fresh) {
      for (const pad of cameraHand.pads ?? []) triggerPad(pad);
    }
    const active = Boolean(pointer.down || (left && right && !left.fist && !right.fist));
    const opening = !active ? 0 : pointer.down ? pointer.x : clamp((left.pinch - 0.08) / 0.64);
    const volume = opening ** 1.35;
    const pitch = !active ? 0 : pointer.down ? 1 - pointer.y : clamp((right.pinch - 0.04) / 0.8);
    const midi = 55 + 24 * pitch;
    const speed = pointer.down
      ? clamp(Math.hypot(pointer.dx, pointer.dy) * 18) * Math.exp(-(performance.now() - pointer.vectorAt) / 230)
      : motion.speed;
    const frequency = audio.voice({ midi, volume, active }) ?? 0;
    return { instrumentMode: 'glide', volume, frequency, speed, volumeHand: left, frequencyHand: right };
  }

  function cancelStagePointer() {
    pointer.down = false;
    pointer.active = false;
    pointer.treeTap = null;
    clearSnowCharge();
    if (mode === 'instrument' && instrumentMode === 'glide') {
      audio.voice({ midi: 60, volume: 0, active: false });
    }
  }

  function pauseStageInput() {
    cancelStagePointer();
    memoryAim = null;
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
      memoryCursor = trackMemoryAim(cameraHand, now);
      if (memorySource === 'camera') {
        if (cameraHand.pinched && cameraHand.fresh) lastMemoryHold = now;
        else if (!cameraHand.pinched) {
          const released = cameraHand.active && cameraHand.fresh && cameraHand.pinch > 0.32;
          if (released || now - lastMemoryHold > 220) setMemory(null);
        }
      }
      if (memory !== null) hint = memorySource === 'camera' ? '松开指尖返回' : '点击画面或按退出键返回 · 左右键翻看';
      else if (cameraHand.active && cameraHand.pinched) {
        hint = memoryPinchUsed ? '松开指尖，再捏合下一张'
          : memoryCursor?.hot ? '对准卡片，保持捏合' : '捏合后移到卡片上，稍停一下';
      }
      else if (scattered) {
        const target = discoveredMemories.size === renderer.memoryCount ? '明信片' : '带星光的明信片';
        hint = cameraState === 'ready' ? `对准${target}，捏住片刻 · 握拳收回星云` : `点击${target} · 点击空处收回星云`;
      }
    } else if (mode === 'video') {
      if (bellInFlight || bellHits === bellTargets.length) {
        clearSnowCharge();
      } else if (pointer.down) {
        charge = clamp((now - pointer.since) / 1300 + 0.09);
        control = pointer;
      } else {
        control = trackSnowGrip(cameraHand, now) ?? pointer;
      }
      if (frostEnabled && bellHits === null && !pointer.down && !snowGrip) {
        if (cameraHand.point) frostClear = { x: cameraHand.indexX, y: cameraHand.indexY, cameraSpace: true };
        else if (!cameraHand.active && pointer.active) frostClear = pointer;
      }
      if (launch && renderer.lastLaunchId !== launch.id) control = launch;
      if (bellHits === bellTargets.length) hint = '三只铃铛都响了 · 选择「再玩一轮」可重新挑战';
      else if (bellInFlight) hint = '雪球飞出';
      else if (bellHits !== null) hint = cameraState === 'ready' && !pointer.down
        ? '握拳移动准星，对准铃铛后张掌'
        : '按住铃铛，松手投球 · 也可用方向键瞄准、空格投球';
      else if (charge >= 1) hint = pointer.down ? '蓄雪完成 · 松开发射' : '蓄雪完成 · 张掌发射';
      else if (charge > 0) hint = `正在蓄雪 · ${Math.round(charge * 100)}%`;
      else if (burst > 0.3) hint = '雪球已发射';
    } else {
      instrumentMetrics = playInstrument(cameraHand, now);
      if (pointer.down) control = pointer;
      if (cameraState === 'ready' && instrumentMode === 'fingers' && !cameraHand.hands.length) hint = '手掌朝镜头，伸出食指到小指中的任意一根';
      if (cameraState === 'ready' && instrumentMode === 'glide' && cameraHand.hands.length < 2 && !pointer.down) hint = '单手可以敲底鼓 · 双手入镜可控制滑音';
    }

    const metrics = audio.analyze();
    if (now + 0.75 >= nextPaint) {
      const started = performance.now();
      const paintDt = lastPaint ? Math.min(0.08, (now - lastPaint) / 1000) : dt;
      renderer.draw({ mode, time: now / 1000, dt: paintDt, audio: metrics, gesture: control, charge, burst, scattered, hands: cameraHand.hands,
        camera: camera.srcObject ? camera : null, intensity: 0.87, reduceMotion: reduced.matches, frostClear, instrumentMetrics,
        memory, memoryCursor, discoveredMemories, snowEnabled, frostEnabled, mirrorCamera, snowReset, bellGame: bellHits !== null, bellTarget: bellTargets[bellHits], onBellImpact });
      paintCost += (performance.now() - started - paintCost) * 0.16;
      slowerPaint = paintCost > (slowerPaint ? 7 : 12);
      const interval = slowerPaint ? 1000 / 30 : 1000 / 60;
      nextPaint = lastPaint ? Math.max(now, nextPaint + interval) : now + interval;
      lastPaint = now;
    }
    if (heroVisible) updateHolidayPulse(metrics, now, dt);
    burst = Math.max(0, burst - dt * 2.9);
    if (burst === 0 && launch && renderer.lastLaunchId === launch.id) launch = null;
    if (mode === 'instrument' && instrumentMode === 'fingers') {
      fingerKeys.forEach((key, finger) => key.classList.toggle('flash', now < keyFlashUntil[finger]
        || instrumentMetrics.fingers.some((item) => item.finger === finger + 1 && item.active)));
    }
    if (now - lastUI > 54) {
      if (mode === 'video' && bellTargets[bellHits] && !bellInFlight && snowGrip?.confirmed && renderer.bellAimReady) {
        hint = '已瞄准，张掌发射';
      }
      if (gestureStatus.textContent !== hint) gestureStatus.textContent = hint;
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
    tab.addEventListener('click', () => selectMode(tab.dataset.mode));
    tab.addEventListener('keydown', (event) => {
      const keys = { ArrowRight: (index + 1) % tabs.length, ArrowLeft: (index + tabs.length - 1) % tabs.length, Home: 0, End: tabs.length - 1 };
      const next = tabs[keys[event.key]];
      if (!next) return;
      event.preventDefault();
      if (selectMode(next.dataset.mode)) next.focus();
    });
  }
  function selectMode(next) {
    if (!switchMode(next)) return false;
    if (window.location?.href && window.history && window.location.protocol !== 'file:') {
      const url = new URL(window.location.href);
      if (url.searchParams.get('scene') !== next) {
        url.searchParams.set('scene', next);
        window.history.replaceState(window.history.state, '', url);
      }
    }
    return true;
  }
  function restoreScene() {
    const scene = window.location?.search && new URLSearchParams(window.location.search).get('scene');
    if (Object.hasOwn(modes, scene)) switchMode(scene);
  }
  restoreScene();
  window.addEventListener('popstate', restoreScene);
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
  melodyToggle.addEventListener('click', () => {
    fingerInputRevision++;
    if (melodyPosition !== null) setMelody(null);
    else { startSound(); setMelody(0); }
  });
  melodyReplay.addEventListener('click', () => {
    fingerInputRevision++;
    setMelody(0);
    melodyToggle.focus();
  });
  instrumentButtons.forEach((button) => button.addEventListener('click', () => switchInstrumentStyle(button.dataset.instrumentStyle)));
  recordButton.addEventListener('click', () => { void toggleRecord(); });
  spreadButton.addEventListener('click', () => { setMemory(null); scatter(); });
  memoryButton?.addEventListener('click', () => { if (memory === null) nextMemory(1, true); else setMemory(null); });
  previousCard.addEventListener('click', () => nextMemory(-1));
  followingCard.addEventListener('click', () => nextMemory(1));
  snowButton?.addEventListener('click', () => { snowEnabled = !snowEnabled; updateControls(); });
  bellGameButton.addEventListener('click', (event) => {
    setBellGame(bellHits === null);
    if (bellHits !== null && event.detail === 0) surface.focus({ preventScroll: true });
  });
  frostButton?.addEventListener('click', () => { frostEnabled = !frostEnabled; updateControls(); });
  mirrorButton?.addEventListener('click', () => { mirrorCamera = !mirrorCamera; resetSnow(); updateControls(); });
  resetButton?.addEventListener('click', (event) => {
    if (bellHits === null) resetSnow();
    else {
      setBellGame(true);
      if (event.detail === 0) surface.focus({ preventScroll: true });
    }
  });
  photoButton.addEventListener('click', () => {
    if (stage.dataset.camera !== 'on') return;
    canvas.toBlob((photo) => {
      if (photo) { download(photo, '声绘-实景雪境.jpg'); notice('照片已生成。'); }
    }, 'image/jpeg', 0.92);
  });

  surface.addEventListener('pointermove', positionFromEvent);
  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || pointer.down || pointer.treeTap) return;
    positionFromEvent(event);
    if (mode === 'music') {
      pointer.treeTap = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      return;
    }
    if (mode === 'instrument' && instrumentMode === 'fingers') {
      void triggerFingerKey(Math.min(fingerKeys.length - 1, Math.floor(pointer.x * fingerKeys.length)));
      return;
    }
    surface.setPointerCapture(event.pointerId);
    Object.assign(pointer, { down: true, owner: event.pointerId, since: performance.now(), dx: 0, dy: 0, vectorAt: -Infinity });
    clearSnowCharge();
    if (mode === 'instrument') startSound();
  });
  surface.addEventListener('pointerleave', (event) => {
    if (!pointer.down && (!pointer.treeTap || pointer.treeTap.id === event.pointerId)) {
      pointer.active = false;
      pointer.treeTap = null;
    }
  });
  surface.addEventListener('pointerup', (event) => {
    if (pointer.treeTap && pointer.treeTap.id === event.pointerId) {
      positionFromEvent(event);
      if (!pointer.treeTap.moved) touchTree();
      pointer.treeTap = null;
      if (event.pointerType === 'touch') pointer.active = false;
      return;
    }
    if (!pointer.down || pointer.owner !== event.pointerId) return;
    positionFromEvent(event);
    if (mode === 'video') { charge = Math.max(charge, 0.085); fire(pointer); }
    pointer.down = false;
    if (event.pointerType === 'touch') pointer.active = false;
  });
  const cancelPointer = (event) => {
    if ((pointer.down && pointer.owner === event.pointerId) || pointer.treeTap?.id === event.pointerId) cancelStagePointer();
  };
  surface.addEventListener('pointercancel', cancelPointer);
  surface.addEventListener('lostpointercapture', cancelPointer);
  surface.addEventListener('keydown', (event) => {
    if (mode === 'video' && bellTargets[bellHits]) {
      const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (moves[event.key]) {
        event.preventDefault();
        pointer.active = true;
        pointer.x = clamp(pointer.x + moves[event.key][0] * 0.035);
        pointer.y = clamp(pointer.y + moves[event.key][1] * 0.035);
        return;
      }
    }
    if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat || pointer.down) return;
    event.preventDefault();
    if (mode === 'music') { if (memory !== null) setMemory(null); else scatter(); return; }
    if (mode === 'instrument' && instrumentMode === 'fingers') { void triggerFingerKey(2); return; }
    const useAim = mode === 'video' && Boolean(bellTargets[bellHits]);
    pointer.owner = event.key;
    Object.assign(pointer, { active: true, down: true, x: useAim ? pointer.x : 0.5, y: useAim ? pointer.y : 0.55, dx: 0, dy: 0, since: performance.now(), vectorAt: -Infinity });
    clearSnowCharge();
    if (mode === 'instrument') startSound();
  });
  surface.addEventListener('keyup', (event) => {
    if ((event.key !== 'Enter' && event.key !== ' ') || !pointer.down || pointer.owner !== event.key) return;
    if (mode === 'video') { charge = Math.max(charge, 0.085); fire(pointer); }
    pointer.down = false;
  });
  surface.addEventListener('blur', () => { if (pointer.down) cancelStagePointer(); });
  document.addEventListener('keydown', (event) => {
    if (mode === 'music' && memory !== null && event.target.closest?.('#studio')) {
      if (event.key === 'Escape') { setMemory(null); return; }
      const targetAllowsNavigation = event.target === surface || event.target === memoryButton || event.target === previousCard || event.target === followingCard;
      if (targetAllowsNavigation && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        nextMemory(event.key === 'ArrowLeft' ? -1 : 1);
        return;
      }
    }
    if (event.defaultPrevented || event.target.closest?.('input, textarea, select, [contenteditable]') || event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    if (mode !== 'instrument' || !stageVisible || event.key.length !== 1) return;
    const finger = '1234'.indexOf(event.key);
    if (instrumentMode === 'fingers' && finger >= 0) {
      event.preventDefault();
      void triggerFingerKey(finger);
      return;
    }
    if (instrumentMode !== 'glide') return;
    const pad = 'asdf'.indexOf(event.key.toLowerCase());
    if (pad >= 0) {
      event.preventDefault();
      triggerPad(pad);
    }
  });
  updateControls();
  requestFrame();
})();
