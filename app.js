'use strict';
{
/* ───────── 저장소 ───────── */
const store = {
  get(k, d) { try { const v = localStorage.getItem('eng.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('eng.' + k, JSON.stringify(v)); return true; } catch { if (!store.warned) { store.warned = true; setTimeout(() => toast("Couldn't save on this device. Private Browsing may be on.", 4500), 0); } return false; } }
};
const S = Object.assign({ key: '', model: 'claude-haiku-5-5', level: 'intermediate', rate: 1, voice: '', repeatFix: true, koExplain: true, autoRead: true, topic: 'dad', born: '', child: '', saySrc: 'p:all', soundId: 'r' }, store.get('settings', {}));
const P = Object.assign({ words: {}, phrases: {}, sounds: {}, custom: [], log: [], fixes: [], days: [], said: 0, perfect: 0, turns: 0 }, store.get('progress', {}));
P.phrases = P.phrases || {}; P.sounds = P.sounds || {}; P.custom = P.custom || []; P.log = P.log || [];
function childMonths() {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(S.born || ''); if (!m) return null;
  const now = new Date(); let n = (now.getFullYear() - +m[1]) * 12 + (now.getMonth() + 1 - +m[2]);
  if (m[3] && now.getDate() < +m[3]) n--;
  return n < 0 ? null : n;
}
function ageText() {
  const n = childMonths(); if (n == null) return '';
  return n < 24 ? `${n}개월` : `${Math.floor(n / 12)}살 ${n % 12 ? (n % 12) + '개월' : ''}`.trim();
}
// 표현 속 'sweetie'를 아이 이름으로 바꿔서 연습
const nameIt = en => S.child ? en.replace(/\bsweetie\b/g, S.child) : en;
const catPhrases = c => c[2].map(p => [nameIt(p[0]), p[1], c[1]]);
// 단어: [단어, 뜻, 예문, 예문 해석]. 띄어쓰기가 있으면 숙어(Idioms), 없으면 단어(Words)
WORDS.splice(0, WORDS.length, ...WORDS.map(w => [w[0], w[1], w[2], w[3] || (window.EX_KO || {})[w[2]] || '']), ...(window.VOCAB || []).filter(v => !WORDS.some(w => w[0] === v[0])));
(window.TRAVEL_WORDS || []).forEach(w => { if (!WORDS.some(x => x[0] === w[0])) WORDS.push(w); });
const deckOf = w => w[4] === 'tr' ? 'travel' : w[0].includes(' ') ? 'idioms' : 'words';
const deckList = () => WORDS.filter(w => deckOf(w) === (S.deck || 'idioms'));
let ALL_PHRASES;
// 기본 표현 + Claude가 만들어 준 새 표현
const customPhrases = () => P.custom.map(p => [nameIt(p[0]), p[1], p[2] || 'New']);
function rebuildPhrases() { ALL_PHRASES = PARENT.flatMap(catPhrases).concat(customPhrases()); }
rebuildPhrases();
const saveS = () => store.set('settings', S);
const saveP = () => store.set('progress', P);
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function markToday() {
  const d = new Date().toISOString().slice(0, 10);
  if (!P.days.includes(d)) { P.days.push(d); P.days = P.days.slice(-400); saveP(); }
}
function streak() {
  let n = 0; const day = new Date();
  for (;;) {
    const d = day.toISOString().slice(0, 10);
    if (P.days.includes(d)) { n++; day.setDate(day.getDate() - 1); }
    else if (n === 0 && d === new Date().toISOString().slice(0, 10)) { day.setDate(day.getDate() - 1); }
    else break;
  }
  return n;
}
function toast(msg, ms = 2600) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => t.hidden = true, ms);
}

/* ───────── 음성: 말하기(TTS) ───────── */
const synth = window.speechSynthesis;
let voices = [];
function loadVoices() {
  if (!synth) return;
  voices = synth.getVoices();
  const sel = $('set-voice');
  const en = voices.filter(v => /^en[-_]/i.test(v.lang) && !NOVELTY.test(v.name)).sort((a, b) => rank(a) - rank(b));
  const label = v => ({ 0: ' · Premium', 1: ' · Enhanced' })[tier(v)] || '';
  sel.innerHTML = '<option value="">Auto (best voice)</option>' + en.map(v => `<option value="${esc(v.name)}">${esc(v.name)}${label(v)} (${esc(v.lang)})</option>`).join('');
  sel.value = en.some(v => v.name === S.voice) ? S.voice : '';
  const hint = $('voice-hint');
  if (hint) hint.hidden = !voices.length || en.some(v => tier(v) === 0);
}
// 아이폰 음성 품질: 프리미엄(0) > 고음질(1) > 기본(2). 이름이나 voiceURI에 표시돼요.
const tier = v => { const s = (v.name || '') + ' ' + (v.voiceURI || ''); return /premium|프리미엄/i.test(s) ? 0 : /enhanced|고음질|neural|natural/i.test(s) ? 1 : 2; };
const rank = v => tier(v) * 10 + (/en[-_]US/i.test(v.lang) ? 0 : 1) + (/Ava|Zoe|Evan|Samantha|Nathan|Allison/i.test(v.name) ? 0 : 0.5);
// 아이폰의 장난감 효과음 목소리는 절대 쓰지 않아요
const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Good News|Hysterical|Jester|Junior|Kathy|Organ|Pipe Organ|Princess|Ralph|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Grandma|Grandpa|Rocko|Shelley|Flo|Eddy|Reed|Sandy)\b/i;
function pickVoice(lang) {
  const ok = v => !(S.badVoices || []).includes(v.name) && !NOVELTY.test(v.name);
  if (lang === 'ko') return voices.filter(v => /^ko/i.test(v.lang) && ok(v)).sort((a, b) => tier(a) - tier(b))[0] || null;
  if (S.voice) { const v = voices.find(v => v.name === S.voice && ok(v)); if (v) return v; }
  return voices.filter(v => /^en[-_]/i.test(v.lang) && ok(v)).sort((a, b) => rank(a) - rank(b))[0] || null;
}
if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function speechText(t, lang = 'en') {
  t = String(t || '');
  // 화면용 영어 이름을 소리용 철자나 한글 이름으로 바꿔 읽어요
  if (S.child) {
    const say = lang === 'ko' ? (S.childKo || S.childSay) : S.childSay;
    if (say) t = t.replace(new RegExp('\\b' + reEsc(S.child) + '\\b', 'gi'), say);
  }
  return t
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/[*_#`~<>\[\]{}|]/g, '')
    .replace(/\s*[—–]\s*/g, ', ').replace(/;/g, ',')
    .replace(/\be\.g\./gi, 'for example').replace(/\betc\./gi, 'and so on')
    .replace(/\s+/g, ' ').trim();
}
let lastSpeakEnd = 0, audioBusy = false;
// 예전 버전이 잘못 '안 되는 목소리'로 기억한 것들을 한 번 비워요
if (!S.voicesReset2) { S.badVoices = []; S.voicesReset2 = true; saveS(); }
function speak(text, { lang = 'en', rate } = {}) {
  text = speechText(text, lang);
  return new Promise(resolve => {
    if (!synth || !text) return resolve();
    // Safari가 일시정지 상태로 멈춰 있으면 소리가 안 나요: 비우고 다시 깨워요
    try { if (synth.speaking || synth.pending) synth.cancel(); synth.resume(); } catch {}
    let done = false, guard = null, startT = null;
    const fin = () => { if (!done) { done = true; lastSpeakEnd = performance.now(); clearTimeout(guard); clearTimeout(startT); resolve(); } };
    const attempt = (voice, retry, failedVoice) => {
      const u = new SpeechSynthesisUtterance(text);
      if (voice) u.voice = voice;
      u.lang = lang === 'ko' ? 'ko-KR' : (voice?.lang || 'en-US');
      u.rate = rate ?? (lang === 'ko' ? 1.05 : S.rate);
      let started = false;
      u.onstart = () => { started = true; clearTimeout(startT); audioBusy = false; if (failedVoice) { S.badVoices = [...new Set([...(S.badVoices || []), failedVoice.name])]; saveS(); } };
      u.onend = fin; u.onerror = () => { if (!started && retry) return; fin(); };
      // 1.8초 안에 소리가 시작되지 않으면: 그 목소리를 빼고 기본 목소리로 한 번 더
      startT = setTimeout(() => {
        if (started || done) return;
        try { synth.cancel(); } catch {}
        if (retry) {
          // 다른 기본 목소리로 한 번 더. 그 목소리로는 소리가 나면 그때만 처음 목소리를 '안 되는 목소리'로 기억해요
          const fb = voices.find(v => (lang === 'ko' ? /^ko/i : /^en[-_]US/i).test(v.lang) && v !== voice && !NOVELTY.test(v.name) && tier(v) === 2) || null;
          attempt(fb, false, voice);
        } else {
          audioBusy = true;
          toast('No sound: the phone audio seems busy (a call, FaceTime, or a Bluetooth device). Try again when it is free.', 5000);
          fin();
        }
      }, 1800);
      clearTimeout(guard);
      // iOS에서 onend가 가끔 안 오는 문제 대비
      guard = setTimeout(fin, 4000 + text.length * 110 / u.rate);
      synth.speak(u);
    };
    attempt(pickVoice(lang), true);
  });
}
function stopSpeak() { try { if (synth && (synth.speaking || synth.pending)) { synth.cancel(); lastSpeakEnd = performance.now(); } } catch {} }

/* ───────── 음성: 알림음 ───────── */
let actx = null;
// 웹 오디오(띵 소리)는 운전 모드에서만 써요. 아이폰은 마이크 직후 웹 오디오가 켜지면 오디오를 재생 전용으로 바꿔서,
// 그 뒤로 마이크가 표시만 켜지고 소리를 못 받는 경우가 있어요.
function unlockAudio(forDrive = false) {
  if (window.ASR) ASR.prime();
  if (!forDrive) return; // 터치 화면에서는 버튼을 누르는 순간 바로 말하니 따로 깨울 필요가 없어요
  try { actx = (window.ASR && ASR.context()) || actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch {}
  // 운전 모드: 나중에 손 안 대고 말할 수 있게, 누른 순간 음성 엔진을 한 번 깨워둬요
  try { if (synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } } catch {}
}
// 마이크를 켜기 전에 소리 장치를 쉬게 해요 (아이폰은 재생과 녹음이 겹치면 마이크가 소리를 못 받을 수 있어요)
function quietAudio() {
  try { if (synth && (synth.speaking || synth.pending)) synth.cancel(); } catch {}
  try { if (actx && actx.state === 'running' && !(window.ASR && actx === ASR.context())) actx.suspend(); } catch {}
}
let beepOff = null;
function beep(freq = 880, dur = 0.12, vol = 0.18) {
  if (!actx) return;
  try { if (actx.state === 'suspended') actx.resume(); } catch {}
  try {
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, actx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + dur);
    o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur + 0.02);
  } catch {}
}

/* ───────── 음성: 듣기(STT) ───────── */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let activeRec = null;
let lastListen = null;
let lastSRError = null;
// 아이폰 음성 인식 오류별 안내 (마이크 권한 말고도 받아쓰기·음성 인식 설정이 필요해요)
const MIC_HELP = {
  'service-not-allowed': 'Speech recognition is turned off. Turn on Dictation: Settings > General > Keyboard > Enable Dictation. Also check Screen Time > Content & Privacy > Allowed Apps > Siri & Dictation. (service-not-allowed)',
  'not-allowed': 'Microphone access is blocked. On the iPhone: Settings > Apps > Safari > Microphone > Ask or Allow, then fully close and reopen Speak. (not-allowed)',
  'mic-failed': "Couldn't start the microphone. Fully close and reopen Speak. (mic-failed)",
  'audio-capture': "The phone is using the microphone for something else, like a call, FaceTime, or a Bluetooth car connection. Try again when it is free. (audio-capture)",
  'no-audio': "The microphone didn't turn on. If the phone is connected to the car or earphones by Bluetooth, the app may be using that mic: try again with Bluetooth off. Also close apps that use the mic (calls, voice memos, navigation voice). (no-audio)"
};
const takeListen = () => { const x = lastListen; lastListen = null; return x || {}; };

/* ───────── 연습 기록 (분석용) ───────── */
// k: phrase | sentence | fix | word | sound | talk | fixrepeat
function logAttempt(e) {
  const m = takeListen();
  const rec = { t: Date.now(), k: e.k, tg: e.tg || '', h: e.h || '', s: e.s ?? null, m: e.m || [], l: m.l ?? null, d: m.d ?? null, w: toks(e.h || '').length, dr: D.active ? 1 : 0 };
  if (e.x) rec.x = e.x; if (e.e) rec.e = e.e; if (e.r) rec.r = 1;
  P.log.push(rec); if (P.log.length > 4000) P.log.splice(0, P.log.length - 4000);
  saveP();
}
// 문장이 아직 이어질 것 같은 끝말 (이 단어로 끝나면 조금 더 기다려요)
const CONT_WORDS = new Set('and but so or because if when then the a an to of with for in on at my your his her our their this that is are was were be i you we he she it they um uh like just very really not can could would should will'.split(' '));
let lastRecEnd = 0;
// 아이폰: 인식기를 매번 새로 만들고 강제 중단(abort)하면, 다음 마이크가 표시만 켜지고 소리를 못 받는 경우가 있어요.
// 그래서 인식기 하나를 계속 쓰고, 끄면 '완전히 꺼졌다(onend)'는 신호를 받은 뒤에만 다시 켜요.
let SRI = null, srBusy = false, srIdleWaiters = [];
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function recognizer() {
  SRI = new SR(); // 매번 새로 (이전 것은 완전히 꺼진 뒤에만)
  return SRI;
}
// 마이크 기록: 무엇이 언제 일어났는지 (문제 찾기용)
let micLog = [], micT0 = 0, micN = 0;
let audioStartSeenInit = false;
function mlog(ev) { micLog.push(`${((performance.now() - micT0) / 1000).toFixed(1)}s ${ev}`); if (micLog.length > 45) micLog.shift(); }
function markIdle() { srBusy = false; lastRecEnd = performance.now(); const w = srIdleWaiters; srIdleWaiters = []; w.forEach(f => f()); }
function whenIdle(maxWait = 1500) {
  if (!srBusy) return Promise.resolve();
  return new Promise(res => {
    const t = setTimeout(() => { mlog('no end signal, forcing'); try { SRI && SRI.abort(); } catch {} markIdle(); }, maxWait); // 신호가 안 오면 정리하고 진행
    srIdleWaiters.push(() => { clearTimeout(t); res(); });
  });
}
let audioStartSeen = false; // 이 기기가 '마이크 켜짐' 신호를 주는지
let micDiag = {};
// 듣기: 영어는 새 엔진(직접 녹음 + 휴대폰 안의 Whisper), 한국어 질문만 Safari 기본 인식
function listen(opts = {}) {
  if ((opts.lang && opts.lang !== 'en-US') || !window.ASR || !ASR.supported()) return listenSR(opts);
  return listenWhisper(opts);
}
async function listenWhisper({ maxMs, waitMs = 9000, silenceMs = 1600, onInterim, onState, expect = '' } = {}) {
  lastSRError = null;
  micDiag = { started: 0, audio: false, sound: false, results: false };
  if (micLog.length) micLog.push('‖'); micT0 = performance.now(); micN++; mlog('listen #' + micN);
  let rec = null, cancelled = false;
  const handle = { stop: () => { if (rec) rec.stop(); else cancelled = true; }, cancel: () => { cancelled = true; if (rec) rec.cancel(); } };
  activeRec = handle;
  quietAudio();
  // 앱이 방금 말했다면 소리가 다 끝날 틈을 조금 줘요 (내 목소리로 착각하지 않게)
  const gap = 250 - (performance.now() - lastSpeakEnd);
  if (gap > 0) await sleep(gap);
  if (!ASR.isReady()) { onState?.('loading'); showAsrProgress(); }
  ASR.load().catch(() => {});
  if (cancelled) { if (activeRec === handle) activeRec = null; return ''; }
  micDiag.started = 1;
  rec = ASR.record({
    waitMs, silenceMs, maxMs: maxMs || Math.max(20000, toks(expect).length * 800 + 6000), expectWords: toks(expect).length, log: mlog,
    onState: st => { if (st === 'on') { micDiag.audio = true; audioStartSeen = true; } if (st === 'hearing') micDiag.sound = true; onState?.(st); }
  });
  const r = await rec.promise;
  if (activeRec === handle) activeRec = null;
  if (r.error) { lastSRError = r.error; mlog('error ' + r.error); if (MIC_HELP[r.error]) toast(MIC_HELP[r.error], 6000); return ''; }
  if (cancelled || !r.pcm) { mlog('done: nothing'); return ''; }
  onState?.('thinking'); mlog('transcribing');
  let text = '';
  try { text = await ASR.transcribe(r.pcm); }
  catch (e) { mlog('engine error'); lastSRError = 'engine'; toast("The speech engine couldn't load. Check your internet connection and try again.", 5000); return ''; }
  // 소음을 말로 착각한 짧은 결과는 버려요
  if (/^(you|thank you|thanks for watching)[.!]?$/i.test(text) && r.speechMs < 600) text = '';
  mlog('done: ' + (text ? 'heard' : 'nothing'));
  micDiag.results = !!text;
  lastListen = { l: Math.round(r.speechAt), d: r.speechMs > 250 ? Math.round(r.speechMs) : null };
  if (text) onInterim?.(text);
  return text;
}
// 처음 한 번 엔진 받는 중일 때 진행률 보여주기
let asrToastOff = null;
function showAsrProgress() {
  if (asrToastOff || ASR.isReady()) return;
  toast('Downloading the speech engine (first time only)…', 60000);
  asrToastOff = ASR.onProgress(pct => {
    if (pct >= 100) { toast('Speech engine ready.', 2000); asrToastOff && asrToastOff(); asrToastOff = null; }
    else $('toast').textContent = `Downloading the speech engine… ${pct}% (first time only)`;
  });
}
function listenSR({ maxMs, waitMs = 9000, silenceMs = 1600, onInterim, onState, expect = '', lang = 'en-US', resume = true, recover = false } = {}) {
  lastSRError = null;
  micDiag = { started: 0, audio: false, sound: false, results: false };
  if (micLog.length) micLog.push('‖'); micT0 = performance.now(); micN = (micN || 0) + 1; mlog('listen #' + micN + (performance.now() - lastSpeakEnd < 3000 ? ' (after speech)' : ''));
  const wasPlaying = !!(synth && (synth.speaking || synth.pending)) || (actx && actx.state === 'running');
  quietAudio();
  const expectN = toks(expect).length;
  maxMs = maxMs || Math.max(30000, expectN * 1000 + 10000);
  return new Promise(resolve => {
    if (!SR) { toast("This browser doesn't support speech recognition. Please open the app in Safari."); return resolve(''); }
    let done = '', cur = '', ended = false, silenceT = null, rec = null;
    const t0 = performance.now(); let tFirst = 0, tLast = 0;
    const full = () => (done + ' ' + cur).replace(/\s+/g, ' ').trim();
    // 잠깐 멈춤이 아니라 정말 말을 마쳤는지: 끝 단어가 이어지는 말이면 더 오래 기다려요
    const quietNeeded = () => {
      const ws = toks(full()), w = ws[ws.length - 1];
      if (expectN && ws.length < expectN * 0.8) return Math.max(silenceMs * 2, 3000); // 따라 말하는 중: 아직 덜 말했어요
      return w && CONT_WORDS.has(w) ? silenceMs * 1.8 : silenceMs;
    };
    const finish = () => {
      if (ended) return; ended = true;
      mlog('done: ' + (full() ? 'heard' : 'nothing'));
      // 말하기 전 걸린 시간(삐 소리 뒤 첫 소리까지)과 말한 시간
      lastListen = tFirst ? { l: Math.round(tFirst - t0), d: tLast - tFirst > 250 ? Math.round(tLast - tFirst) : null } : null;
      clearTimeout(silenceT); clearTimeout(waitT); clearTimeout(maxT); clearTimeout(waitT2);
      sid++; // 이 세션의 남은 신호는 무시
      // 아이폰: 켜지는 도중에 끄면 음성 인식 서비스가 꼬여서 다음 마이크가 아무것도 못 들어요.
      // 다 켜진(마이크 켜짐 신호) 뒤에만 끄고, 켜지는 중이면 켜진 순간 꺼요.
      if (srBusy && rec) {
        const r0 = rec;
        if (r0._ready) { try { r0._heard ? r0.stop() : r0.abort(); } catch {} mlog(r0._heard ? 'stop' : 'cancel'); }
        else { r0._stopWhenReady = true; mlog('stop when ready'); }
        setTimeout(() => { if (srBusy && SRI === r0) { mlog('force end'); try { r0.abort(); } catch {} } }, 2500);
      }
      if (activeRec === handle) activeRec = null;
      resolve(full());
    };
    const handle = { stop: finish, cancel: () => { done = ''; cur = ''; finish(); } };
    activeRec = handle;
    const waitT = setTimeout(() => { if (!full()) finish(); }, waitMs);
    const maxT = setTimeout(finish, maxMs);
    const armSilence = () => { clearTimeout(silenceT); silenceT = setTimeout(finish, quietNeeded()); };
    let sid = 0;
    const startRec = async () => {
      if (ended) return;
      await whenIdle();
      if (ended) return;
      rec = recognizer();
      const mySid = ++sid;
      const mine = () => mySid === sid && !ended;
      // 아이폰 Safari는 연속 듣기(continuous)를 여러 번 켜고 끄면 몇 번 뒤부터 글자가 안 나와요: 한 문장 모드로 듣고 앱이 이어 붙여요
      // 아이폰은 한 문장 모드: 말이 끝나면 아이폰이 스스로 인식을 마쳐요. 앱이 억지로 끄는 일을 줄여요.
      rec.lang = lang; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
      mlog('start #' + (micDiag.started + 1));
      const startedAt = performance.now(); let audioOn = false;
      micDiag.started++;
      let gotResult = false;
      const thisRec = rec;
      const ready = () => { if (thisRec._ready) return; thisRec._ready = true; if (thisRec._stopWhenReady) { mlog('cancel (now ready)'); try { thisRec.abort(); } catch {} } };
      rec.onstart = () => { srBusy = true; mlog('on'); setTimeout(ready, 400); };
      rec.onaudioend = () => mlog('audio off');
      rec.onnomatch = () => mlog('no match');
      rec.onspeechend = () => mlog('speech end');
      rec.onaudiostart = () => {
        mlog('mic on'); ready(); if (!mine()) return;
        // 멈춤 감지: 마이크는 켜졌는데 5초 동안 글자가 하나도 안 나오면 아이폰 인식이 멈춘 거예요
        if (recover) setTimeout(() => { if (mine() && !gotResult && !tFirst) unstick(thisRec); }, 5000); audioOn = true; audioStartSeen = true; micDiag.audio = true; onState?.('on'); };
      rec.onsoundstart = () => {
        if (!mine()) return; micDiag.sound = true;
        // 소리는 들어오는데 3.5초가 지나도 글자가 안 나오면 인식이 멈춘 거예요: 껐다가 다시 켜요
        setTimeout(() => { if (mine() && !gotResult) { stuck++; try { rec.stop(); } catch {} } }, 3500);
      };
      rec.onspeechstart = () => { if (mine()) onState?.('hearing'); };
      // '마이크 켜짐' 신호를 주는 기기인데 2.5초가 지나도 안 오면, 마이크가 실제로 안 켜진 거예요: 다시 켜요
      setTimeout(() => { if (mine() && audioStartSeen && !audioOn && !tFirst) { noAudio++; try { rec.stop(); } catch {} } }, 2500);
      if (!audioStartSeen) setTimeout(() => { if (mine()) onState?.('on'); }, 700);
      rec.onresult = e => {
        if (!mine()) { mlog('late words ignored'); return; }
        if (!gotResult) mlog('words');
        gotResult = true; thisRec._heard = true;
        micDiag.results = true;
        let txt = '';
        for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript + (e.results[i].isFinal ? ' ' : '');
        cur = txt.trim();
        const now = performance.now(); if (!tFirst) tFirst = now; tLast = now;
        onInterim?.(full());
        armSilence();
      };
      rec.onerror = e => {
        mlog('error ' + e.error);
        if (!mine()) return;
        if (e.error === 'no-speech' || e.error === 'aborted') return; // 조용했을 뿐: onend에서 다시 들어요
        lastSRError = e.error;
        if (MIC_HELP[e.error]) toast(MIC_HELP[e.error], 6000);
        finish();
      };
      // 아이폰은 말이 잠깐 끊기면 인식을 스스로 끝내요. 아직 말하는 중이면 이어서 다시 들어요.
      rec.onend = () => {
        mlog('end');
        markIdle();
        if (!mine()) return;
        done = full(); cur = '';
        const now = performance.now();
        // 켜지자마자 꺼지면 마이크가 아직 준비가 안 된 거예요: 조금 더 쉬었다가 다시
        quickEnds = now - startedAt < 400 && !tFirst ? quickEnds + 1 : 0;
        if (noAudio >= 3 || stuck >= 3) { lastSRError = 'no-audio'; toast(MIC_HELP['no-audio'], 7000); return finish(); }
        const keepGoing = now - t0 < maxMs && (tFirst ? now - tLast < quietNeeded() : now - t0 < waitMs + 2000);
        // 이미 들은 말이 있으면: 이어 듣기(resume)가 꺼진 곳(단어·문장 따라 하기)에서는 바로 마쳐요
        if (tFirst && !resume) return finish();
        if (keepGoing) setTimeout(startRec, quickEnds ? Math.min(1200, 300 * quickEnds) : 250); else finish();
      };
      srBusy = true;
      try { rec.start(); } catch { srBusy = false; setTimeout(() => { if (!mine()) return; try { srBusy = true; rec.start(); } catch { srBusy = false; finish(); } }, 500); }
    };
    let quickEnds = 0, noAudio = 0, stuck = 0, recovered = 0;
    // 회복: 1번째는 소리를 한 번 내서 오디오를 전환한 뒤 새 마이크, 2번째는 포기하고 알려요(앱 다시 열기)
    const unstick = async (r0) => {
      recovered++;
      mlog('stuck #' + recovered);
      sid++; try { r0.abort(); } catch {}
      if (recovered >= 2) { lastSRError = 'stuck'; return finish(); }
      clearTimeout(waitT);
      await whenIdle(1200);
      if (ended) return;
      onState?.('reset');
      await speak('Say it again, please.');
      if (audioBusy) { lastSRError = 'audio-capture'; toast(MIC_HELP['audio-capture'], 6000); return finish(); }
      await sleep(800);
      if (ended) return;
      mlog('restart after speech');
      waitT2 = setTimeout(() => { if (!full()) finish(); }, 8000);
      startRec();
    };
    let waitT2 = null;
    // 버튼을 누르자마자 켜요. 방금까지 소리를 내고 있었거나 마이크를 막 껐다면 아이폰이 바꿀 틈을 조금 줘요.
    if (wasPlaying) lastSpeakEnd = performance.now();
    const now0 = performance.now();
    const gap = Math.max(800 - (now0 - lastSpeakEnd), 300 - (now0 - lastRecEnd), 0);
    if (gap > 0) mlog('waiting ' + Math.round(gap) + 'ms for audio to switch');
    if (gap > 0) setTimeout(startRec, gap); else startRec();
  });
}
function stopListen(cancel) { if (activeRec) { cancel ? activeRec.cancel() : activeRec.stop(); } }

/* ───────── 발음 채점 ───────── */
const CONTR = { "i'm": 'i am', "you're": 'you are', "it's": 'it is', "that's": 'that is', "don't": 'do not', "can't": 'cannot', "won't": 'will not', "i'll": 'i will', "i've": 'i have', "i'd": 'i would', "didn't": 'did not', "isn't": 'is not', "couldn't": 'could not', "let's": 'let us', "what's": 'what is', "how's": 'how is', "we're": 'we are', "they're": 'they are', "you'll": 'you will', "doesn't": 'does not', "wasn't": 'was not', "you've": 'you have', "we'll": 'we will', "he's": 'he is', "she's": 'she is', "there's": 'there is', "haven't": 'have not', "shouldn't": 'should not', "wouldn't": 'would not', "aren't": 'are not' };
const NUM = { '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten' };
const toks = s => String(s).toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
const canon = s => toks(s).flatMap(w => (CONTR[w] || NUM[w] || w.replace(/'s$/, '')).split(' ')).map(w => w === 'can not' ? 'cannot' : w);
function grade(target, heard) {
  const disp = String(target).split(/\s+/).filter(Boolean);
  const h = canon(heard);
  // 표시용 단어마다 정규화 토큰 그룹을 만들어 LCS로 맞춘 토큰 비율로 채점
  // 아이 이름은 음성 인식이 잘 못 알아들어서 채점에서 빼요 (항상 맞은 걸로 표시)
  const nameTok = S.child ? canon(S.child).join(' ') : '';
  const groups = disp.map(w => nameTok && canon(w).join(' ') === nameTok ? [] : canon(w));
  const flat = []; groups.forEach((g, gi) => g.forEach(t => flat.push({ t, gi })));
  const n = flat.length, m = h.length;
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    dp[i][j] = flat[i].t === h[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const hit = new Array(n).fill(false);
  for (let i = 0, j = 0; i < n && j < m;) {
    if (flat[i].t === h[j]) { hit[i] = true; i++; j++; } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++;
  }
  const ok = groups.map((g, gi) => g.length === 0 || flat.every((f, i) => f.gi !== gi || hit[i]));
  const score = n ? Math.round(hit.filter(Boolean).length / n * 100) : 0;
  const html = disp.map((w, i) => `<span class="w ${ok[i] ? 'ok' : 'miss'}">${esc(w)}</span>`).join(' ');
  const missed = disp.filter((w, i) => !ok[i] && groups[i].length).map(w => w.replace(/[^\w'-]/g, ''));
  return { score, html, missed };
}
function scoreBadge(el, score) {
  el.hidden = false;
  el.className = 'score ' + (score >= 90 ? 'good' : score >= 60 ? 'mid' : 'bad');
  el.textContent = score >= 90 ? `Perfect · ${score}` : score >= 60 ? `Almost there · ${score}` : `Try again · ${score}`;
}

/* ───────── Claude 대화 ───────── */
const SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.8.0/+esm';
let client = null, clientKey = '';
async function getClient() {
  if (!S.key) throw new Error('NO_KEY');
  if (!client || clientKey !== S.key) {
    const mod = await import(SDK_URL);
    const Anthropic = mod.default || mod.Anthropic;
    client = new Anthropic({ apiKey: S.key, dangerouslyAllowBrowser: true });
    clientKey = S.key;
  }
  return client;
}
const LEVEL = {
  beginner: 'The learner is a beginner. Use very simple, common words and short sentences (max 12 words each).',
  intermediate: 'The learner is intermediate. Use natural everyday English, sentences under 18 words.',
  advanced: 'The learner is advanced. Speak naturally like a native friend, including common idioms.'
};
// 주제별로 이미 한 상황 (반복 방지)
const rpSeen = k => (k === 'dad' ? P.rp : (P.rpBy || {})[k]) || [];
function familyNote() {
  const y = new Date().getFullYear(), age = by => by ? ` (about ${y - by})` : '';
  const kidWord = S.childSex === 'girl' ? 'daughter' : S.childSex === 'boy' ? 'son' : 'child';
  const parts = [];
  if (S.me) parts.push(`the learner is the ${S.me === 'dad' ? 'father' : 'mother'}${age(+S.meYear)}`);
  if (S.partner === 'wife' || S.partner === 'husband') parts.push(`their ${S.partner}${age(+S.partnerYear)}`);
  const m = childMonths();
  parts.push(`their ${kidWord}${S.child ? ' ' + S.child : ''}${m != null ? ` (${m} months old)` : ''}`);
  const pron = S.childSex === 'girl' ? ' Use she/her for the child.' : S.childSex === 'boy' ? ' Use he/him for the child.' : '';
  return `Family: ${parts.join(', ')}.${pron} Bring the family in ONLY when it fits the scene naturally (e.g. a table for three, a high chair, a family room, a child ticket); most turns do not need it. Never force it.`;
}
function topicPrompt(drive) {
  const t = (TOPICS.find(t => t[0] === S.topic) || TOPICS[0]);
  const seen = rpSeen(t[0]);
  const avoid = seen.length ? `\nScenes already practiced (do NOT repeat these or close variations; pick something different): ${seen.slice(-25).join('; ')}.` : '';
  const kid = S.child ? `the child (call ${S.childSex === 'boy' ? 'him' : S.childSex === 'girl' ? 'her' : 'them'} "${S.child}")` : 'the child';
  if (t[0] === 'dad') return `Activity: PARENT ROLE-PLAY. Each turn, describe ONE short, concrete everyday situation with ${kid} in simple English (e.g. "Your little one just threw the spoon on the floor." or "It's bedtime, but your child wants to keep playing."), then ask "What would you say?". Rotate through meals, sleep, bath, play, going out, feelings, safety, discipline, praise and comforting. Pick situations that fit the child's age. IMPORTANT: every answer from the learner is what they would say TO THEIR CHILD in that situation. It is never addressed to you, even when it is a question like "Are you okay?" or "Are you feeling good?". Never answer it as if it were said to you, and never reply "I'm good, thank you".
For each answer: correct real language mistakes (especially word order) in the JSON fields. Then in "reply": (1) one short comment on whether it fits the situation and the goal (for example, stopping the behavior, naming the feeling, setting a gentle limit), (2) if it could be better for this situation, give one natural phrase a native parent would actually say, starting with "You could say:", (3) then present the next situation and ask "What would you say?".${drive ? ' DRIVING: keep the whole reply under 45 words. One short sentence for each part. The next situation must be one short sentence.' : ''}${avoid}`;
  const turn = `For each learner line: correct real language mistakes (especially word order) in the JSON fields. In "reply", stay in character and answer naturally as that person would, then move the scene forward with a short question or request. After 3 or 4 exchanges, finish the scene in one friendly line and start a NEW scene (put its label in "situation").${drive ? ' DRIVING: keep the whole reply under 40 words, short sentences only.' : ''}`;
  if (t[0] === 'trip') return `Activity: TRAVEL ROLE-PLAY. You play the other person in a realistic travel scene, and the learner is a traveler, sometimes traveling with family (only when it fits naturally). Rotate through scenes such as: airport check-in, security, immigration, boarding, asking for directions, taxi, train or subway ticket, hotel check-in and requests, tourist information, lost item, pharmacy, renting a car. Start each scene with one short line setting it (e.g. "You're at the hotel front desk.") and then say your first line as the staff member. Use the polite, natural phrases staff really use.\n${turn}${avoid}`;
  if (t[0] === 'shop') return `Activity: CAFE, RESTAURANT AND SHOP ROLE-PLAY. You play the staff member, and the learner is the customer, sometimes with family (only when it fits naturally). Rotate through scenes such as: ordering coffee (size, milk, for here or to go), a fast-food counter, being seated at a restaurant, ordering food with special requests or allergies, asking for a high chair, complaining politely about a wrong order, paying and splitting the bill, a bakery, a supermarket, a clothing store (sizes, trying on, refunds), a pharmacy. Start each scene with one short line setting it (e.g. "You're at a coffee shop counter.") and then say your first line as the staff member.\n${turn}${avoid}`;
  if (t[0] === 'coach') return `Activity: PARENT COACH. The learner will often ask, in Korean or English, how to say something to ${kid} (e.g. "이거 만지지 마 영어로?"). In "reply", give 1-2 short, natural phrases a native-speaking parent actually uses with a toddler, then invite them to say it out loud ("Try saying it."). If they say a phrase, check it and suggest the most natural version. If they don't ask anything, suggest a useful everyday phrase for parenting and ask them to repeat it.`;
  return `Topic: ${t[2]}.`;
}
function systemPrompt(drive) {
  const months = childMonths();
  return `You are a warm, upbeat English coach for a Korean parent. Their goal: speak ONLY English to their child at home (one-parent-one-language) while the other parent speaks Korean, so the child grows up comfortable with English. ${months != null ? `The child is about ${months} months old.` : ''}${S.child ? ` The child's name is ${S.child}${S.childKo ? ` (Korean: ${S.childKo})` : ''}${S.childSay ? `, pronounced like "${S.childSay}"` : ''}. Speech recognition often mishears this name as similar-sounding English words (often split into two or three short ordinary words that sound like it). When the learner seems to be addressing the child, assume those words were the name: write the name in "original" and "corrected", and never count the mishearing as a mistake. If the words make sense as a normal sentence in context, keep them as they are.` : ''} ${familyNote()} The learner wants to practice SPEAKING and needs simple, natural, everyday spoken English. ${LEVEL[S.level] || LEVEL.intermediate}
${topicPrompt(drive)}
${drive ? 'The learner is DRIVING and only hears you through a speaker. Never mention anything visual. Keep every reply to 1-2 short sentences that end with one easy question or prompt, so the conversation keeps flowing safely.' : 'Keep each reply to 1-3 short sentences and usually end with a question to keep the conversation going.'}

Each user message is the learner's latest line (often a speech-to-text transcript, so ignore capitalization, punctuation, filler words like "um", and obvious transcription glitches).
For every learner line, check it carefully for mistakes, with special attention to WORD ORDER (e.g. "I yesterday went", "What you are doing?", "I very like it", adjective/adverb placement, question order, Korean-style ordering). Also catch clear grammar or word-choice errors that a native speaker would notice. Do not nitpick style or tiny issues that sound natural in casual speech.

The transcript comes from automatic speech recognition, often in a noisy car, so it can contain sound-alike errors (e.g. "through" for "throw", "light" for "right"). Use the context to work out what the learner most likely meant.
- If a word is clearly a sound-alike of the intended word, do NOT call it a grammar mistake. Use error_type "pronunciation" only if the sounds are commonly confused by Korean speakers (r/l, f/p, v/b, th/s, short i/long ee, vowels like "oh" vs "oo"), and explain the sound to fix. Otherwise just treat it as the intended word.
- If the transcript is too garbled to understand what they meant, set has_error false and, in "reply", kindly ask them to say it again. Do not guess a strange sentence.

Fill the JSON fields:
- has_error: true only if there is a real mistake worth fixing.
- error_type: "word_order", "grammar", "word_choice", "pronunciation", or "none".
- original: the learner's line as they said it (cleaned of filler).
- corrected: what a native-speaking parent would NATURALLY say to express the same intention, in short, simple spoken sentences. Do not just patch the learner's words; rewrite freely when their structure is awkward (e.g. instead of "It's when you finish your dinner and then you get your toy", write "You can have your toy after dinner, okay?"). Read it once more and make sure it is something a native speaker would really say. Empty string if no error.
- explanation_ko: if has_error, ONE short, accurate sentence explaining the most important fix (the key change, not every edit), written in ${S.explainKo ? 'Korean (e.g. "부사 yesterday는 문장 끝에 와요.")' : 'simple, clear English a learner can follow (e.g. "Put yesterday at the end of the sentence.")'}. Empty string otherwise.
- reply: your natural conversational response in English to what they meant. Do not repeat the correction inside reply.

The reply and corrected text are READ ALOUD by a text-to-speech voice, so write the way people actually talk, not the way they write:
- Use contractions (I'm, you're, it's, let's, don't) and short, flowing sentences joined with and, so, but.
- Open naturally with a short reaction when it fits ("Oh, nice!", "Aw, that's sweet.", "Hmm, good question.", "Ha, I love that.").
- No lists, bullet points, parentheses, emojis, asterisks, slashes, abbreviations like e.g. or etc. Write numbers as words when spoken.
- Prefer commas and periods that match natural breathing pauses; avoid semicolons and long dashes.
- situation: if your reply presents a NEW role-play situation, a 3-8 word English label for it (e.g. "throwing a spoon at dinner"); otherwise an empty string.
If the learner writes or speaks in Korean, answer helpfully and set has_error false.
If the learner's message starts with [START], greet them in one short sentence and start the activity; set has_error false.`;
}
const SCHEMA = {
  type: 'object',
  properties: {
    has_error: { type: 'boolean' },
    error_type: { type: 'string', enum: ['word_order', 'grammar', 'word_choice', 'pronunciation', 'none'] },
    original: { type: 'string' },
    corrected: { type: 'string' },
    explanation_ko: { type: 'string' },
    reply: { type: 'string' },
    situation: { type: 'string' }
  },
  required: ['has_error', 'error_type', 'original', 'corrected', 'explanation_ko', 'reply', 'situation'],
  additionalProperties: false
};
let history = [];
/* ───────── API 사용량과 남은 크레딧 (추정) ───────── */
// 1백만 토큰당 달러 [입력, 출력]. 생각(thinking) 토큰도 출력에 포함돼요.
const PRICE = { 'claude-haiku-5-5': [0.10, 0.50], 'claude-sonnet-5-5': [2, 10], 'claude-opus-5-5': [4, 20], 'claude-sonnet-5': [2, 10], 'claude-opus-5': [5, 25], 'claude-opus-4-8': [5, 25] };
const USD_KRW = 1400;
P.spend = P.spend || {};
function trackUsage(res) {
  const u = res?.usage; if (!u) return;
  const model = String(res.model || S.model).replace(/-\d{8}$/, '');
  const pr = PRICE[model] || PRICE[S.model] || [4, 20];
  const inTok = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) * 1.25 + (u.cache_read_input_tokens || 0) * 0.1;
  const cost = (inTok * pr[0] + (u.output_tokens || 0) * pr[1]) / 1e6;
  const k = dayKey(Date.now()), d = P.spend[k] || (P.spend[k] = { c: 0, n: 0 });
  d.c += cost; d.n++; saveP();
}
function spentSince(ts) {
  const from = new Date(ts || 0); from.setHours(0, 0, 0, 0);
  return Object.entries(P.spend).reduce((a, [k, v]) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d) >= from ? { c: a.c + v.c, n: a.n + v.n } : a; }, { c: 0, n: 0 });
}
const usd = c => c < 0.01 && c > 0 ? '$' + c.toFixed(4) : '$' + c.toFixed(2);
const krw = c => '≈₩' + Math.round(c * USD_KRW).toLocaleString();
function creditInfo() {
  const sp = spentSince(S.creditSince);
  const per = sp.n ? sp.c / sp.n : null;
  const left = S.credit ? Math.max(0, S.credit - sp.c) : null;
  return { spent: sp.c, calls: sp.n, per, left, callsLeft: left != null && per ? Math.floor(left / per) : null };
}
function renderCredit() {
  const c = creditInfo(), el = $('credit-box'); if (!el) return;
  el.innerHTML = S.credit
    ? `<b>${usd(c.left)} left</b><span>${krw(c.left)} · ${usd(c.spent)} used of ${usd(S.credit)}</span>${c.callsLeft != null ? `<span>At this pace, about ${c.callsLeft.toLocaleString()} more talk turns</span>` : ''}`
    : `<b>${usd(c.spent)} used</b><span>Enter the credit you bought to see what's left</span>`;
}
async function callClaude({ system, messages, schema, maxTokens = 4000, signal }) {
  const c = await getClient();
  const params = { model: S.model, max_tokens: maxTokens, system, output_config: { effort: 'low', format: { type: 'json_schema', schema } }, messages };
  let res;
  if (S.model === 'claude-haiku-5-5') {
    res = await c.messages.create(params, { signal });
  } else {
    // 정책상 거절되면 서버가 자동으로 대체 모델로 다시 시도
    res = await c.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, { signal });
  }
  trackUsage(res);
  if (res.stop_reason === 'refusal') throw new Error('REFUSAL');
  return { res, txt: (res.content || []).filter(b => b.type === 'text').map(b => b.text).join('') };
}
async function askClaude(userText, { drive = false, signal, nolog = false } = {}) {
  const msgs = history.concat([{ role: 'user', content: userText }]);
  const { res, txt } = await callClaude({ system: systemPrompt(drive), messages: msgs, schema: SCHEMA, signal });
  let out;
  try { out = JSON.parse(txt); } catch { out = { has_error: false, error_type: 'none', original: userText, corrected: '', explanation_ko: '', reply: txt || 'Sorry, could you say that again?' }; }
  history = msgs.concat([{ role: 'assistant', content: res.content }]);
  if (history.length > 60) history = history.slice(-40).filter((m, i, a) => i > 0 || m.role === 'user');
  while (history.length && history[0].role !== 'user') history.shift();
  P.turns++; markToday();
  if (out.situation) { const k = S.topic || 'dad', list = rpSeen(k).filter(x => x !== out.situation).concat(out.situation).slice(-40); if (k === 'dad') P.rp = list; else { P.rpBy = P.rpBy || {}; P.rpBy[k] = list; } }
  saveP();
  if (!nolog && userText !== '[START]' && !/[ㄱ-힣]/.test(userText)) logAttempt({ k: 'talk', h: userText, tg: out.corrected || '', e: out.has_error ? out.error_type : 'none', s: out.has_error ? 0 : 100 });
  if (out.has_error && out.corrected) {
    P.fixes.unshift({ was: out.original || userText, now: out.corrected, why: out.explanation_ko, type: out.error_type, at: Date.now() });
    P.fixes = P.fixes.slice(0, 200); saveP();
  }
  return out;
}
const CAT_NAMES = PARENT.map(c => c[1]);
const NEW_SCHEMA = {
  type: 'object',
  properties: { phrases: { type: 'array', items: { type: 'object', properties: { en: { type: 'string' }, ko: { type: 'string' }, category: { type: 'string', enum: CAT_NAMES } }, required: ['en', 'ko', 'category'], additionalProperties: false } } },
  required: ['phrases'], additionalProperties: false
};
let generating = null;
async function generatePhrases(n = 10) {
  if (generating) return generating;
  generating = (async () => {
    const months = childMonths();
    const known = PARENT.flatMap(c => c[2].map(p => p[0])).concat(P.custom.map(p => p[0]));
    const { txt } = await callClaude({
      schema: NEW_SCHEMA, maxTokens: 3000,
      system: `You write short English phrases that a loving, native-speaking parent says to their toddler in everyday life. The Korean parent will memorize them to speak only English to their child.${months != null ? ` The child is ${months} months old: match what is natural to say at this age, and as the child grows include slightly richer sentences (choices, explanations, feelings, simple why/because).` : ''}
Rules: natural spoken American English, 2-12 words, warm and simple, contractions welcome. Use "sweetie" when addressing the child by name. Mix different situations (use the given categories). Give a natural Korean translation in casual parent speech (반말). Never repeat or lightly rephrase a phrase from the known list.`,
      messages: [{ role: 'user', content: `Write ${n} NEW phrases. Already known (do not repeat):\n${known.join('\n')}` }]
    });
    const out = JSON.parse(txt).phrases || [];
    const seen = new Set(known.map(x => x.toLowerCase()));
    const fresh = out.filter(p => p.en && p.ko && !seen.has(p.en.toLowerCase())).map(p => [p.en.trim(), p.ko.trim(), p.category]);
    P.custom = P.custom.concat(fresh).slice(-1000); saveP(); rebuildPhrases();
    return fresh.length;
  })();
  try { return await generating; } finally { generating = null; }
}
function claudeErrorText(e) {
  const m = String(e?.message || e);
  if (m.startsWith('MIC:')) return MIC_HELP[m.slice(4)] || 'The microphone is not available.';
  if (m === 'NO_KEY') return 'Add your Claude API key in Settings first.';
  if (m === 'REFUSAL') return "I can't answer that. Let's talk about something else.";
  if (/401|authentication|x-api-key/i.test(m)) return `Your API key was rejected. Check that you pasted the whole key from platform.claude.com. (${(e?.status || '') + ' ' + (e?.error?.error?.message || m).slice(0, 90)})`;
  if (/429|rate/i.test(m)) return 'Too many requests. Please try again in a moment.';
  if (/credit|billing|402/i.test(m)) return 'Your API credit has run out.';
  if (/Failed to fetch|import|network|Load failed/i.test(m)) return 'Please check your internet connection.';
  return 'Error: ' + m.slice(0, 120);
}
const TYPE_KO = { word_order: 'Word order', grammar: 'Grammar', word_choice: 'Word choice', pronunciation: 'Pronunciation' };
const fixHTML = f => `<div class="fix"><span class="tag">${esc(TYPE_KO[f.type] || 'Fix')}</span><span class="was">${esc(f.was)}</span><span class="now">${esc(f.now)}</span>${f.why ? `<span class="why">${esc(f.why)}</span>` : ''}</div>`;

/* ───────── 화면 이동 ───────── */
const views = ['home', 'talk', 'say', 'sound', 'words', 'stats', 'settings'];
function go(v) {
  if (!views.includes(v)) v = 'home';
  stopSpeak(); stopListen(true); setMic(null);
  views.forEach(x => $('v-' + x).hidden = x !== v);
  if (v === 'home') renderHome();
  if (v === 'talk') renderTalk();
  if (['talk', 'say', 'sound', 'words'].includes(v) && window.ASR) { ASR.load().catch(() => {}); if (!ASR.isReady()) showAsrProgress(); }
  if (v === 'say') renderSay();
  if (v === 'sound') renderSound();
  if (v === 'words') renderWord();
  if (v === 'settings') renderSettings();
  if (v === 'stats') renderStats();
  if (location.hash.slice(1) !== v) history_replace(v);
  window.scrollTo(0, 0);
}
function history_replace(v) { try { window.history.replaceState(null, '', v === 'home' ? location.pathname : '#' + v); } catch {} }
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });

let micOwner = null;
// 카드를 넘기면 듣던 마이크를 끝내요 (안 그러면 다음 마이크 버튼이 '끄기'로 동작해요)
function resetMic() { if (activeRec) stopListen(true); setMic(null); }
function setMic(btn) {
  document.querySelectorAll('.mic-big').forEach(b => b.classList.remove('rec'));
  micOwner = btn; if (btn) btn.classList.add('rec');
}
function showMicLog(btn, heard) {
  let el = btn.nextElementSibling;
  if (!el || !el.classList.contains('miclog')) { el = document.createElement('div'); el.className = 'miclog'; btn.after(el); }
  el.innerHTML = '';
  if (heard === '') {
    // 못 들었을 때: 앱을 그 화면 그대로 다시 열어 마이크를 초기화
    const b = document.createElement('button'); b.className = 'reset-mic'; b.textContent = "Didn't hear you? Reset the mic";
    b.onclick = () => location.reload(); el.appendChild(b);
  }
  if (S.micDebug || heard === '') { const p = document.createElement('p'); p.textContent = micLog.join(' · '); el.appendChild(p); }
  el.hidden = !el.childNodes.length;
}
async function micListen(btn, onInterim, { resume = false, prompt = '', expect = '' } = {}) {
  if (window.ASR) ASR.prime(); // 누른 순간에 깨워야 아이폰이 막지 않아요
  if (micOwner === btn) { if (activeRec) stopListen(false); else { stopSpeak(); setMic(null); } return null; }
  setMic(btn);
  const label = btn.querySelector('span'); const orig = label.textContent;
  // 운전 모드처럼: 앱이 먼저 읽어주고 나서 들어요 (아이폰이 재생 → 녹음으로 매번 깨끗하게 넘어가요)
  if (prompt) {
    label.textContent = 'Listen first…';
    await speak(prompt);
    if (micOwner !== btn) { label.textContent = orig; return null; } // 읽는 중에 다시 눌러 취소
  }
  label.textContent = 'Starting mic…';
  const t = await listen({ onInterim, waitMs: 10000, silenceMs: expect ? 1200 : 2000, expect, resume, recover: true, maxMs: resume ? 45000 : undefined, onState: st => { if (micOwner === btn) label.textContent = st === 'on' ? 'Listening… speak now' : st === 'hearing' ? 'Hearing you… tap to stop' : st === 'reset' ? 'Resetting mic…' : st === 'loading' ? 'Loading speech engine…' : st === 'thinking' ? 'Checking…' : label.textContent; } });
  label.textContent = orig; setMic(null);
  // 앱을 다시 여는 건 1분에 한 번만 (계속 반복되지 않게)
  let lastReopen = 0; try { lastReopen = +sessionStorage.getItem('eng.reopenAt') || 0; } catch {}
  if (lastSRError === 'stuck' && btn.id && !audioBusy && Date.now() - lastReopen > 60000) {
    try { sessionStorage.setItem('eng.reopenAt', String(Date.now())); } catch {}
    // 앱을 새로 열면 첫 마이크는 항상 됐어요: 같은 화면으로 다시 열고 마이크를 자동으로 켜요
    try { sessionStorage.setItem('eng.keep', JSON.stringify({ word: curWord && curWord[0], sayIdx, soundIdx })); sessionStorage.setItem('eng.autoMic', btn.id); sessionStorage.setItem('eng.micLog', JSON.stringify(micLog.slice(-30))); } catch {}
    label.textContent = 'Resetting mic…';
    setTimeout(() => location.reload(), 300);
    return null;
  }
  showMicLog(btn, t);
  return t;
}

/* ───────── 홈 ───────── */
function renderHome() {
  const d = new Date();
  $('today').textContent = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  renderKid();
  renderTodayCard();
  const learned = Object.values(P.words).filter(w => w.box >= 3).length;
  $('stats').innerHTML = [
    [streak() + (streak() === 1 ? ' day' : ' days'), 'Streak'],
    [Object.values(P.phrases).filter(x => x.box >= 2).length + '/' + ALL_PHRASES.length, 'Phrases learned'],
    [learned + '/' + WORDS.length, 'Words learned']
  ].map(([b, s]) => `<div class="stat"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
  $('recent-fixes').innerHTML = P.fixes.length
    ? `<p class="section-title">Recent fixes</p><div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">${P.fixes.slice(0, 3).map(fixHTML).join('')}</div>`
    : `<p class="section-title">Sentences you get wrong in Talk will show up here</p>`;
}

/* ───────── 대화 (터치/타이핑) ───────── */
const chat = $('chat');
let chatLog = [];
let busy = false;
function renderTopics() {
  $('topic-chips').innerHTML = TOPICS.map(t => `<button class="chip ${t[0] === S.topic ? 'on' : ''}" data-topic="${t[0]}">${esc(t[1])}</button>`).join('');
}
$('topic-chips').addEventListener('click', e => {
  const b = e.target.closest('[data-topic]'); if (!b || busy) return;
  S.topic = b.dataset.topic; saveS(); renderTopics(); resetTalk(true);
});
const SPK = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4Z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
function addMsg(kind, payload) {
  chatLog.push({ kind, payload });
  drawMsg(kind, payload);
}
function drawMsg(kind, p) {
  let el;
  if (kind === 'fix') { const w = document.createElement('div'); w.innerHTML = fixHTML(p); el = w.firstChild; }
  else {
    el = document.createElement('div'); el.className = 'msg ' + kind;
    if (kind === 'ai') { el.innerHTML = `<button class="say" aria-label="Listen">${SPK}</button><span>${esc(p)}</span>`; el.querySelector('.say').onclick = () => { unlockAudio(); stopSpeak(); speak(p); }; }
    else el.textContent = p;
  }
  chat.appendChild(el); chat.scrollTop = chat.scrollHeight;
}
function renderTalk() {
  renderTopics();
  if (S.key && chatLog.length && chatLog.every(m => m.kind === 'sys')) chatLog = [];
  chat.innerHTML = ''; chatLog.forEach(m => drawMsg(m.kind, m.payload));
  if (!chatLog.length) startTalk();
}
function resetTalk(start) { history = []; chatLog = []; chat.innerHTML = ''; if (start) startTalk(); }
$('talk-reset').onclick = () => { if (!busy) resetTalk(true); };
async function startTalk() {
  if (!S.key) { addMsg('sys', 'Add your Claude API key in Settings to start talking.'); return; }
  await sendTalk('[START]', true);
}
async function sendTalk(text, hidden) {
  if (busy || !text.trim()) return;
  busy = true; $('talk-send').disabled = true;
  if (!hidden) addMsg('me', text);
  const typing = document.createElement('div'); typing.className = 'typing'; typing.innerHTML = '<i></i><i></i><i></i>';
  chat.appendChild(typing); chat.scrollTop = chat.scrollHeight;
  try {
    const r = await askClaude(text);
    typing.remove();
    if (r.has_error && r.corrected) addMsg('fix', { was: r.original || text, now: r.corrected, why: r.explanation_ko, type: r.error_type });
    addMsg('ai', r.reply);
    if (S.autoRead && !$('v-talk').hidden) speak(r.reply);
  } catch (e) {
    typing.remove(); addMsg('sys', claudeErrorText(e));
  }
  busy = false; $('talk-send').disabled = false;
}
const input = $('talk-input');
input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; });
input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('talk-send').click(); } });
$('talk-send').onclick = () => { unlockAudio(); lastListen = null; const t = input.value; input.value = ''; input.style.height = 'auto'; sendTalk(t); };
$('talk-mic').onclick = async () => {
  if (busy) return;
  const live = $('talk-live');
  const t = await micListen($('talk-mic'), s => { live.hidden = false; live.textContent = s; }, { resume: true });
  live.hidden = true; live.textContent = '';
  if (t) sendTalk(t); else if (t === '') toast("I couldn't hear you. Tap and try again.");
};

