'use strict';
{
/* ───────── 저장소 ───────── */
const store = {
  get(k, d) { try { const v = localStorage.getItem('eng.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('eng.' + k, JSON.stringify(v)); } catch {} }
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
let ALL_PHRASES;
// 기본 표현 + Claude가 만들어 준 새 표현
const customPhrases = () => P.custom.map(p => [nameIt(p[0]), p[1], p[2] || '새 표현']);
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
  const en = voices.filter(v => /^en[-_]/i.test(v.lang)).sort((a, b) => rank(a) - rank(b));
  const label = v => ({ 0: ' · 프리미엄', 1: ' · 고음질' })[tier(v)] || '';
  sel.innerHTML = '<option value="">자동 선택 (가장 좋은 음성)</option>' + en.map(v => `<option value="${esc(v.name)}">${esc(v.name)}${label(v)} (${esc(v.lang)})</option>`).join('');
  sel.value = en.some(v => v.name === S.voice) ? S.voice : '';
  const hint = $('voice-hint');
  if (hint) hint.hidden = !voices.length || en.some(v => tier(v) === 0);
}
// 아이폰 음성 품질: 프리미엄(0) > 고음질(1) > 기본(2). 이름이나 voiceURI에 표시돼요.
const tier = v => { const s = (v.name || '') + ' ' + (v.voiceURI || ''); return /premium|프리미엄/i.test(s) ? 0 : /enhanced|고음질|neural|natural/i.test(s) ? 1 : 2; };
const rank = v => tier(v) * 10 + (/en[-_]US/i.test(v.lang) ? 0 : 1) + (/Ava|Zoe|Evan|Samantha|Nathan|Allison/i.test(v.name) ? 0 : 0.5);
function pickVoice(lang) {
  if (lang === 'ko') return voices.filter(v => /^ko/i.test(v.lang)).sort((a, b) => tier(a) - tier(b))[0] || null;
  if (S.voice) { const v = voices.find(v => v.name === S.voice); if (v) return v; }
  return voices.filter(v => /^en[-_]/i.test(v.lang)).sort((a, b) => rank(a) - rank(b))[0] || null;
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
function speak(text, { lang = 'en', rate } = {}) {
  text = speechText(text, lang);
  return new Promise(resolve => {
    if (!synth || !text) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(lang);
    if (v) u.voice = v;
    u.lang = lang === 'ko' ? 'ko-KR' : (v?.lang || 'en-US');
    u.rate = rate ?? (lang === 'ko' ? 1.05 : S.rate);
    let done = false;
    const fin = () => { if (!done) { done = true; clearTimeout(guard); resolve(); } };
    // iOS에서 onend가 가끔 안 오는 문제 대비
    const guard = setTimeout(fin, 2500 + text.length * 110 / u.rate);
    u.onend = fin; u.onerror = fin;
    synth.speak(u);
  });
}
function stopSpeak() { try { synth?.cancel(); } catch {} }

/* ───────── 음성: 알림음 ───────── */
let actx = null;
function unlockAudio() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch {}
  try { if (synth) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; synth.speak(u); } } catch {}
}
function beep(freq = 880, dur = 0.12, vol = 0.18) {
  if (!actx) return;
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
function listen({ maxMs = 20000, waitMs = 9000, silenceMs = 1600, onInterim } = {}) {
  return new Promise(resolve => {
    if (!SR) { toast('이 브라우저는 음성 인식을 지원하지 않아요. Safari에서 열어주세요.'); return resolve(''); }
    const rec = new SR();
    activeRec = rec;
    rec.lang = 'en-US'; rec.interimResults = true; rec.continuous = true; rec.maxAlternatives = 1;
    let text = '', last = '', ended = false, silenceT = null;
    const t0 = performance.now(); let tFirst = 0, tLast = 0;
    const finish = () => {
      if (ended) return; ended = true;
      // 말하기 전 걸린 시간(삐 소리 뒤 첫 소리까지)과 말한 시간
      lastListen = tFirst ? { l: Math.round(tFirst - t0), d: tLast - tFirst > 250 ? Math.round(tLast - tFirst) : null } : null;
      clearTimeout(silenceT); clearTimeout(waitT); clearTimeout(maxT);
      try { rec.stop(); } catch {}
      if (activeRec === rec) activeRec = null;
      resolve((text || last).trim());
    };
    const waitT = setTimeout(() => { if (!last) finish(); }, waitMs);
    const maxT = setTimeout(finish, maxMs);
    rec.onresult = e => {
      let fin = '', interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) fin += r[0].transcript + ' '; else interim += r[0].transcript;
      }
      text = fin; last = (fin + interim).trim();
      const now = performance.now(); if (!tFirst) tFirst = now; tLast = now;
      onInterim?.(last);
      clearTimeout(silenceT); silenceT = setTimeout(finish, silenceMs);
    };
    rec.onerror = e => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('마이크 권한이 필요해요. 설정 > Safari > 마이크를 확인해주세요.', 4000);
      finish();
    };
    rec.onend = finish;
    rec.cancel = () => { text = ''; last = ''; finish(); };
    try { rec.start(); } catch { finish(); }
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
  el.textContent = score >= 90 ? `완벽해요 · ${score}점` : score >= 60 ? `거의 다 왔어요 · ${score}점` : `다시 해볼까요 · ${score}점`;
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
function topicPrompt(drive) {
  const t = (TOPICS.find(t => t[0] === S.topic) || TOPICS[0]);
  const kid = S.child ? `the child (call them "${S.child}")` : 'the child';
  if (t[0] === 'dad') return `Activity: PARENT ROLE-PLAY. Each turn, describe ONE short, concrete everyday situation with ${kid} in simple English (e.g. "Your little one just threw the spoon on the floor." or "It's bedtime, but your child wants to keep playing."), then ask "What would you say?". Rotate through meals, sleep, bath, play, going out, feelings, safety, discipline, praise and comforting. Pick situations that fit the child's age. When the learner answers, judge it as something a warm, native-speaking parent would really say to a toddler: correct real mistakes (especially word order) in the JSON fields, and in "reply" first give a short, natural toddler-friendly way to say it (start with "You could also say: ..." only if theirs could be more natural or simpler), then present the next situation.`;
  if (t[0] === 'coach') return `Activity: PARENT COACH. The learner will often ask, in Korean or English, how to say something to ${kid} (e.g. "이거 만지지 마 영어로?"). In "reply", give 1-2 short, natural phrases a native-speaking parent actually uses with a toddler, then invite them to say it out loud ("Try saying it."). If they say a phrase, check it and suggest the most natural version. If they don't ask anything, suggest a useful everyday phrase for parenting and ask them to repeat it.`;
  return `Topic: ${t[2]}.`;
}
function systemPrompt(drive) {
  const months = childMonths();
  return `You are a warm, upbeat English coach for a Korean parent. Their goal: speak ONLY English to their child at home (one-parent-one-language) while the other parent speaks Korean, so the child grows up comfortable with English. ${months != null ? `The child is about ${months} months old.` : ''}${S.child ? ` The child's name is ${S.child}${S.childKo ? ` (Korean: ${S.childKo})` : ''}${S.childSay ? `, pronounced like "${S.childSay}"` : ''}. Speech recognition often mishears this name as similar-sounding English words (often split into two or three short ordinary words that sound like it). When the learner seems to be addressing the child, assume those words were the name: write the name in "original" and "corrected", and never count the mishearing as a mistake. If the words make sense as a normal sentence in context, keep them as they are.` : ''} The learner wants to practice SPEAKING and needs simple, natural, everyday spoken English. ${LEVEL[S.level] || LEVEL.intermediate}
${topicPrompt(drive)}
${drive ? 'The learner is DRIVING and only hears you through a speaker. Never mention anything visual. Keep every reply to 1-2 short sentences that end with one easy question or prompt, so the conversation keeps flowing safely.' : 'Keep each reply to 1-3 short sentences and usually end with a question to keep the conversation going.'}

Each user message is the learner's latest line (often a speech-to-text transcript, so ignore capitalization, punctuation, filler words like "um", and obvious transcription glitches).
For every learner line, check it carefully for mistakes, with special attention to WORD ORDER (e.g. "I yesterday went", "What you are doing?", "I very like it", adjective/adverb placement, question order, Korean-style ordering). Also catch clear grammar or word-choice errors that a native speaker would notice. Do not nitpick style or tiny issues that sound natural in casual speech.

Fill the JSON fields:
- has_error: true only if there is a real mistake worth fixing.
- error_type: "word_order", "grammar", "word_choice", or "none".
- original: the learner's line as they said it (cleaned of filler).
- corrected: the most natural corrected version of their whole line (same meaning). Empty string if no error.
- explanation_ko: if has_error, ONE short Korean sentence explaining the fix (e.g. "부사 yesterday는 문장 끝에 와요."). Empty string otherwise.
- reply: your natural conversational response in English to what they meant. Do not repeat the correction inside reply.

The reply and corrected text are READ ALOUD by a text-to-speech voice, so write the way people actually talk, not the way they write:
- Use contractions (I'm, you're, it's, let's, don't) and short, flowing sentences joined with and, so, but.
- Open naturally with a short reaction when it fits ("Oh, nice!", "Aw, that's sweet.", "Hmm, good question.", "Ha, I love that.").
- No lists, bullet points, parentheses, emojis, asterisks, slashes, abbreviations like e.g. or etc. Write numbers as words when spoken.
- Prefer commas and periods that match natural breathing pauses; avoid semicolons and long dashes.
If the learner writes or speaks in Korean, answer helpfully and set has_error false.
If the learner's message starts with [START], greet them in one short sentence and start the activity; set has_error false.`;
}
const SCHEMA = {
  type: 'object',
  properties: {
    has_error: { type: 'boolean' },
    error_type: { type: 'string', enum: ['word_order', 'grammar', 'word_choice', 'none'] },
    original: { type: 'string' },
    corrected: { type: 'string' },
    explanation_ko: { type: 'string' },
    reply: { type: 'string' }
  },
  required: ['has_error', 'error_type', 'original', 'corrected', 'explanation_ko', 'reply'],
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
const krw = c => '약 ' + Math.round(c * USD_KRW).toLocaleString() + '원';
function creditInfo() {
  const sp = spentSince(S.creditSince);
  const per = sp.n ? sp.c / sp.n : null;
  const left = S.credit ? Math.max(0, S.credit - sp.c) : null;
  return { spent: sp.c, calls: sp.n, per, left, callsLeft: left != null && per ? Math.floor(left / per) : null };
}
function renderCredit() {
  const c = creditInfo(), el = $('credit-box'); if (!el) return;
  el.innerHTML = S.credit
    ? `<b>${usd(c.left)} 남음</b><span>${krw(c.left)} · 충전 ${usd(S.credit)} 중 ${usd(c.spent)} 사용</span>${c.callsLeft != null ? `<span>지금 속도면 대화 약 ${c.callsLeft.toLocaleString()}번 더 할 수 있어요</span>` : ''}`
    : `<b>${usd(c.spent)} 사용</b><span>충전한 금액을 넣으면 남은 금액을 계산해드려요</span>`;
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
  P.turns++; markToday(); saveP();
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
  if (m === 'NO_KEY') return '설정에서 Claude API 키를 먼저 넣어주세요.';
  if (m === 'REFUSAL') return '이 내용엔 답할 수 없어요. 다른 이야기를 해볼까요?';
  if (/401|authentication/i.test(m)) return 'API 키가 올바르지 않아요. 설정을 확인해주세요.';
  if (/429|rate/i.test(m)) return '요청이 많아요. 잠시 후 다시 시도해주세요.';
  if (/credit|billing|402/i.test(m)) return 'API 크레딧이 부족해요.';
  if (/Failed to fetch|import|network|Load failed/i.test(m)) return '인터넷 연결을 확인해주세요.';
  return '오류: ' + m.slice(0, 120);
}
const TYPE_KO = { word_order: '어순', grammar: '문법', word_choice: '단어 선택' };
const fixHTML = f => `<div class="fix"><span class="tag">${esc(TYPE_KO[f.type] || '교정')}</span><span class="was">${esc(f.was)}</span><span class="now">${esc(f.now)}</span>${f.why ? `<span class="why">${esc(f.why)}</span>` : ''}</div>`;

/* ───────── 화면 이동 ───────── */
const views = ['home', 'talk', 'say', 'sound', 'words', 'stats', 'settings'];
function go(v) {
  if (!views.includes(v)) v = 'home';
  stopSpeak(); stopListen(true); setMic(null);
  views.forEach(x => $('v-' + x).hidden = x !== v);
  if (v === 'home') renderHome();
  if (v === 'talk') renderTalk();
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
function setMic(btn) {
  document.querySelectorAll('.mic-big').forEach(b => b.classList.remove('rec'));
  micOwner = btn; if (btn) btn.classList.add('rec');
}
async function micListen(btn, onInterim) {
  if (micOwner === btn) { stopListen(false); return null; }
  stopSpeak(); unlockAudio(); setMic(btn);
  const label = btn.querySelector('span'); const orig = label.textContent; label.textContent = '듣는 중… 다시 누르면 끝';
  const t = await listen({ onInterim, waitMs: 10000, silenceMs: 2200 });
  label.textContent = orig; setMic(null);
  return t;
}

/* ───────── 홈 ───────── */
function renderHome() {
  const d = new Date();
  $('today').textContent = `${d.getMonth() + 1}월 ${d.getDate()}일 ${'일월화수목금토'[d.getDay()]}요일`;
  renderKid();
  renderTodayCard();
  const learned = Object.values(P.words).filter(w => w.box >= 3).length;
  $('stats').innerHTML = [
    [streak() + '일', '연속 학습'],
    [Object.values(P.phrases).filter(x => x.box >= 2).length + '/' + ALL_PHRASES.length, '익힌 표현'],
    [learned + '/' + WORDS.length, '외운 단어']
  ].map(([b, s]) => `<div class="stat"><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('');
  $('recent-fixes').innerHTML = P.fixes.length
    ? `<p class="section-title">최근 고친 문장</p><div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">${P.fixes.slice(0, 3).map(fixHTML).join('')}</div>`
    : `<p class="section-title">대화하다 틀린 문장은 여기에 모여요</p>`;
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
    if (kind === 'ai') { el.innerHTML = `<button class="say" aria-label="듣기">${SPK}</button><span>${esc(p)}</span>`; el.querySelector('.say').onclick = () => { unlockAudio(); stopSpeak(); speak(p); }; }
    else el.textContent = p;
  }
  chat.appendChild(el); chat.scrollTop = chat.scrollHeight;
}
function renderTalk() {
  renderTopics();
  chat.innerHTML = ''; chatLog.forEach(m => drawMsg(m.kind, m.payload));
  if (!chatLog.length) startTalk();
}
function resetTalk(start) { history = []; chatLog = []; chat.innerHTML = ''; if (start) startTalk(); }
$('talk-reset').onclick = () => { if (!busy) resetTalk(true); };
async function startTalk() {
  if (!S.key) { addMsg('sys', '대화를 하려면 설정에서 Claude API 키를 넣어주세요.'); return; }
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
  const t = await micListen($('talk-mic'), s => { live.hidden = false; live.textContent = s; });
  live.hidden = true; live.textContent = '';
  if (t) sendTalk(t); else if (t === '') toast('잘 안 들렸어요. 다시 눌러서 말해주세요.');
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
  $('today-card').innerHTML = `<h3>오늘 아이에게 써볼 말 <button id="today-play">전부 듣기</button></h3>` +
    list.map((p, i) => `<button class="phrase" data-i="${i}"><span class="t"><b>${esc(p[0])}</b><span>${esc(p[1])} · ${esc(p[2])}</span></span><i>${SPK}</i></button>`).join('');
  $('today-card').onclick = async e => {
    const b = e.target.closest('.phrase'); unlockAudio();
    if (b) { stopSpeak(); speak(list[+b.dataset.i][0]); return; }
    if (e.target.id === 'today-play') { stopSpeak(); for (const p of list) { await speak(p[0]); await speak(p[1], { lang: 'ko' }); await speak(p[0], { rate: Math.max(0.6, S.rate - 0.15) }); } }
  };
}

/* ───────── 따라 말하기: 육아 표현 / 기본 문장 / 내 실수 ───────── */
const SAY_SOURCES = [['p:all', '육아 전체'], ['new', '새 표현']].concat(PARENT.map(c => ['p:' + c[0], c[1]]), [['base', '일상 회화'], ['fix', '내 실수 문장']]);
function sayList(src = S.saySrc) {
  if (src === 'fix') return P.fixes.map(f => [f.now, f.was ? '내가 말한 문장: ' + f.was : '']);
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
    $('say-en').textContent = isNew ? '새 표현을 받아보세요' : '아직 고친 문장이 없어요';
    $('say-ko').textContent = isNew ? '아이 나이에 맞춰 Claude가 매번 새 표현을 만들어줘요' : '대화하다 틀린 문장이 여기로 모여요';
    $('say-count').textContent = ''; return;
  }
  sayIdx = ((sayIdx % list.length) + list.length) % list.length;
  const [en, ko] = list[sayIdx];
  $('say-en').textContent = en; $('say-ko').textContent = ko;
  $('say-count').textContent = `${sayIdx + 1} / ${list.length}`;
}
$('say-src').onclick = e => { const b = e.target.closest('[data-src]'); if (!b) return; S.saySrc = b.dataset.src; saveS(); sayIdx = sayIdxs[S.saySrc] || 0; renderSay(); };
const curSay = () => sayList()[sayIdx]?.[0] || '';
$('say-more').onclick = async () => {
  const b = $('say-more'); if (b.disabled) return;
  b.disabled = true; b.textContent = '만드는 중…';
  try { const n = await generatePhrases(10); toast(`새 표현 ${n}개가 생겼어요`); sayIdx = 0; sayIdxs.new = 0; renderSay(); }
  catch (e) { toast(claudeErrorText(e), 3500); }
  b.disabled = false; b.textContent = '새 표현 10개 더 받기';
};
$('say-listen').onclick = () => { unlockAudio(); stopSpeak(); speak(curSay()); };
$('say-slow').onclick = () => { unlockAudio(); stopSpeak(); speak(curSay(), { rate: Math.max(0.5, S.rate - 0.3) }); };
$('say-next').onclick = () => { sayIdx++; sayIdxs[S.saySrc] = sayIdx; store.set('sayIdxs', sayIdxs); renderSay(); };
$('say-mic').onclick = async () => {
  const target = curSay(); if (!target) return;
  const t = await micListen($('say-mic'), s => $('say-heard').textContent = s);
  if (t == null) return;
  if (!t) { $('say-heard').textContent = '잘 안 들렸어요'; return; }
  const g = grade(target, t);
  $('say-en').innerHTML = g.html; $('say-heard').textContent = '들린 말: ' + t;
  scoreBadge($('say-score'), g.score);
  if (S.saySrc.startsWith('p:') || S.saySrc === 'new') ratePhrase(target, g.score >= 85);
  logAttempt({ k: S.saySrc === 'base' ? 'sentence' : S.saySrc === 'fix' ? 'fix' : 'phrase', tg: target, h: t, s: g.score, m: g.missed });
  P.said++; if (g.score >= 90) P.perfect++; markToday(); saveP();
  beep(g.score >= 90 ? 1046 : 440, 0.15);
};

/* ───────── 발음 교정 ───────── */
// 한 소리의 연습 항목: 단어 → 짝 단어(헷갈리는 소리와 비교) → 문장
function soundItems(snd) {
  return snd.words.map(w => ({ kind: 'word', target: w }))
    .concat(snd.pairs.map(([a, b]) => ({ kind: 'pair', target: a, other: b })))
    .concat([{ kind: 'sentence', target: snd.sentence }]);
}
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
  if (res.ok) return item.kind === 'sentence' ? `${res.score}점 · 잘했어요` : '정확하게 들렸어요';
  if (res.confused) return `'${item.other}'로 들렸어요`;
  return item.kind === 'sentence' ? `${res.score}점 · 빨간 단어를 다시` : `'${heard}'(으)로 들렸어요`;
}
function recordSound(id, ok) { const r = P.sounds[id] || { ok: 0, n: 0 }; r.n++; if (ok) r.ok++; P.sounds[id] = r; markToday(); saveP(); }
function renderSound() {
  $('sound-chips').innerHTML = SOUNDS.map(x => { const r = P.sounds[x.id]; return `<button class="chip ${x.id === S.soundId ? 'on' : ''}" data-s="${x.id}">${esc(x.name)}${r && r.n >= 5 ? ` ${Math.round(r.ok / r.n * 100)}%` : ''}</button>`; }).join('');
  $('sound-chips').querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  const snd = curSound(), items = soundItems(snd);
  soundIdx = ((soundIdx % items.length) + items.length) % items.length;
  const it = items[soundIdx];
  $('sound-tip').innerHTML = `<b>${esc(snd.name)} 소리 내는 법</b>${esc(snd.tip)}`;
  $('sound-label').textContent = it.kind === 'word' ? '단어' : it.kind === 'pair' ? '이 단어로 들리게 말해보세요' : '문장으로 연습';
  $('sound-en').textContent = it.target;
  $('sound-en').style.fontSize = it.kind === 'sentence' ? '26px' : '';
  $('sound-vs').innerHTML = it.other ? `헷갈리는 소리: <b>${esc(it.other)}</b>` : '';
  $('sound-compare').disabled = !it.other; $('sound-compare').style.opacity = it.other ? 1 : .4;
  $('sound-heard').textContent = ''; $('sound-score').hidden = true;
  $('sound-count').textContent = `${soundIdx + 1} / ${items.length}`;
}
const curSoundItem = () => soundItems(curSound())[soundIdx];
$('sound-chips').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; S.soundId = b.dataset.s; saveS(); soundIdx = 0; renderSound(); };
$('sound-listen').onclick = () => { unlockAudio(); stopSpeak(); speak(curSoundItem().target, { rate: Math.max(0.6, S.rate - 0.15) }); };
$('sound-compare').onclick = async () => { const it = curSoundItem(); if (!it.other) return; unlockAudio(); stopSpeak(); for (const w of [it.target, it.other, it.target]) { await speak(w, { rate: 0.75 }); await sleep(250); } };
$('sound-next').onclick = () => { soundIdx++; renderSound(); };
$('sound-mic').onclick = async () => {
  const it = curSoundItem();
  const t = await micListen($('sound-mic'), s => $('sound-heard').textContent = s);
  if (t == null) return;
  if (!t) { $('sound-heard').textContent = '잘 안 들렸어요'; return; }
  const res = checkSound(it, t);
  if (res.html) $('sound-en').innerHTML = res.html;
  $('sound-heard').textContent = '들린 말: ' + t;
  const sc = $('sound-score'); sc.hidden = false;
  sc.className = 'score ' + (res.ok ? 'good' : 'bad'); sc.textContent = soundFeedback(it, res, t);
  recordSound(S.soundId, res.ok);
  logAttempt({ k: 'sound', x: S.soundId, tg: it.target, h: t, s: res.ok ? 100 : (res.score || 0), m: res.ok ? [] : [it.target] });
  beep(res.ok ? 1046 : 440, 0.15);
};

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
  const cands = WORDS.filter(w => w[0] !== exclude);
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
  curWord = w || curWord || nextWord();
  const [en, ko, ex] = curWord; const s = wordState(en);
  $('word-en').textContent = en; $('word-ko').textContent = ko; $('word-ex').textContent = ex; $('word-heard').textContent = '';
  $('word-box').innerHTML = [1, 2, 3, 4, 5].map(i => `<i class="${s.box >= i ? 'on' : ''}"></i>`).join('');
  const learned = Object.values(P.words).filter(x => x.box >= 3).length;
  $('word-count').textContent = `${learned} / ${WORDS.length}`;
}
async function playWord() { const [en, ko, ex] = curWord; stopSpeak(); await speak(en); await speak(ko, { lang: 'ko' }); await speak(ex); }
$('word-listen').onclick = () => { unlockAudio(); playWord(); };
$('word-yes').onclick = () => { rateWord(curWord[0], true); renderWord(nextWord(curWord[0])); };
$('word-no').onclick = () => { rateWord(curWord[0], false); renderWord(nextWord(curWord[0])); };
$('word-mic').onclick = async () => {
  const t = await micListen($('word-mic'), s => $('word-heard').textContent = s);
  if (t == null) return;
  if (!t) { $('word-heard').textContent = '잘 안 들렸어요'; return; }
  const g = grade(curWord[2], t);
  logAttempt({ k: 'word', tg: curWord[2], h: t, s: g.score, m: g.missed });
  $('word-ex').innerHTML = `<span class="en" style="font-size:19px;font-weight:600">${g.html}</span>`;
  $('word-heard').textContent = `${g.score}점 · 들린 말: ${t}`;
  beep(g.score >= 90 ? 1046 : 440, 0.15);
};

/* ───────── 설정 ───────── */
function renderSettings() {
  $('set-credit').value = S.credit || ''; renderCredit();
  $('set-born').value = S.born || ''; $('set-child').value = S.child || ''; $('set-child-say').value = S.childSay || ''; $('set-child-ko').value = S.childKo || '';
  renderSayChips();
  $('set-key').value = S.key; $('set-model').value = S.model; $('set-level').value = S.level;
  $('set-rate').value = S.rate; $('rate-val').textContent = S.rate.toFixed(2) + 'x';
  $('set-repeat').checked = S.repeatFix; $('set-ko').checked = S.koExplain; $('set-auto').checked = S.autoRead;
  loadVoices();
}
$('set-key').onchange = e => { S.key = e.target.value.trim(); saveS(); };
$('set-model').onchange = e => { S.model = e.target.value; saveS(); };
$('set-level').onchange = e => { S.level = e.target.value; saveS(); };
$('set-rate').oninput = e => { S.rate = +e.target.value; $('rate-val').textContent = S.rate.toFixed(2) + 'x'; saveS(); };
$('set-rate').onchange = () => { unlockAudio(); stopSpeak(); speak('This is how fast I will speak.'); };
$('set-voice').onchange = e => { S.voice = e.target.value; saveS(); unlockAudio(); stopSpeak(); speak('Hi! Nice to meet you.'); };
$('set-repeat').onchange = e => { S.repeatFix = e.target.checked; saveS(); };
$('set-ko').onchange = e => { S.koExplain = e.target.checked; saveS(); };
$('set-auto').onchange = e => { S.autoRead = e.target.checked; saveS(); };
$('set-credit').onchange = e => {
  const v = parseFloat(String(e.target.value).replace(/[^0-9.]/g, ''));
  S.credit = v > 0 ? v : 0; S.creditSince = Date.now(); saveS(); renderCredit();
  toast(S.credit ? `오늘부터 ${usd(S.credit)} 기준으로 계산해요` : '남은 금액 계산을 껐어요');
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
$('set-test').onclick = async () => {
  S.key = $('set-key').value.trim(); saveS();
  const out = $('set-test-out'); out.textContent = '확인 중…';
  const saved = history; history = [];
  try { const r = await askClaude('I yesterday went to the park with my friend.', { nolog: true }); out.textContent = r.has_error ? `연결 성공 · 교정 예시: ${r.corrected}` : '연결 성공'; }
  catch (e) { out.textContent = claudeErrorText(e); }
  history = saved; P.turns = Math.max(0, P.turns - 1); saveP();
};
$('set-clear').onclick = () => {
  const b = $('set-clear');
  if (b.dataset.armed) { P.words = {}; P.phrases = {}; P.sounds = {}; P.fixes = []; P.days = []; P.said = P.perfect = P.turns = 0; saveP(); delete b.dataset.armed; b.textContent = '학습 기록 초기화'; toast('초기화했어요'); }
  else { b.dataset.armed = '1'; b.textContent = '한 번 더 누르면 모두 지워져요'; setTimeout(() => { delete b.dataset.armed; b.textContent = '학습 기록 초기화'; }, 4000); }
};

/* ───────── 운전 모드 ───────── */
const D = { mode: 'talk', run: 0, active: false, started: false, history: [], sayIdx: store.get('dSayIdx', 0), wake: null };
const orb = $('d-orb');
function dSet(state, status, main, sub, mainHTML) {
  orb.className = 'orb ' + (state || '');
  if (status != null) $('d-status').textContent = status;
  if (mainHTML != null) $('d-main').innerHTML = mainHTML; else if (main != null) $('d-main').textContent = main;
  if (sub != null) $('d-sub').textContent = sub;
}
const alive = id => D.active && D.run === id;
async function dSpeak(id, text, opt = {}) {
  if (!alive(id)) throw 'stop';
  dSet('speak', '말하는 중');
  await speak(text, opt);
  if (!alive(id)) throw 'stop';
}
async function dListen(id, status = '듣고 있어요') {
  if (!alive(id)) throw 'stop';
  beep(880, 0.1); await sleep(180);
  dSet('listen', status);
  const t = await listen({ waitMs: 8000, silenceMs: 1500, onInterim: s => { if (alive(id)) $('d-sub').textContent = s; } });
  if (!alive(id)) throw 'stop';
  beep(660, 0.08);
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
  if (!S.key) { dSet('paused', 'API 키가 없어요', '설정에서 Claude API 키를 넣어주세요', '발음·단어 모드는 키 없이도 돼요'); await speak('Please add your API key in settings first.'); D.active = false; return; }
  let r, silent = 0, lastReply = '', lead = '';
  const think = async (text) => {
    dSet('think', '생각 중', null, '');
    const saved = history; history = D.history;
    try { return await askClaude(text, { drive: true }); }
    finally { D.history = history; history = saved; }
  };
  if (!D.history.length) r = await think('[START]');
  else r = { reply: lastReply || 'Where were we? Tell me more.', has_error: false };
  for (;;) {
    if (!alive(id)) return;
    if (r.has_error && r.corrected) {
      dSet('fix', '이렇게 말해요', r.corrected, r.original ? '내가 한 말: ' + r.original : '');
      await dSpeak(id, `Small fix. ${r.corrected}`, { rate: Math.max(0.6, S.rate - 0.05) });
      if (S.koExplain && r.explanation_ko) { dSet('fix', '설명', null, r.explanation_ko); await dSpeak(id, r.explanation_ko, { lang: 'ko' }); }
      if (S.repeatFix) {
        await dSpeak(id, S.koExplain && r.explanation_ko ? `Say it with me. ${r.corrected}` : 'Say it with me.');
        dSet('listen', null, r.corrected, '');
        const t = await dListen(id, '따라 말해보세요');
        if (t && !command(t)) {
          const g = grade(r.corrected, t);
          logAttempt({ k: 'fixrepeat', tg: r.corrected, h: t, s: g.score, m: g.missed });
          dSet('speak', null, null, '들린 말: ' + t, g.html);
          lead = g.score >= 85 ? 'Perfect!' : 'Good try!';
        }
      }
    }
    lastReply = r.reply;
    dSet('speak', '말하는 중', r.reply, '');
    // 칭찬과 다음 말을 한 번에 이어서 읽어 끊김을 줄여요
    await dSpeak(id, lead ? `${lead} ${r.reply}` : r.reply); lead = '';
    let heard = '';
    for (;;) {
      heard = await dListen(id);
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
    dSet('think', '생각 중', null, '내가 한 말: ' + heard);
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
    const pool = (P.fixes.length ? P.fixes.slice(0, 10).filter(f => (Date.now() - f.at) < 7 * DAY).map(f => [f.now, '', '내 실수']) : []).concat(sayList(src));
    const now = Date.now();
    const exhausted = !pool.some(p => !P.phrases[p[0]] || (phraseState(p[0]).box > 0 && phraseState(p[0]).due <= now));
    if (exhausted && S.key && !genTried) {
      genTried = true;
      dSet('think', '새 표현 만드는 중', null, '');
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
      dSet('think', '영어로 말해보세요', ko, cat || '');
      await dSpeak(id, ko, { lang: 'ko' });
      const t = await dListen(id, '영어로 말해보세요');
      const cmd = t ? command(t) : null;
      if (cmd === 'pause') { dPause(); return; }
      if (cmd === 'next') { continue; }
      if (t && !cmd) {
        const g = grade(en, t);
        logAttempt({ k: 'phrase', r: 1, tg: en, h: t, s: g.score, m: g.missed });
        dSet('speak', `${g.score}점`, null, '들린 말: ' + t, g.html);
        if (g.score >= 85) { beep(1046, 0.18); await dSpeak(id, 'Perfect!'); ratePhrase(en, true); P.said++; P.perfect++; saveP(); markToday(); await sleep(300); continue; }
      }
      await dSpeak(id, 'Listen.');
    }
    while (!good && tries < 3) {
      dSet('speak', '잘 듣고 따라 하세요', en, ko);
      if (!seen && tries === 0 && ko) await dSpeak(id, ko, { lang: 'ko' });
      await dSpeak(id, en, { rate });
      const t = await dListen(id, '따라 말해보세요');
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
      dSet('speak', `${g.score}점`, null, '들린 말: ' + t, g.html);
      if (g.score >= 85) { good = true; P.perfect++; beep(1046, 0.18); await dSpeak(id, ['Perfect!', 'Great job!', 'Nice!'][Math.floor(Math.random() * 3)]); }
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
    if (first) { dSet('speak', `${snd.name} 소리`, snd.name, snd.tip); await dSpeak(id, snd.tip, { lang: 'ko' }); first = false; }
    const it = items[i];
    let tries = 0, done = false;
    while (!done) {
      dSet('speak', it.kind === 'pair' ? `${it.other} 말고` : '잘 듣고', it.target, it.other ? `헷갈리는 소리: ${it.other}` : '');
      if (it.other && tries === 0) { await dSpeak(id, it.target, { rate: 0.8 }); await sleep(200); await dSpeak(id, 'not', { rate: 1 }); await dSpeak(id, it.other, { rate: 0.8 }); await sleep(200); }
      await dSpeak(id, it.target, { rate: it.kind === 'sentence' ? S.rate : 0.8 });
      const t = await dListen(id, '말해보세요');
      const cmd = t ? command(t) : null;
      if (cmd === 'pause') { dPause(); return; }
      if (cmd === 'next') break;
      tries++;
      if (!t) { if (tries >= 3) done = true; continue; }
      const res = checkSound(it, t);
      recordSound(snd.id, res.ok);
      logAttempt({ k: 'sound', x: snd.id, tg: it.target, h: t, s: res.ok ? 100 : (res.score || 0), m: res.ok ? [] : [it.target] });
      dSet(res.ok ? 'speak' : 'fix', soundFeedback(it, res, t), null, '들린 말: ' + t, res.html || null);
      if (res.ok) { beep(1046, 0.18); await dSpeak(id, ['Perfect!', 'Clear!', 'Great!'][Math.floor(Math.random() * 3)]); done = true; }
      else if (tries >= 3) { await dSpeak(id, "Let's move on."); done = true; }
      else if (res.confused) { await dSpeak(id, `I heard ${it.other}.`); await dSpeak(id, snd.tip.split('.')[0] + '.', { lang: 'ko' }); }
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
    const [en, ko, ex] = w;
    dSet('speak', '새 단어', en, ko);
    await dSpeak(id, en); await sleep(250);
    await dSpeak(id, ko, { lang: 'ko' });
    dSet('speak', null, en, ex);
    await dSpeak(id, `${ex} Your turn.`);
    let good = false, tries = 0;
    while (tries < 2) {
      dSet('listen', null, ex, ko);
      const t = await dListen(id, '예문을 따라 말해보세요');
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
      dSet('speak', `${g.score}점`, null, '들린 말: ' + t, g.html);
      if (hasWord && g.score >= 75) { good = true; beep(1046, 0.18); await dSpeak(id, 'Great!'); break; }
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
    dSet('paused', '문제가 생겼어요', msg, '화면을 누르면 다시 시도해요');
    D.active = false;
    await speak('Something went wrong. Tap the screen to try again.');
  }
}
function dPause() {
  D.active = false; D.run++;
  stopSpeak(); stopListen(true);
  dSet('paused', '일시정지 · 화면을 누르면 계속해요', null, '');
}
function dStart() {
  unlockAudio();
  D.started = true;
  dRun();
}
async function wakeLock(on) {
  try {
    if (on && 'wakeLock' in navigator) D.wake = await navigator.wakeLock.request('screen');
    else if (!on && D.wake) { await D.wake.release(); D.wake = null; }
  } catch {}
}
function openDrive() {
  unlockAudio();
  $('drive').hidden = false;
  document.querySelectorAll('#d-mode button').forEach(b => b.classList.toggle('on', b.dataset.m === D.mode));
  dSet('', '화면 아무 곳이나 누르면 시작해요', modeTitle(), modeDesc());
  wakeLock(true);
}
const modeTitle = () => ({ talk: S.topic === 'dad' ? '아이와 상황극' : '영어로 대화', say: '아빠 영어 표현', sound: '발음 교정 · ' + curSound().name, words: '단어 외우기' })[D.mode];
const modeDesc = () => ({ talk: '상황을 듣고 아이에게 할 말을 영어로. 틀린 어순은 바로 고쳐줘요', say: '처음엔 따라 하고, 익숙해지면 한국어만 듣고 영어로 말해요', sound: '한국인이 어려운 소리를 짝 단어로 비교하며 연습해요', words: '단어 · 뜻 · 예문을 듣고 예문을 말해요' })[D.mode];
function closeDrive() { dPause(); D.started = false; $('drive').hidden = true; wakeLock(false); renderHome(); }
$('open-drive').onclick = () => { openDrive(); };
$('d-exit').onclick = closeDrive;
$('d-stage').onclick = () => { if (D.active) dPause(); else dStart(); };
$('d-mode').onclick = e => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  const was = D.active; dPause();
  D.mode = b.dataset.m; store.set('dMode', D.mode);
  document.querySelectorAll('#d-mode button').forEach(x => x.classList.toggle('on', x === b));
  dSet('', was ? '시작하는 중' : '화면 아무 곳이나 누르면 시작해요', modeTitle(), modeDesc());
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
const hasBatchim = w => { const c = w.charCodeAt(w.length - 1); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0; };
const BIRTHDAY = ['', '첫 돌', '두 돌', '세 돌', '네 돌', '다섯 돌', '여섯 돌', '일곱 돌', '여덟 돌', '아홉 돌', '열 돌'];
function kidInfo() {
  const b = birthDate(); if (!b) return null;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = Math.round((today - b) / DAY) + 1; // 태어난 날이 1일째
  if (days < 1) return null;
  const months = childMonths();
  let years = today.getFullYear() - b.getFullYear();
  if (today < new Date(today.getFullYear(), b.getMonth(), b.getDate())) years--;
  const nm = S.childKo || S.child || '우리 아이';
  const call = /[가-힣]$/.test(nm) && hasBatchim(nm) ? nm + '이' : nm;
  const marks = [];
  const k = years + 1, bd = new Date(b.getFullYear() + k, b.getMonth(), b.getDate());
  marks.push({ label: BIRTHDAY[k] || `${k}번째 생일`, d: Math.round((bd - today) / DAY) });
  const hundred = Math.ceil(days / 100) * 100;
  marks.push({ label: `${hundred}일`, d: hundred - days });
  if (days < 1000 && hundred !== 1000) marks.push({ label: '1000일', d: 1000 - days });
  marks.sort((a, b) => a.d - b.d);
  return { call, months, years, days, marks: marks.slice(0, 3) };
}
function renderKid() {
  const k = kidInfo(), el = $('kid');
  el.hidden = !k; if (!k) return;
  el.innerHTML = `<div class="kid-top"><b>${esc(k.call)} ${k.months}개월</b><span>만 ${k.years}세 · 태어난 지 ${k.days.toLocaleString()}일째</span></div>
    <div class="kid-dday">${k.marks.map(m => `<div><span>${esc(m.label)}</span><b>${m.d === 0 ? 'D-DAY' : 'D-' + m.d}</b></div>`).join('')}</div>`;
}

/* ───────── 기록·분석 ───────── */
const KIND_KO = { phrase: '육아 표현', sentence: '일상 문장', fix: '내 실수 문장', word: '단어 예문', sound: '발음 교정', talk: '대화', fixrepeat: '교정 따라 하기' };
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
  return `<div class="bc"><div class="bc-plot">${vals.map((v, i) => `<button class="bc-col" data-tip="${esc((tips ? tips[i] : labels[i]) + ' · ' + (v == null ? '기록 없음' : fmt(v)))}"><i class="${i === hi ? 'hi' : ''}" style="height:${v ? Math.max(3, v / max * 100) : 0}%"></i></button>`).join('')}</div>
    <div class="bc-x">${labels.map((l, i) => `<span>${i % every === 0 || i === labels.length - 1 ? esc(l) : ''}</span>`).join('')}</div></div>`;
}
function lineChart(vals, labels, { fmt = v => v, lowGood = false } = {}) {
  const pts = vals.map((v, i) => ({ v, i })).filter(p => p.v != null);
  if (pts.length < 2) return `<p class="st-empty">이틀 이상 기록이 쌓이면 추이가 보여요</p>`;
  let lo = Math.min(...pts.map(p => p.v)), hi = Math.max(...pts.map(p => p.v));
  const pad = (hi - lo) * 0.2 || Math.max(1, hi * 0.1); lo -= pad; hi += pad;
  const X = i => vals.length === 1 ? 50 : i / (vals.length - 1) * 100, Y = v => 100 - (v - lo) / (hi - lo) * 100;
  const d = pts.map((p, j) => `${j ? 'L' : 'M'}${X(p.i).toFixed(2)},${Y(p.v).toFixed(2)}`).join(' ');
  const area = `${d} L${X(pts[pts.length - 1].i).toFixed(2)},100 L${X(pts[0].i).toFixed(2)},100 Z`;
  const last = pts[pts.length - 1];
  return `<div class="lc"><div class="lc-plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="lc-area" d="${area}"/><path class="lc-line" d="${d}" vector-effect="non-scaling-stroke"/></svg>
      <i class="lc-dot" style="left:${X(last.i)}%;top:${Y(last.v)}%"></i>
      <span class="lc-y top">${esc(fmt(hi - pad))}</span><span class="lc-y bot">${esc(fmt(lo + pad))}</span>
      <div class="lc-hit">${vals.map((v, i) => `<button data-tip="${esc(labels[i] + ' · ' + (v == null ? '기록 없음' : fmt(v)))}"></button>`).join('')}</div>
    </div><div class="bc-x"><span>${esc(labels[0])}</span><span>${esc(labels[labels.length - 1])}</span></div></div>`;
}
function hbars(rows, { fmt = v => v, max } = {}) {
  if (!rows.length) return `<p class="st-empty">아직 기록이 없어요</p>`;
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
  const dlt = cur - prev; if (Math.abs(dlt) < (unit === '초' ? 0.05 : 0.5)) return '지난 기간과 비슷해요';
  const n = unit === '초' ? Math.abs(dlt).toFixed(1) : Math.round(Math.abs(dlt));
  return `지난 기간보다 ${n}${unit} ${lowGood ? (dlt < 0 ? '빨라졌어요' : '느려졌어요') : (dlt > 0 ? '올랐어요' : '내려갔어요')}`;
};

function renderStats() {
  document.querySelectorAll('#st-range button').forEach(b => b.classList.toggle('on', +b.dataset.r === stRange));
  const all = stDemo || P.log;
  const body = $('st-body');
  if (!all.length) {
    body.innerHTML = `<section class="st-card st-intro"><h3>아직 기록이 없어요</h3><p>발음 교정, 따라 말하기, 대화, 운전 모드에서 말할 때마다 정확도와 반응 시간이 자동으로 쌓여요.</p><button class="soft wide" id="st-demo">예시 데이터로 미리 보기</button></section>`;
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
  if (stDemo) parts.push(`<div class="st-demo">예시 데이터예요 <button id="st-demo-off">내 기록 보기</button></div>`);

  // 요약
  const pDays = new Set(L.map(x => dayKey(x.t))).size;
  const spokeMin = L.reduce((a, x) => a + (x.d || 0), 0) / 6e4;
  parts.push(`<section class="st-hero"><p>${stRange ? `최근 ${span}일 중` : '처음부터 지금까지'}</p><h3>${pDays}일 연습했어요</h3>
    <div class="st-tiles">${[[L.length + '번', '말해본 횟수'], [(avgS(L) == null ? '-' : Math.round(avgS(L)) + '점'), '평균 정확도'], [spokeMin < 1 ? Math.round(spokeMin * 60) + '초' : spokeMin.toFixed(1) + '분', '실제로 말한 시간'], [L.filter(x => x.k === 'talk').length + '번', '대화']].map(([b, s]) => `<div><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join('')}</div></section>`);

  // 일별 연습량
  const cnt = days.map(d => L.filter(x => dayKey(x.t) === dayKey(d)).length);
  parts.push(card('하루 연습량', `하루 평균 ${Math.round(avg(cnt.filter(Boolean)) || 0)}번`, barChart(cnt, days.map(dLabel), { fmt: v => v + '번', every })));

  // 정확도 추이
  const acc = byDay(avgS), accNow = avgS(L), accPrev = avgS(prevL);
  parts.push(card('정확도 추이', accNow == null ? '-' : `평균 ${Math.round(accNow)}점`, lineChart(acc, days.map(dLabel), { fmt: v => Math.round(v) + '점' }), delta(accNow, accPrev, '점')));

  // 말하기 전 걸리는 시간
  const lat = byDay(avgL), latNow = avgL(L), latPrev = avgL(prevL);
  const recall = avg(L.filter(x => x.r && x.l != null).map(x => x.l));
  parts.push(card('말하기 전 걸리는 시간', latNow == null ? '-' : `평균 ${latNow.toFixed(1)}초`, lineChart(lat, days.map(dLabel), { fmt: v => v.toFixed(1) + '초' }) +
    (recall ? `<p class="st-note">한국어만 듣고 영어로 떠올릴 때는 평균 <b>${(recall / 1000).toFixed(1)}초</b> 걸려요</p>` : ''), delta(latNow, latPrev, '초', true) || '삐 소리 뒤 첫 소리가 나올 때까지'));

  // 한 문장 말하는 시간과 속도
  const sp = L.filter(x => x.d && x.w >= 3);
  const secPer = avg(sp.map(x => x.d / 1000)), wpm = sp.length ? sp.reduce((a, x) => a + x.w, 0) / (sp.reduce((a, x) => a + x.d, 0) / 6e4) : null;
  const wpmDay = byDay(xs => { const q = xs.filter(x => x.d && x.w >= 3); return q.length ? q.reduce((a, x) => a + x.w, 0) / (q.reduce((a, x) => a + x.d, 0) / 6e4) : null; });
  parts.push(card('말하는 속도', wpm ? `분당 ${Math.round(wpm)}단어` : '-', `<div class="st-mini"><div><b>${secPer ? secPer.toFixed(1) + '초' : '-'}</b><span>한 문장 말하는 시간</span></div><div><b>${sp.length ? (avg(sp.map(x => x.w))).toFixed(1) + '단어' : '-'}</b><span>한 문장 평균 길이</span></div></div>` +
    lineChart(wpmDay, days.map(dLabel), { fmt: v => Math.round(v) + '단어/분' }), '원어민 대화는 보통 분당 120~150단어예요'));

  // 암기 현황 (전체 기간)
  const lvl = (keys, st) => { const c = [0, 0, 0, 0]; keys.forEach(k => { const b = (st[k] || {}).box || 0; c[b === 0 ? 0 : b <= 2 ? 1 : b <= 4 ? 2 : 3]++; }); return c; };
  const segs = c => [{ label: '외움', v: c[3], c: 4 }, { label: '익숙', v: c[2], c: 3 }, { label: '배우는 중', v: c[1], c: 2 }, { label: '처음', v: c[0], c: 1 }];
  const wl = lvl(WORDS.map(w => w[0]), P.words), pl = lvl(ALL_PHRASES.map(p => p[0]), P.phrases);
  parts.push(card('암기율', `단어 ${pct(wl[2] + wl[3], WORDS.length)}% · 표현 ${pct(pl[2] + pl[3], ALL_PHRASES.length)}%`,
    `<p class="st-label">단어 ${WORDS.length}개</p>${stack(segs(wl))}<p class="st-label">육아 표현 ${ALL_PHRASES.length}개</p>${stack(segs(pl))}`, '익숙·외움 단계를 외운 것으로 계산해요'));

  // 연습 종류별 오답률
  const kinds = Object.keys(KIND_KO).map(k => { const xs = L.filter(x => x.k === k && x.s != null); const f = xs.filter(x => x.s < 85).length; return xs.length ? { label: KIND_KO[k], v: pct(f, xs.length), tip: `${xs.length}번 중 ${f}번 틀림` } : null; }).filter(Boolean).sort((a, b) => b.v - a.v);
  const allG = L.filter(x => x.s != null);
  parts.push(card('오답률', allG.length ? `${pct(allG.filter(x => x.s < 85).length, allG.length)}%` : '-', hbars(kinds, { fmt: v => v + '%', max: 100 }), '85점 미만이나 대화 교정을 틀린 것으로 봐요'));

  // 대화 실수 유형
  const talks = L.filter(x => x.k === 'talk');
  const et = ['word_order', 'grammar', 'word_choice'].map(e => ({ label: TYPE_KO[e], v: talks.filter(x => x.e === e).length })).filter(r => r.v).sort((a, b) => b.v - a.v);
  parts.push(card('대화에서 고친 실수', talks.length ? `${talks.length}번 중 ${talks.filter(x => x.e && x.e !== 'none').length}번` : '-', hbars(et, { fmt: v => v + '번' })));

  // 자꾸 틀리는 문장
  const g = {}; graded(L).forEach(x => { const r = g[x.tg] || (g[x.tg] = { n: 0, f: 0, best: 0 }); r.n++; if (x.s < 85) r.f++; r.best = Math.max(r.best, x.s); });
  const hard = Object.entries(g).filter(([, r]) => r.f >= 1).sort((a, b) => b[1].f - a[1].f || a[1].best - b[1].best).slice(0, 5);
  parts.push(card('자꾸 틀리는 문장', hard.length ? `${hard.length}개` : '없어요',
    hard.length ? `<div class="st-list">${hard.map(([tg, r]) => `<button class="st-item" data-play="${esc(tg)}"><span>${esc(tg)}</span><small>${r.n}번 중 ${r.f}번 틀림 · 최고 ${r.best}점</small></button>`).join('')}</div>` : '<p class="st-empty">틀린 문장이 없어요</p>', '눌러서 들어보세요'));

  // 자꾸 놓치는 단어
  const mw = {}; L.forEach(x => (x.m || []).forEach(w => { w = String(w).toLowerCase(); if (w) mw[w] = (mw[w] || 0) + 1; }));
  const missTop = Object.entries(mw).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, v]) => ({ label: w, v }));
  parts.push(card('자꾸 놓치는 단어', missTop[0] ? missTop[0].label : '-', hbars(missTop, { fmt: v => v + '번' }), '따라 말할 때 빠지거나 다르게 들린 단어'));

  // 소리별 발음 정확도
  const snd = SOUNDS.map(sd => { const xs = L.filter(x => x.k === 'sound' && x.x === sd.id); return xs.length ? { label: sd.name, v: pct(xs.filter(x => x.s >= 85).length, xs.length), tip: `${xs.length}번 중 ${xs.filter(x => x.s >= 85).length}번 정확` } : null; }).filter(Boolean).sort((a, b) => a.v - b.v);
  parts.push(card('소리별 발음 정확도', snd.length ? `가장 약한 소리: ${snd[0].label}` : '-', hbars(snd, { fmt: v => v + '%', max: 100 })));

  // 자주 쓰는 말 (대화)
  const fw = {}; talks.forEach(x => toks(x.h).forEach(w => { if (!STOP.has(w) && w.length > 1) fw[w] = (fw[w] || 0) + 1; }));
  const fwTop = Object.entries(fw).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, v]) => ({ label: w, v }));
  parts.push(card('대화에서 자주 쓰는 말', fwTop[0] ? fwTop[0].label : '-', hbars(fwTop, { fmt: v => v + '번' })));

  // 습관 (규칙 기반 인사이트)
  const ins = [];
  if (talks.length >= 3) {
    const fc = {}; talks.forEach(x => { const h = ' ' + toks(x.h).join(' ') + ' '; FILLERS.forEach(f => { if (h.includes(' ' + f + ' ')) fc[f] = (fc[f] || 0) + 1; }); });
    const topF = Object.entries(fc).sort((a, b) => b[1] - a[1])[0];
    if (topF) ins.push(`대화 ${talks.length}번 중 ${topF[1]}번 '${topF[0]}'로 말을 시작하거나 채웠어요. 잠깐 멈추는 것도 괜찮아요.`);
    if (et[0]) ins.push(`대화에서 가장 많이 고친 실수는 ${et[0].label}예요 (${et[0].v}번).`);
  }
  let endMiss = 0, totMiss = 0, funcMiss = 0;
  graded(L).forEach(x => { const t = toks(x.tg); (x.m || []).forEach(w => { const i = t.lastIndexOf(String(w).toLowerCase()); totMiss++; if (FUNC.has(String(w).toLowerCase())) funcMiss++; if (i >= 0 && i >= t.length * 2 / 3) endMiss++; }); });
  if (totMiss >= 5 && endMiss / totMiss > 0.45) ins.push(`놓친 단어의 ${pct(endMiss, totMiss)}%가 문장 끝부분이에요. 마지막 단어까지 또렷하게 말해보세요.`);
  if (totMiss >= 5 && funcMiss / totMiss > 0.25) ins.push(`놓친 단어의 ${pct(funcMiss, totMiss)}%가 a, the, to 같은 작은 단어예요. 짧게라도 꼭 소리 내보세요.`);
  const longS = avg(graded(L).filter(x => toks(x.tg).length >= 7).map(x => x.s)), shortS = avg(graded(L).filter(x => toks(x.tg).length < 7).map(x => x.s));
  if (longS != null && shortS != null && shortS - longS >= 8) ins.push(`7단어 이상 긴 문장은 짧은 문장보다 ${Math.round(shortS - longS)}점 낮아요. 긴 문장은 천천히 듣기로 끊어서 연습해보세요.`);
  if (latNow != null && latPrev != null && Math.abs(latNow - latPrev) >= 0.2) ins.push(latNow < latPrev ? `말 시작이 지난 기간보다 ${(latPrev - latNow).toFixed(1)}초 빨라졌어요. 입에 붙고 있어요.` : `말 시작이 지난 기간보다 ${(latNow - latPrev).toFixed(1)}초 느려졌어요. 새 표현이 많아서일 수 있어요.`);
  const drv = pct(L.filter(x => x.dr).length, L.length);
  if (L.length >= 10) ins.push(`연습의 ${drv}%를 운전 모드로 했어요.`);
  parts.push(card('나의 말하기 습관', ins.length ? `${ins.length}가지` : '-', ins.length ? `<ul class="st-ins">${ins.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="st-empty">기록이 더 쌓이면 습관을 찾아드려요</p>'));

  // 연습 시간대
  const hours = Array.from({ length: 24 }, (_, h) => L.filter(x => new Date(x.t).getHours() === h).length);
  const bestH = hours.indexOf(Math.max(...hours));
  parts.push(card('연습 시간대', L.length ? `주로 ${bestH}시` : '-', barChart(hours, hours.map((_, h) => h + '시'), { fmt: v => v + '번', hi: bestH, every: 6 })));

  // 연습 달력 (12주)
  const start = new Date(today0); start.setDate(start.getDate() - 83 - start.getDay());
  const cells = []; const mx = Math.max(1, ...Array.from({ length: 84 + today0.getDay() + 1 }, (_, i) => all.filter(x => dayKey(x.t) === dayKey(new Date(start.getTime() + i * DAY))).length));
  for (let i = 0; i <= 83 + today0.getDay(); i++) {
    const d = new Date(start.getTime() + i * DAY), c = all.filter(x => dayKey(x.t) === dayKey(d)).length;
    const lv = c === 0 ? 0 : Math.min(4, Math.ceil(c / mx * 4));
    cells.push(`<i class="hm${lv}" data-tip="${esc(dLabel(d) + ' · ' + c + '번')}"></i>`);
  }
  const logDays = new Set(all.map(x => dayKey(x.t))); let run = 0;
  for (let d = new Date(today0); ; d.setDate(d.getDate() - 1)) { if (logDays.has(dayKey(d))) run++; else if (run || dayKey(d) !== dayKey(today0)) break; }
  if (!stDemo && Object.keys(P.spend).length) {
    const cost = days.map(d => (P.spend[dayKey(d)] || {}).c || null), ci = creditInfo();
    const tot = cost.reduce((a, v) => a + (v || 0), 0);
    parts.push(card('API 사용 금액', `${usd(tot)} · ${krw(tot)}`, barChart(cost.map(v => v || 0), days.map(dLabel), { fmt: v => usd(v), every }) +
      (ci.left != null ? `<p class="st-note">충전 금액 기준 남은 금액 <b>${usd(ci.left)}</b> (${krw(ci.left)})</p>` : ''), '이 폰에서 쓴 만큼을 앱이 계산한 추정치예요'));
  }
  parts.push(card('연습 달력', `연속 ${run}일`, `<div class="hm">${cells.join('')}</div><div class="hm-legend"><span>적음</span>${[0, 1, 2, 3, 4].map(l => `<i class="hm${l}"></i>`).join('')}<span>많음</span></div>`, '최근 12주'));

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

/* ───────── 새 버전 자동 적용 ───────── */
// 홈 화면 앱은 예전 파일을 오래 들고 있어서, 열 때마다 서버의 버전과 비교해 다르면 새로 불러와요.
const APP_VER = document.querySelector('meta[name=app-version]')?.content || '';
$('app-ver').textContent = '버전 ' + (APP_VER.startsWith('__') ? '개발' : APP_VER);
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

/* ───────── 시작 ───────── */
const startDrive = location.hash === '#drive';
go(startDrive ? 'home' : (location.hash.slice(1) || 'home'));
if (startDrive) openDrive();
}
