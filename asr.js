'use strict';
// 음성 인식 엔진: 앱이 직접 녹음하고(getUserMedia), 아이폰 안에서 Whisper로 글자로 바꿔요.
// Safari 기본 음성 인식(webkitSpeechRecognition)은 아이폰에서 한 번 쓰고 나면 마이크·스피커를 붙잡고 놓지 않는 문제가 있어서 쓰지 않아요.
window.ASR = (() => {
  const base = new URL('./', location.href).href;
  let asrP = null, ready = false, lastPct = 0, model = 'whisper-base.en';
  // base: 더 정확 (약 77MB), tiny: 더 빠름 (약 41MB)
  function setModel(m) { if (m && m !== model) { model = m; asrP = null; ready = false; lastPct = 0; } }
  // 녹음용 오디오 처리기는 하나만 만들어서 계속 써요.
  // 아이폰은 화면을 누르지 않은 상태(운전 모드의 두 번째 질문부터)에서 새로 만든 처리기를 '일시정지'로 둬서 소리가 안 들어와요.
  let shared = null;
  function prime() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!shared || shared.state === 'closed') shared = new AC();
      if (shared.state !== 'running') shared.resume();
    } catch {}
    return shared;
  }
  const listeners = new Set();
  function onProgress(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  // 모델 불러오기 (처음 한 번 약 60MB를 받고, 그 뒤로는 휴대폰에 저장된 걸 써요)
  function load() {
    if (asrP) return asrP;
    asrP = (async () => {
      const { pipeline, env } = await import(base + 'vendor/transformers.min.js');
      env.allowRemoteModels = false;
      env.allowLocalModels = true;
      env.localModelPath = base + 'models/';
      env.backends.onnx.wasm.wasmPaths = base + 'vendor/';
      env.backends.onnx.wasm.numThreads = 1;
      const files = {};
      const asr = await pipeline('automatic-speech-recognition', model, {
        dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
        device: 'wasm',
        progress_callback: p => {
          if (p.status === 'progress' && p.file) {
            files[p.file] = [p.loaded || 0, p.total || 0];
            const v = Object.values(files), loaded = v.reduce((a, x) => a + x[0], 0), total = v.reduce((a, x) => a + x[1], 0);
            const pct = total ? Math.round(loaded / total * 100) : 0;
            if (pct !== lastPct) { lastPct = pct; listeners.forEach(f => f(pct)); }
          }
        }
      });
      // 첫 실행은 느려서, 조용한 소리로 한 번 미리 돌려둬요
      try { await asr(new Float32Array(16000)); } catch {}
      ready = true; listeners.forEach(f => f(100));
      return asr;
    })().catch(e => { asrP = null; throw e; });
    return asrP;
  }

  async function transcribe(pcm16k) {
    const asr = await load();
    const r = await asr(pcm16k);
    return String(r && r.text || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
      .replace(/\b(\w+)(?:[-\s,.!?"]+\1\b){3,}/gi, '$1') // Whisper가 같은 말을 되풀이하는 오류 정리
      .replace(/\s+/g, ' ').trim();
  }

  // 녹음: 목소리가 시작되면 모으고, 조용해지면 끝내요
  // opts: { waitMs, maxMs, silenceMs, expectWords, onState, onLevel } → { pcm (16kHz Float32Array) | null, speechAt, speechMs }
  function record(opts) {
    const { waitMs = 9000, maxMs = 30000, silenceMs = 1600, expectWords = 0, onState, log = () => {} } = opts;
    let stream = null, ctx = null, proc = null, src = null, sink = null, done = false, resolveFn;
    const chunks = [];
    let sr = 48000, floor = 0, thr = 0, peak = 0, voiceLvl = 0, speechStartIdx = -1, lastVoiceAt = 0, speechAt = 0;
    const t0 = performance.now();
    const p = new Promise(r => resolveFn = r);
    let waitT = null, maxT = null;

    const cleanup = () => {
      clearTimeout(waitT); clearTimeout(maxT);
      try { proc && (proc.onaudioprocess = null); proc && proc.disconnect(); src && src.disconnect(); sink && sink.disconnect(); } catch {}
      try { stream && stream.getTracks().forEach(t => t.stop()); } catch {}  // 마이크를 확실히 놓아요
      log(`mic off (loudest ${peak.toFixed(3)}, noise ${floor.toFixed(3)}, voice line ${thr.toFixed(3)})`);
    };
    const finish = (keep = true) => {
      if (done) return; done = true;
      cleanup();
      if (!keep || speechStartIdx < 0) return resolveFn({ pcm: null, speechAt: 0, speechMs: 0 });
      // 말 시작 0.35초 전부터 끝까지
      const pre = Math.max(0, speechStartIdx - Math.ceil(0.35 * sr / 4096));
      const parts = chunks.slice(pre);
      let n = 0; parts.forEach(c => n += c.length);
      const all = new Float32Array(n); let o = 0; parts.forEach(c => { all.set(c, o); o += c.length; });
      resolveFn({ pcm: resample(all, sr, 16000), speechAt: speechAt - t0, speechMs: lastVoiceAt - speechAt });
    };

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      } catch (e) {
        log('mic error ' + (e && e.name));
        done = true;
        return resolveFn({ error: e && e.name === 'NotAllowedError' ? 'not-allowed' : e && e.name === 'NotReadableError' ? 'audio-capture' : 'mic-failed', pcm: null });
      }
      if (done) { try { stream.getTracks().forEach(t => t.stop()); } catch {} return; }
      log('mic on');
      ctx = prime();
      try { if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise(r => setTimeout(r, 800))]); } catch {}
      log('audio ' + ctx.state);
      sr = ctx.sampleRate;
      src = ctx.createMediaStreamSource(stream);
      proc = ctx.createScriptProcessor(4096, 1, 1);
      sink = ctx.createGain(); sink.gain.value = 0; // 소리는 내보내지 않아요
      src.connect(proc); proc.connect(sink); sink.connect(ctx.destination);
      onState && onState('on');
      const chunkMs = 4096 / sr * 1000;
      const rmsArr = [], times = [];
      let started = false;
      // 마이크가 켜지면 바로 말해도 돼요. 소음 크기와 목소리 크기는 녹음하면서 계속 재요.
      proc.onaudioprocess = e => {
        if (done) return;
        const d = new Float32Array(e.inputBuffer.getChannelData(0));
        chunks.push(d);
        let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * d[i];
        const rms = Math.sqrt(s / (d.length / 4));
        const now = performance.now();
        rmsArr.push(rms); times.push(now);
        peak = Math.max(peak, rms);
        // 소음 크기: 지금까지 녹음 전체에서 조용한 쪽 15% (말 사이사이 짧은 틈이 있어서, 길게 말해도 소음 기준이 내 목소리로 올라가지 않아요)
        const sorted = rmsArr.slice().sort((a, b) => a - b);
        floor = sorted[Math.floor((sorted.length - 1) * 0.15)];
        thr = Math.max(0.005, floor * 3);
        // 목소리 구간: 연속 두 조각 이상 기준보다 큰 곳 (앞에서부터 다시 계산해서, 바로 말해도 놓치지 않아요)
        let first = -1;
        for (let i = 1; i < rmsArr.length; i++) if (rmsArr[i] > thr && rmsArr[i - 1] > thr) { first = i - 1; break; }
        if (first < 0) return;
        // 내 목소리 크기(말한 구간 평균)보다 확 작아지면 말이 끝난 것으로 봐요
        let vs = 0, vn = 0; for (let i = first; i < rmsArr.length; i++) if (rmsArr[i] > thr) { vs += rmsArr[i]; vn++; }
        voiceLvl = vn ? vs / vn : 0;
        const gate = Math.max(thr, voiceLvl * 0.1); // 목소리가 조금 작아져도 말하는 중으로 봐요
        let last = first; for (let i = rmsArr.length - 1; i >= first; i--) if (rmsArr[i] > gate) { last = i; break; }
        if (!started) { started = true; log('voice'); onState && onState('hearing'); clearTimeout(waitT); }
        speechStartIdx = first; speechAt = times[first] - chunkMs; lastVoiceAt = times[last];
        // 아직 문장의 앞부분만 말했으면 더 기다려요 (따라 말하기)
        const spoken = (lastVoiceAt - speechAt) / 1000, expected = expectWords * 0.32;
        const need = expectWords && spoken < expected * 0.6 ? Math.max(silenceMs * 2, 2500) : silenceMs;
        if (now - lastVoiceAt > need) { log('quiet'); finish(true); }
      };
      waitT = setTimeout(() => { if (speechStartIdx < 0) { log('no voice'); finish(false); } }, waitMs);
      maxT = setTimeout(() => finish(true), maxMs);
    })();

    return { promise: p, stop: () => finish(true), cancel: () => finish(false) };
  }

  function resample(input, from, to) {
    if (from === to) return input;
    const ratio = from / to, n = Math.floor(input.length / ratio), out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(i * ratio), b = Math.min(input.length, Math.floor((i + 1) * ratio));
      let s = 0; for (let j = a; j < b; j++) s += input[j];
      out[i] = s / Math.max(1, b - a);
    }
    return out;
  }

  return { load, transcribe, record, prime, setModel, context: () => shared, onProgress, isReady: () => ready, supported: () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && (window.AudioContext || window.webkitAudioContext)) };
})();