/* ───────── 오늘의 아빠 영어 ───────── */
function todayPhrases() {
  const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  const out = []; let k = day * 7;
  while (out.length < 3) { const p = ALL_PHRASES[(k * 37 + out.length * 11) % ALL_PHRASES.length]; if (!out.includes(p)) out.push(p); k++; }
  return out;
}
function renderTodayCard() {
  const list = todayPhrases();
  $('today-card').innerHTML = `<h3>Try these today <button id="today-play">Play all</button></h3>` +
    list.map((p, i) => `<button class="phrase" data-i="${i}"><span class="t"><b>${esc(p[0])}</b><span>${esc(p[1])} · ${esc(p[2])}</span></span><i>${SPK}</i></button>`).join('');
  $('today-card').onclick = async e => {
    const b = e.target.closest('.phrase'); unlockAudio();
    if (b) { stopSpeak(); speak(list[+b.dataset.i][0]); return; }
    if (e.target.id === 'today-play') { stopSpeak(); for (const p of list) { await speak(p[0]); await speak(p[1], { lang: 'ko' }); await speak(p[0], { rate: Math.max(0.6, S.rate - 0.15) }); } }
  };
}

/* ───────── 따라 말하기: 육아 표현 / 기본 문장 / 내 실수 ───────── */
const SAY_SOURCES = [['p:all', 'All phrases'], ['new', 'New']].concat(PARENT.map(c => ['p:' + c[0], c[1]]), [['base', 'Everyday'], ['fix', 'My mistakes']]);
function sayList(src = S.saySrc) {
  if (src === 'fix') return P.fixes.map(f => [f.now, f.was ? 'You said: ' + f.was : '']);
  if (src === 'base') return SENTENCES;
  if (src === 'new') return customPhrases().reverse();
  if (src === 'p:all') return ALL_PHRASES;
  const c = PARENT.find(c => 'p:' + c[0] === src);
  return c ? catPhrases(c) : ALL_PHRASES;
}
const sayIdxs = store.get('sayIdxs', {});
let sayIdx = sayIdxs[S.saySrc] || 0;
function renderSay() {
  $('say-src').innerHTML = SAY_SOURCES.map(([k, n]) => `<button class="chip ${k === S.saySrc ? 'on' : ''}" data-src="${k}">${esc(n)}</button>`).join('');
  $('say-src').querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const list = sayList();
  $('say-score').hidden = true; $('say-heard').textContent = '';
  $('say-more').hidden = S.saySrc !== 'new';
  if (!list.length) {
    const isNew = S.saySrc === 'new';
    $('say-en').textContent = isNew ? 'Get new phrases' : 'No fixes yet';
    $('say-ko').textContent = isNew ? "Claude writes new phrases for your child's age" : 'Sentences you get wrong in Talk will show up here';
    $('say-count').textContent = ''; return;
  }
  sayIdx = ((sayIdx % list.length) + list.length) % list.length;
  const [en, ko] = list[sayIdx];
  $('say-en').textContent = en; $('say-ko').textContent = ko;
  $('say-count').textContent = `${sayIdx + 1} / ${list.length}`;
}
$('say-src').onclick = e => { resetMic(); const b = e.target.closest('[data-src]'); if (!b) return; S.saySrc = b.dataset.src; saveS(); sayIdx = sayIdxs[S.saySrc] || 0; renderSay(); };
const curSay = () => sayList()[sayIdx]?.[0] || '';
$('say-more').onclick = async () => {
  const b = $('say-more'); if (b.disabled) return;
  b.disabled = true; b.textContent = 'Writing…';
  try { const n = await generatePhrases(10); toast(`${n} new phrases added`); sayIdx = 0; sayIdxs.new = 0; renderSay(); }
  catch (e) { toast(claudeErrorText(e), 3500); }
  b.disabled = false; b.textContent = 'Get 10 more phrases';
};
$('say-listen').onclick = () => { unlockAudio(); stopSpeak(); speak(curSay()); };
$('say-slow').onclick = () => { unlockAudio(); stopSpeak(); speak(curSay(), { rate: Math.max(0.5, S.rate - 0.3) }); };
$('say-next').onclick = () => { resetMic(); sayIdx++; sayIdxs[S.saySrc] = sayIdx; store.set('sayIdxs', sayIdxs); renderSay(); };
$('say-mic').onclick = async () => {
  const target = curSay(); if (!target) return;
  const t = await micListen($('say-mic'), s => $('say-heard').textContent = s, { expect: target });
  if (t == null) return;
  if (!t) { $('say-heard').textContent = "Didn't catch that"; return; }
  checkSay(target, t);
};
function checkSay(target, t) {
  const g = grade(target, t);
  $('say-en').innerHTML = g.html; $('say-heard').textContent = 'Heard: ' + t;
  scoreBadge($('say-score'), g.score);
  if (S.saySrc.startsWith('p:') || S.saySrc === 'new') ratePhrase(target, g.score >= 85);
  logAttempt({ k: S.saySrc === 'base' ? 'sentence' : S.saySrc === 'fix' ? 'fix' : 'phrase', tg: target, h: t, s: g.score, m: g.missed });
  P.said++; if (g.score >= 90) P.perfect++; markToday(); saveP();
}

