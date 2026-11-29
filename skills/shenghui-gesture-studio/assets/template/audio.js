(() => {
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const createMeter = () => ({ bands: new Float32Array(32), bass: 0, mid: 0, treble: 0, energy: 0, bassFloor: 0, previousBass: 0, lastBeatAt: -1 });
  const initialPattern = [
    [0, 6, 8, 10],
    [4, 12],
    [12, 15],
    [0, 2, 4, 6, 8, 10, 12, 14],
  ];
  const demoPatterns = {
    music: [[0, 4, 8, 12], [4, 12], [], []],
    video: [[0, 8, 11], [4, 12], [14], [2, 7, 10, 14]],
  };
  const videoChords = [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]];
  const holidayChords = [
    [43, [55, 59, 62, 64]], // G6
    [40, [55, 59, 62, 67]], // Em7
    [36, [52, 55, 59, 60]], // Cmaj7
    [38, [54, 57, 62, 64]], // Dadd9
  ];
  const holidayPhrases = [
    [[0, 79], [3, 76], [6, 74], [10, 71], [14, 74]],
    [[0, 76], [4, 83], [7, 81], [11, 79]],
    [[0, 76], [2, 79], [6, 72], [9, 74], [13, 76]],
    [[0, 81], [5, 78], [8, 76], [12, 74]],
    [[0, 79], [3, 76], [6, 74], [10, 71], [14, 74]],
    [[0, 76], [5, 83], [8, 86], [11, 83]],
    [[0, 84], [3, 79], [7, 76], [10, 74], [13, 76]],
    [[0, 81], [5, 78], [8, 74], [12, 79]],
  ];
  const bellPartials = [
    [0, 0.095, 0.56],
    [12.02, 0.032, 0.31],
    [17.62, 0.014, 0.19],
    [24.38, 0.008, 0.11],
  ];
  const glideScale = [55, 57, 59, 62, 64, 67, 69, 71, 74, 76, 79];
  const glideTimbres = {
    flute: { partials: [0, 1, 0.14, 0.085, 0.023, 0.06, 0.012, 0.024, 0.006, 0.007], cutoff: 2400, level: 0.91, attack: 0.026 },
    sheng: { partials: [0, 1, 0.31, 0.195, 0.093, 0.080, 0.03, 0.025, 0.009, 0.006], cutoff: 1900, level: 0.92, attack: 0.033 },
  };

  class SoundAudio {
    constructor() {
      this.volume = 0.72;
      this.bpm = 104;
      this.pattern = initialPattern.map((positions) => Array.from({ length: 16 }, (_, step) => positions.includes(step)));
      this.mediaSources = new WeakMap();
      this.timeline = [];
      this.beatTimes = [];
      this.loopRevision = 0;
      this.spectrum = { bands: new Float32Array(32), waveform: new Float32Array(256), bass: 0, mid: 0, treble: 0, energy: 0, hit: 0 };
      this.outputMeter = createMeter();
      this.microphoneRevision = 0;
      this.lastAnalysisAt = 0;
      this.lastVoiceFrequency = 0;
      this.lastVoiceGain = 0;
      this.glideNote = null;
      this.glideReleasedAt = -Infinity;
      this.glideTimbre = 'flute';
      this.fingerVoices = new Map();
      window.addEventListener?.('pagehide', () => this.stopMicrophone());
      window.document?.addEventListener('visibilitychange', () => {
        if (window.document.hidden) this.stopMicrophone();
      });
    }

    createGraph() {
      if (this.context) return this.context;
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) throw new Error('此浏览器不支持实时音频合成。');
      const context = new AudioContextClass();
      this.context = context;
      this.bus = context.createGain();
      this.loopBus = context.createGain();
      this.loopBus.gain.value = 0;
      this.loopBus.connect(this.bus);
      this.analyser = context.createAnalyser();
      this.analyser.fftSize = 2048;
      this.analyser.smoothingTimeConstant = 0.76;
      this.bus.connect(this.analyser);
      this.master = context.createGain();
      this.master.gain.value = this.volume;
      this.analyser.connect(this.master);
      const limiter = this.output = context.createDynamicsCompressor();
      limiter.threshold.value = -11;
      limiter.knee.value = 15;
      limiter.ratio.value = 8;
      limiter.attack.value = 0.005;
      limiter.release.value = 0.16;
      this.master.connect(limiter);
      limiter.connect(context.destination);
      this.frequencyData = new Float32Array(this.analyser.frequencyBinCount);
      this.waveformData = new Float32Array(this.analyser.fftSize);
      const hzPerBin = context.sampleRate / this.analyser.fftSize;
      this.bandBins = Array.from({ length: this.spectrum.bands.length }, (_, index) => {
        const low = 44 * (14000 / 44) ** (index / 32);
        const high = 44 * (14000 / 44) ** ((index + 1) / 32);
        const start = clamp(Math.floor(low / hzPerBin), 1, this.frequencyData.length - 1);
        const end = clamp(Math.ceil(high / hzPerBin), start + 1, this.frequencyData.length);
        return [start, end];
      });
      this.noise = context.createBuffer(1, Math.ceil(context.sampleRate * 0.65), context.sampleRate);
      const channel = this.noise.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
      return context;
    }

    async enable() {
      const context = this.createGraph();
      if (context.state !== 'running') await context.resume();
      return context;
    }

    attach(element) {
      if (element === this.mediaElement || (!element && !this.mediaElement)) return;
      let source = null;
      if (element) {
        this.createGraph();
        source = this.mediaSources.get(element);
        if (!source) {
          source = this.context.createMediaElementSource(element);
          this.mediaSources.set(element, source);
        }
      }
      if (this.mediaSource) this.mediaSource.disconnect();
      this.mediaElement = element || null;
      this.mediaSource = source;
      if (source) source.connect(this.bus);
      this.outputMeter.bassFloor = 0;
      this.outputMeter.previousBass = 0;
    }

    isMicrophoneActive() {
      return Boolean(this.microphone?.stream.getAudioTracks().some((track) => track.readyState === 'live'));
    }

    async startMicrophone() {
      if (this.isMicrophoneActive()) return true;
      if (this.microphoneRequest) return this.microphoneRequest;
      const mediaDevices = window.navigator?.mediaDevices;
      if (!mediaDevices?.getUserMedia) throw new Error('此页面无法访问麦克风，请使用支持麦克风的安全网页。');
      this.stopMicrophone();
      const revision = this.microphoneRevision;
      const context = this.createGraph();
      const ready = this.enable().then(() => null, (error) => error);
      const request = (async () => {
        let stream;
        try {
          stream = await mediaDevices.getUserMedia({
            video: false,
            audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          });
          if (revision !== this.microphoneRevision || window.document?.hidden) return false;
          const audioError = await ready;
          if (audioError) throw audioError;
          if (revision !== this.microphoneRevision || window.document?.hidden) return false;

          const source = context.createMediaStreamSource(stream);
          const analyser = context.createAnalyser();
          analyser.fftSize = this.analyser.fftSize;
          analyser.smoothingTimeConstant = 0.5;
          source.connect(analyser);
          // Leave the analyser output unconnected to keep input out of playback and recordings.
          const microphone = { stream, source, analyser, meter: createMeter() };
          this.microphone = microphone;
          stream.getAudioTracks().forEach((track) => track.addEventListener('ended', () => {
            if (this.microphone === microphone && !this.isMicrophoneActive()) this.stopMicrophone();
          }, { once: true }));
          return true;
        } catch (error) {
          if (revision !== this.microphoneRevision) return false;
          throw error;
        } finally {
          if (stream && this.microphone?.stream !== stream) stream.getTracks().forEach((track) => track.stop());
        }
      })();
      this.microphoneRequest = request;
      try {
        return await request;
      } finally {
        if (this.microphoneRequest === request) this.microphoneRequest = null;
      }
    }

    stopMicrophone() {
      this.microphoneRevision++;
      this.microphoneRequest = null;
      const microphone = this.microphone;
      if (!microphone) return;
      this.microphone = null;
      microphone.source.disconnect();
      microphone.stream.getTracks().forEach((track) => track.stop());
    }

    setVolume(value) {
      if (!Number.isFinite(Number(value))) return;
      this.volume = clamp(Number(value), 0, 1);
      this.master?.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.025);
    }

    async startRecording() {
      const context = await this.enable();
      if (this.recording?.recorder.state === 'recording') return;
      if (this.recording) await this.recording.finished;
      if (this.recording?.recorder.state === 'recording') return;
      const RecorderClass = window.MediaRecorder;
      if (!RecorderClass || !context.createMediaStreamDestination) {
        throw new Error('此浏览器不支持录制声音，请使用 Chrome 或 Edge。');
      }

      const destination = context.createMediaStreamDestination();
      const supported = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(
        (type) => RecorderClass.isTypeSupported?.(type),
      );
      let recorder;
      try {
        recorder = supported ? new RecorderClass(destination.stream, { mimeType: supported }) : new RecorderClass(destination.stream);
      } catch {
        recorder = new RecorderClass(destination.stream);
      }
      const session = { recorder, chunks: [], error: null };
      let finish;
      session.finished = new Promise((resolve) => { finish = resolve; });
      let finished = false;
      const close = () => {
        if (finished) return;
        finished = true;
        this.output.disconnect(destination);
        destination.stream.getTracks().forEach((track) => track.stop());
        if (this.recording === session) this.recording = null;
        const type = recorder.mimeType || session.chunks[0]?.type || '';
        finish(new Blob(session.chunks, { type }));
      };
      recorder.addEventListener('dataavailable', ({ data }) => {
        if (data.size) session.chunks.push(data);
      });
      recorder.addEventListener('error', (event) => {
        session.error = event.error || new Error('音频录制中断。');
        close();
      });
      recorder.addEventListener('stop', close, { once: true });
      this.output.connect(destination);
      this.recording = session;
      try {
        recorder.start();
      } catch (error) {
        close();
        throw error;
      }
    }

    async stopRecording() {
      const session = this.recording;
      if (!session) return new Blob();
      if (session.recorder.state !== 'inactive') session.recorder.stop();
      const recording = await session.finished;
      if (session.error) throw session.error;
      return recording;
    }

    setBpm(value) {
      if (Number.isFinite(Number(value))) this.bpm = clamp(Number(value), 45, 200);
    }

    setStep(track, step, enabled) {
      if (Number.isInteger(step) && step >= 0 && step < 16 && this.pattern[track]) {
        this.pattern[track][step] = Boolean(enabled);
      }
    }

    getPattern() {
      return this.pattern.map((track) => [...track]);
    }

    getStep() {
      if (!this.loopTimer) return -1;
      const now = this.context.currentTime;
      for (let index = this.timeline.length - 1; index >= 0; index--) {
        if (this.timeline[index].at <= now) return this.timeline[index].step;
      }
      return -1;
    }

    async setLoop(playing, bpm = this.bpm, mode = 'music') {
      const revision = ++this.loopRevision;
      this.setBpm(bpm);
      if (this.loopTimer) clearInterval(this.loopTimer);
      this.loopTimer = null;
      this.timeline.length = 0;
      this.beatTimes.length = 0;
      if (this.loopBus) {
        const now = this.context.currentTime;
        this.loopBus.gain.cancelScheduledValues(now);
        this.loopBus.gain.setTargetAtTime(0, now, 0.012);
      }
      if (!playing) return;
      const context = await this.enable();
      if (revision !== this.loopRevision) return;
      // A fresh bus keeps any already scheduled notes from the previous source muted.
      const priorBus = this.loopBus;
      this.loopBus = context.createGain();
      this.loopBus.gain.value = mode === 'video' ? 0.68 : 0.84;
      this.loopBus.connect(this.bus);
      setTimeout(() => priorBus.disconnect(), 45);
      this.loopMode = mode;
      this.nextStep = 0;
      this.nextTime = context.currentTime + 0.04;
      this.loopTimer = setInterval(() => this.scheduleLoop(), 25);
      this.scheduleLoop();
    }

    scheduleLoop() {
      const now = this.context.currentTime;
      if (now - this.nextTime > 0.16) this.nextTime = now + 0.03;
      while (this.timeline.length > 1 && this.timeline[1].at < now) this.timeline.shift();
      while (this.beatTimes.length && this.beatTimes[0].at < now - 1.2) this.beatTimes.shift();
      while (this.nextTime < now + 0.10) {
        const index = this.nextStep % 16;
        const at = Math.max(this.nextTime, now);
        const demo = demoPatterns[this.loopMode] || demoPatterns.music;
        const instrument = this.loopMode === 'instrument';
        const holiday = this.loopMode === 'music';
        const stepSeconds = 60 / this.bpm / 4;
        this.timeline.push({ at, step: index });
        for (let track = 0; track < 4; track++) {
          const enabled = instrument ? this.pattern[track][index] : demo[track].includes(index);
          const level = holiday ? (track === 0 ? 0.56 : 0.31) : 0.75;
          if (enabled) this.drum(track, at, this.loopBus, level);
        }
        const bar = Math.floor(this.nextStep / 16);
        if (holiday) this.holidayNotes(index, at, stepSeconds, bar);
        else if (!instrument) this.videoNotes(index, at, stepSeconds, bar);
        this.nextTime += stepSeconds;
        this.nextStep++;
      }
    }

    videoNotes(step, at, stepSeconds, bar) {
      const chord = videoChords[bar % videoChords.length];
      if (step % 8 === 0) {
        this.tone(chord[0] - 12, at, stepSeconds * 6, 0.14, 'triangle', this.loopBus);
      }
      if (step === 0) {
        chord.slice(2).forEach((midi) => this.tone(midi, at, stepSeconds * 13, 0.036, 'triangle', this.loopBus, 0.13));
      }
    }

    holidayNotes(step, at, stepSeconds, bar) {
      const bus = this.loopBus;
      const [root, voicing] = holidayChords[bar % holidayChords.length];
      if (step % 8 === 0) {
        this.tone(root, at, stepSeconds * 5.7, 0.13, 'triangle', bus, 0.025);
      }
      if (step === 0) {
        voicing.forEach((midi, index) => this.tone(midi, at + index * 0.012, stepSeconds * 13, 0.031, 'sine', bus, 0.09));
      }
      const note = holidayPhrases[bar % holidayPhrases.length].find(([index]) => index === step);
      if (note) {
        const accent = step === 0 ? 1 : 0.78;
        for (const [offset, gain, tail] of bellPartials) {
          this.tone(note[1] + offset, at, tail, gain * accent, 'sine', bus, 0.004);
        }
      }
      if (step % 2 === 0) {
        const accent = step % 4 === 0 ? 0.78 : 1;
        const flick = at + (step % 4 === 0 ? 0.014 : 0.023);
        this.noiseHit(flick, bus, 0.083, accent * 0.048, 'bandpass', 6500);
        this.tone(99 + (step % 8 === 6 ? 1.3 : 0), flick, 0.077, accent * 0.014, 'sine', bus, 0.002);
        this.tone(105.7, flick + 0.012, 0.064, accent * 0.009, 'sine', bus, 0.002);
      }
    }

    tone(midi, at, duration, level, type, bus, attack = 0.013) {
      const osc = this.context.createOscillator();
      const gain = this.context.createGain();
      osc.type = type;
      osc.frequency.value = midiToHz(midi);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(level, at + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.03, duration));
      osc.connect(gain).connect(bus);
      osc.start(at);
      osc.stop(at + Math.max(attack + 0.03, duration) + 0.012);
    }

    fingerNote(midi) {
      const context = this.context;
      if (context?.state !== 'running' || !Number.isFinite(midi)) return false;
      if (!this.fingerWave) {
        // The fundamental and two quiet overtones form the body of a struck electric piano note.
        this.fingerWave = context.createPeriodicWave(new Float32Array(5), Float32Array.of(0, 1, 0.18, 0.08, 0.026));
      }
      const at = context.currentTime + 0.003;
      const voice = context.createGain();
      voice.connect(this.bus);
      // Shorten the previous note of this pitch so quick repeats stay distinct.
      this.fingerVoices.get(midi)?.gain.setTargetAtTime(0, at, 0.011);
      this.fingerVoices.set(midi, voice);

      const body = context.createOscillator();
      const envelope = context.createGain();
      body.setPeriodicWave(this.fingerWave);
      body.frequency.value = midiToHz(midi);
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.exponentialRampToValueAtTime(0.142, at + 0.006);
      envelope.gain.exponentialRampToValueAtTime(0.047, at + 0.077);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.36);
      body.connect(envelope).connect(voice);
      body.onended = () => {
        voice.disconnect();
        if (this.fingerVoices.get(midi) === voice) this.fingerVoices.delete(midi);
      };
      this.tone(midi + 12.07, at, 0.105, 0.028, 'sine', voice, 0.005);
      body.start(at);
      body.stop(at + 0.372);
      return true;
    }

    async tap(track) {
      if (!Number.isInteger(track) || track < 0 || track > 3) return;
      const context = this.context?.state === 'running' ? this.context : await this.enable();
      this.drum(track, context.currentTime + 0.006, this.bus, 0.92);
    }

    drum(track, at, bus, level) {
      const context = this.context;
      let insertAt = this.beatTimes.length;
      while (insertAt && this.beatTimes[insertAt - 1].at > at) insertAt--;
      this.beatTimes.splice(insertAt, 0, { at, strength: track === 0 ? 1 : track === 3 ? 0.3 : 0.63 });
      if (track === 0) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        osc.frequency.setValueAtTime(145, at);
        osc.frequency.exponentialRampToValueAtTime(43, at + 0.10);
        gain.gain.setValueAtTime(level * 0.67, at);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
        osc.connect(gain).connect(bus);
        osc.start(at);
        osc.stop(at + 0.29);
        return;
      }
      if (track === 1) {
        this.noiseHit(at, bus, 0.16, level * 0.32, 'bandpass', 1950);
        this.tone(56, at, 0.085, level * 0.1, 'triangle', bus, 0.004);
      } else if (track === 2) {
        for (let index = 0; index < 3; index++) {
          this.noiseHit(at + index * 0.011, bus, index === 2 ? 0.13 : 0.035, level * 0.17, 'bandpass', 1300);
        }
      } else {
        this.noiseHit(at, bus, 0.075, level * 0.17, 'highpass', 7600);
      }
    }

    noiseHit(at, bus, duration, level, type, frequency) {
      const context = this.context;
      const noise = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      noise.buffer = this.noise;
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = 0.8;
      gain.gain.setValueAtTime(level, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      noise.connect(filter).connect(gain).connect(bus);
      noise.start(at, Math.random() * 0.22);
      noise.stop(at + duration + 0.01);
    }

    setGlideTimbre(timbre) {
      if (!Object.hasOwn(glideTimbres, timbre) || this.glideTimbre === timbre) return;
      this.glideTimbre = timbre;
      if (!this.glideMix) return;
      const now = this.context.currentTime;
      for (const [name, gain] of Object.entries(this.glideMix)) {
        gain.gain.setTargetAtTime(name === timbre ? glideTimbres[name].level : 0, now, 0.018);
      }
    }

    createGlideVoice(context) {
      const now = context.currentTime;
      this.voiceGain = context.createGain();
      this.voiceGain.gain.value = 0;
      this.voiceGain.connect(this.bus);

      // Both timbres follow one pitch envelope so a crossfade never changes the note.
      const pitch = context.createConstantSource();
      this.voiceFrequency = pitch.offset;
      this.voiceFrequency.value = 440;
      this.glideMix = {};
      for (const [name, { partials, cutoff, level }] of Object.entries(glideTimbres)) {
        const oscillator = context.createOscillator();
        oscillator.frequency.value = 0;
        oscillator.setPeriodicWave(context.createPeriodicWave(new Float32Array(partials.length), Float32Array.from(partials)));
        pitch.connect(oscillator.frequency);

        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = cutoff;
        filter.Q.value = -4;
        const mix = this.glideMix[name] = context.createGain();
        mix.gain.value = name === this.glideTimbre ? level : 0;
        oscillator.connect(filter).connect(mix).connect(this.voiceGain);
        if (name === 'flute') this.addFluteAir(context, oscillator, filter, now);
        else this.addShengBreath(context, filter, now);
        oscillator.start(now);
      }
      pitch.start(now);
    }

    addFluteAir(context, oscillator, output, now) {
      const air = context.createBufferSource();
      air.buffer = this.noise;
      air.loop = true;
      const airBand = context.createBiquadFilter();
      airBand.type = 'bandpass';
      airBand.frequency.value = 1450;
      airBand.Q.value = 0.72;
      const airLevel = context.createGain();
      airLevel.gain.value = 0.15;
      air.connect(airBand).connect(airLevel).connect(output);
      air.start(now);

      const vibrato = context.createOscillator();
      vibrato.frequency.value = 5.15;
      const depth = context.createGain();
      depth.gain.value = 7;
      vibrato.connect(depth).connect(oscillator.detune);
      vibrato.start(now);
    }

    addShengBreath(context, filter, now) {
      this.shengCutoff = filter.frequency;
      this.lastShengCutoff = filter.frequency.value;
      // Vary reed brightness gently, without wobbling the held pitch.
      const breath = context.createOscillator();
      const depth = context.createGain();
      breath.frequency.value = 1.35;
      depth.gain.value = 85;
      breath.connect(depth).connect(this.shengCutoff);
      breath.start(now);
    }

    voice({ midi, volume, active }) {
      const context = this.context;
      if (context?.state !== 'running') return 0;
      const now = context.currentTime;
      if (!active) {
        if (this.lastVoiceGain !== 0) {
          this.voiceGain.gain.setTargetAtTime(0, now, 0.032);
          this.lastVoiceGain = 0;
        }
        if (this.glideNote !== null) {
          this.glideNote = null;
          this.glideReleasedAt = now;
        }
        return 0;
      }
      if (!this.voiceGain) this.createGlideVoice(context);

      const pitch = clamp(Number.isFinite(midi) ? midi : 67, glideScale[0], glideScale[glideScale.length - 1]);
      const starting = this.glideNote === null;
      const nearest = glideScale.reduce((closest, note) => Math.abs(note - pitch) < Math.abs(closest - pitch) ? note : closest);
      // Hysteresis keeps small tracking movements near a note boundary from flipping between two pitches.
      if (starting || Math.abs(pitch - nearest) + 0.45 < Math.abs(pitch - this.glideNote)) this.glideNote = nearest;
      const bend = clamp((pitch - this.glideNote) * 0.25, -0.22, 0.22);
      const frequency = midiToHz(this.glideNote + bend);
      if (Math.abs(this.lastVoiceFrequency - frequency) > 0.15) {
        if (starting && now - this.glideReleasedAt > 0.15) {
          this.voiceFrequency.cancelScheduledValues(now);
          this.voiceFrequency.setValueAtTime(frequency, now);
        } else {
          this.voiceFrequency.setTargetAtTime(frequency, now, 0.039);
        }
        this.lastVoiceFrequency = frequency;
      }
      const breathPressure = clamp(Number(volume) || 0, 0, 1);
      const cutoff = 1480 + breathPressure * 740 - Math.max(0, this.glideNote - 67) * 34;
      if (Math.abs(this.lastShengCutoff - cutoff) > 12) {
        this.shengCutoff.setTargetAtTime(cutoff, now, 0.06);
        this.lastShengCutoff = cutoff;
      }
      const gain = breathPressure * (0.23 - (this.glideNote - 55) * 0.002);
      if (Math.abs(this.lastVoiceGain - gain) > 0.001 || (gain === 0 && this.lastVoiceGain !== 0)) {
        this.voiceGain.gain.setTargetAtTime(gain, now, gain < this.lastVoiceGain ? 0.038 : glideTimbres[this.glideTimbre].attack);
        this.lastVoiceGain = gain;
      }
      return frequency;
    }

    analyze() {
      const frame = this.spectrum;
      if (this.context?.state !== 'running') return frame;
      const now = this.context.currentTime;
      const dt = clamp(now - this.lastAnalysisAt, 0.001, 0.12);
      this.lastAnalysisAt = now;
      const output = this.outputMeter;
      const microphone = this.microphone;
      const musicHit = this.readMeter(this.analyser, output, now, dt);
      const micHit = microphone ? this.readMeter(microphone.analyser, microphone.meter, now, dt) : 0;
      const mic = microphone?.meter;
      for (let index = 0; index < frame.bands.length; index++) {
        frame.bands[index] = Math.max(output.bands[index], mic?.bands[index] ?? 0);
      }
      frame.bass = Math.max(output.bass, mic?.bass ?? 0);
      frame.mid = Math.max(output.mid, mic?.mid ?? 0);
      frame.treble = Math.max(output.treble, mic?.treble ?? 0);
      frame.energy = Math.max(output.energy, mic?.energy ?? 0);
      frame.hit = Math.max(frame.hit * Math.exp(-dt * 8.8), musicHit, micHit);
      while (this.beatTimes.length && this.beatTimes[0].at <= now) {
        const beat = this.beatTimes.shift();
        frame.hit = Math.max(frame.hit, beat.strength * Math.exp((beat.at - now) * 8.8));
      }
      const waveSource = microphone && output.energy < 0.016 ? microphone.analyser : this.analyser;
      waveSource.getFloatTimeDomainData(this.waveformData);
      const stride = this.waveformData.length / frame.waveform.length;
      for (let index = 0; index < frame.waveform.length; index++) {
        frame.waveform[index] = clamp(this.waveformData[index * stride], -1, 1);
      }
      return frame;
    }

    readMeter(analyser, meter, now, dt) {
      analyser.getFloatFrequencyData(this.frequencyData);
      let bass = 0;
      let mid = 0;
      let treble = 0;
      const smoothing = 1 - Math.exp(-dt * 18);
      for (let index = 0; index < 32; index++) {
        const [start, end] = this.bandBins[index];
        let highest = -110;
        for (let bin = start; bin < end; bin++) highest = Math.max(highest, this.frequencyData[bin]);
        const level = clamp((highest + 78) / 52, 0, 1) ** 1.32;
        meter.bands[index] += (level - meter.bands[index]) * smoothing;
        if (index < 9) bass += level / 9;
        else if (index < 21) mid += level / 12;
        else treble += level / 11;
      }
      meter.bass += (bass - meter.bass) * smoothing;
      meter.mid += (mid - meter.mid) * smoothing;
      meter.treble += (treble - meter.treble) * smoothing;
      meter.energy = meter.bass * 0.48 + meter.mid * 0.36 + meter.treble * 0.16;
      let hit = 0;
      const rise = bass - meter.previousBass;
      if (bass > 0.18 && bass > meter.bassFloor * 1.21 && rise > 0.011 && now - meter.lastBeatAt > 0.17) {
        hit = clamp(0.45 + (bass - meter.bassFloor) * 1.95, 0, 1);
        meter.lastBeatAt = now;
      }
      meter.bassFloor += (bass - meter.bassFloor) * (1 - Math.exp(-dt * 1.8));
      meter.previousBass = bass;
      return hit;
    }
  }

  window.SoundAudio = SoundAudio;
})();
