(() => {
  'use strict';

  const standalone = window.location.protocol === 'file:';
  const visionUrl = standalone
    ? 'https://unpkg.com/@mediapipe/tasks-vision@1.2.3'
    : new URL('./vendor/mediapipe', document.baseURI).href;
  const modelUrl = standalone
    ? 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
    : `${visionUrl}/hand_landmarker.task`;
  const detectorTimeout = 25000;
  const runtimeTimeout = 15000;
  const frozenFrameTimeout = 350;
  const empty = Object.freeze({
    active: false, x: 0.5, y: 0.5, indexX: 0.5, indexY: 0.5,
    pinchX: 0.5, pinchY: 0.5, pinch: 1, pinched: false,
    open: false, fist: false, point: false, newOpen: false, newFist: false,
    newPoint: false, newPinch: false, hands: Object.freeze([]), pads: Object.freeze([]), fresh: false,
  });
  const fingers = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];
  const palmPoints = [0, 5, 9, 13, 17];
  const clamp = (value) => Math.max(0, Math.min(1, value));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  function jointAlignment(a, b, c) {
    const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) + (b.z - a.z) * (c.z - b.z);
    return dot / Math.max(distance(a, b) * distance(b, c), 1e-8);
  }

  function fingerReach(points, [knuckle, joint, tip], scale) {
    const a = points[knuckle];
    const b = points[joint];
    const c = points[tip];
    const cosine = jointAlignment(a, b, c);
    const reach = (distance(c, points[0]) - distance(b, points[0])) / scale;
    return Math.min((cosine - 0.55) / 0.2, (reach - 0.08) / 0.08);
  }

  function thumbReach(points, scale, contact) {
    if (contact <= 0.16) return -1;
    const [, base, knuckle, joint, tip, index] = points;
    const pinky = points[17];
    const sideways = Math.min(
      (distance(tip, index) / scale - 0.45) / 0.14,
      (distance(tip, points[9]) / scale - 0.56) / 0.15,
      (distance(tip, knuckle) / scale - 0.29) / 0.12,
    );
    // An upright thumb can point along the index side while staying close to its knuckle.
    const radialX = index.x - pinky.x;
    const radialY = index.y - pinky.y;
    const radialZ = index.z - pinky.z;
    const radialOffset = ((tip.x - index.x) * radialX + (tip.y - index.y) * radialY + (tip.z - index.z) * radialZ)
      / Math.max(Math.hypot(radialX, radialY, radialZ) * scale, 1e-8);
    const distalReach = (distance(tip, base) - distance(joint, base)) / scale;
    const upright = Math.min(
      (radialOffset - 0.015) / 0.10,
      (jointAlignment(knuckle, joint, tip) - 0.55) / 0.25,
      (distalReach - 0.07) / 0.12,
    );
    return contact <= 0.25 && upright <= 0 ? -1 : Math.max(sideways, upright);
  }

  function settleFingers(track, reaches, timestamp, tracked) {
    for (let finger = 0; finger < reaches.length; finger += 1) {
      const bit = 1 << finger;
      const raised = reaches[finger] > (track.fingerMask & bit ? -0.28 : 0);
      if (raised !== Boolean(track.fingerCandidates & bit)) {
        track.fingerCandidates ^= bit;
        track.fingerChangedAt[finger] = timestamp;
      }
      // A decisive movement on a tracked hand can play or release a note on the same frame.
      if (reaches[finger] < -0.85) {
        track.fingerMask &= ~bit;
      } else if (tracked && reaches[finger] >= 0.8) {
        track.fingerMask |= bit;
      } else if (timestamp - track.fingerChangedAt[finger] >= 27) {
        if (raised) track.fingerMask |= bit;
        else track.fingerMask &= ~bit;
      }
    }
  }

  function describeHand(landmarks, worldLandmarks, side, aspectRatio) {
    const metric = worldLandmarks?.length === 21 ? worldLandmarks : landmarks.map(({ x, y, z }) => ({
      x: x * aspectRatio, y, z: z * aspectRatio,
    }));
    const scale = Math.max((distance(metric[0], metric[9]) + distance(metric[5], metric[17])) * 0.5, 1e-5);
    const palm = palmPoints.reduce((p, index) => ({
      x: p.x + landmarks[index].x / palmPoints.length,
      y: p.y + landmarks[index].y / palmPoints.length,
    }), { x: 0, y: 0 });
    const reaches = fingers.map((finger) => fingerReach(metric, finger, scale));
    const extended = reaches.map((reach) => reach > 0);
    const extendedCount = extended.filter(Boolean).length;
    const contacts = fingers.map((finger) => distance(metric[4], metric[finger[2]]) / scale);
    const nearestFinger = contacts.indexOf(Math.min(...contacts));

    let pose = 'idle';
    if (extendedCount >= 4 && contacts[0] > 0.45) pose = 'open';
    else if (extended[0] && extendedCount === 1 && contacts[0] > 0.35) pose = 'point';
    else if (extendedCount === 0 && fingers.every((finger) => distance(metric[finger[2]], metric[0]) < scale * 1.5)) pose = 'fist';

    return {
      side, pose, x: clamp(1 - palm.x), y: clamp(palm.y),
      indexX: clamp(1 - landmarks[8].x), indexY: clamp(landmarks[8].y),
      pinchX: clamp(1 - (landmarks[4].x + landmarks[8].x) * 0.5),
      pinchY: clamp((landmarks[4].y + landmarks[8].y) * 0.5),
      pinch: clamp((contacts[0] - 0.15) / 1.35),
      thumbDistance: contacts[0], nearestFinger, fingerDistance: contacts[nearestFinger],
      reaches: [thumbReach(metric, scale, contacts[nearestFinger]), ...reaches],
      landmarks: landmarks.map(({ x, y, z }) => ({ x: 1 - x, y, z })),
    };
  }

  function mediaError(error) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return '浏览器未授予摄像头权限。可在地址栏允许后重试。';
    if (error.name === 'NotFoundError') return '没有找到摄像头。可以继续用鼠标和键盘。';
    if (error.name === 'NotReadableError' || error.name === 'AbortError') return '摄像头暂时不可用。关闭占用摄像头的应用后重试。';
    return '摄像头启动失败。可以重试，或继续用鼠标和键盘。';
  }

  function stopTracks(stream) {
    stream?.getTracks().forEach((track) => track.stop());
  }

  function closeDetector(detector) {
    try { detector?.close(); } catch { /* The delegate may already have been disposed. */ }
  }

  function preload(href, as) {
    if (!href) return;
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = as;
    link.href = href;
    link.crossOrigin = 'anonymous';
    document.head.append(link);
  }

  class SoundHands {
    constructor(previewVideo, { onStatus = () => {} } = {}) {
      this.video = previewVideo;
      this.onStatus = onStatus;
      this.stream = null;
      this.detector = null;
      this.delegate = null;
      this.runtime = null;
      this.runtimeRetry = 0;
      this.assets = null;
      this.modelRequest = null;
      this.wasmPreloaded = false;
      this.detectorWork = Promise.resolve();
      this.detectorCreating = false;
      this.detectorCreationExpired = false;
      this.pending = null;
      this.generation = 0;
      this.trackSerial = 0;
      this.status = 'off';
      this.resetFrames();
      window.addEventListener('pagehide', () => this.stop(), { passive: true });
    }

    get running() { return this.status === 'ready'; }
    get previewing() { return this.stream !== null && this.status !== 'requesting'; }

    resetFrames() {
      this.tracks = [];
      this.primary = null;
      this.lastFrame = -Infinity;
      this.lastVideoTime = -1;
      this.lastResult = empty;
      this.inferenceCost = 0;
    }

    notify(state, message) {
      this.status = state;
      this.onStatus(state, message);
    }

    start() {
      if (this.running) return Promise.resolve(true);
      if (this.pending) return this.pending;
      const generation = ++this.generation;
      const opening = this.previewing ? this.loadDetector(generation) : this.connect(generation);
      const pending = opening.finally(() => {
        if (this.pending === pending) this.pending = null;
      });
      this.pending = pending;
      return pending;
    }

    async connect(generation) {
      if (!navigator.mediaDevices?.getUserMedia) {
        this.notify('error', window.isSecureContext
          ? '此浏览器无法调用摄像头。可以用鼠标和键盘。'
          : '请在 HTTPS 或 localhost 打开页面后再启用摄像头。');
        return false;
      }

      this.notify('requesting', '请在浏览器中允许使用摄像头。');
      let stream;
      try {
        const request = navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30, max: 30 } },
        });
        void this.warm();
        stream = await request;
        if (generation !== this.generation) { stopTracks(stream); return false; }
        this.stream = stream;
        for (const track of stream.getVideoTracks()) {
          track.addEventListener('ended', () => {
            if (this.stream === stream) this.fail('摄像头已断开。可以重新开启。');
          }, { once: true });
        }
        this.video.muted = true;
        this.video.playsInline = true;
        this.video.srcObject = stream;
        await this.video.play();
      } catch (error) {
        if (generation === this.generation) this.fail(mediaError(error));
        return false;
      }

      if (generation !== this.generation) return false;
      return this.loadDetector(generation);
    }

    loadRuntime() {
      if (!this.runtime) {
        const runtimeUrl = new URL(`${visionUrl}/vision_bundle.mjs`);
        // A failed module import can be cached for the lifetime of the page.
        if (this.runtimeRetry) runtimeUrl.searchParams.set('retry', this.runtimeRetry);
        const loading = import(runtimeUrl.href).then(async ({ FilesetResolver, HandLandmarker }) => {
          const fileset = await FilesetResolver.forVisionTasks(`${visionUrl}/wasm`);
          return { HandLandmarker, fileset };
        });
        let timer;
        const deadline = new Promise((_, reject) => {
          timer = window.setTimeout(() => reject(new Error('Hand runtime request timed out')), runtimeTimeout);
        });
        this.runtime = Promise.race([loading, deadline]).catch((error) => {
          this.runtime = null;
          this.runtimeRetry++;
          throw error;
        }).finally(() => window.clearTimeout(timer));
      }
      return this.runtime;
    }

    async loadModel() {
      const controller = new AbortController();
      this.modelRequest = controller;
      const timer = window.setTimeout(() => controller.abort(), detectorTimeout);
      try {
        const response = await fetch(modelUrl, { signal: controller.signal });
        if (!response.ok) throw new Error(`Hand model request failed (${response.status})`);
        return new Uint8Array(await response.arrayBuffer());
      } finally {
        window.clearTimeout(timer);
        if (this.modelRequest === controller) this.modelRequest = null;
      }
    }

    cancelModelLoad() {
      const request = this.modelRequest;
      if (!request) return;
      this.modelRequest = null;
      this.assets = null;
      request.abort();
    }

    loadAssets() {
      if (!this.assets) {
        const runtime = this.loadRuntime().then((runtime) => {
          if (this.assets === assets && !this.wasmPreloaded) {
            preload(runtime.fileset.wasmLoaderPath, 'script');
            preload(runtime.fileset.wasmBinaryPath, 'fetch');
            this.wasmPreloaded = true;
          }
          return runtime;
        });
        const assets = Promise.all([runtime, this.loadModel()]).then(([runtime, modelAssetBuffer]) => ({ ...runtime, modelAssetBuffer })).catch((error) => {
          if (this.assets === assets) {
            this.assets = null;
            this.cancelModelLoad();
          }
          throw error;
        });
        this.assets = assets;
      }
      return this.assets;
    }

    prepareRuntime() {
      if (!navigator.mediaDevices?.getUserMedia) return Promise.resolve(false);
      return this.loadRuntime().then(() => true, () => false);
    }

    warm() {
      if (!navigator.mediaDevices?.getUserMedia) return Promise.resolve(false);
      return this.loadAssets().then(() => true, () => false);
    }

    async createDetector(generation, forceCpu, { HandLandmarker, fileset, modelAssetBuffer }) {
      if (generation !== this.generation) return null;
      let error;
      for (const delegate of (forceCpu ? ['CPU'] : ['GPU', 'CPU'])) {
        if (generation !== this.generation) return null;
        try {
          const detector = await HandLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetBuffer, delegate },
            runningMode: 'VIDEO', numHands: 2,
            minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.5,
          });
          if (generation !== this.generation) { closeDetector(detector); return null; }
          return { detector, delegate };
        } catch (cause) {
          error = cause;
        }
      }
      throw error;
    }

    async loadDetector(generation, forceCpu = false) {
      if (generation !== this.generation) return false;
      if (this.detectorCreationExpired) {
        this.trackingUnavailable('手势组件仍在加载。可以用鼠标和键盘，或刷新页面后重试。');
        return false;
      }
      this.notify('loading', '摄像头已开启，正在准备手势…');
      // MediaPipe's WASM loader uses shared globals during initialization.
      let assetsReady = false;
      const initialization = this.loadAssets().then((assets) => {
        assetsReady = true;
        if (generation !== this.generation) return null;
        const building = this.detectorWork.then(async () => {
          await new Promise((resolve) => window.setTimeout(resolve, 0));
          if (generation !== this.generation) return null;
          this.detectorCreating = true;
          try {
            return await this.createDetector(generation, forceCpu, assets);
          } finally {
            this.detectorCreating = false;
            this.detectorCreationExpired = false;
          }
        });
        this.detectorWork = building.then(() => {}, () => {});
        return building;
      });
      let timeout;
      const deadline = new Promise((resolve) => {
        timeout = window.setTimeout(() => resolve(null), detectorTimeout);
      });
      try {
        const result = await Promise.race([initialization, deadline]);
        if (generation !== this.generation) { closeDetector(result?.detector); return false; }
        if (!result) {
          if (!assetsReady) this.assets = null;
          this.detectorCreationExpired = this.detectorCreating;
          this.trackingUnavailable(this.detectorCreationExpired
            ? '手势组件加载超时。可以用鼠标和键盘，或刷新页面后重试。'
            : '手势识别加载超时。可以用鼠标和键盘，或重开摄像头再试。');
          return false;
        }
        this.detector = result.detector;
        this.delegate = result.delegate;
        this.resetFrames();
        this.notify('ready', '摄像头已开启。请把手放进画面。');
        return true;
      } catch {
        if (generation === this.generation) this.trackingUnavailable('手势识别暂时不可用。可以用鼠标和键盘，或重开摄像头再试。');
        return false;
      } finally {
        window.clearTimeout(timeout);
      }
    }

    release() {
      this.generation += 1;
      this.pending = null;
      this.cancelModelLoad();
      stopTracks(this.stream);
      this.stream = null;
      if (this.video.srcObject) this.video.srcObject = null;
      closeDetector(this.detector);
      this.detector = null;
      this.delegate = null;
      this.resetFrames();
    }

    stop() {
      this.release();
      this.notify('off', '摄像头未开启。');
    }

    fail(message) {
      this.release();
      this.notify('error', message);
    }

    trackingUnavailable(message) {
      this.generation += 1;
      this.cancelModelLoad();
      closeDetector(this.detector);
      this.detector = null;
      this.delegate = null;
      this.resetFrames();
      this.notify('preview', message);
    }

    sample(timestamp) {
      if (!this.running || !this.detector || document.hidden || this.video.readyState < 2) return empty;
      if (this.video.currentTime === this.lastVideoTime) {
        if (timestamp - this.lastFrame > frozenFrameTimeout && this.lastResult.active) {
          this.tracks = [];
          this.primary = null;
          this.lastResult = empty;
        }
        return this.lastResult;
      }
      // Sample each new 30 fps camera frame when inference fits comfortably in the frame budget.
      if (timestamp - this.lastFrame < Math.max(31, this.inferenceCost / 0.45)) return this.lastResult;
      this.lastFrame = timestamp;
      this.lastVideoTime = this.video.currentTime;
      try {
        const started = window.performance?.now();
        const result = this.detector.detectForVideo(this.video, timestamp);
        if (started !== undefined) this.inferenceCost += (window.performance.now() - started - this.inferenceCost) * 0.2;
        return this.trackHands(result, timestamp);
      } catch {
        if (this.delegate === 'GPU') {
          closeDetector(this.detector);
          this.detector = null;
          void this.loadDetector(this.generation, true);
        } else {
          this.trackingUnavailable('当前画面无法进行手势识别。可以用鼠标和键盘，或重开摄像头再试。');
        }
        return empty;
      }
    }

    trackHands(result, timestamp) {
      const aspect = this.video.videoWidth / Math.max(this.video.videoHeight, 1);
      const sides = result.handedness ?? result.handednesses ?? [];
      const available = this.tracks.filter((track) => timestamp - track.lastSeen < 300);
      const current = [];

      result.landmarks.forEach((points, index) => {
        if (points.length !== 21) return;
        const reported = sides[index]?.[0]?.categoryName?.toLowerCase();
        const side = reported === 'left' || reported === 'right' ? reported : 'unknown';
        const hand = describeHand(points, result.worldLandmarks?.[index], side, aspect);
        let matchDistance = 0.34;
        let matchIndex = -1;
        for (const [candidateIndex, candidate] of available.entries()) {
          const gap = Math.hypot(hand.x - candidate.x, hand.y - candidate.y) + (candidate.side === hand.side ? 0 : 0.12);
          if (gap < matchDistance) { matchDistance = gap; matchIndex = candidateIndex; }
        }
        const track = matchIndex >= 0 ? available.splice(matchIndex, 1)[0] : {
          id: ++this.trackSerial,
          x: hand.x, y: hand.y, indexX: hand.indexX, indexY: hand.indexY,
          pinchX: hand.pinchX, pinchY: hand.pinchY, pinch: hand.pinch,
          lastSeen: timestamp, pose: 'idle', candidate: 'idle', poseSince: timestamp,
          pinched: false, pinchCandidateSince: null,
          contact: -1, pendingContact: -1, contactSince: timestamp,
          fingerMask: 0, fingerCandidates: 0, fingerChangedAt: new Float64Array(5),
        };
        const elapsed = timestamp - track.lastSeen;
        const palmTravel = Math.hypot(hand.x - track.x, hand.y - track.y);
        const tipTravel = Math.hypot(hand.pinchX - track.pinchX, hand.pinchY - track.pinchY);
        const palmAmount = 1 - Math.exp(-elapsed / (37 - 18 * clamp(palmTravel / 0.12)));
        const tipAmount = 1 - Math.exp(-elapsed / (31 - 15 * clamp(tipTravel / 0.085)));
        for (const property of ['x', 'y']) track[property] += (hand[property] - track[property]) * palmAmount;
        for (const property of ['indexX', 'indexY', 'pinchX', 'pinchY']) track[property] += (hand[property] - track[property]) * tipAmount;
        track.pinch += (hand.pinch - track.pinch) * (1 - Math.exp(-elapsed / 38));
        track.side = hand.side;
        track.lastSeen = timestamp;
        track.landmarks = hand.landmarks;
        settleFingers(track, hand.reaches, timestamp, matchIndex >= 0);

        let poseChanged = false;
        if (track.candidate !== hand.pose) { track.candidate = hand.pose; track.poseSince = timestamp; }
        if (timestamp - track.poseSince >= 52 && track.pose !== hand.pose) { track.pose = hand.pose; poseChanged = true; }

        const pinchCandidate = hand.pose !== 'fist' && hand.thumbDistance < (track.pinched ? 0.43 : 0.31);
        track.pinchCandidateSince = pinchCandidate ? track.pinchCandidateSince ?? timestamp : null;
        const pinched = pinchCandidate && (track.pinched || hand.thumbDistance < 0.21 || timestamp - track.pinchCandidateSince >= 27);
        const newPinch = pinched && !track.pinched;
        track.pinched = pinched;

        const contact = hand.fingerDistance < 0.25 && hand.pose !== 'fist' ? hand.nearestFinger : -1;
        if (track.pendingContact !== contact) { track.pendingContact = contact; track.contactSince = timestamp; }
        let pad = -1;
        if (timestamp - track.contactSince >= 36 && track.contact !== contact) { track.contact = contact; pad = contact; }

        current.push({ track, poseChanged, newPinch, pad });
      });

      this.tracks = current.map(({ track }) => track).concat(available);
      if (!current.length) {
        this.lastResult = empty;
        return { ...empty, fresh: true };
      }

      const primary = current.find(({ track }) => track === this.primary)
        ?? current.find(({ track }) => track.side === 'right') ?? current[0];
      this.primary = primary.track;
      const ordered = [primary, ...current.filter((entry) => entry !== primary)];
      const hands = ordered.map(({ track }) => ({
        trackId: track.id, side: track.side, x: track.x, y: track.y, indexX: track.indexX, indexY: track.indexY,
        pinchX: track.pinchX, pinchY: track.pinchY, pinched: track.pinched,
        pinch: track.pinch, open: track.pose === 'open', fist: track.pose === 'fist', point: track.pose === 'point',
        poseCandidate: track.candidate,
        landmarks: track.landmarks, fingerMask: track.fingerMask,
      }));
      this.lastResult = { ...empty, ...hands[0], hands, active: true };
      const secondaryPad = ordered.length > 1 ? ordered.find(({ track }) => track.side === 'left')?.pad ?? -1 : -1;
      return {
        ...this.lastResult,
        newOpen: primary.poseChanged && hands[0].open,
        newFist: primary.poseChanged && hands[0].fist,
        newPoint: primary.poseChanged && hands[0].point,
        newPinch: primary.newPinch,
        pads: secondaryPad >= 0 ? [secondaryPad] : empty.pads,
        fresh: true,
      };
    }
  }

  window.SoundHands = SoundHands;
})();