/* ───────── 발음 교정 ───────── */
// 한 소리의 연습 항목: 단어 → 짝 단어(헷갈리는 소리와 비교) → 문장
function soundItems(snd) {
  return snd.words.map(w => ({ kind: 'word', target: w }))
    .concat(snd.pairs.map(([a, b]) => ({ kind: 'pair', target: a, other: b })))
    .concat([{ kind: 'sentence', target: snd.sentence }]);
}
const tipOf = snd => (S.explainKo && snd.tipKo) ? snd.tipKo : snd.tip;
const curSound = () => SOUNDS.find(x => x.id === S.soundId) || SOUNDS[0];
let soundIdx = 0;
function checkSound(item, heard) {
  if (item.kind === 'sentence') { const g = grade(item.target, heard); return { ok: g.score >= 85, score: g.score, html: g.html }; }
  const h = canon(heard).join(' '), t = canon(item.target).join(' ');
  const ok = (' ' + h + ' ').includes(' ' + t + ' ');
  const confused = !ok && item.other && (' ' + h + ' ').includes(' ' + canon(item.other).join(' ') + ' ');
  return { ok, confused, score: ok ? 100 : 0 };
}
function soundFeedback(item, res, heard) {
  if (res.ok) return item.kind === 'sentence' ? `${res.score} · Nice` : 'Clear!';
  if (res.confused) return `Sounded like "${item.other}"`;
  return item.kind === 'sentence' ? `${res.score} · Try the red words again` : `Sounded like "${heard}"`;
}
function recordSound(id, ok) { const r = P.sounds[id] || { ok: 0, n: 0 }; r.n++; if (ok) r.ok++; P.sounds[id] = r; markToday(); saveP(); }
function renderSound() {
  $('sound-chips').innerHTML = SOUNDS.map(x => { const r = P.sounds[x.id]; return `<button class="chip ${x.id === S.soundId ? 'on' : ''}" data-s="${x.id}">${esc(x.name)}${r && r.n >= 5 ? ` ${Math.round(r.ok / r.n * 100)}%` : ''}</button>`; }).join('');
  $('sound-chips').querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const snd = curSound(), items = soundItems(snd);
  soundIdx = ((soundIdx % items.length) + items.length) % items.length;
  const it = items[soundIdx];
  $('sound-tip').innerHTML = `<b>How to make the ${esc(snd.name)} sound</b>${esc(tipOf(snd))}`;
  $('sound-label').textContent = it.kind === 'word' ? 'Word' : it.kind === 'pair' ? 'Make it sound like this word' : 'Practice in a sentence';
  $('sound-en').textContent = it.target;
  $('sound-en').style.fontSize = it.kind === 'sentence' ? '26px' : '';
  $('sound-vs').innerHTML = it.other ? `Easy to confuse with <b>${esc(it.other)}</b>` : '';
  $('sound-compare').disabled = !it.other; $('sound-compare').style.opacity = it.other ? 1 : .4;
  $('sound-heard').textContent = ''; $('sound-score').hidden = true;
  $('sound-count').textContent = `${soundIdx + 1} / ${items.length}`;
}
const curSoundItem = () => soundItems(curSound())[soundIdx];
$('sound-chips').onclick = e => { resetMic(); const b = e.target.closest('[data-s]'); if (!b) return; S.soundId = b.dataset.s; saveS(); soundIdx = 0; renderSound(); };
$('sound-listen').onclick = () => { unlockAudio(); stopSpeak(); speak(curSoundItem().target, { rate: Math.max(0.6, S.rate - 0.15) }); };
$('sound-compare').onclick = async () => { const it = curSoundItem(); if (!it.other) return; unlockAudio(); stopSpeak(); for (const w of [it.target, it.other, it.target]) { await speak(w, { rate: 0.75 }); await sleep(250); } };
$('sound-next').onclick = () => { resetMic(); soundIdx++; renderSound(); };
$('sound-mic').onclick = async () => {
  const it = curSoundItem();
  const t = await micListen($('sound-mic'), s => $('sound-heard').textContent = s, { expect: it.target });
  if (t == null) return;
  if (!t) { $('sound-heard').textContent = "Didn't catch that"; return; }
  checkSoundTouch(it, t);
};
function checkSoundTouch(it, t) {
  const res = checkSound(it, t);
  if (res.html) $('sound-en').innerHTML = res.html;
  $('sound-heard').textContent = 'Heard: ' + t;
  const sc = $('sound-score'); sc.hidden = false;
  sc.className = 'score ' + (res.ok ? 'good' : 'bad'); sc.textContent = soundFeedback(it, res, t);
  recordSound(S.soundId, res.ok);
  logAttempt({ k: 'sound', x: S.soundId, tg: it.target, h: t, s: res.ok ? 100 : (res.score || 0), m: res.ok ? [] : [it.target] });
}



/* ───────── 육아 표현 간격 반복 ───────── */
function phraseState(en) { return P.phrases[en] || { box: 0, due: 0 }; }
function ratePhrase(en, good) {
  const s = phraseState(en);
  s.box = good ? Math.min(5, s.box + 1) : 1;
  s.due = Date.now() + BOX_GAP[s.box] * DAY + (good ? 0 : 60e3);
  P.phrases[en] = s; saveP();
}
function nextPhrase(list, exclude) {
  const now = Date.now(), c = list.filter(p => p[0] !== exclude);
  if (!c.length) return list[0];
  const due = c.filter(p => phraseState(p[0]).box > 0 && phraseState(p[0]).due <= now).sort((a, b) => phraseState(a[0]).box - phraseState(b[0]).box);
  if (due.length) return due[0];
  const fresh = c.filter(p => !P.phrases[p[0]]);
  if (fresh.length) return fresh[0];
  return c.slice().sort((a, b) => phraseState(a[0]).due - phraseState(b[0]).due)[0];
}

/* ───────── 단어 (간격 반복) ───────── */
const DAY = 864e5;
const BOX_GAP = [0, 0, 1, 3, 7, 16];
function wordState(w) { return P.words[w] || { box: 0, due: 0 }; }
function nextWord(exclude) {
  const now = Date.now();
  const cands = deckList().filter(w => w[0] !== exclude);
  const due = cands.filter(w => wordState(w[0]).box > 0 && wordState(w[0]).due <= now).sort((a, b) => wordState(a[0]).box - wordState(b[0]).box);
  if (due.length) return due[0];
  const fresh = cands.filter(w => !P.words[w[0]]);
  if (fresh.length) return fresh[0];
  return cands.sort((a, b) => wordState(a[0]).due - wordState(b[0]).due)[0];
}
function rateWord(w, good) {
  const s = wordState(w);
  s.box = good ? Math.min(5, s.box + 1) : 1;
  s.due = Date.now() + BOX_GAP[s.box] * DAY + (good ? 0 : 60e3);
  P.words[w] = s; markToday(); saveP();
}
let curWord = null;
function renderWord(w) {
  curWord = w || (curWord && deckOf(curWord) === (S.deck || 'idioms') ? curWord : nextWord());
  document.querySelectorAll('#word-deck button').forEach(b => b.classList.toggle('on', b.dataset.deck === (S.deck || 'idioms')));
  const [en, ko, ex, exKo] = curWord; const s = wordState(en);
  $('word-en').textContent = en; $('word-ko').textContent = ko; $('word-ex').textContent = ex; $('word-ex-ko').textContent = exKo || ''; $('word-heard').textContent = '';
  $('word-box').innerHTML = [1, 2, 3, 4, 5].map(i => `<i class="${s.box >= i ? 'on' : ''}"></i>`).join('');
  const list = deckList(), learned = list.filter(x => wordState(x[0]).box >= 3).length;
  $('word-count').textContent = `${learned} / ${list.length}`;
}
$('word-deck').onclick = e => { resetMic(); const b = e.target.closest('[data-deck]'); if (!b) return; S.deck = b.dataset.deck; saveS(); curWord = null; renderWord(); };
async function playWord() { const [en, ko, ex] = curWord; stopSpeak(); await speak(en); await speak(ko, { lang: 'ko' }); await speak(ex); }
$('word-listen').onclick = () => { unlockAudio(); playWord(); };
$('word-yes').onclick = () => { resetMic(); rateWord(curWord[0], true); renderWord(nextWord(curWord[0])); };
$('word-no').onclick = () => { resetMic(); rateWord(curWord[0], false); renderWord(nextWord(curWord[0])); };
$('word-mic').onclick = async () => {
  const t = await micListen($('word-mic'), s => $('word-heard').textContent = s, { expect: curWord[2] });
  if (t == null) return;
  if (!t) { $('word-heard').textContent = "Didn't catch that"; return; }
  checkWord(t);
};
function checkWord(t) {
  const g = grade(curWord[2], t);
  logAttempt({ k: 'word', tg: curWord[2], h: t, s: g.score, m: g.missed });
  $('word-ex').innerHTML = `<span class="en" style="font-size:19px;font-weight:600">${g.html}</span>`;
  $('word-heard').textContent = `${g.score} · Heard: ${t}`;
}

/* ───────── 질문하기: 예문에 대해 Claude에게 묻기 ───────── */
const ASK_SCHEMA = { type: 'object', properties: { answer: { type: 'string' } }, required: ['answer'], additionalProperties: false };
let askCtx = null, askHist = [];
function openAsk(ctx) {
  askCtx = ctx; askHist = [];
  $('ask-ctx').innerHTML = `<b>${esc(ctx.item)}</b>${ctx.meaning ? ` <span>${esc(ctx.meaning)}</span>` : ''}<p>${esc(ctx.sentence)}</p>${ctx.sentenceKo ? `<small>${esc(ctx.sentenceKo)}</small>` : ''}`;
  $('ask-log').innerHTML = `<p class="ask-hint">Ask anything about this sentence. For example: "Why is there an s after Fridays?" or "금요일마다를 다르게 말할 수도 있어?"</p>`;
  $('ask-input').value = ''; $('ask').hidden = false; stopSpeak();
}
function addAsk(kind, text) {
  $('ask-log').querySelector('.ask-hint')?.remove();
  const el = document.createElement('div'); el.className = 'ask-msg ' + kind; el.textContent = text;
  if (kind === 'a') { const b = document.createElement('button'); b.className = 'say'; b.innerHTML = SPK; b.setAttribute('aria-label', 'Listen'); b.onclick = () => { unlockAudio(); stopSpeak(); speak(text, { lang: /[가-힣]/.test(text) ? 'ko' : 'en' }); }; el.prepend(b); }
  $('ask-log').appendChild(el); $('ask-log').scrollTop = $('ask-log').scrollHeight;
  return el;
}
async function sendAsk(q) {
  q = q.trim(); if (!q || !askCtx) return;
  addAsk('q', q); $('ask-input').value = '';
  const wait = addAsk('a wait', 'Thinking…');
  try {
    askHist.push({ role: 'user', content: q });
    const { txt } = await callClaude({
      schema: ASK_SCHEMA, maxTokens: 2000,
      system: `You are a friendly English tutor for a Korean adult learning everyday spoken English (they want to talk to their toddler in English).
They are studying this item and example. Item: "${askCtx.item}"${askCtx.meaning ? ` (meaning: ${askCtx.meaning})` : ''}. Example sentence: "${askCtx.sentence}"${askCtx.sentenceKo ? ` (Korean: ${askCtx.sentenceKo})` : ''}.
Answer the learner's question about it. Reply in the same language the learner used: if they wrote in Korean, answer in Korean and quote English words as needed; if in English, answer in simple English.
Be clear and short: 2 to 5 sentences, plain text only (no markdown, no bullet symbols). When it helps, add one or two more natural example sentences.`,
      messages: askHist
    });
    const ans = (JSON.parse(txt).answer || '').trim() || 'Sorry, I could not answer that.';
    askHist.push({ role: 'assistant', content: JSON.stringify({ answer: ans }) });
    wait.remove(); addAsk('a', ans);
  } catch (e) { askHist.pop(); wait.remove(); addAsk('err', claudeErrorText(e)); }
}
$('ask-send').onclick = () => sendAsk($('ask-input').value);
$('ask-input').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendAsk($('ask-input').value); } });
$('ask-close').onclick = () => { stopListen(true); stopSpeak(); $('ask').hidden = true; };
$('ask').addEventListener('click', e => { if (e.target.id === 'ask') $('ask-close').click(); });
async function askByVoice(btn, lang) {
  if (btn.classList.contains('rec')) { stopListen(false); return; }
  btn.classList.add('rec'); const orig = btn.textContent; btn.textContent = 'Listening… tap to stop';
  const t = await listen({ lang, waitMs: 10000, silenceMs: 2200, resume: false, onInterim: x => $('ask-input').value = x });
  btn.classList.remove('rec'); btn.textContent = orig;
  if (t) sendAsk(t); else toast("I couldn't hear you. Try again.");
}
$('ask-mic-ko').onclick = () => askByVoice($('ask-mic-ko'), 'ko-KR');
$('ask-mic-en').onclick = () => askByVoice($('ask-mic-en'), 'en-US');
$('word-ask').onclick = () => { const [en, ko, ex, exKo] = curWord; openAsk({ item: en, meaning: ko, sentence: ex, sentenceKo: exKo }); };
$('say-ask').onclick = () => { const it = sayList()[sayIdx]; if (!it) return; openAsk({ item: it[0], meaning: '', sentence: it[0], sentenceKo: it[1] }); };

/* ───────── 설정 ───────── */
function renderSettings() {
  renderKeyState();
  $('set-credit').value = S.credit || ''; renderCredit();
  $('set-born').value = S.born || ''; $('set-child').value = S.child || ''; $('set-child-say').value = S.childSay || ''; $('set-child-ko').value = S.childKo || '';
  renderSayChips();
  $('set-key').value = S.key; $('set-model').value = S.model; $('set-level').value = S.level;
  $('set-rate').value = S.rate; $('rate-val').textContent = S.rate.toFixed(2) + 'x';
  $('set-repeat').checked = S.repeatFix; $('set-ko').checked = S.koExplain; $('set-auto').checked = S.autoRead; $('set-explain-ko').checked = !!S.explainKo; $('set-micdebug').checked = !!S.micDebug; $('set-me').value = S.me || ''; $('set-me-year').value = S.meYear || ''; $('set-partner').value = S.partner || ''; $('set-partner-year').value = S.partnerYear || ''; $('set-child-sex').value = S.childSex || ''; $('set-asr').value = S.asrModel || 'whisper-base.en';
  loadVoices();
}
// 붙여넣는 순간 바로 저장 (화면을 그냥 나가도 남도록)
const cleanKey = v => String(v || '').replace(/[\s"'`\u200B-\u200D\uFEFF]/g, '');
const isKey = k => /^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k);
// 자동 완성 등으로 키가 아닌 값이 들어와도, 이미 저장된 올바른 키를 덮어쓰지 않아요
function setKeyFrom(v) {
  const k = cleanKey(v);
  if (k && !isKey(k) && isKey(S.key)) { renderKeyState(`Not saved: that doesn't look like a Claude API key. Your saved key (…${S.key.slice(-4)}) is kept.`); return false; }
  S.key = k; saveS(); renderKeyState(); return true;
}
$('set-key').oninput = $('set-key').onchange = e => setKeyFrom(e.target.value);
$('key-show').onclick = () => { const i = $('set-key'); const on = i.classList.toggle('masked'); $('key-show').textContent = on ? 'Show' : 'Hide'; };
function renderKeyState(warn) {
  const el = $('key-state'); if (!el) return;
  if (warn) { el.textContent = warn; el.className = 'key-state bad'; return; }
  const k = S.key || '';
  const looks = /^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k);
  el.textContent = !k ? 'No key saved here yet'
    : looks ? `Saved · ${k.slice(0, 13)}…${k.slice(-4)} (${k.length} characters)`
    : `This doesn't look like a Claude API key. It should start with "sk-ant-". Saved: ${k.slice(0, 4)}…${k.slice(-4)} (${k.length} characters)`;
  el.className = 'key-state ' + (looks ? 'ok' : k ? 'bad' : '');
}
$('set-model').onchange = e => { S.model = e.target.value; saveS(); };
$('set-level').onchange = e => { S.level = e.target.value; saveS(); };
$('set-rate').oninput = e => { S.rate = +e.target.value; $('rate-val').textContent = S.rate.toFixed(2) + 'x'; saveS(); };
$('set-rate').onchange = () => { unlockAudio(); stopSpeak(); speak('This is how fast I will speak.'); };
$('set-voice').onchange = e => { S.voice = e.target.value; S.badVoices = (S.badVoices || []).filter(n => n !== S.voice); saveS(); unlockAudio(); stopSpeak(); speak('Hi! Nice to meet you.'); };
$('set-repeat').onchange = e => { S.repeatFix = e.target.checked; saveS(); };
$('set-ko').onchange = e => { S.koExplain = e.target.checked; saveS(); };
$('set-auto').onchange = e => { S.autoRead = e.target.checked; saveS(); };
$('set-explain-ko').onchange = e => { S.explainKo = e.target.checked; saveS(); };
['me', 'partner', 'child-sex'].forEach(k => { const key = { me: 'me', partner: 'partner', 'child-sex': 'childSex' }[k]; $('set-' + k).onchange = e => { S[key] = e.target.value; saveS(); }; });
$('set-me-year').onchange = e => { S.meYear = e.target.value.replace(/\D/g, '').slice(0, 4); saveS(); };
$('set-partner-year').onchange = e => { S.partnerYear = e.target.value.replace(/\D/g, '').slice(0, 4); saveS(); };
$('set-micdebug').onchange = e => { S.micDebug = e.target.checked; saveS(); };
$('set-asr').onchange = e => { S.asrModel = e.target.value; saveS(); if (window.ASR) { ASR.setModel(S.asrModel); ASR.load().catch(() => {}); showAsrProgress(); } };
$('set-credit').onchange = e => {
  const v = parseFloat(String(e.target.value).replace(/[^0-9.]/g, ''));
  S.credit = v > 0 ? v : 0; S.creditSince = Date.now(); saveS(); renderCredit();
  toast(S.credit ? `Tracking from today with ${usd(S.credit)}` : 'Credit tracking is off');
};
$('set-born').onchange = e => { S.born = e.target.value; saveS(); };
$('set-child').onchange = e => { S.child = e.target.value.trim().slice(0, 30); saveS(); rebuildPhrases(); renderSayChips(); };
$('set-child-say').onchange = e => { S.childSay = e.target.value.trim().slice(0, 40); saveS(); renderSayChips(); };
$('set-child-ko').onchange = e => { S.childKo = e.target.value.trim().slice(0, 20); saveS(); };
// 발음용 철자 후보: 눌러서 들어보고 마음에 들면 바로 선택
// 입력한 영어 이름에서 자동으로 만들어요 (음절 나누기, u→oo, 열린 a→ah)
function sayCandidates(name) {
  if (!name) return [];
  const split = name.replace(/([aeiou])([^aeiou\s-])(?=[aeiouy])/gi, '$1-$2');
  const oo = x => x.replace(/u(?=[^aeiou]|$)/gi, 'oo');
  const ah = x => x.replace(/a(?=-)/gi, 'ah');
  return [...new Set([oo(split), ah(oo(split)), oo(split).replace(/-/g, ' '), oo(name), split, ah(split)])].filter(x => x.toLowerCase() !== name.toLowerCase()).slice(0, 6);
}
function renderSayChips() {
  $('child-say-chips').innerHTML = sayCandidates(S.child).map(c => `<button type="button" class="chip ${c === S.childSay ? 'on' : ''}" data-say="${esc(c)}">${esc(c)}</button>`).join('');
}
$('child-say-chips').onclick = e => {
  const b = e.target.closest('[data-say]'); if (!b) return;
  S.childSay = b.dataset.say; saveS(); $('set-child-say').value = S.childSay; renderSayChips();
  unlockAudio(); stopSpeak(); speak(`Good morning, ${S.childSay}! I love you, ${S.childSay}.`);
};
$('child-say-test').onclick = () => { unlockAudio(); stopSpeak(); const n = S.childSay || S.child || 'sweetie'; speak(`Good morning, ${n}! I love you, ${n}.`); };
$('mic-test').onclick = async () => {
  const out = $('mic-test-out');
  if (!SR) { out.textContent = 'Speech recognition is not available here. Open Speak in Safari.'; return; }
  
  out.textContent = 'Starting mic…';
  const t = await listen({ waitMs: 7000, silenceMs: 1500, resume: false, onState: st => { if (st === 'on') out.textContent = 'Mic is on. Say "Good morning" now…'; }, onInterim: x => out.textContent = 'Hearing: ' + x });
  const d = micDiag, yn = b => b ? 'yes' : 'no';
  const steps = `Mic started: ${yn(d.started)} · Mic on: ${audioStartSeen || d.audio ? yn(d.audio) : 'unknown'} · Sound: ${yn(d.sound || d.results)} · Words: ${yn(d.results)}`;
  const log = '\n' + micLog.join(' · ');
  out.textContent = (t ? `It works. Heard: "${t}"` : MIC_HELP[lastSRError] || (lastSRError ? `Error: ${lastSRError}` : (audioStartSeen && !d.audio) ? MIC_HELP['no-audio'] : d.sound ? 'The mic heard sound but no words. Speak a little closer and clearer.' : "Didn't hear anything. Check that Dictation is on and try a little louder.")) + '\n' + steps + log;
};
$('set-test').onclick = async () => {
  if (!setKeyFrom($('set-key').value)) $('set-key').value = S.key;
  const out = $('set-test-out'); out.textContent = 'Checking…';
  const saved = history; history = [];
  try { const r = await askClaude('I yesterday went to the park with my friend.', { nolog: true }); out.textContent = r.has_error ? `Connected · Example fix: ${r.corrected}` : 'Connected'; }
  catch (e) { out.textContent = claudeErrorText(e); }
  history = saved; P.turns = Math.max(0, P.turns - 1); saveP();
};
$('set-clear').onclick = () => {
  const b = $('set-clear');
  if (b.dataset.armed) { P.words = {}; P.phrases = {}; P.sounds = {}; P.fixes = []; P.days = []; P.said = P.perfect = P.turns = 0; saveP(); delete b.dataset.armed; b.textContent = 'Reset all progress'; toast('Progress reset'); }
  else { b.dataset.armed = '1'; b.textContent = 'Tap again to delete everything'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Reset all progress'; }, 4000); }
};

/* ───────── 운전 모드 ───────── */
const D = { mode: 'talk', run: 0, active: false, started: false, history: [], sayIdx: store.get('dSayIdx', 0), wake: null };
const orb = $('d-orb');
function dSet(state, status, main, sub, mainHTML) {
  orb.className = 'orb ' + (state || '');
  if (status != null) $('d-status').textContent = status;
  if (mainHTML != null) $('d-main').innerHTML = mainHTML; else if (main != null) $('d-main').textContent = main;
  if (sub != null) $('d-sub').textContent = sub;
  if (main != null || mainHTML != null) {
    // 글이 길면 글자를 줄이고, 맨 위부터 보이게
    const n = $('d-main').textContent.length;
    $('d-main').className = 'd-main' + (n > 220 ? ' xs' : n > 120 ? ' sm' : '');
    $('drive').classList.toggle('long', n > 120);
    $('d-text').scrollTop = 0;
  }
}
const alive = id => D.active && D.run === id;
async function dSpeak(id, text, opt = {}) {
  if (!alive(id)) throw 'stop';
  dSet('speak', 'Speaking');
  await speak(text, opt);
  if (!alive(id)) throw 'stop';
}
function splitForRepeat(text) {
  // 문장 단위로 나누고, 너무 짧은 건 붙이고, 너무 긴 건 쉼표에서 나눠요
  const sents = String(text).match(/[^.!?]+[.!?]*/g)?.map(x => x.trim()).filter(Boolean) || [String(text)];
  const out = [];
  for (const sn of sents) {
    const pieces = toks(sn).length > 16 ? sn.split(/,\s*/).map((x, i, a) => x + (i < a.length - 1 ? ',' : '')) : [sn];
    for (const pc of pieces) {
      if (out.length && toks(out[out.length - 1]).length < 4) out[out.length - 1] += ' ' + pc; else out.push(pc);
    }
  }
  return out.length ? out : [String(text)];
}
async function dListen(id, status = 'Listening', silenceMs = 1500, expect = '', maxMs = 0) {
  if (!alive(id)) throw 'stop';
  beep(880, 0.1); await sleep(180);
  dSet('listen', status);
  const t = await listen({ waitMs: 8000, silenceMs, expect, maxMs: maxMs || undefined, onInterim: s => { if (alive(id)) $('d-sub').textContent = s; } });
  if (!alive(id)) throw 'stop';
  if (MIC_HELP[lastSRError]) throw new Error('MIC:' + lastSRError);
  await sleep(300); // 아이폰이 녹음에서 재생으로 바뀔 시간
  return t;
}
function command(t) {
  const s = toks(t).join(' ');
  if (/^(stop|pause|wait)( please)?$/.test(s)) return 'pause';
  if (/^(next|skip|next one|next please|pass)$/.test(s)) return 'next';
  if (/^(repeat|again|one more time|say it again|what|sorry|pardon)( please)?$/.test(s)) return 'repeat';
  if (/^(slower|slow down|slowly|speak slowly)( please)?$/.test(s)) return 'slower';
  if (/^(faster|speed up)( please)?$/.test(s)) return 'faster';
  if (/^(new topic|change topic|change the topic)$/.test(s)) return 'topic';
  return null;
}
async function handleRate(cmd, id) {
  S.rate = Math.round(Math.min(1.3, Math.max(0.55, S.rate + (cmd === 'slower' ? -0.1 : 0.1))) * 100) / 100; saveS();
  await dSpeak(id, cmd === 'slower' ? 'Okay, slower.' : 'Okay, faster.');
}

async function driveTalk(id) {
  if (!S.key) { dSet('paused', 'No API key', 'Add your Claude API key in Settings', 'Parent, Sounds and Words work without a key'); await speak('Please add your API key in settings first.'); D.active = false; return; }
  let r, silent = 0, lead = '';
  const think = async (text) => {
    dSet('think', 'Thinking', null, '');
    const saved = history; history = D.history;
    try { return await askClaude(text, { drive: true }); }
    finally { D.history = history; history = saved; }
  };
  if (!D.history.length) r = await think('[START]');
  else r = { reply: D.lastReply ? `Let's pick up where we left off. ${D.lastReply}` : 'Where were we? Tell me more.', has_error: false };
  for (;;) {
    if (!alive(id)) return;
    if (r.has_error && r.corrected) {
      dSet('fix', 'Say it like this', r.corrected, r.original ? 'You said: ' + r.original : '');
      await dSpeak(id, `Small fix. ${r.corrected}`, { rate: Math.max(0.6, S.rate - 0.05) });
      if (S.koExplain && r.explanation_ko) { dSet('fix', 'Why', null, r.explanation_ko); await dSpeak(id, r.explanation_ko, { lang: S.explainKo ? 'ko' : 'en' }); }
      if (S.repeatFix) {
        // 긴 교정 문장은 한 부분씩 따라 해요 (한 번에 다 외워 말하기는 어려우니까요)
        const parts = splitForRepeat(r.corrected), scores = [];
        if (parts.length > 1) await dSpeak(id, "Let's say it one part at a time.");
        else await dSpeak(id, S.koExplain && r.explanation_ko ? `Say it with me. ${r.corrected}` : 'Say it with me.');
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i], label = parts.length > 1 ? `Part ${i + 1} of ${parts.length}` : 'Repeat after me';
          let best = null;
          for (let tryN = 0; tryN < 2; tryN++) {
            if (parts.length > 1 || tryN > 0) { dSet('speak', label, part, ''); await dSpeak(id, part, { rate: tryN ? Math.max(0.6, S.rate - 0.15) : S.rate }); }
            dSet('listen', label, part, '');
            const t = await dListen(id, label, 1800, part);
            const cmd = t ? command(t) : null;
            if (cmd === 'pause') { dPause(); return; }
            if (!t || cmd) break;
            const g = grade(part, t);
            logAttempt({ k: 'fixrepeat', tg: part, h: t, s: g.score, m: g.missed });
            dSet('speak', label, null, 'Heard: ' + t, g.html);
            best = Math.max(best ?? 0, g.score);
            if (g.score >= 80) break;
            if (tryN === 0) await dSpeak(id, 'Once more.');
          }
          if (best != null) scores.push(best);
        }
        if (scores.length) { const a = scores.reduce((x, y) => x + y, 0) / scores.length; lead = a >= 85 ? 'Perfect!' : a >= 65 ? 'Nice job!' : 'Good try!'; }
      }
    }
    D.lastReply = r.reply.replace(/^Let's pick up where we left off\. /, '');
    dSet('speak', 'Speaking', r.reply, '');
    // 칭찬과 다음 말을 한 번에 이어서 읽어 끊김을 줄여요
    await dSpeak(id, lead ? `${lead} ${r.reply}` : r.reply); lead = '';
    let heard = '';
    for (;;) {
      heard = await dListen(id, 'Listening', 2400, '', 45000);
      if (!heard) {
        silent++;
        if (silent >= 2) { await dSpeak(id, "I'll wait. Tap the screen when you're ready."); dPause(); return; }
        await dSpeak(id, r.reply); continue;
      }
      silent = 0;
      const cmd = command(heard);
      if (cmd === 'pause') { dPause(); return; }
      if (cmd === 'repeat') { await dSpeak(id, r.reply); continue; }
      if (cmd === 'slower' || cmd === 'faster') { await handleRate(cmd, id); await dSpeak(id, r.reply); continue; }
      if (cmd === 'topic' || cmd === 'next') { heard = "Let's talk about something different."; }
      break;
    }
    dSet('think', 'Thinking', null, 'You said: ' + heard);
    r = await think(heard);
  }
}

async function driveSay(id) {
  let genTried = false;
  // 육아 표현: 처음 보는 표현은 듣고 따라 하기, 본 적 있는 표현은 한국어만 듣고 영어로 떠올리기
  let last = '';
  for (;;) {
    const src = S.saySrc === 'base' || S.saySrc === 'fix' ? 'p:all' : S.saySrc;
    // 'new'를 골랐으면 새 표현만, 아니면 고른 상황(+ 새 표현은 '육아 전체'에 포함)
    const pool = (P.fixes.length ? P.fixes.slice(0, 10).filter(f => (Date.now() - f.at) < 7 * DAY).map(f => [f.now, '', 'My mistake']) : []).concat(sayList(src));
    const now = Date.now();
    const exhausted = !pool.some(p => !P.phrases[p[0]] || (phraseState(p[0]).box > 0 && phraseState(p[0]).due <= now));
    if (exhausted && S.key && !genTried) {
      genTried = true;
      dSet('think', 'Finding new phrases', null, '');
      await dSpeak(id, 'Great work. Let me find some new phrases for you.');
      try { if (await generatePhrases(10)) genTried = false; } catch {}
      if (!alive(id)) return;
      continue;
    }
    const p = nextPhrase(pool, last); last = p[0];
    const [en, ko, cat] = p;
    const seen = phraseState(en).box > 0 && ko;
    let good = false, tries = 0, rate = S.rate;
    if (seen) {
      dSet('think', 'Say it in English', ko, cat || '');
      await dSpeak(id, ko, { lang: 'ko' });
      const t = await dListen(id, 'Say it in English', 1500, en);
      const cmd = t ? command(t) : null;
      if (cmd === 'pause') { dPause(); return; }
      if (cmd === 'next') { continue; }
      if (t && !cmd) {
        const g = grade(en, t);
        logAttempt({ k: 'phrase', r: 1, tg: en, h: t, s: g.score, m: g.missed });
        dSet('speak', `Score ${g.score}`, null, 'Heard: ' + t, g.html);
        if (g.score >= 85) { await dSpeak(id, 'Perfect!'); ratePhrase(en, true); P.said++; P.perfect++; saveP(); markToday(); await sleep(300); continue; }
      }
      await dSpeak(id, 'Listen.');
    }
    while (!good && tries < 3) {
      dSet('speak', 'Listen and repeat', en, ko);
      if (!seen && tries === 0 && ko) await dSpeak(id, ko, { lang: 'ko' });
      await dSpeak(id, en, { rate });
      const t = await dListen(id, 'Repeat after me', 1500, en);
      const cmd = t ? command(t) : null;
      if (cmd === 'pause') { dPause(); return; }
      if (cmd === 'next') break;
      if (cmd === 'repeat') continue;
      if (cmd === 'slower' || cmd === 'faster') { await handleRate(cmd, id); rate = S.rate; continue; }
      tries++;
      if (!t) continue;
      const g = grade(en, t);
      logAttempt({ k: 'phrase', tg: en, h: t, s: g.score, m: g.missed });
      P.said++; markToday();
      dSet('speak', `Score ${g.score}`, null, 'Heard: ' + t, g.html);
      if (g.score >= 85) { good = true; P.perfect++; await dSpeak(id, ['Perfect!', 'Great job!', 'Nice!'][Math.floor(Math.random() * 3)]); }
      else if (tries < 3) {
        const miss = g.missed.slice(0, 3);
        await dSpeak(id, miss.length ? `Almost. Listen to ${miss.join(', ')}.` : 'Almost. Once more.');
        for (const w of miss) await dSpeak(id, w, { rate: 0.7 });
        rate = Math.max(0.6, S.rate - 0.15 * tries);
      } else await dSpeak(id, "Good effort. We'll practice it again soon.");
    }
    ratePhrase(en, good && !seen); // 회상 실패 후 다시 배운 표현은 처음 단계부터
    await sleep(300);
  }
}

async function driveSound(id) {
  let snd = curSound(), items = soundItems(snd), i = 0, first = true;
  for (;;) {
    if (!alive(id)) return;
    if (first) { dSet('speak', `The ${snd.name} sound`, snd.name, tipOf(snd)); await dSpeak(id, tipOf(snd), { lang: S.explainKo ? 'ko' : 'en' }); first = false; }
    const it = items[i];
    let tries = 0, done = false;
    while (!done) {
      dSet('speak', it.kind === 'pair' ? `Not "${it.other}"` : 'Listen', it.target, it.other ? `Easy to confuse with ${it.other}` : '');
      if (it.other && tries === 0) { await dSpeak(id, it.target, { rate: 0.8 }); await sleep(200); await dSpeak(id, 'not', { rate: 1 }); await dSpeak(id, it.other, { rate: 0.8 }); await sleep(200); }
      await dSpeak(id, it.target, { rate: it.kind === 'sentence' ? S.rate : 0.8 });
      const t = await dListen(id, 'Your turn', 1500, it.kind === 'sentence' ? it.target : '');
      const cmd = t ? command(t) : null;
      if (cmd === 'pause') { dPause(); return; }
      if (cmd === 'next') break;
      tries++;
      if (!t) { if (tries >= 3) done = true; continue; }
      const res = checkSound(it, t);
      recordSound(snd.id, res.ok);
      logAttempt({ k: 'sound', x: snd.id, tg: it.target, h: t, s: res.ok ? 100 : (res.score || 0), m: res.ok ? [] : [it.target] });
      dSet(res.ok ? 'speak' : 'fix', soundFeedback(it, res, t), null, 'Heard: ' + t, res.html || null);
      if (res.ok) { await dSpeak(id, ['Perfect!', 'Clear!', 'Great!'][Math.floor(Math.random() * 3)]); done = true; }
      else if (tries >= 3) { await dSpeak(id, "Let's move on."); done = true; }
      else if (res.confused) { await dSpeak(id, `I heard ${it.other}.`); await dSpeak(id, tipOf(snd).split('.')[0] + '.', { lang: S.explainKo ? 'ko' : 'en' }); }
      else await dSpeak(id, 'Try again.');
    }
    i++;
    if (i >= items.length) {
      const k = (SOUNDS.indexOf(snd) + 1) % SOUNDS.length;
      snd = SOUNDS[k]; S.soundId = snd.id; saveS(); items = soundItems(snd); i = 0; first = true;
      await dSpeak(id, `Next sound: ${snd.name}.`);
    }
    await sleep(300);
  }
}

async function driveWords(id) {
  let w = nextWord();
  for (;;) {
    if (!alive(id)) return;
    const [en, ko, ex, exKo] = w;
    dSet('speak', 'New word', en, ko);
    await dSpeak(id, en); await sleep(250);
    await dSpeak(id, ko, { lang: 'ko' });
    dSet('speak', null, en, exKo ? `${ex}\n${exKo}` : ex);
    await dSpeak(id, `${ex} Your turn.`);
    let good = false, tries = 0;
    while (tries < 2) {
      dSet('listen', null, ex, ko);
      const t = await dListen(id, 'Repeat the example', 1500, ex);
      const cmd = t ? command(t) : null;
      if (cmd === 'pause') { dPause(); return; }
      if (cmd === 'next') break;
      if (cmd === 'repeat') { await dSpeak(id, ex); continue; }
      if (cmd === 'slower' || cmd === 'faster') { await handleRate(cmd, id); await dSpeak(id, ex); continue; }
      tries++;
      if (!t) { if (tries < 2) await dSpeak(id, ex, { rate: 0.75 }); continue; }
      const g = grade(ex, t);
      logAttempt({ k: 'word', tg: ex, h: t, s: g.score, m: g.missed });
      const hasWord = canon(en).every(x => canon(t).includes(x));
      dSet('speak', `Score ${g.score}`, null, 'Heard: ' + t, g.html);
      if (hasWord && g.score >= 75) { good = true; await dSpeak(id, 'Great!'); break; }
      if (tries < 2) { await dSpeak(id, `Listen. ${en}. ${ex}`, { rate: 0.75 }); }
    }
    rateWord(en, good);
    if (!good) await dSpeak(id, "We'll see it again soon.");
    w = nextWord(en);
    await sleep(300);
  }
}

async function dRun() {
  const id = ++D.run; D.active = true;
  $('d-hint').hidden = false;
  try {
    if (D.mode === 'talk') await driveTalk(id);
    else if (D.mode === 'say') await driveSay(id);
    else if (D.mode === 'sound') await driveSound(id);
    else await driveWords(id);
  } catch (e) {
    if (e === 'stop') return;
    if (!alive(id)) return;
    const msg = claudeErrorText(e);
    dSet('paused', String(e?.message || '').startsWith('MIC:') ? 'Microphone problem' : 'Something went wrong', msg, 'Tap the screen to try again');
    D.active = false;
    await speak('Something went wrong. Tap the screen to try again.');
  }
}
function dPause() {
  D.active = false; D.run++;
  stopSpeak(); stopListen(true);
  dSet('paused', 'Paused · Tap the screen to continue', null, '');
}
function dStart() {
  unlockAudio(true);
  D.started = true;
  dRun();
}
async function wakeLock(on) {
  try {
    if (on && 'wakeLock' in navigator) D.wake = await navigator.wakeLock.request('screen');
    else if (!on && D.wake) { await D.wake.release(); D.wake = null; }
  } catch {}
}
function renderScenes() {
  const el = $('d-scn'); if (!el) return;
  el.hidden = D.mode !== 'talk';
  if (!DRIVE_SCENES.some(x => x[0] === S.topic)) { S.topic = 'dad'; saveS(); }
  el.innerHTML = DRIVE_SCENES.map(([k, n]) => `<button data-scn="${k}" class="${k === S.topic ? 'on' : ''}">${esc(n)}</button>`).join('');
}
function openDrive() {
  renderScenes();
  unlockAudio(true);
  if (window.ASR) { ASR.load().catch(() => {}); if (!ASR.isReady()) showAsrProgress(); }
  $('drive').hidden = false;
  document.querySelectorAll('#d-mode button').forEach(b => b.classList.toggle('on', b.dataset.m === D.mode));
  dSet('', 'Tap anywhere to start', modeTitle(), modeDesc());
  wakeLock(true);
}
const DRIVE_SCENES = [['dad', 'Parenting'], ['trip', 'Travel'], ['shop', 'Cafe & restaurant'], ['free', 'Free talk']];
const modeTitle = () => ({ talk: ({ dad: 'Parenting role-play', trip: 'Travel role-play', shop: 'Cafe & restaurant role-play', coach: 'How do I say…?' })[S.topic] || 'English talk', say: 'Parent phrases', sound: 'Pronunciation · ' + curSound().name, words: 'Words' })[D.mode];
const modeDesc = () => ({ talk: ({ trip: "I play the airport, hotel or taxi staff. You're the traveler. Mistakes get fixed right away.", shop: "I play the barista, server or shop clerk. You're the customer. Mistakes get fixed right away.", free: 'Talk about anything. Mistakes get fixed right away.' })[S.topic] || "Hear a situation and say what you'd tell your child. Word order mistakes get fixed right away.", say: 'Repeat at first. Once you know a phrase, hear only the Korean and say it in English.', sound: 'Practice tricky sounds by comparing word pairs.', words: 'Hear the word, its meaning and an example, then say the example.' })[D.mode];
function closeDrive() {
  actx = null; // 녹음용 처리기는 닫지 않고 계속 써요
  dPause(); D.started = false; $('drive').hidden = true; wakeLock(false); renderHome(); }
$('open-drive').onclick = () => { openDrive(); };
$('d-exit').onclick = closeDrive;
$('d-scn').onclick = e => {
  const b = e.target.closest('[data-scn]'); if (!b || b.dataset.scn === S.topic) return;
  const was = D.active; dPause();
  S.topic = b.dataset.scn; saveS(); D.history = []; D.lastReply = ''; renderScenes();
  dSet('', was ? 'Starting' : 'Tap anywhere to start', modeTitle(), modeDesc());
  if (was) dStart();
};
$('d-stage').onclick = () => { if (D.active) dPause(); else dStart(); };
$('d-mode').onclick = e => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  const was = D.active; dPause();
  D.mode = b.dataset.m; store.set('dMode', D.mode); renderScenes();
  document.querySelectorAll('#d-mode button').forEach(x => x.classList.toggle('on', x === b));
  dSet('', was ? 'Starting' : 'Tap anywhere to start', modeTitle(), modeDesc());
  if (was) dStart();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && D.active) dPause();
  if (!document.hidden && !$('drive').hidden) wakeLock(true);
});
D.mode = store.get('dMode', 'talk');

/* ───────── 아이 카드: 개월 수, 만 나이, 태어난 날 수, 디데이 ───────── */
function birthDate() {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(S.born || ''); if (!m) return null;
  return new Date(+m[1], +m[2] - 1, +(m[3] || 1));
}
const ORD = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
function kidInfo() {
  const b = birthDate(); if (!b) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((today - b) / DAY) + 1; // 태어난 날이 1일째 (Day 1)
  if (days < 1) return null;
  const months = childMonths();
  let years = today.getFullYear() - b.getFullYear();
  if (today < new Date(today.getFullYear(), b.getMonth(), b.getDate())) years--;
  const name = S.child || S.childKo || 'Your little one';
  const marks = [];
  const k = years + 1, bd = new Date(b.getFullYear() + k, b.getMonth(), b.getDate());
  marks.push({ label: `Turns ${k}`, d: Math.round((bd - today) / DAY) });
  const hundred = Math.ceil(days / 100) * 100;
  marks.push({ label: `Day ${hundred.toLocaleString()}`, d: hundred - days });
  if (days < 1000 && hundred !== 1000) marks.push({ label: 'Day 1,000', d: 1000 - days });
  marks.sort((a, b) => a.d - b.d);
  return { name, months, years, days, marks: marks.slice(0, 3) };
}
function renderKid() {
  const k = kidInfo(), el = $('kid');
  el.hidden = !k; if (!k) return;
  const age = k.months < 36 ? `${k.months} ${k.months === 1 ? 'month' : 'months'} old` : `${k.years} years old`;
  const sub = k.months < 36 ? `${k.years} ${k.years === 1 ? 'year' : 'years'} old` : `${k.months} months old`;
  el.innerHTML = `<div class="kid-top"><b>${esc(k.name)} is ${age}</b><span>${sub} · Day ${k.days.toLocaleString()}</span></div>
    <div class="kid-dday">${k.marks.map(m => `<div><span>${esc(m.label)}</span>${m.d === 0 ? '<b>Today!</b>' : `<b>${m.d}</b><small>${m.d === 1 ? 'day to go' : 'days to go'}</small>`}</div>`).join('')}</div>`;
}

/* ───────── 기록·분석 ───────── */
const KIND_KO = { phrase: 'Parent phrases', sentence: 'Everyday sentences', fix: 'My mistakes', word: 'Word examples', sound: 'Pronunciation', talk: 'Talk', fixrepeat: 'Repeating fixes' };
const times = n => `${n} ${n === 1 ? 'time' : 'times'}`;
const hourLabel = h => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
const STOP = new Set('i me my you your he she it we they them a an the and or but so to of in on at for with is am are was were be been do does did have has had not no yes it\'s i\'m that this what there here can will would just very really oh okay ok um uh like'.split(' '));
const FILLERS = ['um', 'uh', 'like', 'you know', 'i mean', 'kind of', 'actually'];
const FUNC = new Set('a an the to of in on at for with and is are am it'.split(' '));
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
let stRange = 7, stDemo = null;

function demoLog() {
  // 예시 데이터: 30일 동안 조금씩 좋아지는 기록 (저장하지 않아요)
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const out = [], now = Date.now(), pool = ALL_PHRASES.slice(0, 60);
  for (let day = 29; day >= 0; day--) {
    if (rnd() < 0.18) continue;
    const prog = 1 - day / 30, n = 6 + Math.floor(rnd() * 14);
    for (let i = 0; i < n; i++) {
      const hour = rnd() < 0.6 ? 7 + Math.floor(rnd() * 2) : rnd() < 0.6 ? 18 + Math.floor(rnd() * 2) : 21;
      const t = now - day * DAY - (new Date().getHours() - hour) * 36e5 - rnd() * 3e6;
      const r = rnd(), base = 62 + prog * 25;
      if (r < 0.5) {
        const p = pool[Math.floor(rnd() * pool.length)], words = p[0].split(' ');
        const s = Math.min(100, Math.round(base + rnd() * 25)), miss = s < 85 ? [words[words.length - 1].replace(/[^\w']/g, ''), rnd() < .5 ? 'the' : 'to'] : [];
        out.push({ t, k: 'phrase', tg: p[0], h: p[0], s, m: miss, l: Math.round(2300 - prog * 900 + rnd() * 700), d: Math.round(words.length * 420 + rnd() * 600), w: words.length, dr: rnd() < .7 ? 1 : 0, r: rnd() < .3 ? 1 : undefined });
      } else if (r < 0.7) {
        const sd = SOUNDS[Math.floor(rnd() * SOUNDS.length)], ok = rnd() < (sd.id === 'rl' || sd.id === 'th' ? .35 + prog * .3 : .6 + prog * .3);
        const it = soundItems(sd)[0];
        out.push({ t, k: 'sound', x: sd.id, tg: it.target, h: it.target, s: ok ? 100 : 0, m: ok ? [] : [it.target], l: Math.round(1500 + rnd() * 800), d: 700, w: 1, dr: 1 });
      } else if (r < 0.85) {
        const w = WORDS[Math.floor(rnd() * 40)], words = w[2].split(' ');
        const s = Math.min(100, Math.round(base + rnd() * 30));
        out.push({ t, k: 'word', tg: w[2], h: w[2], s, m: s < 85 ? [words[1]] : [], l: Math.round(2000 - prog * 600 + rnd() * 800), d: words.length * 450, w: words.length, dr: 1 });
      } else {
        const said = ['um I yesterday went to the park', 'what you are doing now', 'I very like this song', 'let\'s go to outside', 'you want eat apple', 'I think we should go home now', 'um this is so yummy right', 'can you give me the ball please'][Math.floor(rnd() * 8)];
        const e = /yesterday went|you are doing|very like/.test(said) ? 'word_order' : /to outside|want eat/.test(said) ? 'grammar' : 'none';
        out.push({ t, k: 'talk', tg: '', h: said, s: e === 'none' ? 100 : 0, e, m: [], l: Math.round(2600 - prog * 900 + rnd() * 900), d: said.split(' ').length * 480, w: said.split(' ').length, dr: 1 });
      }
    }
  }
  return out.sort((a, b) => a.t - b.t);
}

/* 차트: HTML/SVG 손수 구현 (한 가지 강조색, 얇은 선, 둥근 막대 끝) */
function barChart(vals, labels, { fmt = v => v, tips, hi = vals.length - 1, every = 1 } = {}) {
  const max = Math.max(1, ...vals.filter(v => v != null));
  return `<div class="bc"><div class="bc-plot">${vals.map((v, i) => `<button class="bc-col" data-tip="${esc((tips ? tips[i] : labels[i]) + ' · ' + (v == null ? 'No practice' : fmt(v)))}"><i class="${i === hi ? 'hi' : ''}" style="height:${v ? Math.max(3, v / max * 100) : 0}%"></i></button>`).join('')}</div>
    <div class="bc-x">${labels.map((l, i) => `<span>${i % every === 0 || i === labels.length - 1 ? esc(l) : ''}</span>`).join('')}</div></div>`;
}
function lineChart(vals, labels, { fmt = v => v, axis = fmt } = {}) {
  const pts = vals.map((v, i) => ({ v, i })).filter(p => p.v != null);
  if (pts.length < 2) return `<p class="st-empty">The trend shows after two days of practice</p>`;
  let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
  const pad = (hi - lo) * 0.2 || Math.max(1, hi * 0.1); lo -= pad; hi += pad;
  const X = i => vals.length === 1 ? 50 : i / (vals.length - 1) * 100, Y = v => 100 - (v - lo) / (hi - lo) * 100;
  const d = pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.i).toFixed(2)},${Y(p.v).toFixed(2)}`).join(' ');
  const area = `${d} L${X(pts[pts.length - 1].i).toFixed(2)},100 L${X(pts[0].i).toFixed(2)},100 Z`;
  const last = pts[pts.length - 1];
  return `<div class="lc"><div class="lc-plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="lc-area" d="${area}"/><path class="lc-line" d="${d}" vector-effect="non-scaling-stroke"/></svg>
      <i class="lc-dot" style="left:${X(last.i)}%;top:${Y(last.v)}%"></i>
      <span class="lc-y top">${esc(axis(hi - pad))}</span><span class="lc-y bot">${esc(axis(lo + pad))}</span>
      <div class="lc-hit">${vals.map((v, i) => `<button data-tip="${esc(labels[i] + ' · ' + (v == null ? 'No practice' : fmt(v)))}"></button>`).join('')}</div>
    </div><div class="bc-x"><span>${esc(labels[0])}</span><span>${esc(labels[labels.length - 1])}</span></div></div>`;
}
function hbars(rows, { fmt = v => v, max } = {}) {
  if (!rows.length) return `<p class="st-empty">No records yet</p>`;
  const m = max ?? Math.max(1, ...rows.map(r => r.v));
  return `<div class="hb">${rows.map(r => `<button class="hb-row" data-tip="${esc(r.label + ' · ' + (r.tip || fmt(r.v)))}"><span class="hb-l">${esc(r.label)}</span><span class="hb-t"><i style="width:${Math.max(2, r.v / m * 100)}%"></i></span><span class="hb-v">${esc(fmt(r.v))}</span></button>`).join('')}</div>`;
}
function stack(segs) {
  const total = segs.reduce((a, s) => a + s.v, 0) || 1;
  return `<div class="sk">${segs.filter(s => s.v).map(s => `<i class="lv${s.c}" style="flex:${s.v}" title="${esc(s.label)}"></i>`).join('')}</div>
    <div class="sk-legend">${segs.map(s => `<span><i class="lv${s.c}"></i>${esc(s.label)} <b>${s.v}</b></span>`).join('')}</div>`;
}
const card = (title, value, body, sub = '') => `<section class="st-card"><div class="st-head"><h3>${esc(title)}</h3><b class="st-val" data-def="${esc(value)}">${esc(value)}</b>${sub ? `<p class="st-sub">${esc(sub)}</p>` : ''}</div>${body}</section>`;
const delta = (cur, prev, unit, lowGood) => {
  if (cur == null || prev == null) return '';
  const dlt = cur - prev; if (Math.abs(dlt) < (unit === 's' ? 0.05 : 0.5)) return 'About the same as last period';
  const n = unit === 's' ? Math.abs(dlt).toFixed(1) : Math.round(Math.abs(dlt));
  return `${n}${unit} ${lowGood ? (dlt < 0 ? 'faster' : 'slower') : (dlt > 0 ? 'higher' : 'lower')} than last period`;
};

function renderStats() {
  document.querySelectorAll('#st-range button').forEach(b => b.classList.toggle('on', +b.dataset.r === stRange));
  const all = stDemo || P.log;
  const body = $('st-body');
  if (!all.length) {
    body.innerHTML = `<section class="st-card st-intro"><h3>No records yet</h3><p>Every time you speak in Pronunciation, Repeat after me, Talk or Drive mode, your accuracy and response time are saved here.</p><button class="soft wide" id="st-demo">Preview with sample data</button></section>`;
    $('st-demo').onclick = () => { stDemo = demoLog(); renderStats(); };
    return;
  }
  const now = Date.now(), today0 = new Date(); today0.setHours(0, 0, 0, 0);
  const span = stRange || Math.max(7, Math.min(90, Math.ceil((today0 - new Date(all[0].t).setHours(0, 0, 0, 0)) / DAY) + 1));
  const from = today0.getTime() - (span - 1) * DAY;
  const L = all.filter(x => x.t >= from), prevL = stRange ? all.filter(x => x.t >= from - span * DAY && x.t < from) : [];
  const days = Array.from({ length: span }, (_, i) => new Date(from + i * DAY));
  const dLabel = d => `${d.getMonth() + 1}/${d.getDate()}`;
  const byDay = fn => days.map(d => { const k = dayKey(d); const xs = L.filter(x => dayKey(x.t) === k); return xs.length ? fn(xs) : null; });
  const graded = a => a.filter(x => x.s != null && x.k !== 'talk');
  const avgS = a => avg(graded(a).map(x => x.s));
  const avgL = a => { const v = avg(a.filter(x => x.l != null && !x.r).map(x => x.l)); return v == null ? null : v / 1000; };
  const every = span > 14 ? Math.ceil(span / 6) : span > 7 ? 2 : 1;
  const parts = [];
  if (stDemo) parts.push(`<div class="st-demo">Sample data <button id="st-demo-off">Show my data</button></div>`);

  // 요약
  const pDays = new Set(L.map(x => dayKey(x.t))).size;
  const spokeMin = L.reduce((a, x) => a + (x.d || 0), 0) / 6e4;
  parts.push(`<section class="st-hero"><p>${stRange ? `In the last ${span} days` : 'Since you started'}</p><h3>You practiced on ${pDays} ${pDays === 1 ? 'day' : 'days'}</h3>
    <div class="st-tiles">${[[L.length, 'Times you spoke'], [(avgS(L) == null ? '-' : Math.round(avgS(L))), 'Average score'], [spokeMin < 1 ? Math.round(spokeMin * 60) + ' sec' : spokeMin.toFixed(1) + ' min', 'Speaking time'], [L.filter(x => x.k === 'talk').length, 'Talk turns']].map(([b, s]) => `<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div></section>`);

  // 일별 연습량
  const cnt = days.map(d => L.filter(x => dayKey(x.t) === dayKey(d)).length);
  parts.push(card('Daily practice', `${Math.round(avg(cnt.filter(Boolean)) || 0)} a day on average`, barChart(cnt, days.map(dLabel), { fmt: times, every })));

  // 정확도 추이
  const acc = byDay(avgS), accNow = avgS(L), accPrev = avgS(prevL);
  parts.push(card('Accuracy', accNow == null ? '-' : `Average score ${Math.round(accNow)}`, lineChart(acc, days.map(dLabel), { fmt: v => 'Score ' + Math.round(v), axis: v => String(Math.round(v)) }), delta(accNow, accPrev, ' points')));

  // 말하기 전 걸리는 시간
  const lat = byDay(avgL), latNow = avgL(L), latPrev = avgL(prevL);
  const recall = avg(L.filter(x => x.r && x.l != null).map(x => x.l));
  parts.push(card('Time before you speak', latNow == null ? '-' : `${latNow.toFixed(1)}s on average`, lineChart(lat, days.map(dLabel), { fmt: v => v.toFixed(1) + 's' }) +
    (recall ? `<p class="st-note">Recalling English from Korean takes <b>${(recall / 1000).toFixed(1)}s</b> on average</p>` : ''), delta(latNow, latPrev, 's', true) || 'From the beep to your first sound'));

  // 한 문장 말하는 시간과 속도
  const sp = L.filter(x => x.d && x.w >= 3);
  const secPer = avg(sp.map(x => x.d / 1000)), wpm = sp.length ? sp.reduce((a, x) => a + x.w, 0) / (sp.reduce((a, x) => a + x.d, 0) / 6e4) : null;
  const wpmDay = byDay(xs => { const q = xs.filter(x => x.d && x.w >= 3); return q.length ? q.reduce((a, x) => a + x.w, 0) / (q.reduce((a, x) => a + x.d, 0) / 6e4) : null; });
  parts.push(card('Speaking speed', wpm ? `${Math.round(wpm)} words per minute` : '-', `<div class="st-mini"><div><b>${secPer ? secPer.toFixed(1) + 's' : '-'}</b><span>Time per sentence</span></div><div><b>${sp.length ? (avg(sp.map(x => x.w))).toFixed(1) + ' words' : '-'}</b><span>Words per sentence</span></div></div>` +
    lineChart(wpmDay, days.map(dLabel), { fmt: v => Math.round(v) + ' wpm', axis: v => String(Math.round(v)) }), 'Native speakers usually talk at 120 to 150 words per minute'));

  // 암기 현황 (전체 기간)
  const lvl = (keys, st) => { const c = [0, 0, 0, 0]; keys.forEach(k => { const b = (st[k] || {}).box || 0; c[b === 0 ? 0 : b <= 2 ? 1 : b <= 4 ? 2 : 3]++; }); return c; };
  const segs = c => [{ label: 'Mastered', v: c[3], c: 4 }, { label: 'Familiar', v: c[2], c: 3 }, { label: 'Learning', v: c[1], c: 2 }, { label: 'New', v: c[0], c: 1 }];
  const wl = lvl(WORDS.map(w => w[0]), P.words), pl = lvl(ALL_PHRASES.map(p => p[0]), P.phrases);
  parts.push(card('Memorized', `Words ${pct(wl[2] + wl[3], WORDS.length)}% · Phrases ${pct(pl[2] + pl[3], ALL_PHRASES.length)}%`,
    `<p class="st-label">${WORDS.length} words</p>${stack(segs(wl))}<p class="st-label">${ALL_PHRASES.length} parent phrases</p>${stack(segs(pl))}`, 'Familiar and Mastered count as memorized'));

  // 연습 종류별 오답률
  const kinds = Object.keys(KIND_KO).map(k => { const xs = L.filter(x => x.k === k && x.s != null); const f = xs.filter(x => x.s < 85).length; return xs.length ? { label: KIND_KO[k], v: pct(f, xs.length), tip: `missed ${f} of ${xs.length}` } : null; }).filter(Boolean).sort((a, b) => b.v - a.v);
  const allG = L.filter(x => x.s != null);
  parts.push(card('Miss rate', allG.length ? `${pct(allG.filter(x => x.s < 85).length, allG.length)}%` : '-', hbars(kinds, { fmt: v => v + '%', max: 100 }), 'A score under 85, or a fix in Talk, counts as a miss'));

  // 대화 실수 유형
  const talks = L.filter(x => x.k === 'talk');
  const et = ['word_order', 'grammar', 'word_choice', 'pronunciation'].map(e => ({ label: TYPE_KO[e], v: talks.filter(x => x.e === e).length })).filter(r => r.v).sort((a, b) => b.v - a.v);
  parts.push(card('Mistakes fixed in Talk', talks.length ? `${talks.filter(x => x.e && x.e !== 'none').length} of ${talks.length} turns` : '-', hbars(et, { fmt: times })));

  // 자꾸 틀리는 문장
  const g = {}; graded(L).forEach(x => { const r = g[x.tg] || (g[x.tg] = { n: 0, f: 0, best: 0 }); r.n++; if (x.s < 85) r.f++; r.best = Math.max(r.best, x.s); });
  const hard = Object.entries(g).filter(([, r]) => r.f >= 1).sort((a, b) => b[1].f - a[1].f || a[1].best - b[1].best).slice(0, 5);
  parts.push(card('Sentences you often miss', hard.length ? `${hard.length}` : 'None',
    hard.length ? `<div class="st-list">${hard.map(([tg, r]) => `<button class="st-item" data-play="${esc(tg)}"><span>${esc(tg)}</span><small>missed ${r.f} of ${r.n} · best ${r.best}</small></button>`).join('')}</div>` : '<p class="st-empty">No missed sentences</p>', 'Tap to listen'));

  // 자꾸 놓치는 단어
  const mw = {}; L.forEach(x => (x.m || []).forEach(w => { w = String(w).toLowerCase(); if (w) mw[w] = (mw[w] || 0) + 1; }));
  const missTop = Object.entries(mw).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, v]) => ({ label: w, v }));
  parts.push(card('Words you often miss', missTop[0] ? missTop[0].label : '-', hbars(missTop, { fmt: times }), 'Words you dropped or that sounded different'));

  // 소리별 발음 정확도
  const snd = SOUNDS.map(sd => { const xs = L.filter(x => x.k === 'sound' && x.x === sd.id); return xs.length ? { label: sd.name, v: pct(xs.filter(x => x.s >= 85).length, xs.length), tip: `${xs.filter(x => x.s >= 85).length} of ${xs.length} clear` } : null; }).filter(Boolean).sort((a, b) => a.v - b.v);
  parts.push(card('Accuracy by sound', snd.length ? `Weakest: ${snd[0].label}` : '-', hbars(snd, { fmt: v => v + '%', max: 100 })));

  // 자주 쓰는 말 (대화)
  const fw = {}; talks.forEach(x => toks(x.h).forEach(w => { if (!STOP.has(w) && w.length > 1) fw[w] = (fw[w] || 0) + 1; }));
  const fwTop = Object.entries(fw).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, v]) => ({ label: w, v }));
  parts.push(card('Words you use most in Talk', fwTop[0] ? fwTop[0].label : '-', hbars(fwTop, { fmt: times })));

  // 습관 (규칙 기반 인사이트)
  const ins = [];
  if (talks.length >= 3) {
    const fc = {}; talks.forEach(x => { const h = ' ' + toks(x.h).join(' ') + ' '; FILLERS.forEach(f => { if (h.includes(' ' + f + ' ')) fc[f] = (fc[f] || 0) + 1; }); });
    const topF = Object.entries(fc).sort((a, b) => b[1] - a[1])[0];
    if (topF) ins.push(`In ${topF[1]} of ${talks.length} talk turns you filled a pause with "${topF[0]}". It's okay to just pause.`);
    if (et[0]) ins.push(`Your most common mistake in Talk is ${et[0].label.toLowerCase()} (${times(et[0].v)}).`);
  }
  let endMiss = 0, totMiss = 0, funcMiss = 0;
  graded(L).forEach(x => { const t = toks(x.tg); (x.m || []).forEach(w => { const i = t.lastIndexOf(String(w).toLowerCase()); totMiss++; if (FUNC.has(String(w).toLowerCase())) funcMiss++; if (i >= 0 && i >= t.length * 2 / 3) endMiss++; }); });
  if (totMiss >= 5 && endMiss / totMiss > 0.45) ins.push(`${pct(endMiss, totMiss)}% of the words you missed were at the end of a sentence. Say every word clearly, right to the end.`);
  if (totMiss >= 5 && funcMiss / totMiss > 0.25) ins.push(`${pct(funcMiss, totMiss)}% of the words you missed were small words like a, the and to. Say them, even if they're quick.`);
  const longS = avg(graded(L).filter(x => toks(x.tg).length >= 7).map(x => x.s)), shortS = avg(graded(L).filter(x => toks(x.tg).length < 7).map(x => x.s));
  if (longS != null && shortS != null && shortS - longS >= 8) ins.push(`Long sentences (7 words or more) score ${Math.round(shortS - longS)} points lower than short ones. Try them with Slowly, one part at a time.`);
  if (latNow != null && latPrev != null && Math.abs(latNow - latPrev) >= 0.2) ins.push(latNow < latPrev ? `You start speaking ${(latPrev - latNow).toFixed(1)}s faster than last period. It's becoming natural.` : `You start speaking ${(latNow - latPrev).toFixed(1)}s slower than last period. Maybe you had more new phrases.`);
  const drv = pct(L.filter(x => x.dr).length, L.length);
  if (L.length >= 10) ins.push(`You did ${drv}% of your practice in Drive mode.`);
  parts.push(card('Your speaking habits', ins.length ? `${ins.length} found` : '-', ins.length ? `<ul class="st-ins">${ins.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="st-empty">Habits will show up as you practice more</p>'));

  // 연습 시간대
  const hours = Array.from({ length: 24 }, (_, h) => L.filter(x => new Date(x.t).getHours() === h).length);
  const bestH = hours.indexOf(Math.max(...hours));
  parts.push(card('Time of day', L.length ? `Mostly around ${hourLabel(bestH)}` : '-', barChart(hours, hours.map((_, h) => String(h)), { fmt: times, tips: hours.map((_, h) => hourLabel(h)), hi: bestH, every: 6 })));

  // 연습 달력 (12주)
  const start = new Date(today0); start.setDate(start.getDate() - 83 - start.getDay());
  const cells = []; const mx = Math.max(1, ...Array.from({ length: 84 + today0.getDay() + 1 }, (_, i) => all.filter(x => dayKey(x.t) === dayKey(new Date(start.getTime() + i * DAY))).length));
  for (let i = 0; i <= 83 + today0.getDay(); i++) {
    const d = new Date(start.getTime() + i * DAY), c = all.filter(x => dayKey(x.t) === dayKey(d)).length;
    const lv = c === 0 ? 0 : Math.min(4, Math.ceil(c / mx * 4));
    cells.push(`<i class="hm${lv}" data-tip="${esc(dLabel(d) + ' · ' + times(c))}"></i>`);
  }
  const logDays = new Set(all.map(x => dayKey(x.t))); let run = 0;
  for (let d = new Date(today0); ; d.setDate(d.getDate() - 1)) { if (logDays.has(dayKey(d))) run++; else if (run || dayKey(d) !== dayKey(today0)) break; }
  if (!stDemo && Object.keys(P.spend).length) {
    const cost = days.map(d => (P.spend[dayKey(d)] || {}).c || null), ci = creditInfo();
    const tot = cost.reduce((a, v) => a + (v || 0), 0);
    parts.push(card('API cost', `${usd(tot)} · ${krw(tot)}`, barChart(cost.map(v => v || 0), days.map(dLabel), { fmt: v => usd(v), every }) +
      (ci.left != null ? `<p class="st-note">Estimated credit left: <b>${usd(ci.left)}</b> (${krw(ci.left)})</p>` : ''), 'Estimated from usage on this phone'));
  }
  parts.push(card('Practice calendar', `${run}-day streak`, `<div class="hm">${cells.join('')}</div><div class="hm-legend"><span>Less</span>${[0, 1, 2, 3, 4].map(l => `<i class="hm${l}"></i>`).join('')}<span>More</span></div>`, 'Last 12 weeks'));

  body.innerHTML = parts.join('');
  $('st-demo-off')?.addEventListener('click', () => { stDemo = null; renderStats(); });
}
// 막대·점을 누르면 카드 제목 옆 숫자가 그 값으로 바뀌어요 (손 떼고 2.5초 뒤 원래대로)
$('st-body').addEventListener('click', e => {
  const play = e.target.closest('[data-play]'); if (play) { unlockAudio(); stopSpeak(); speak(play.dataset.play); return; }
  const t = e.target.closest('[data-tip]'); if (!t) return;
  const v = t.closest('.st-card')?.querySelector('.st-val'); if (!v) return;
  t.closest('.st-card').querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); t.classList.add('sel');
  v.textContent = t.dataset.tip; clearTimeout(v._t);
  v._t = setTimeout(() => { v.textContent = v.dataset.def; t.classList.remove('sel'); }, 2500);
});
$('st-range').onclick = e => { const b = e.target.closest('[data-r]'); if (!b) return; stRange = +b.dataset.r; renderStats(); };

/* ───────── 어디서 열었는지 ───────── */
// 아이폰은 홈 화면 앱, Safari, 다른 앱 안의 브라우저가 저장 공간을 따로 써요.
try { navigator.storage?.persist?.(); } catch {}

/* ───────── 새 버전 자동 적용 ───────── */
// 홈 화면 앱은 예전 파일을 오래 들고 있어서, 열 때마다 서버의 버전과 비교해 다르면 새로 불러와요.
const APP_VER = document.querySelector('meta[name=app-version]')?.content || '';
$('app-ver').textContent = 'Version ' + (APP_VER.startsWith('__') ? 'dev' : APP_VER);
async function checkUpdate() {
  if (!APP_VER || APP_VER.startsWith('__') || D.active) return;
  try {
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const v = (await r.text()).trim();
    if (v && v !== APP_VER && /^[\w.-]{4,40}$/.test(v)) location.replace(location.pathname + '?v=' + encodeURIComponent(v) + location.hash);
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
checkUpdate();
try {
  const am = sessionStorage.getItem('eng.autoMic');
  if (am) {
    sessionStorage.removeItem('eng.autoMic');
    const old = JSON.parse(sessionStorage.getItem('eng.micLog') || '[]'); sessionStorage.removeItem('eng.micLog');
    micLog = old.concat(['‖ app reopened']);
    setTimeout(() => { const b = $(am); if (b && b.offsetParent) { toast('Mic reset. Say it now.', 2500); b.click(); } }, 700);
  }
} catch {}

if (window.ASR) ASR.setModel(S.asrModel || 'whisper-base.en');
/* ───────── 시작 ───────── */
try {
  const k = JSON.parse(sessionStorage.getItem('eng.keep') || 'null'); sessionStorage.removeItem('eng.keep');
  if (k) { if (k.word) curWord = WORDS.find(w => w[0] === k.word) || null; if (k.sayIdx != null) sayIdx = k.sayIdx; if (k.soundIdx != null) soundIdx = k.soundIdx; }
} catch {}
const startDrive = location.hash === '#drive';
go(startDrive ? 'home' : (location.hash.slice(1) || 'home'));
if (startDrive) openDrive();
}
