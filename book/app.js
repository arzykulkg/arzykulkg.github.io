{
/* English Library — Raz-Kids style: Listen → Read → Quiz, stars, levels, shop, teacher panel */
const API = 'https://script.google.com/macros/s/AKfycbwx4geY_uqhmL9QljC5MXo93NKGUrZ5XsrA6DsqtLCSlvENQXSs-52ihYcv3nDwM4ugmQ/exec';   // Google Apps Script web app URL (empty = local mode)
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const LV_NAME = { A1: 'Starter', A2: 'Elementary', B1: 'Intermediate', B2: 'Upper-Int.', C1: 'Advanced', C2: 'Mastery' };
const STAR = { l: 5, r: 5, qPer: 2, s: 5, y: 5 };
const MAXB = 30;   // stars per book: listen 5 + read 5 + quiz 10 + speak 5 + write 5
const CLASSES = ['7-A', '7-B', '8-A', '8-B', '9-A', '10-A', '11-A'];
const MARATHON = { start: '2027-01-18', end: '2027-01-24', name: 'English Week Reading Marathon', ctx: 'English Week · Indigo Prime Academy', cup: 'Marathon Cup', part: 'Marathon Participant' };
const COMP = { start: '2026-12-22', end: '2027-01-22', name: 'English Library Reading Competition', ctx: 'English Library · Indigo Prime Academy', cup: 'Best Class', part: 'Competition Participant' };   // the big reading competition   // dates in Bishkek time; Monday–Sunday (the server's weekly race = the marathon)
const view = document.getElementById('view');
const pop = document.getElementById('pop');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const cache = {}, DICT = {}, DLV = {};
let user = LS.get('kt_user', null);
if (user && user.sinif) user.sinif = String(user.sinif).trim();
let prog = LS.get('kt_prog', {});

/* ---------- data ---------- */
async function loadLevel(l) {
  if (cache[l]) return cache[l];
  try { const r = await fetch('books/' + l.toLowerCase() + '.json?v=10'); cache[l] = r.ok ? await r.json() : []; }
  catch (e) { cache[l] = []; }
  cache[l].forEach(b => { for (const k in (b.g || {})) { if (!DICT[k]) DICT[k] = b.g[k]; if (!DLV[k]) DLV[k] = l; } });
  return cache[l];
}
async function findBook(id) { if (id[0] === 'p') return pBook(id); return (await loadLevel(id.slice(0, 2).toUpperCase())).find(b => b.id === id); }
/* 👑 Premium books: texts come from the server in packs of 10, only for active Premium */
const PBOOKS = {};
async function pBook(id) {
  if (PBOOKS[id]) return PBOOKS[id];
  const m = /^p([a-c][12])-(\d+)$/.exec(id); if (!m) return null;
  if (!user || !online() || !isPrem()) { location.hash = '#pbooks'; return null; }
  const ps = /^(b2|c1|c2)$/.test(m[1]) ? 5 : 10, pack = 'pk-' + m[1] + '-' + Math.ceil(+m[2] / ps);
  try {
    const r = await api('pget', { kod: user.kod, id: pack });
    if (!r.ok) { if (r.err === 'premium') { const p = premSt(); p.bitis = ''; p.at = 0; LS.set('kt_prem', p); updHead(); location.hash = '#pbooks'; } else view.innerHTML = '<a class="back" href="#pbooks">← 👑 Books</a><p class="empty">This book is being prepared. Please try later.</p>'; return null; }
    r.data.forEach(b => { PBOOKS[b.id] = b; for (const k in (b.g || {})) { if (!DICT[k]) DICT[k] = b.g[k]; if (!DLV[k]) DLV[k] = b.l; } });
  } catch (e) { view.innerHTML = '<a class="back" href="#pbooks">← 👑 Books</a><p class="empty">No connection. Try again.</p>'; return null; }
  return PBOOKS[id] || null;
}
const words = t => t.split(/\s+/).filter(Boolean).length;

/* ---------- stars & progress ---------- */
function bookStars(p) { if (!p) return 0; return (p.l ? STAR.l : 0) + (p.r ? STAR.r : 0) + (p.q || 0) * STAR.qPer + (p.s ? STAR.s : 0) + (p.y ? STAR.y : 0); }
function totalStars() { let s = 0; for (const k in prog) if (k[0] !== 'p') s += bookStars(prog[k]); return s - ((user && user.harcanan) || 0); }
const isDone = p => p && p.l && p.r && (p.q || 0) >= 3;
const q10 = p => Math.round((p && p.q || 0) * 2) + '/10';   // quiz score: stored on a 0–5 scale, shown out of 10
function updHead() {
  const h = document.getElementById('me');
  if (!h) return;
  const sk = user ? streakInfo().cur : 0;
  h.innerHTML = user ? (sk ? '<a href="#medals" class="fire" title="Days in a row">🔥 ' + sk + '</a>' : '') + '<a href="#shop" class="av' + (isPrem() ? ' pav' : '') + '">' + esc(user.avatar || '🐣') + '</a><a href="#shop" class="st">⭐ ' + totalStars() + '</a>' : '';
  const wc = document.getElementById('wc'); if (wc) wc.textContent = Object.keys(learn()).length || '';
}
let toastQ = Promise.resolve();
function toast(html) {
  toastQ = toastQ.then(() => new Promise(done => {
    const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html;
    document.body.appendChild(t); setTimeout(() => t.classList.add('on'), 20);
    setTimeout(() => { t.classList.remove('on'); setTimeout(() => { t.remove(); done(); }, 400); }, 2400);
  }));
}
function award(id, tur, puan) {
  const p = prog[id] = prog[id] || {};
  const before = bookStars(p);
  if (tur === 'q') p.q = Math.max(p.q || 0, puan); else p[tur] = 1;
  const gain = bookStars(p) - before;
  LS.set('kt_prog', prog);
  const pb = id[0] === 'p';   // Premium books: progress is saved, but their stars do not count in the class race
  queue({ kitap: id, tur, puan: puan || 0, yildiz: pb ? 0 : gain, zaman: new Date().toISOString() });
  if (gain > 0) toast('<b>+' + gain + ' ⭐</b><span>' + (pb ? 'Well done! (👑 book)' : 'Well done!') + '</span>');
  if (gain > 0) { const D = LS.get('kt_dstar', {}), t = today(), was = D[t] || 0; D[t] = was + gain; for (const k in D) if (k < ymd(new Date(Date.now() - 40 * 864e5))) delete D[k]; LS.set('kt_dstar', D);
    const G = goal(); if (was < G && D[t] >= G) toast('<b>🎯 Goal done!</b><span>' + G + ' ⭐ today — great job!</span>'); }
  if (addDay()) { const c = streakInfo().cur; if (c >= 2) toast('<b>🔥 ' + c + '</b><span>' + c + ' days in a row!</span>'); }
  updHead(); checkMedals();
  return gain;
}

/* ---------- streak (days in a row) ---------- */
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => ymd(new Date());
const goal = () => LS.get('kt_goal', 10);
const todayStars = () => LS.get('kt_dstar', {})[today()] || 0;
function goalCard() {
  const G = goal(), n = todayStars(), pc = Math.min(100, Math.round(n / G * 100)), done = n >= G;
  return '<section class="card goal' + (done ? ' gdone' : '') + '"><div class="gring" style="--p:' + pc + '"><span>' + (done ? '✓' : n + '/' + G) + '</span></div>' +
    '<div class="gtx"><b>' + (done ? '🎯 Today\'s goal is done!' : '🎯 Today\'s goal: ' + G + ' ⭐') + '</b><small>' + (done ? 'Come back tomorrow to keep your streak 🔥' : 'Earn ' + (G - n) + ' more ⭐ today.') + '</small>' +
    '<span class="gbt"><button id="gset" class="btn sm sec">Change goal</button><button id="grem" class="btn sm sec">⏰ Daily reminder</button></span></div></section>';
}
function goalWire() {
  const gs = document.getElementById('gset'); if (!gs) return;
  gs.onclick = () => { const o = [5, 10, 15, 20, 30], i = o.indexOf(goal()); LS.set('kt_goal', o[(i + 1) % o.length]); viewHome(); };
  document.getElementById('grem').onclick = () => {
    const tm = prompt('What time should we remind you every day? (e.g. 19:00)', LS.get('kt_remt', '19:00')); if (!tm) return;
    const m = String(tm).trim().match(/^(\d{1,2})[:.](\d{2})$/); if (!m || +m[1] > 23 || +m[2] > 59) { toast('<b>⏰</b><span>Write the time like 19:00</span>'); return; }
    LS.set('kt_remt', tm);
    const d = new Date(); d.setDate(d.getDate() + 1); const p2 = x => String(x).padStart(2, '0');
    const dt = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + 'T' + p2(m[1]) + p2(m[2]) + '00';
    const url = location.origin + location.pathname;
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//English Library//EN', 'BEGIN:VEVENT', 'UID:el-reminder-' + Date.now() + '@arzykulkg.github.io', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'DTSTART:' + dt, 'DURATION:PT15M', 'RRULE:FREQ=DAILY', 'SUMMARY:📚 English Library — read today!', 'DESCRIPTION:Your goal: ' + goal() + ' stars. ' + url, 'URL:' + url,
      'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:📚 Time to read English!', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'english-library-reminder.ics'; document.body.appendChild(a); a.click(); a.remove();
    toast('<b>⏰ ' + esc(tm) + '</b><span>Open the file and press “Add” to put it in your calendar</span>');
  };
}
const days = () => LS.get('kt_days', []);
function addDay() { const t = today(), D = days(); if (D.includes(t)) return false; D.push(t); LS.set('kt_days', D); return true; }
const dayNum = s => { const [y, m, d] = s.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
function streakInfo() {
  const set = new Set(days().map(dayNum)), t = dayNum(today());
  let cur = 0, x = set.has(t) ? t : t - 1; while (set.has(x)) { cur++; x--; }
  let best = 0, run = 0, prev = null; [...set].sort((a, b) => a - b).forEach(v => { run = prev !== null && v === prev + 1 ? run + 1 : 1; best = Math.max(best, run); prev = v; });
  return { cur, best, today: set.has(t) };
}

/* ---------- medals ---------- */
const MEDALS = [
  ...[[1, '🥉', 'First book'], [5, '📗', '5 books'], [10, '📘', '10 books'], [25, '📙', '25 books'], [50, '🏅', '50 books'], [100, '🥈', '100 books'], [200, '🥇', '200 books'], [300, '🏆', '300 books']]
    .map(([n, ico, t]) => ({ id: 'b' + n, ico, t, d: 'Finish ' + (n > 1 ? n + ' books' : 'your first book') + ' (Listen + Read + Quiz)', f: s => s.done, n })),
  ...[[100, '⭐'], [500, '🌟'], [1000, '💫'], [2500, '✨']].map(([n, ico]) => ({ id: 's' + n, ico, t: n + ' stars', d: 'Earn ' + n + ' stars', f: s => s.earned, n })),
  ...[3, 7, 14, 30].map(n => ({ id: 'd' + n, ico: '🔥', t: n + '-day streak', d: 'Read on ' + n + ' days in a row', f: s => s.best, n })),
  ...[5, 20, 50].map(n => ({ id: 'p' + n, ico: '🎯', t: n + ' perfect quizzes', d: 'Get 10/10 in ' + n + ' quizzes', f: s => s.perfect, n })),
  ...[25, 100, 300].map(n => ({ id: 'w' + n, ico: '🧠', t: n + ' words', d: 'Learn ' + n + ' words (practise them or mark “I know it”)', f: s => s.known, n })),
  ...LEVELS.map(l => ({ id: 'L' + l, ico: '👑', t: l + ' Champion', d: 'Finish every book in level ' + l + ' (' + LV_NAME[l] + ')', lvl: l }))
];
async function medalState() {
  const vals = Object.values(prog), st = streakInfo();
  const s = { done: vals.filter(isDone).length, earned: vals.reduce((a, p) => a + bookStars(p), 0), perfect: vals.filter(p => (p.q || 0) >= 5).length, best: st.best, known: known().length };
  for (const l of LEVELS) await loadLevel(l);
  return MEDALS.map(m => {
    let v, n; if (m.lvl) { n = cache[m.lvl].length; v = cache[m.lvl].filter(b => isDone(prog[b.id])).length; } else { v = m.f(s); n = m.n; }
    return { ...m, v: Math.min(v, n), n, got: n > 0 && v >= n };
  });
}
async function checkMedals(quiet) {
  if (!user) return [];
  const first = localStorage.getItem('kt_medals') === null, seen = LS.get('kt_medals', {}), ms = await medalState();
  let ch = first;
  ms.forEach(m => { if (m.got && !seen[m.id]) { seen[m.id] = today(); ch = true; if (!quiet && !first) toast('<b>' + m.ico + '</b><span>New medal: ' + esc(m.t) + '!</span>'); } });
  if (ch) LS.set('kt_medals', seen);
  return ms;
}

/* ---------- sync ---------- */
const online = () => API && user && !String(user.kod).startsWith('L-');
/* class names: "7-А" (Cyrillic А), "7A", "7-a ", "7 - A" are all the same class "7-A" */
const CYR = { 'А': 'A', 'В': 'B', 'С': 'C', 'Е': 'E', 'Н': 'H', 'К': 'K', 'М': 'M', 'О': 'O', 'Р': 'P', 'Т': 'T', 'Х': 'X', 'Б': 'B', 'Г': 'G', 'Д': 'D' };
function normCls(c) {
  const raw = String(c == null ? '' : c).trim(); if (!raw) return raw;
  const s = raw.toUpperCase().replace(/[А-ЯЁ]/g, ch => CYR[ch] || ch).replace(/\s+/g, '').replace(/[–—_./]/g, '-');
  const m = s.match(/^(\d{1,2})-?([A-Z])$/); if (m) return m[1] + '-' + m[2];
  return /^(OTHER|БАШКА|ДРУГОЙ)$/i.test(raw) ? 'Other' : raw;
}
function normResp(r) {
  if (!r || typeof r !== 'object') return r;
  ['ogrenciler', 'suranlar', 'silinenler', 'herkes', 'enIyi', 'odevler'].forEach(k => (r[k] || []).forEach(x => { if (x && 'sinif' in x) x.sinif = normCls(x.sinif); (x && x.aday || []).forEach(a => a.sinif = normCls(a.sinif)); }));
  if (r.sinif) r.sinif = normCls(r.sinif);
  if (Array.isArray(r.siniflar)) {
    const m = {}; r.siniflar.forEach(c => { const k = normCls(c.sinif); const t = m[k] || (m[k] = { ...c, sinif: k, ogrenci: 0, yildiz: 0, kitap: 0, aktif: 0 }); ['ogrenci', 'yildiz', 'kitap', 'aktif'].forEach(f => t[f] += +c[f] || 0); });
    r.siniflar = Object.values(m).sort((a, b) => b.yildiz - a.yildiz);
  }
  return r;
}
async function api(islem, ek) {
  if (ek && ek.sinif) ek = { ...ek, sinif: normCls(ek.sinif) };
  const r = await fetch(API, { method: 'POST', body: JSON.stringify({ islem, ...ek }) });
  return normResp(await r.json());
}
if (user && user.sinif) user.sinif = normCls(user.sinif);
/* every student's unsent results are kept under their own code, so logging out or switching students never loses them */
const QK = k => 'kt_queue:' + k;
(function () { const old = LS.get('kt_queue', null); if (old && old.length && user) LS.set(QK(user.kod), LS.get(QK(user.kod), []).concat(old)); localStorage.removeItem('kt_queue'); })();
function queue(ev) { if (!user) return; const q = LS.get(QK(user.kod), []); q.push(ev); LS.set(QK(user.kod), q); flush(); }
const pending = () => user ? LS.get(QK(user.kod), []).length : 0;
let flushing = false;
async function flush() {
  if (!API || flushing) return;
  flushing = true;
  try {
    for (const key of Object.keys(localStorage).filter(k => k.startsWith('kt_queue:'))) {
      const kod = key.slice(9); if (kod.startsWith('L-')) continue;
      const q = LS.get(key, []); if (!q.length) { localStorage.removeItem(key); continue; }
      let r; try { r = await api('kaydet', { kod, olaylar: q }); } catch (e) { break; }
      if (!r.ok) continue;
      const rest = LS.get(key, []).slice(q.length); if (rest.length) LS.set(key, rest); else localStorage.removeItem(key);
      if (r.yeni && user && user.kod === kod) switchCode(r.yeni);
      if (r.limit && r.bugun >= r.limit && user && user.kod === kod && LS.get('kt_capday', '') !== today()) {   // the server's daily star limit was reached
        LS.set('kt_capday', today());
        toast('<b>⭐</b><span>Wow, ' + r.limit + ' stars today! That is today\'s maximum for the race. Keep reading — new stars count again tomorrow. / Бүгүнкү жылдыз чеги толду, эртең уланат!</span>');
      }
    }
  } finally { flushing = false; }
}
function switchCode(k) {     // the teacher merged this account into another one
  const old = user.kod; if (old === k) return;
  const q = LS.get(QK(old), []); if (q.length) LS.set(QK(k), LS.get(QK(k), []).concat(q)); localStorage.removeItem(QK(old));
  user.kod = k; LS.set('kt_user', user); LS.set('kt_newcode', 2);
}
function saveProfile() { LS.set('kt_user', user); if (online()) api('profil', { kod: user.kod, avatar: user.avatar, satin: user.satin, harcanan: user.harcanan }).catch(() => {}); updHead(); }

/* ---------- dictionary ---------- */
const norm = w => w.toLowerCase().replace(/[’']s$/, '').replace(/[’']/g, "'").replace(/^'+|'+$/g, '');
function lemmas(w) {
  const c = [w]; const add = x => { if (x.length > 1 && !c.includes(x)) c.push(x); };
  if (w.endsWith('ies')) add(w.slice(0, -3) + 'y');
  if (w.endsWith('ied')) add(w.slice(0, -3) + 'y');
  if (w.endsWith('es')) add(w.slice(0, -2));
  if (w.endsWith('s')) add(w.slice(0, -1));
  if (w.endsWith('ed')) { add(w.slice(0, -2)); add(w.slice(0, -1)); }
  if (w.endsWith('ing')) { add(w.slice(0, -3)); add(w.slice(0, -3) + 'e'); }
  if (/(.)\1(ed|ing)$/.test(w)) add(w.replace(/(.)\1(ed|ing)$/, '$1'));
  if (w.endsWith('er')) add(w.slice(0, -2));
  if (w.endsWith('est')) add(w.slice(0, -3));
  if (w.endsWith('ly')) add(w.slice(0, -2));
  return c;
}
const split3 = v => { const p = String(v).split('|'); return { tr: p[0] || '', ru: p[1] || '', ky: p[2] || '' }; };
function glossFind(w, g) {
  for (const c of lemmas(w)) if (g && g[c]) return { key: c, ...split3(g[c]) };
  for (const c of lemmas(w)) if (DICT[c]) return { key: c, ...split3(DICT[c]) };
  return null;
}
async function gt(q, tl) {
  const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' + tl + '&dt=t&q=' + encodeURIComponent(q));
  const j = await r.json(); return j[0].map(x => x[0]).join('');
}
async function lookup(w, g) {
  const f = glossFind(w, g); if (f) return f;
  const tc = LS.get('kt_tc', {}); if (tc[w]) return tc[w];
  try { const [tr, ru, ky] = await Promise.all(['tr', 'ru', 'ky'].map(l => gt(w, l))); const o = { key: w, tr, ru, ky }; tc[w] = o; LS.set('kt_tc', tc); return o; }
  catch (e) { return null; }
}
const learn = () => LS.get('kt_learn', {});
const known = () => LS.get('kt_known', []);

/* ---------- speech ---------- */
/* iPhone fixes: (1) a silent looping <audio> puts Safari in "playback" mode, so speech is heard even when the
   ring/silent switch is on silent; (2) the first gesture unlocks speech; (3) speak() right after cancel() is
   dropped on iOS, so it is delayed a little; (4) iOS novelty voices that play nothing are never used. */
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const BADV = /Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Deranged|Eddy|Flo|Good News|Grandma|Grandpa|Hysterical|Jester|Junior|Kathy|Organ|Ralph|Reed|Rocko|Sandy|Shelley|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred/i;
let SIL = null, lastCancel = 0, unlocked = false;
function silentAudio() {
  if (SIL) return SIL;
  const n = 4000, b = new Uint8Array(44 + n), dv = new DataView(b.buffer), w = (o, t) => [...t].forEach((c, i) => b[o + i] = c.charCodeAt(0));
  w(0, 'RIFF'); dv.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); w(36, 'data'); dv.setUint32(40, n, true); b.fill(128, 44);
  let bin = ''; b.forEach(x => bin += String.fromCharCode(x));
  SIL = new Audio('data:audio/wav;base64,' + btoa(bin)); SIL.loop = true; SIL.setAttribute('playsinline', ''); SIL.volume = 0.01;
  return SIL;
}
function wakeAudio() { if (!IOS) return; try { const a = silentAudio(); if (a.paused) { const p = a.play(); if (p && p.catch) p.catch(() => {}); } } catch (e) {} }
if ('speechSynthesis' in window) {
  const SS = window.speechSynthesis, sp = SS.speak.bind(SS), cn = SS.cancel.bind(SS);
  SS.cancel = () => { lastCancel = Date.now(); cn(); };
  SS.speak = u => {
    if (u.voice && (BADV.test(u.voice.name) || (IOS && u.voice.localService === false))) u.voice = null;
    wakeAudio();
    const go = () => { sp(u); if (IOS) setTimeout(() => { try { SS.resume(); } catch (e) {} }, 0); };
    const gap = Date.now() - lastCancel;
    if (IOS && gap < 120) setTimeout(go, 120 - gap); else go();
  };
  const unlock = () => {
    if (unlocked) return; unlocked = true; wakeAudio();
    try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; u.lang = 'en-US'; sp(u); } catch (e) {}
  };
  ['touchend', 'pointerdown', 'click', 'keydown'].forEach(ev => addEventListener(ev, unlock, { once: true, capture: true }));
  document.addEventListener('visibilitychange', () => { if (document.hidden && SIL) SIL.pause(); });
  if (SS.onvoiceschanged !== undefined) SS.onvoiceschanged = () => SS.getVoices();
  SS.getVoices();
}
let rate = LS.get('kt_rate', 0.9);
function enVoice() {
  const vs = speechSynthesis.getVoices();
  const ok = speechSynthesis.getVoices().filter(v => !BADV.test(v.name) && !(IOS && v.localService === false));
  return ok.find(v => /en[-_]US/i.test(v.lang) && /Samantha|Google|Natural|Aaron|Nicky/i.test(v.name)) || ok.find(v => /en[-_](US|GB)/i.test(v.lang)) || ok.find(v => /^en/i.test(v.lang));
}
function say(text, onend) {
  if (!('speechSynthesis' in window)) { if (onend) setTimeout(onend, 50); return; }
  const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; const v = enVoice(); if (v) u.voice = v; u.rate = rate;
  say.u = u;                       // keep a reference: some browsers drop the utterance and never fire 'end'
  if (onend) {
    let done = false, wd = 0;
    const fin = () => { if (done) return; done = true; clearTimeout(wd); onend(); };
    u.onend = fin;
    u.onerror = e => { if (e && (e.error === 'interrupted' || e.error === 'canceled')) { done = true; clearTimeout(wd); return; } fin(); };   // a failed sentence must not stop the whole book
    const est = 2500 + String(text).split(/\s+/).length * 600 / (rate || 1);   // generous time for this sentence
    const check = () => { if (done) return; if (speechSynthesis.speaking || speechSynthesis.pending) { wd = setTimeout(check, 1500); return; } fin(); };
    wd = setTimeout(check, est);   // 'end' never came and nothing is speaking → go on to the next sentence
  }
  speechSynthesis.speak(u);
}
let playing = false, onFinish = null, heard = null;   // heard: sentences really played in this listening
function stopPlay() {
  playing = false; if ('speechSynthesis' in window) speechSynthesis.cancel();
  document.querySelectorAll('.s.now').forEach(e => e.classList.remove('now'));
  const b = document.getElementById('play'); if (b) b.innerHTML = '▶ Listen';
}
function playFrom(i) {
  const ss = [...document.querySelectorAll('.text .s')];
  if (i >= ss.length) { stopPlay(); if (onFinish) onFinish(); return; }
  playing = true; if (heard) heard.add(i); const b = document.getElementById('play'); if (b) b.innerHTML = '⏸ Pause';
  ss.forEach(e => e.classList.remove('now')); const s = ss[i]; s.classList.add('now');
  const r = s.getBoundingClientRect(); if (r.top < 130 || r.bottom > innerHeight - 40) s.scrollIntoView({ block: 'center', behavior: 'smooth' });
  const pb = document.getElementById('pbar'); if (pb) pb.style.width = Math.round((i + 1) / ss.length * 100) + '%';
  say(s.textContent, () => { if (playing) playFrom(i + 1); });
}

/* ---------- word popup ---------- */
function hidePop() { pop.hidden = true; pop.innerHTML = ''; }
document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target) && !e.target.classList.contains('w')) hidePop(); });
async function showPop(el, g, book) {
  const surf = el.textContent, w = el.dataset.w;
  pop.innerHTML = '<div class="pw"><b>' + esc(surf) + '</b><button class="spk" aria-label="Listen">🔊</button></div>' +
    '<div class="trl"><span>TR</span><i id="ptr">…</i></div><div class="trl"><span>RU</span><i id="pru">…</i></div><div class="trl"><span>KY</span><i id="pky">…</i></div>' +
    (SRC ? '<div class="psay"><button class="say">🎤 Say it</button><span id="psr"></span></div>' : '') +
    '<div class="pb"><button class="kn">✓ I know it</button><button class="le">+ Learn</button></div>';
  pop.hidden = false;
  const r = el.getBoundingClientRect(), pw = pop.offsetWidth;
  let left = r.left + scrollX + r.width / 2 - pw / 2;
  left = Math.max(8 + scrollX, Math.min(left, scrollX + document.documentElement.clientWidth - pw - 8));
  pop.style.left = left + 'px'; pop.style.top = (r.bottom + scrollY + 8) + 'px';
  pop.querySelector('.spk').onclick = () => { if (!playing) { speechSynthesis.cancel(); say(surf); } };
  if (!playing) say(surf);
  const sb = pop.querySelector('.say');
  if (sb) sb.onclick = () => {
    const out = document.getElementById('psr'); stopRec(); speechSynthesis.cancel();
    sb.textContent = '⏺ Listening…'; sb.classList.add('rec'); out.textContent = '';
    listenOnce(alts => {
      sb.textContent = '🎤 Say it'; sb.classList.remove('rec'); if (pop.hidden) return;
      const want = lemmas(w), ok = alts.some(a => wordsOf(a).some(x => want.includes(x) || lemmas(x).some(y => want.includes(y))));
      out.className = ok ? 'sg' : 'sr'; out.textContent = !alts.length ? 'I heard nothing — try again' : ok ? '✓ Great!' : '✗ I heard “' + alts[0] + '”';
    });
  };
  const res = await lookup(w, g); if (pop.hidden) return;
  const set = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v || '—'; };
  if (res) { set('ptr', res.tr); set('pru', res.ru); set('pky', res.ky); } else set('ptr', 'No internet');
  const key = res && res.key ? res.key : w;
  pop.querySelector('.kn').onclick = () => { const L = learn(); delete L[key]; LS.set('kt_learn', L); const K = known(); if (!K.includes(key)) K.push(key); LS.set('kt_known', K); document.querySelectorAll('.w').forEach(x => { if (lemmas(x.dataset.w).includes(key)) x.classList.remove('lrn'); }); updHead(); hidePop(); };
  pop.querySelector('.le').onclick = () => { const L = learn(); L[key] = { tr: res ? res.tr : '', ru: res ? res.ru : '', ky: res ? res.ky : '', b: book.t }; LS.set('kt_learn', L); document.querySelectorAll('.w').forEach(x => { if (lemmas(x.dataset.w).includes(key)) x.classList.add('lrn'); }); updHead(); hidePop(); };
}
function renderText(b, g) {
  const lrnKeys = Object.keys(learn()); let si = 0;
  return b.x.split(/\n\s*\n/).map(p => {
    const sents = p.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) || [p];
    return '<p>' + sents.map(s => '<span class="s" data-i="' + (si++) + '">' + s.split(/(\s+)/).map(t => {
      if (!t || /^\s+$/.test(t)) return t;
      const m = t.match(/^([^A-Za-z]*)([A-Za-z][A-Za-z'’-]*[A-Za-z]|[A-Za-z])?(.*)$/);
      if (!m || !m[2]) return esc(t);
      const w = norm(m[2]), lm = lemmas(w);
      return esc(m[1]) + '<span class="w' + (g && lm.some(c => g[c]) ? ' k' : '') + (lm.some(c => lrnKeys.includes(c)) ? ' lrn' : '') + '" data-w="' + esc(w) + '">' + esc(m[2]) + '</span>' + esc(m[3]);
    }).join('') + '</span>').join('') + '</p>';
  }).join('');
}

/* ---------- covers ---------- */
function hue(id) { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
function cover(b, big) {
  const h = hue(b.id);
  return '<div class="cov' + (big ? ' big' : '') + '" style="--h:' + h + '"><span class="ce">' + esc(b.e || '📖') + '</span><span class="ct">' + esc(b.t) + '</span></div>';
}
function acts(p) {
  return '<div class="acts"><i class="' + (p && p.l ? 'on' : '') + '">🎧</i><i class="' + (p && p.r ? 'on' : '') + '">📖</i><i class="' + (p && p.q ? 'on' : '') + '">✅' + (p && p.q ? '<sup>' + q10(p) + '</sup>' : '') + '</i>' + (p && (p.s || p.y) ? '<i class="' + (p.s ? 'on' : '') + '">🎤</i><i class="' + (p.y ? 'on' : '') + '">✍️</i>' : '') + '</div>';
}

/* ---------- views ---------- */
function viewLogin() {
  view.innerHTML = '<section class="login"><div class="logo">🚀📚</div><h1>English Library</h1>' +
    '<p class="sub">Listen · Read · Take the quiz · Collect stars!</p>' +
    '<div class="box"><h2>New student</h2><input id="ad" placeholder="Your first and last name" maxlength="60" autocomplete="name">' +
    '<select id="sn" aria-label="Your class"><option value="">Choose your class…</option>' + CLASSES.map(c => '<option>' + c + '</option>').join('') + '<option value="Other">Other</option></select>' +
    '<button id="new" class="btn big">Start 🚀</button><p id="e1" class="err"></p></div>' +
    '<div class="box"><h2>I have a code</h2><input id="kd" placeholder="Your code, e.g. K7P2QX" maxlength="8" autocapitalize="characters" style="text-transform:uppercase">' +
    '<button id="in" class="btn sec big">Log in</button><p id="e2" class="err"></p></div>' +
    '<div class="box"><button id="fg" class="lnk">🆘 I forgot my code</button><div id="fgf" hidden><p class="hint">Write your name and class. Your teacher will get a message and tell you your code.</p>' +
    '<input id="fad" placeholder="Your first and last name" maxlength="60"><select id="fsn" aria-label="Your class"><option value="">Choose your class…</option>' + CLASSES.map(c => '<option>' + c + '</option>').join('') + '<option value="Other">Other</option></select>' +
    '<button id="fgs" class="btn sec">📨 Send to my teacher</button><p id="e3" class="err"></p></div></div>' +
    '<p class="tl"><a href="#teacher">👩‍🏫 For teachers</a></p></section>';
  // accounts used on this phone before: one tap to log in again
  const known = LS.get('kt_known', []);
  if (known.length) {
    view.querySelector('.sub').insertAdjacentHTML('afterend', '<div class="box kn"><h2>👋 Welcome back!</h2><p class="hint">Tap your name to log in on this phone.</p>' +
      known.map(k => '<div class="knr"><button class="btn sec big knb" data-k="' + esc(k.kod) + '"><span>' + esc(k.avatar || '🐣') + '</span> ' + esc(k.ad) + (k.sinif && k.sinif !== 'Other' ? ' · ' + esc(k.sinif) : '') + '</button><button class="ib knx" data-k="' + esc(k.kod) + '" title="Forget on this phone">✕</button></div>').join('') + '</div>');
    view.querySelectorAll('.knb').forEach(b => b.onclick = () => { document.getElementById('kd').value = b.dataset.k; document.getElementById('in').click(); });
    view.querySelectorAll('.knx').forEach(b => b.onclick = () => { if (!confirm('Forget this account on this phone? (Your stars stay safe — you can still log in with your code.)')) return; LS.set('kt_known', LS.get('kt_known', []).filter(k => k.kod !== b.dataset.k)); viewLogin(); });
  }
  document.getElementById('fg').onclick = () => { const f = document.getElementById('fgf'); f.hidden = !f.hidden; };
  document.getElementById('fgs').onclick = async e => {
    const ad = document.getElementById('fad').value.trim(), sn = document.getElementById('fsn').value, er = document.getElementById('e3');
    if (ad.length < 2) { er.textContent = 'Enter your name.'; return; }
    if (!sn) { er.textContent = 'Choose your class.'; return; }
    e.target.disabled = true;
    try { const r = await api('unuttum', { ad, sinif: sn }); if (!r.ok) throw 0; er.className = 'ok'; er.textContent = '✅ Sent! Your teacher will tell you your code.'; }
    catch (x) { er.textContent = 'Could not send. Please ask your teacher.'; e.target.disabled = false; }
  };
  let yeni = false;
  const nb = document.getElementById('new');
  nb.onclick = async () => {
    const ad = document.getElementById('ad').value.trim(), sn = document.getElementById('sn').value.trim();
    const er = document.getElementById('e1');
    if (ad.length < 2) { er.textContent = 'Enter your name.'; return; }
    if (!sn) { er.textContent = 'Choose your class.'; return; }
    nb.disabled = true; nb.textContent = '…';
    try {
      if (API) {
        const r = await api('kayit', { ad, sinif: sn, yeni });
        if (r.err === 'exists') {
          er.innerHTML = 'You are already registered in ' + esc(sn) + '! Log in with your code below — then you keep all your stars and books. Forgot your code? Ask your teacher.<br><button id="dif" class="btn sec sm">I am a different student with the same name</button>';
          document.getElementById('dif').onclick = () => { yeni = true; nb.click(); };
          document.getElementById('kd').focus(); nb.disabled = false; nb.textContent = 'Start 🚀'; return;
        }
        if (!r.ok) throw 0; user = { kod: r.kod, ad: r.ad, sinif: r.sinif, avatar: '🐣', satin: [], harcanan: 0 };
      }
      else user = { kod: 'L-' + Math.random().toString(36).slice(2, 8).toUpperCase(), ad, sinif: sn, avatar: '🐣', satin: [], harcanan: 0 };
      remember(); LS.set('kt_user', user); LS.set('kt_newcode', 1); flush(); location.hash = '#'; route();
    } catch (x) { er.textContent = 'No connection. Please try again.'; nb.disabled = false; nb.textContent = 'Start 🚀'; }
  };
  document.getElementById('in').onclick = async e => {
    const kod = document.getElementById('kd').value.trim().toUpperCase(); const er = document.getElementById('e2');
    if (kod.length < 4) { er.textContent = 'Enter your code.'; return; }
    if (!API) { er.textContent = 'The server is not connected yet.'; return; }
    e.target.disabled = true; e.target.textContent = '…';
    try {
      const r = await api('giris', { kod }); if (!r.ok) { er.textContent = 'This code does not exist.'; e.target.disabled = false; e.target.textContent = 'Log in'; return; }
      user = { kod: r.kod, ad: r.ad, sinif: r.sinif, avatar: r.avatar, satin: r.satin, harcanan: r.harcanan };
      for (const k in r.ilerleme) { const a = prog[k] = prog[k] || {}, b = r.ilerleme[k]; ['l', 'r', 's', 'y'].forEach(t => { if (b[t]) a[t] = 1; }); if (b.q) a.q = Math.max(a.q || 0, b.q); }
      if (r.gunler) LS.set('kt_days', [...new Set(days().concat(r.gunler))]);
      if (r.odevler) LS.set('kt_odev', r.odevler);
      if (r.yeniKod) LS.set('kt_newcode', 2);
      LS.set('kt_prem', r.prem ? Object.assign(r.prem, { at: Date.now() }) : {});
      remember(); LS.set('kt_user', user); LS.set('kt_prog', prog); await checkMedals(true); flush(); location.hash = '#'; route();
    } catch (x) { er.textContent = 'No connection.'; e.target.disabled = false; e.target.textContent = 'Log in'; }
  };
}

function remember() {        // keep up to 6 accounts used on this phone for one-tap login
  if (!user || String(user.kod).startsWith('L-')) return;
  const k = LS.get('kt_known', []).filter(x => x.kod !== user.kod);
  k.unshift({ kod: user.kod, ad: user.ad, sinif: user.sinif, avatar: user.avatar }); LS.set('kt_known', k.slice(0, 6));
}
async function viewHome() {
  const all = {}; for (const l of LEVELS) all[l] = await loadLevel(l);
  const stat = l => { const n = all[l].length, d = all[l].filter(b => isDone(prog[b.id])).length; return { n, d }; };
  let rec = LEVELS.find(l => { const s = stat(l); return s.n && s.d / s.n < 0.7; }) || 'C2';
  const pl = LS.get('kt_place', null); if (pl && LEVELS.indexOf(pl.lv) > LEVELS.indexOf(rec)) rec = pl.lv;
  const lv = LS.get('kt_lv', rec);
  let banner = '';
  const nc = LS.get('kt_newcode', 0);
  if (nc) banner = '<div class="code">' + (nc === 2 ? '🔗 Your teacher joined your two accounts into one. All your stars and books are here.<br>' : '') + '🔑 Your code' + (nc === 2 ? ' is now' : '') + ': <b>' + esc(user.kod) + '</b><br><small>Write it down! Use this code to log in on another phone.</small><button id="okc" class="btn sm">Done ✓</button></div>';
  const sk = streakInfo();
  view.innerHTML = banner +
    '<section class="hello"><div class="bigav">' + esc(user.avatar) + '</div><div><h1>Hi, ' + esc(user.ad.split(' ')[0]) + '!</h1>' +
    '<p>⭐ ' + totalStars() + ' stars · ✅ ' + Object.values(prog).filter(isDone).length + ' books finished</p>' +
    '<p class="streak">' + (sk.cur ? '🔥 <b>' + sk.cur + '</b> day' + (sk.cur > 1 ? 's' : '') + ' in a row' + (sk.today ? ' · done for today ✓' : ' · read today to keep it!') : '🔥 Read today to start a streak!') + ' <a href="#medals">🏅 My medals</a> <a href="#mybooks">📚 My books</a></p></div></section>' +
    (LS.get('kt_place', null) || Object.keys(prog).length ? '' : '<a class="card place" href="#place"><span class="pe">🎯</span><span><b>Find your level</b><small>A 3-minute test tells you where to start (A1 … C2)</small></span><span class="sc">›</span></a>') +
    marathonBanner() + premCard() + goalCard() + '<div id="hw"></div><div id="race"></div>' +
    '<div class="lvmap">' + LEVELS.map(l => { const s = stat(l); const pc = s.n ? Math.round(s.d / s.n * 100) : 0;
      return '<button class="lvb' + (l === lv ? ' on' : '') + (l === rec ? ' rec' : '') + '" data-l="' + l + '"><b>' + l + '</b><small>' + LV_NAME[l] + '</small><span class="bar"><span style="width:' + pc + '%"></span></span><small>' + s.d + '/' + s.n + (l === rec ? ' · 🚀' : '') + '</small></button>';
    }).join('') + '</div>' +
    '<p class="hint">🚀 — your recommended level. Every book: <b>🎧 Listen → 📖 Read → ✅ Quiz</b>. <a href="#place">🎯 Level test</a></p>' +
    '<div class="list">' + all[lv].map(b => '<a class="card2' + (isDone(prog[b.id]) ? ' done' : '') + '" href="#book/' + b.id + '">' + cover(b) + '<div class="cb"><span class="lvl ' + b.l + '">' + b.l + '</span>' + acts(prog[b.id]) + '<small>⭐ ' + bookStars(prog[b.id]) + '/' + MAXB + '</small></div></a>').join('') + '</div>';
  const okc = document.getElementById('okc'); if (okc) okc.onclick = () => { LS.set('kt_newcode', 0); viewHome(); };
  view.querySelectorAll('.lvb').forEach(b => b.onclick = () => { LS.set('kt_lv', b.dataset.l); viewHome(); });
  goalWire(); drawHomework(); drawRace();
}

/* ---------- homework from the teacher ---------- */
let hwAt = 0;
async function drawHomework() {
  const box = () => document.getElementById('hw');
  const render = async () => {
    const el = box(); if (!el) return;
    const list = LS.get('kt_odev', []).filter(o => o.sinif === user.sinif).sort((a, b) => String(a.son).localeCompare(String(b.son)));
    if (!list.length) { el.innerHTML = ''; return; }
    const t = today(), items = [];
    for (const o of list) {
      const b = await findBook(o.kitap); if (!b) continue;
      const p = prog[b.id], d = isDone(p), late = !d && o.son && o.son < t;
      items.push('<a class="hwi' + (d ? ' ok' : late ? ' late' : '') + '" href="#book/' + b.id + '">' + cover(b) + '<span class="hwt"><b>' + esc(b.t) + '</b><small>' + b.l + (o.son ? ' · until ' + esc(fmtDay(o.son)) : '') + (o.not ? ' · ' + esc(o.not) : '') + '</small>' + acts(p) + '</span><span class="hws">' + (d ? '✅' : late ? '⏰ Late' : '📌') + '</span></a>');
    }
    if (box()) box().innerHTML = '<section class="card hwbox"><h2>📌 Homework from your teacher</h2>' + items.join('') + '</section>';
  };
  await render();
  if (online() && Date.now() - hwAt > 120000) {
    try { const r = await api('odevlerim', { sinif: user.sinif }); if (r.ok) { hwAt = Date.now(); LS.set('kt_odev', r.odevler || []); await render(); } } catch (e) {}
  }
}
const fmtDay = s => { const [y, m, d] = String(s).split('-'); return d && m ? d + '.' + m : s; };

/* ---------- placement test: 4 questions per level, stop at the first level the student cannot pass ---------- */
async function viewPlace() {
  view.innerHTML = '<p class="hint">Loading…</p>';
  let P; try { P = await (await fetch('placement.json?v=1')).json(); } catch (e) { view.innerHTML = '<p>No internet.</p>'; return; }
  const back = '<a class="back" href="#">← Books</a>';
  const start = () => {
    view.innerHTML = back + '<div class="qend"><div class="big">🎯 Find your level</div><p class="hint">Up to 24 short questions, from easy (A1) to very hard (C2). The test stops when the questions get too difficult. Don\'t guess — if you don\'t know, choose “I don\'t know”.</p><p><button id="go" class="btn big">Start the test →</button></p></div>';
    document.getElementById('go').onclick = () => run(0, 0, 0);
  };
  const finish = li => {
    const lv = LEVELS[Math.min(li, LEVELS.length - 1)];
    LS.set('kt_place', { lv, d: today() }); LS.set('kt_lv', lv);
    view.innerHTML = back + '<div class="qend"><div class="big">🎉 Your level:</div><p class="score">' + lv + '</p><p class="hint">' + LV_NAME[lv] + ' — start with the ' + lv + ' books. When they feel easy, move up!</p><p><a class="btn big" href="#">📚 Show me ' + lv + ' books →</a></p><p><button id="again" class="btn sec">↻ Take the test again</button></p></div>';
    document.getElementById('again').onclick = start;
  };
  const run = (li, qi, ok) => {
    const L = LEVELS[li], Q = P[L]; if (!Q) { finish(LEVELS.length - 1); return; }
    if (qi >= Q.length) { if (ok >= 3) { if (li + 1 >= LEVELS.length) finish(li); else run(li + 1, 0, 0); } else finish(li); return; }
    if (qi - ok >= 2) { finish(li); return; }    // 2 mistakes at this level → this is the level to start from
    const [q, opts] = Q[qi], sh = shuffle(opts.map((t, k) => ({ t, ok: k === 0 }))).concat([{ t: 'I don\'t know', ok: false, idk: true }]);
    const n = LEVELS.slice(0, li).reduce((a, l) => a + P[l].length, 0) + qi + 1;
    view.innerHTML = back + '<div class="quiz"><div class="plang"><span class="qtag">🎯 Level test · ' + L + ' · question ' + n + '</span></div><div class="qn">' + LEVELS.map((l, k) => '<i class="' + (k < li ? 'd' : k === li ? 'c' : '') + '"></i>').join('') + '</div><h2>' + esc(q) + '</h2><div class="opts">' + sh.map((o, k) => '<button class="opt' + (o.idk ? ' idk' : '') + '" data-k="' + k + '">' + esc(o.t) + '</button>').join('') + '</div></div>';
    view.querySelectorAll('.opt').forEach(b => b.onclick = () => run(li, qi + 1, ok + (sh[+b.dataset.k].ok ? 1 : 0)));
  };
  start();
}

/* ---------- English Week reading marathon ---------- */
function mPhase() {   // 'pre' (2 weeks before), 'on', 'post' (2 weeks after) or ''
  const t = today(), d0 = Date.parse(MARATHON.start), d1 = Date.parse(MARATHON.end), dt = Date.parse(t);
  if (t >= MARATHON.start && t <= MARATHON.end) return 'on';
  if (dt < d0 && d0 - dt <= 14 * 864e5) return 'pre';
  if (dt > d1 && dt - d1 <= 14 * 864e5) return 'post';
  return '';
}
const mDayNo = () => Math.round((Date.parse(today()) - Date.parse(MARATHON.start)) / 864e5) + 1;
const mLeft = () => Math.round((Date.parse(MARATHON.start) - Date.parse(today())) / 864e5);
function marathonBanner() {
  const ph = mPhase(); if (!ph) return '';
  const txt = ph === 'pre' ? '<b>🏃 ' + MARATHON.name + '</b><small>Starts on <b>' + fmtDay(MARATHON.start) + '</b> — ' + mLeft() + ' day' + (mLeft() > 1 ? 's' : '') + ' left! Every star you earn that week counts for your class.</small>'
    : ph === 'on' ? '<b>🏃 Reading Marathon · day ' + mDayNo() + ' of 7</b><small>Every star you earn now counts for <b>' + esc(user && user.sinif || 'your class') + '</b>. Read, listen, take quizzes!</small>'
    : '<b>🏁 The Reading Marathon is over!</b><small>See the results and the winners.</small>';
  return '<a class="card mbanner ' + ph + '" href="#marathon"><span class="mb-t">' + txt + '</span><span class="sc">›</span></a>';
}
async function viewMarathon(screen) {
  const ph = mPhase() || (today() < MARATHON.start ? 'pre' : 'post'), medal = i => ['🥇', '🥈', '🥉'][i] || (i + 1) + '.';
  document.body.classList.toggle('tvmode', !!screen);
  const head = '<div class="mhead"><div class="mlogo">🏃</div><div><h1>' + MARATHON.name + '</h1><p>' + fmtDate(MARATHON.start) + ' – ' + fmtDate(MARATHON.end) + ' · Indigo Prime Academy</p></div></div>';
  const rules = '<section class="card"><h2>📜 How it works</h2><ul class="mrules"><li>🎧 Listen, 📖 read (🎤 aloud = more stars), ✅ take quizzes — every ⭐ you earn from ' + fmtDay(MARATHON.start) + ' to ' + fmtDay(MARATHON.end) + ' counts.</li><li>🏫 Your stars go to your class. The class with the most stars wins the Marathon Cup 🏆.</li><li>🌟 The top 10 readers of the school get a certificate.</li><li>📚 Finished books count too — read many books, not only one!</li></ul></section>';
  const back = screen ? '' : '<a class="back noprint" href="#">← Books</a>';
  if (ph === 'pre') { view.innerHTML = back + head + '<section class="card mcount"><div class="mbig">' + mLeft() + '</div><p>day' + (mLeft() > 1 ? 's' : '') + ' until the start</p></section>' + rules; return; }
  if (ph === 'post') {
    const res = LS.get('kt_mres', null);
    view.innerHTML = back + head + (res ? '<section class="card"><h2>🏆 Final results</h2>' + res + '</section>' : '<section class="card"><h2>🏁 The Marathon is over!</h2><p>Your teacher will announce the winners and give the certificates. Thank you for reading! 📚</p></section>') + rules;
    return;
  }
  view.innerHTML = back + head + '<p class="hint">Loading…</p>';
  let r; try { r = await api('tablo', user && online() ? { kod: user.kod } : {}); } catch (e) { r = null; }
  if (!r || !r.ok) { view.innerHTML = back + head + '<p>The live results need the internet.</p>' + rules; if (screen) setTimeout(() => { if (location.hash === '#marathon/screen') viewMarathon(true); }, 60000); return; }
  const cl = (r.siniflar || []).filter(c => c.ogrenci > 0), max = Math.max(1, ...cl.map(c => c.yildiz));
  const tot = cl.reduce((a, c) => ({ y: a.y + c.yildiz, k: a.k + c.kitap, p: a.p + c.aktif }), { y: 0, k: 0, p: 0 });
  const html = '<div class="mstats"><div><b>⭐ ' + tot.y + '</b><small>stars</small></div><div><b>📚 ' + tot.k + '</b><small>books finished</small></div><div><b>👤 ' + tot.p + '</b><small>readers</small></div><div><b>📅 ' + mDayNo() + '/7</b><small>day</small></div></div>' +
    '<section class="card"><h2>🏫 Class standings</h2>' + cl.map((c, i) => '<div class="rr' + (user && c.sinif === user.sinif ? ' me' : '') + '"><span class="rn">' + medal(i) + ' ' + esc(c.sinif) + '</span><span class="rb"><span style="width:' + Math.round(c.yildiz / max * 100) + '%"></span></span><span class="rv">⭐ ' + c.yildiz + '<small>' + c.kitap + ' 📚 · ' + c.aktif + '/' + c.ogrenci + ' 👤</small></span></div>').join('') + '</section>' +
    ((r.enIyi || []).length ? '<section class="card"><h2>🌟 Top readers</h2><div class="top5">' + r.enIyi.slice(0, 10).map((x, i) => '<div class="tr5"><span>' + medal(i) + '</span><span class="ta">' + esc(x.avatar || '🐣') + '</span><b>' + esc(x.ad) + '</b><small>' + esc(x.sinif) + '</small><span class="tv">⭐ ' + x.yildiz + '</span></div>').join('') + '</div></section>' : '');
  LS.set('kt_mres', html.replace(/<div class="mstats">[\s\S]*?<\/div><\/div>/, ''));   // keep the last standings to show after the marathon
  view.innerHTML = back + head + html + (screen ? '<p class="hint mtv">🔄 Updates every minute · arzykulkg.github.io/book</p>' : '<p class="spk-b noprint"><a class="btn sec" href="#marathon/screen">📺 Big screen mode</a></p>' + rules);
  if (screen) setTimeout(() => { if (location.hash === '#marathon/screen') viewMarathon(true); }, 60000);
}

/* ---------- class race (this week) ---------- */
let raceCache = null;
async function getTablo() {
  if (raceCache && raceCache.kod === user.kod && Date.now() - raceCache.t < 120000) return raceCache.r;
  const r = await api('tablo', { kod: user.kod }); if (!r.ok) return null;
  raceCache = { t: Date.now(), r, kod: user.kod }; return r;
}
async function drawRace() {
  if (!online()) return;
  let r; try { r = await getTablo(); } catch (e) { return; } if (!r) return;
  const el = document.getElementById('race'); if (!el) return;
  const cl = (r.siniflar || []).filter(c => c.ogrenci > 0), max = Math.max(1, ...cl.map(c => c.yildiz));
  if (!cl.length) return;
  const medal = i => ['🥇', '🥈', '🥉'][i] || (i + 1) + '.';
  el.innerHTML = '<section class="card race"><h2>🏁 Class race · this week</h2><p class="hint">Every star you earn this week helps your class. The race starts again every Monday.</p>' +
    cl.map((c, i) => '<div class="rr' + (c.sinif === user.sinif ? ' me' : '') + '"><span class="rn">' + medal(i) + ' ' + esc(c.sinif) + '</span><span class="rb"><span style="width:' + Math.round(c.yildiz / max * 100) + '%"></span></span><span class="rv">⭐ ' + c.yildiz + '<small>' + c.kitap + ' 📚 · ' + c.aktif + '/' + c.ogrenci + ' 👤</small></span></div>').join('') +
    ((r.enIyi || []).length ? '<h3>🌟 Top readers this week</h3><div class="top5">' + r.enIyi.slice(0, 5).map((s, i) => '<div class="tr5"><span>' + medal(i) + '</span><span class="ta">' + esc(s.avatar || '🐣') + '</span><b>' + esc(s.ad) + '</b><small>' + esc(s.sinif) + '</small><span class="tv">⭐ ' + s.yildiz + '</span></div>').join('') + '</div>' : '') +
    (r.herkes ? '<p class="endbtn"><a class="btn sec big" href="#top">🏆 See everyone — who is ahead of you?</a></p>' : '') + '</section>';
}

/* ---------- leaderboard for students ---------- */
async function viewTop() {
  view.innerHTML = '<a class="back" href="#">← Books</a><div class="hero"><h1>🏆 Leaderboard</h1></div><p class="hint">Loading…</p>';
  let r = null; if (online()) { try { r = await getTablo(); } catch (e) {} }
  if (!r || !r.herkes) { view.querySelector('.hint').textContent = 'The leaderboard needs the internet.'; return; }
  let per = LS.get('kt_tper', 'week'), who = LS.get('kt_twho', 'class');
  const draw = () => {
    const key = per === 'week' ? 'h' : 't', bk = per === 'week' ? 'hk' : 'tk';
    const list = r.herkes.filter(s => who === 'all' || s.sinif === user.sinif || s.ben).sort((a, b) => b[key] - a[key] || b[bk] - a[bk]);
    const mi = list.findIndex(s => s.ben), me = list[mi];
    let msg = '';
    if (me) {
      const where = who === 'all' ? 'in the school' : 'in ' + esc(user.sinif);
      if (mi === 0 && me[key] > 0) msg = '👑 You are <b>#1</b> ' + where + '! Keep reading to stay on top.';
      else if (mi > 0) { const up = list[mi - 1], need = up[key] - me[key] + 1; msg = 'You are <b>#' + (mi + 1) + '</b> ' + where + '. Only <b>' + need + ' ⭐</b> more to pass <b>' + esc(up.ad) + '</b>! 🚀'; }
      else msg = 'Read a book to get on the board! 🚀';
    }
    const medal = i => ['🥇', '🥈', '🥉'][i] || (i + 1);
    view.innerHTML = '<a class="back" href="#">← Books</a><div class="hero"><h1>🏆 Leaderboard</h1><p>' + (per === 'week' ? 'This week · starts again every Monday' : 'All time') + '</p></div>' +
      '<div class="tabs">' + [['week', 'This week'], ['all', 'All time']].map(([k, t]) => '<button data-p="' + k + '" class="' + (per === k ? 'on' : '') + '">' + t + '</button>').join('') + '</div><div class="tabs">' +
      [['class', (user.sinif && user.sinif !== 'Other' ? user.sinif : 'My class')], ['all', 'All classes']].map(([k, t]) => '<button data-w="' + k + '" class="' + (who === k ? 'on' : '') + '">' + esc(t) + '</button>').join('') + '</div>' +
      (msg ? '<div class="card mymsg">' + msg + '</div>' : '') +
      '<div class="lb">' + list.map((s, i) => '<div class="lbr' + (s.ben ? ' me' : '') + (s[key] ? '' : ' zero') + '"><span class="lbn">' + medal(i) + '</span><span class="ta">' + esc(s.avatar || '🐣') + '</span><span class="lbw"><b>' + esc(s.ad) + (s.ben ? ' (you)' : '') + '</b><small>' + esc(s.sinif) + (s.seri ? ' · 🔥 ' + s.seri : '') + '</small></span><span class="lbv">⭐ ' + s[key] + '<small>📚 ' + s[bk] + '</small></span></div>').join('') + '</div>';
    view.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { per = b.dataset.p; LS.set('kt_tper', per); draw(); });
    view.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { who = b.dataset.w; LS.set('kt_twho', who); draw(); });
  };
  draw();
}

/* ---------- medals & certificates ---------- */
async function viewMedals() {
  const ms = await checkMedals(), seen = LS.get('kt_medals', {}), got = ms.filter(m => m.got).length, sk = streakInfo();
  view.innerHTML = '<a class="back" href="#">← Books</a><div class="hero"><h1>🏅 My medals</h1><p>' + got + ' of ' + ms.length + ' medals · 🔥 ' + sk.cur + ' days in a row now · best: ' + sk.best + '</p></div>' +
    '<div class="medals">' + ms.map(m => '<div class="md' + (m.got ? ' got' : '') + '"><span class="mi">' + m.ico + '</span><b>' + esc(m.t) + '</b><small>' + esc(m.d) + '</small>' +
      (m.got ? '<small class="mdd">✓ ' + esc(seen[m.id] ? fmtDate(seen[m.id]) : '') + '</small><a class="btn sm" href="#cert/' + m.id + '">🖨 Certificate</a>' : '<span class="bar"><span style="width:' + Math.round(m.v / m.n * 100) + '%"></span></span><small>' + m.v + ' / ' + m.n + '</small>') + '</div>').join('') + '</div>';
}
const fmtDate = s => { const [y, m, d] = String(s).split('-'); return d ? d + '.' + m + '.' + y : s; };
async function viewCert(id) {
  const ms = await checkMedals(true), m = ms.find(x => x.id === id);
  if (!m || !m.got) { view.innerHTML = '<a class="back" href="#medals">← Medals</a><p>This medal is not earned yet.</p>'; return; }
  const seen = LS.get('kt_medals', {});
  view.innerHTML = '<p class="noprint"><a class="back" href="#medals">← Medals</a> <button id="pr" class="btn">🖨 Print / Save as PDF</button></p>' +
    '<div class="cert"><div class="cin"><img class="clogo" src="logo.png" alt="Indigo Prime Academy"><div class="cs">English Library · Indigo Prime Academy</div><h1>Certificate of Achievement</h1><p class="cp">This certificate is proudly presented to</p>' +
    '<div class="cn">' + esc(user.ad) + '</div><p class="cp">' + (user.sinif && user.sinif !== 'Other' ? 'Class ' + esc(user.sinif) + ' · ' : '') + 'for earning the medal</p>' +
    '<div class="cm"><span>' + m.ico + '</span>' + esc(m.t) + '</div><p class="cp">' + esc(m.d) + '</p>' +
    '<div class="cf"><div><b>' + esc(fmtDate(seen[id] || today())) + '</b><small>Date</small></div><div class="sig"><b>Kamalidin Hodjaev</b><small>English teacher</small></div></div></div></div>';
  document.getElementById('pr').onclick = () => print();
}

function keyWords(b, n) {   // the book's own glossary words that really appear in the text, most frequent first
  const g = b.g || {}, cnt = {};
  (b.x.toLowerCase().match(/[a-z'’-]+/g) || []).forEach(t => { const w = norm(t); for (const c of lemmas(w)) if (g[c]) { cnt[c] = (cnt[c] || 0) + 1; break; } });
  return Object.keys(cnt).filter(k => !k.includes(' ')).sort((a, c) => cnt[c] - cnt[a] || c.length - a.length).slice(0, n);
}
function preWords(b) {
  const ks = keyWords(b, 5); if (!ks.length) return '';
  const lang = LS.get('kt_wlang', 'ky'), ix = { tr: 0, ru: 1, ky: 2 }[lang] ?? 2, K = known();
  return '<section class="card prew"><h3>🔑 Words to know <small>— learn them before you read</small></h3><div class="pwl">' +
    ks.map(k => { const m = String(b.g[k]).split('|'); return '<button class="pwc' + (K.includes(k) ? ' kn' : '') + '" data-w="' + esc(k) + '"><b>' + esc(k) + '</b><span class="pwm">' + (PBOOKS[b.id] ? [['🇰🇬', m[2]], ['🇷🇺', m[1]], ['🇹🇷', m[0]]].filter(x => x[1]).map(x => x[0] + ' ' + esc(x[1])).join('<br>') : esc(m[ix] || m[2] || '')) + '</span></button>'; }).join('') +
    '</div><p class="hint">Tap a card to hear the word and see its meaning in ' + ['🇹🇷', '🇷🇺', '🇰🇬'][ix] + '.</p></section>';
}
async function viewBook(id) {
  const b = await findBook(id); if (!b) { view.innerHTML = '<p>Book not found.</p>'; return; }
  const p = prog[id] || {};
  const step = (k, ico, ttl, sub, href) => '<a class="step' + (p[k] ? ' ok' : '') + '" href="' + href + '"><span class="si">' + ico + '</span><span><b>' + ttl + '</b><small>' + sub + '</small></span><span class="sc">' + (p[k] ? '✓' : '›') + '</span></a>';
  view.innerHTML = '<a class="back" href="' + (id[0] === 'p' ? '#pbooks' : '#') + '">← ' + (id[0] === 'p' ? '👑 Premium books' : 'Books') + '</a><div class="bookhead">' + cover(b, true) + '<div><span class="lvl ' + b.l + '">' + b.l + '</span><h1>' + esc(b.t) + '</h1><p class="meta">' + esc(b.a) + ' · ' + words(b.x) + ' words</p><p class="meta">⭐ ' + bookStars(p) + ' / ' + MAXB + '</p></div></div>' +
    preWords(b) +
    '<div class="steps">' + step('l', '🎧', '1. Listen', 'Listen to the whole book · +5 ⭐', '#listen/' + id) +
    step('r', '📖', '2. Read', 'Read the book by yourself · +5 ⭐', '#read/' + id) +
    '<a class="step' + (p.q ? ' ok' : '') + '" href="#quiz/' + id + '"><span class="si">✅</span><span><b>3. Quiz</b><small>10 questions: 5 about the story + 5 new words · +1 ⭐ for each correct answer' + (p.q ? ' · best: ' + q10(p) : '') + '</small></span><span class="sc">' + (p.q ? q10(p) : '›') + '</span></a>' +
    '<p class="hint bonus">⭐ Bonus steps</p>' +
    step('s', '🎤', '4. Speak', 'Read sentences aloud into the microphone · +5 ⭐', '#speak/' + id) +
    step('y', '✍️', '5. Write', 'What is this book about? Write 2–3 sentences · +5 ⭐', '#write/' + id) + '</div>';
  view.querySelectorAll('.pwc').forEach(c => c.onclick = () => { if (c.classList.contains('open')) c.classList.remove('open'); else { c.classList.add('open'); speechSynthesis.cancel(); say(c.dataset.w); } });
}

/* ---------- speak: read sentences aloud, speech recognition checks them ---------- */
const wordsOf = t => (String(t).toLowerCase().replace(/[’']/g, "'").match(/[a-z0-9']+/g) || []);
const SRC = window.SpeechRecognition || window.webkitSpeechRecognition;
let curRec = null;
function stopRec() { if (curRec) { const r = curRec; curRec = null; try { r.onend = null; r.abort(); } catch (e) {} } }
function micError(ev) { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') toast('<b>🎤</b><span>Please allow the microphone</span>'); }
// one short utterance → list of alternative transcripts
function listenOnce(done) {
  if (!SRC) { done([]); return; }
  const r = new SRC(); curRec = r; r.lang = 'en-US'; r.interimResults = false; r.maxAlternatives = 4;
  let alts = [];
  r.onresult = ev => { alts = [...ev.results[0]].map(a => a.transcript); };
  r.onerror = micError;
  r.onend = () => { if (curRec === r) curRec = null; done(alts); };
  try { r.start(); } catch (e) { done([]); }
}
async function viewSpeak(id) {
  const b = await findBook(id); if (!b) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const back = '<a class="back" href="#book/' + id + '">← ' + esc(b.t) + '</a>';
  if (!SR) { view.innerHTML = back + '<div class="card"><h2>🎤 Speak</h2><p>This browser cannot listen to your voice. Please open the library in <b>Chrome</b> (Android) or <b>Safari</b> (iPhone) and allow the microphone.</p></div>'; return; }
  const all = (b.x.replace(/\n+/g, ' ').match(/[^.!?]+[.!?]+/g) || []).map(x => x.trim()).filter(x => { const n = wordsOf(x).length; return n >= 4 && n <= 14 && !/["“”]/.test(x); });
  const pick = all.length <= 5 ? all : [0, 1, 2, 3, 4].map(k => all[Math.floor((k + 0.5) * all.length / 5)]);
  if (!pick.length) { view.innerHTML = back + '<p>No sentences to practise in this book.</p>'; return; }
  let i = 0, passed = 0, rec = null;
  const draw = res => {
    if (i >= pick.length) {
      const ok = passed >= Math.min(3, pick.length); if (ok) award(id, 's');
      view.innerHTML = back + '<div class="qend"><div class="big">' + (ok ? '🎉 Great speaking!' : '💪 Keep practising!') + '</div><p class="score">' + passed + ' / ' + pick.length + '</p><p class="hint">' + (ok ? 'You read the sentences clearly.' : 'Read at least 3 sentences clearly to get the bonus. Listen first, then speak slowly.') + '</p><p><button id="again" class="btn sec">↻ Try again</button> <a class="btn" href="#book/' + id + '">Done →</a></p></div>';
      document.getElementById('again').onclick = () => viewSpeak(id); return;
    }
    const target = pick[i], tw = wordsOf(target);
    let marks = esc(target), pc = 0;
    if (res) {      // colour each word: green if the app heard it, red if not
      const pool = wordsOf(res); let hit = 0;
      marks = target.split(/(\s+)/).map(t => { const w = wordsOf(t)[0]; if (!w) return esc(t); const j = pool.indexOf(w); if (j >= 0) { pool.splice(j, 1); hit++; return '<span class="sg">' + esc(t) + '</span>'; } return '<span class="sr">' + esc(t) + '</span>'; }).join('');
      pc = Math.round(hit / tw.length * 100);
    }
    view.innerHTML = back + '<div class="quiz"><div class="plang"><span class="qtag">🎤 Read aloud · sentence ' + (i + 1) + ' of ' + pick.length + '</span></div>' +
      '<div class="qn">' + pick.map((_, k) => '<i class="' + (k < i ? 'd' : k === i ? 'c' : '') + '"></i>').join('') + '</div>' +
      '<p class="spk-t">' + marks + '</p>' +
      (res ? '<p class="fbm ' + (pc >= 70 ? 'g' : 'r') + '">' + (pc >= 70 ? '✓ ' + pc + '% — well done!' : '✗ ' + pc + '% — try again') + '</p><p class="hint">The app heard: “' + esc(res) + '”</p>' : '<p class="hint">Press 🔊 to listen, then press 🎤 and read the sentence aloud.</p>') +
      '<div class="spk-b"><button id="ls" class="btn sec">🔊 Listen</button><button id="mic" class="btn">🎤 Speak</button>' + (res ? '<button id="nx" class="btn ' + (pc >= 70 ? 'ok' : 'sec') + '">' + (pc >= 70 ? 'Next →' : 'Skip →') + '</button>' : '') + '</div></div>';
    document.getElementById('ls').onclick = () => { speechSynthesis.cancel(); say(target); };
    document.getElementById('mic').onclick = e => {
      if (rec) { rec.stop(); return; }
      speechSynthesis.cancel(); rec = new SR(); rec.lang = 'en-US'; rec.interimResults = false; rec.maxAlternatives = 3;
      e.target.textContent = '⏺ Listening… tap to stop'; e.target.classList.add('rec');
      const fit = t => { const h = wordsOf(t); return tw.filter(w => h.includes(w)).length; };
      let got = '';
      rec.onresult = ev => { got = [...ev.results[0]].map(a => a.transcript).sort((a, c) => fit(c) - fit(a))[0] || ''; };
      rec.onerror = ev => { if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') toast('<b>🎤</b><span>Please allow the microphone</span>'); };
      rec.onend = () => { rec = null; draw(got || res); };
      rec.start();
    };
    const nx = document.getElementById('nx'); if (nx) nx.onclick = () => { if (pc >= 70) passed++; i++; draw(); };
  };
  draw();
}

/* ---------- write: 2–3 sentences about the book, the teacher reads them ---------- */
async function viewWrite(id) {
  const b = await findBook(id); if (!b) return;
  const old = LS.get('kt_yaz', {})[id];
  view.innerHTML = '<a class="back" href="#book/' + id + '">← ' + esc(b.t) + '</a><div class="card"><h2>✍️ What is this book about?</h2>' +
    '<p class="hint">Write 2–3 sentences in English with your own words: what happens, who is in the story, what you liked. Your teacher will read it.</p>' +
    (old && (old.not || old.yorum) ? '<div class="fbk">👩‍🏫 Teacher: ' + (old.not ? '⭐'.repeat(old.not) : '') + (old.yorum ? ' “' + esc(old.yorum) + '”' : '') + '</div>' : '') +
    '<textarea id="wt" rows="6" maxlength="2000" placeholder="This book is about…">' + esc(old ? old.metin : '') + '</textarea>' +
    '<p class="hint" id="wc2"></p><button id="ws" class="btn big">✍️ Send to my teacher</button><p id="we" class="err"></p></div>';
  const ta = document.getElementById('wt'), wc = document.getElementById('wc2');
  const cnt = () => { const n = wordsOf(ta.value).length; wc.textContent = n + ' words' + (n < 12 ? ' · write at least 12' : ' ✓'); };
  ta.oninput = cnt; cnt();
  document.getElementById('ws').onclick = async e => {
    const t = ta.value.trim(), er = document.getElementById('we'), w = wordsOf(t);
    if (w.length < 12) { er.textContent = 'Please write at least 12 words.'; return; }
    const bw = wordsOf(b.x), grams = new Set(); for (let k = 0; k + 5 <= bw.length; k++) grams.add(bw.slice(k, k + 5).join(' '));
    let copied = 0, total = 0; for (let k = 0; k + 5 <= w.length; k++) { total++; if (grams.has(w.slice(k, k + 5).join(' '))) copied++; }
    if (total && copied / total > 0.5) { er.textContent = 'This looks copied from the book. Please write with your own words.'; return; }
    if (!online()) { er.textContent = 'You need the internet to send your writing.'; return; }
    e.target.disabled = true; e.target.textContent = '…';
    try {
      const r = await api('yaz', { kod: user.kod, kitap: id, metin: t }); if (!r.ok) throw 0;
      const M = LS.get('kt_yaz', {}); M[id] = { metin: t, not: old ? old.not : 0, yorum: old ? old.yorum : '' }; LS.set('kt_yaz', M);
      award(id, 'y'); toast('<b>✍️</b><span>Sent to your teacher!</span>'); location.hash = '#book/' + id;
    } catch (x) { er.textContent = 'Could not send. Check the internet and try again.'; e.target.disabled = false; e.target.textContent = '✍️ Send to my teacher'; }
  };
}
async function loadMyWritings() {
  if (!online()) return;
  try { const r = await api('yazilarim', { kod: user.kod }); if (r.ok) { const M = {}; (r.yazilar || []).forEach(x => M[x.kitap] = x); LS.set('kt_yaz', M); } } catch (e) {}
}

/* ---------- weekly report for parents ---------- */
function weekStats(ev, titleOf) {
  const kit = {}, daysSet = new Set(); let y = 0;
  ev.forEach(o => { const b = kit[o.k] = kit[o.k] || {}; if (o.t === 'q') b.q = Math.max(b.q || 0, o.p); else if (o.t) b[o.t] = 1; y += o.y || 0; daysSet.add(ymd(new Date(o.z))); });
  const books = Object.keys(kit).filter(k => titleOf(k));
  const qs = books.filter(k => kit[k].q), avg = qs.length ? Math.round(qs.reduce((a, k) => a + kit[k].q, 0) / qs.length * 20) : null;
  return { kit, books, y, days: daysSet.size, avg };
}
function reportHtml(name, sinif, from, st, titleOf, fullKit) {
  const f = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), d0 = new Date(from), d1 = new Date(d0.getTime() + 6 * 864e5);
  const done = st.books.filter(k => isDone(fullKit[k]) && (st.kit[k].l || st.kit[k].r || st.kit[k].q));   // finished = completed with this week's work
  return '<div class="rep"><div class="rh"><img src="logo.png" alt=""><div><b>English Library · Weekly report</b><small>' + f(d0) + ' – ' + f(d1) + '</small></div></div>' +
    '<h2>' + esc(name) + (sinif && sinif !== 'Other' ? ' · ' + esc(sinif) : '') + '</h2>' +
    '<div class="stats"><div><b>' + st.days + '/7</b>days reading</div><div><b>' + done.length + '</b>books finished</div><div><b>' + st.y + '</b>stars earned</div><div><b>' + (st.avg == null ? '—' : st.avg + '%') + '</b>quiz average</div></div>' +
    (st.books.length ? '<table class="rt"><tr><th>Book</th><th>Level</th><th>🎧</th><th>📖</th><th>Quiz</th><th>🎤</th><th>✍️</th></tr>' + st.books.map(k => { const b = titleOf(k), p = st.kit[k]; return '<tr><td>' + esc(b.t) + '</td><td>' + b.l + '</td><td>' + (p.l ? '✓' : '') + '</td><td>' + (p.r ? '✓' : '') + '</td><td>' + (p.q ? q10(p) : '') + '</td><td>' + (p.s ? '✓' : '') + '</td><td>' + (p.y ? '✓' : '') + '</td></tr>'; }).join('') + '</table>'
      : '<p class="empty">No reading this week.</p>') +
    '<p class="rf">' + (st.days >= 5 ? '🌟 Excellent — reading almost every day!' : st.days >= 3 ? '👍 Good work. A little more every day!' : '📚 Let’s read more next week — 15 minutes a day is enough.') + '</p></div>';
}
/* a parent's page: the child's weekly report, opened from the teacher's WhatsApp link (no login) */
async function viewParent(kod) {
  view.innerHTML = '<div class="hero"><h1>🔔 Weekly report</h1></div><p class="hint">Loading…</p>';
  const title = {}; for (const l of LEVELS) (await loadLevel(l)).forEach(b => title[b.id] = b);
  let last = false;
  const draw = async () => {
    let r; try { r = await api('rapor', { kod, gecen: last }); } catch (e) { r = null; }
    if (!r || !r.ok) { view.innerHTML = '<div class="hero"><h1>🔔 Weekly report</h1></div><p>' + (online() ? 'This report link is not valid. Please ask the teacher for a new one.' : 'The report needs the internet.') + '</p>'; return; }
    const st = weekStats(r.olaylar, k => title[k]);
    view.innerHTML = '<div class="tabs noprint"><button data-w="0" class="' + (!last ? 'on' : '') + '">This week</button><button data-w="1" class="' + (last ? 'on' : '') + '">Last week</button></div>' +
      reportHtml(r.ad, r.sinif, r.hafta, st, k => title[k], st.kit) +
      '<p class="hint noprint">English Library · arzykulkg.github.io/book — your child earns ⭐ for listening, reading, quizzes, speaking and writing. Reading a little every day is the best habit!</p>' +
      '<p class="noprint spk-b"><button id="pr" class="btn sec">🖨 Print / PDF</button></p>';
    view.querySelectorAll('[data-w]').forEach(x => x.onclick = () => { last = x.dataset.w === '1'; draw(); });
    document.getElementById('pr').onclick = () => print();
  };
  draw();
}
async function viewReport() {
  view.innerHTML = '<a class="back" href="#">← Books</a><div class="hero"><h1>🔔 Weekly report</h1></div><p class="hint">Loading…</p>';
  if (!online()) { view.querySelector('.hint').textContent = 'The report needs the internet.'; return; }
  const title = {}; for (const l of LEVELS) (await loadLevel(l)).forEach(b => title[b.id] = b);
  let last = false;
  const draw = async () => {
    let r; try { r = await api('rapor', { kod: user.kod, gecen: last }); } catch (e) { r = null; }
    if (!r || !r.ok) { view.innerHTML = '<a class="back" href="#">← Books</a><p>The report is not available yet.</p>'; return; }
    const st = weekStats(r.olaylar, k => title[k]), done = st.books.filter(k => isDone(prog[k]) && (st.kit[k].l || st.kit[k].r || st.kit[k].q));
    const text = 'English Library — weekly report\n' + user.ad + (user.sinif ? ' (' + user.sinif + ')' : '') +
      '\n📅 Days reading: ' + st.days + '/7\n✅ Books finished: ' + done.length + (done.length ? ' — ' + done.map(k => title[k].t).join(', ') : '') +
      '\n⭐ Stars this week: ' + st.y + '\n🎯 Quiz average: ' + (st.avg == null ? '—' : st.avg + '%') + '\n🔥 Streak: ' + streakInfo().cur + ' days\nhttps://arzykulkg.github.io/book/';
    view.innerHTML = '<p class="noprint"><a class="back" href="#">← Books</a></p><div class="tabs noprint"><button data-w="0" class="' + (!last ? 'on' : '') + '">This week</button><button data-w="1" class="' + (last ? 'on' : '') + '">Last week</button></div>' +
      reportHtml(user.ad, user.sinif, r.hafta, st, k => title[k], prog) +
      '<p class="noprint spk-b"><button id="sh" class="btn">📤 Send to parents</button><button id="pr" class="btn sec">🖨 Print / PDF</button></p>';
    view.querySelectorAll('[data-w]').forEach(x => x.onclick = () => { last = x.dataset.w === '1'; draw(); });
    document.getElementById('pr').onclick = () => print();
    document.getElementById('sh').onclick = async () => {
      if (navigator.share) { try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
    };
  };
  draw();
}


/* read aloud: follow the reader word by word (green = heard, red = skipped / unclear) */
function readAloud(id, btn) {
  const box = view.querySelector('.text'), W = [...box.querySelectorAll('.w')];
  const tok = W.map(el => el.dataset.w.replace(/[’']/g, "'"));
  const st = W.map(() => 0);   // 0 = not yet, 1 = heard, 2 = missed
  let pos = 0, active = false, following = null;
  const same = (a, b) => a === b || lemmas(a).includes(b) || lemmas(b).includes(a) || a.replace(/'/g, '') === b.replace(/'/g, '');
  const paint = () => {
    W.forEach((el, k) => { el.classList.toggle('hg', st[k] === 1); el.classList.toggle('hm', st[k] === 2); });
    const heard = st.filter(x => x === 1).length, tried = st.filter(x => x).length;
    const cov = heard / W.length, acc = tried ? heard / tried : 0;
    const pb = document.getElementById('pbar'); if (pb) pb.style.width = Math.round(cov * 100) + '%';
    const ac = document.getElementById('acc'); if (ac) ac.textContent = tried ? Math.round(acc * 100) + '%' : '';
    btn.disabled = !(cov >= 0.7);
  };
  // match heard words against the text, from position `from`, allowing small skips
  const take = (heard, from, stop, mark) => {
    let p = from;
    for (const h of heard) {
      for (let j = p; j < Math.min(stop, p + 6); j++) {
        if (same(h, tok[j])) { if (mark) { for (let k = p; k < j; k++) if (st[k] !== 1) st[k] = 2; st[j] = 1; } p = j + 1; break; }
      }
    }
    return p;
  };
  const fb = document.getElementById('follow');
  const stopF = () => { active = false; if (following) { const r = following; following = null; try { r.abort(); } catch (e) {} } fb.textContent = '🎤 ' + (pos ? 'Continue' : 'Start'); fb.classList.remove('rec'); };
  const startF = () => {
    stopRec(); speechSynthesis.cancel();
    const r = new SRC(); following = r; curRec = r; r.lang = 'en-US'; r.continuous = true; r.interimResults = true;
    active = true; fb.textContent = '⏺ Listening… tap to stop'; fb.classList.add('rec');
    let base = pos;
    r.onresult = ev => {
      let fin = '', tmp = '';
      for (let k = ev.resultIndex; k < ev.results.length; k++) { if (ev.results[k].isFinal) fin += ' ' + ev.results[k][0].transcript; else tmp += ' ' + ev.results[k][0].transcript; }
      if (fin) { pos = base = take(wordsOf(fin), base, W.length, true); }
      W.forEach(el => el.classList.remove('hn'));
      const ahead = tmp ? take(wordsOf(tmp), base, W.length, false) : base;
      if (W[ahead]) { W[ahead].classList.add('hn'); const rc = W[ahead].getBoundingClientRect(); if (rc.top < 140 || rc.bottom > innerHeight - 60) W[ahead].scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      paint();
      if (pos >= W.length) stopF();
    };
    r.onerror = ev => { micError(ev); if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') stopF(); };
    r.onend = () => { if (active && following === r) { try { r.start(); } catch (e) { stopF(); } } };   // phones stop after a pause — keep going
    try { r.start(); } catch (e) { stopF(); }
  };
  fb.onclick = () => active ? stopF() : startF();
  // 🎤 after each sentence: practise just that sentence
  box.querySelectorAll('.s').forEach(sEl => {
    const b2 = document.createElement('button'); b2.className = 'smic'; b2.textContent = '🎤'; b2.setAttribute('aria-label', 'Read this sentence aloud');
    sEl.after(b2);
    b2.onclick = e => {
      e.stopPropagation(); if (active) stopF(); hidePop(); speechSynthesis.cancel();
      const mine = [...sEl.querySelectorAll('.w')], i0 = W.indexOf(mine[0]), i1 = i0 + mine.length;
      if (i0 < 0) return;
      b2.textContent = '⏺'; b2.classList.add('rec');
      listenOnce(alts => {
        b2.textContent = '🎤'; b2.classList.remove('rec');
        if (!alts.length) { toast('<b>🎤</b><span>I heard nothing — try again</span>'); return; }
        const best = alts.map(a => { const save = st.slice(); for (let k = i0; k < i1; k++) st[k] = 0; take(wordsOf(a), i0, i1, true); for (let k = i0; k < i1; k++) if (!st[k]) st[k] = 2; const n = st.slice(i0, i1).filter(x => x === 1).length; const res = st.slice(i0, i1); st.splice(0, st.length, ...save); return { n, res }; }).sort((x, y) => y.n - x.n)[0];
        for (let k = i0; k < i1; k++) st[k] = best.res[k - i0];
        const pc = Math.round(best.n / mine.length * 100);
        toast('<b>' + (pc >= 70 ? '✓ ' : '') + pc + '%</b><span>' + (pc >= 70 ? 'Well read!' : 'Listen 🔊 to the words and try again') + '</span>');
        paint();
      });
    };
  });
  btn.onclick = () => { stopF(); award(id, 'r'); award(id, 's'); location.hash = '#quiz/' + id; };
  paint();
}
async function viewText(id, mode) {
  const b = await findBook(id); if (!b) return;
  const g = b.g || {};
  const aloud = false;   // reading is silent; reading aloud is the separate 🎤 Speak step
  stopRec();
  view.innerHTML = '<a class="back" href="#book/' + id + '">← ' + esc(b.t) + '</a>' +
    '<div class="bar2">' + (mode === 'l' ? '<button id="play" class="btn">▶ Listen</button><select id="rate" aria-label="Speed">' + [0.6, 0.75, 0.9, 1, 1.15].map(v => '<option value="' + v + '"' + (v == rate ? ' selected' : '') + '>' + v + '×</option>').join('') + '</select><span class="pbw"><span id="pbar"></span></span>' :
      (false ? '<div class="rsw"><button data-m="s" class="' + (aloud ? '' : 'on') + '">📖 Silently</button><button data-m="a" class="' + (aloud ? 'on' : '') + '">🎤 Aloud</button></div>' + (aloud ? '<button id="follow" class="btn">🎤 Start</button><span class="pbw"><span id="pbar"></span></span><b id="acc" class="acc"></b>' : '') : '<span class="mode">📖 Read by yourself</span>')) + '</div>' +
    '<p class="hint">' + (mode === 'l' ? 'Listen and follow the words with your eyes. Listen to the end for +5 ⭐.' : aloud ? 'Press 🎤 Start and read aloud — words you say turn green. Or press 🎤 after a sentence to practise just that one. Read most of the book aloud for +10 ⭐.' : 'Tap a word to see its meaning. Read to the end, then press the button below.' + (SRC ? ' Then try 🎤 Speak for +5 ⭐ more.' : '')) + '</p>' +
    '<div class="text' + (aloud ? ' aloud' : '') + '">' + renderText(b, g) + '</div>' +
    (mode === 'r' ? '<p class="endbtn"><button id="rdone" class="btn ok big" disabled>' + (aloud ? '✓ I read it aloud (+10 ⭐)' : '✓ I finished reading (+5 ⭐)') + '</button></p>' : '<p class="endbtn"><a class="btn sec big" href="#read/' + id + '">Next: 📖 Read →</a></p>');
  view.querySelector('.text').addEventListener('click', e => { const el = e.target.closest('.w'); if (el) { e.stopPropagation(); showPop(el, g, b); } });
  if (mode === 'l') {
    heard = new Set();
    onFinish = () => {
      const n = document.querySelectorAll('.text .s').length;
      if (heard.size >= Math.ceil(n * 0.8)) award(id, 'l');
      else toast('<b>🎧</b><span>Listen to the whole book from the start to get ⭐ (you heard ' + Math.round(heard.size / n * 100) + '%)</span>');
    };
    document.getElementById('play').onclick = () => { if (playing) { stopPlay(); return; } const cur = document.querySelector('.s.now'); playFrom(cur ? +cur.dataset.i : 0); };
    document.getElementById('rate').onchange = e => { rate = +e.target.value; LS.set('kt_rate', rate); };
  } else {
    onFinish = null;
    const btn = document.getElementById('rdone');
    view.querySelectorAll('.rsw button').forEach(x => x.onclick = () => { LS.set('kt_rmode', x.dataset.m); viewText(id, 'r'); });
    if (aloud) { readAloud(id, btn); return; }
    const t0 = Date.now(), minMs = Math.min(words(b.x) * 120, 90000);
    const check = () => { const r = btn.getBoundingClientRect(); if (r.top < innerHeight && Date.now() - t0 > minMs) btn.disabled = false; };
    addEventListener('scroll', check, { passive: true }); const iv = setInterval(() => { if (!document.body.contains(btn)) { clearInterval(iv); removeEventListener('scroll', check); return; } check(); }, 1000);
    btn.onclick = () => { award(id, 'r'); location.hash = '#quiz/' + id; };
  }
}

function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
async function viewQuiz(id) {
  const b = await findBook(id); if (!b) return;
  if (!b.q || !b.q.length) { view.innerHTML = '<a class="back" href="#book/' + id + '">← ' + esc(b.t) + '</a><p>The quiz for this book is coming soon.</p>'; return; }
  let lang = LS.get('kt_wlang', 'ky');
  const LN = { ky: '🇰🇬 KY', ru: '🇷🇺 RU', tr: '🇹🇷 TR' };
  const g = b.g || {}, mean = k => { const m = split3(g[k]); return m[lang] || m.ru || m.tr || ''; };
  // 5 questions about the story + 5 about words from this book's glossary
  const story = b.q.map(([q, opts, c]) => ({ q, opts: shuffle(opts.map((t, k) => ({ t, ok: k === c }))) }));
  const gk = shuffle(Object.keys(g).filter(k => mean(k)));
  const words = gk.slice(0, 5).map((k, i) => ({ w: k, kind: i % 2 ? 'w' : 'm', keys: shuffle([k, ...shuffle(gk.filter(x => x !== k && mean(x) !== mean(k))).slice(0, 3)]) })).filter(x => x.keys.length >= 3);
  const qs = [...story, ...words];
  let i = 0, score = 0;
  const draw = () => {
    if (i >= qs.length) {
      const gain = award(id, 'q', Math.round(score / qs.length * 10) / 2);      // stored on a 0–5 scale, shown out of 10
      const msg = score === qs.length ? '🏆 Excellent!' : score >= qs.length * 0.6 ? '👏 Good job!' : '💪 Keep trying!';
      view.innerHTML = '<a class="back" href="#book/' + id + '">← ' + esc(b.t) + '</a><div class="qend"><div class="big">' + msg + '</div><p class="score">' + score + ' / ' + qs.length + '</p>' +
        '<p>' + '⭐'.repeat(score) + '<span class="dim">' + '☆'.repeat(qs.length - score) + '</span></p>' + (gain ? '' : '<p class="hint">Stars are given only for your best score.</p>') +
        (score < qs.length * 0.6 ? '<p class="hint">You need 6 of 10 to finish the book ✅. Read it again and try once more!</p>' : '') +
        '<p><button id="again" class="btn sec">↻ Try again</button> <a class="btn" href="#">Another book →</a></p></div>';
      document.getElementById('again').onclick = () => viewQuiz(id);
      return;
    }
    const Q = qs[i], isW = !!Q.w;
    const title = isW ? (Q.kind === 'm' ? 'What does “' + Q.w + '” mean?' : 'Which word from the story means “' + mean(Q.w) + '”?') : Q.q;
    const opts = isW ? Q.keys.map(k => ({ t: Q.kind === 'm' ? mean(k) : k, ok: k === Q.w })) : Q.opts;
    view.innerHTML = '<a class="back" href="#book/' + id + '">← ' + esc(b.t) + '</a><div class="quiz"><div class="plang"><span class="qtag">' + (isW ? '🔤 Words from the story' : '📖 About the story') + '</span>' +
      (isW ? Object.keys(LN).map(c => '<button data-l="' + c + '" class="' + (c === lang ? 'on' : '') + '">' + LN[c] + '</button>').join('') : '') + '</div>' +
      '<div class="qn">' + qs.map((_, k) => '<i class="' + (k < i ? 'd' : k === i ? 'c' : '') + '"></i>').join('') + '</div>' +
      '<h2>' + esc(title) + ' <button class="spk2" aria-label="Listen">🔊</button></h2><div class="opts">' + opts.map((o, k) => '<button class="opt" data-k="' + k + '">' + esc(o.t) + '</button>').join('') + '</div><div id="fb"></div></div>';
    view.querySelectorAll('.plang button').forEach(x => x.onclick = () => { lang = x.dataset.l; LS.set('kt_wlang', lang); draw(); });
    view.querySelector('.spk2').onclick = () => { speechSynthesis.cancel(); say(isW ? (Q.kind === 'm' ? Q.w : opts.map(o => o.t).join('. ')) : Q.q + ' ' + opts.map(o => o.t).join('. ')); };
    view.querySelectorAll('.opt').forEach(btn => btn.onclick = () => {
      const o = opts[+btn.dataset.k];
      view.querySelectorAll('.opt').forEach((x, k) => { x.disabled = true; if (opts[k].ok) x.classList.add('right'); });
      if (o.ok) score++; else btn.classList.add('wrong');
      if (isW) say(Q.w);
      document.getElementById('fb').innerHTML = '<p class="fbm ' + (o.ok ? 'g' : 'r') + '">' + (o.ok ? '✓ Correct!' : '✗ Wrong') + (isW ? ' — <b>' + esc(Q.w) + '</b> = ' + esc(mean(Q.w)) : '') + '</p><button id="nx" class="btn big">Next →</button>';
      view.querySelectorAll('.plang button').forEach(x => x.disabled = true);
      document.getElementById('nx').onclick = () => { i++; draw(); };
    });
  };
  draw();
}

/* ---------- my books: what I have read ---------- */
async function viewMyBooks() {
  const all = []; for (const l of LEVELS) (await loadLevel(l)).forEach(b => { if (prog[b.id]) all.push(b); });
  const done = all.filter(b => isDone(prog[b.id])), busy = all.filter(b => !isDone(prog[b.id]));
  const qd = all.filter(b => prog[b.id].q), avg = qd.length ? Math.round(qd.reduce((a, b) => a + prog[b.id].q, 0) / qd.length * 20) : null;
  const next = p => !p.l ? '🎧 Listen' : !p.r ? '📖 Read' : '✅ Quiz';
  await loadMyWritings(); const YZ = LS.get('kt_yaz', {});
  const fb = id => { const x = YZ[id]; return x && (x.not || x.yorum) ? '<small class="fbk">👩‍🏫 ' + (x.not ? '⭐'.repeat(x.not) : '') + (x.yorum ? ' “' + esc(x.yorum) + '”' : '') + '</small>' : ''; };
  const row = b => '<a class="hwi' + (isDone(prog[b.id]) ? ' ok' : '') + '" href="#book/' + b.id + '">' + cover(b) + '<span class="hwt"><b>' + esc(b.t) + '</b><small>' + b.l + ' · ⭐ ' + bookStars(prog[b.id]) + '/' + MAXB + (prog[b.id].q ? ' · quiz ' + q10(prog[b.id]) : '') + '</small>' + acts(prog[b.id]) + fb(b.id) + '</span><span class="hws">' + (isDone(prog[b.id]) ? '✅' : next(prog[b.id])) + '</span></a>';
  view.innerHTML = '<a class="back" href="#">← Books</a><div class="hero"><h1>📚 My books</h1><p>Everything you have read. Show this page to your teacher or parents!</p></div><p><a class="btn sec" href="#report">🔔 Weekly report for parents</a></p>' +
    '<div class="stats"><div><b>' + done.length + '</b>books finished ✅</div><div><b>' + busy.length + '</b>in progress</div><div><b>' + (avg == null ? '—' : avg + '%') + '</b>average quiz</div><div><b>' + totalStars() + '</b>stars ⭐</div></div>' +
    (busy.length ? '<section class="card"><h2>⏳ Not finished yet</h2><p class="hint">Do the missing step to finish the book.</p>' + busy.map(row).join('') + '</section>' : '') +
    (done.length ? '<section class="card"><h2>✅ Finished</h2>' + done.map(row).join('') + '</section>' : '') +
    (all.length ? '' : '<p class="empty">You have not opened any books yet. Choose one on the home page!</p>');
}

const SHOP = [['🐣', 0], ['🐱', 10], ['🐶', 10], ['🐰', 20], ['🦊', 30], ['🐼', 40], ['🐯', 50], ['🦁', 60], ['🐸', 60], ['🐵', 70], ['🦄', 100], ['🐲', 120], ['🦅', 150], ['🐺', 150], ['🚀', 200], ['👑', 300], ['🧑‍🚀', 400], ['🏆', 500]];
function viewShop() {
  const st = totalStars();
  view.innerHTML = '<a class="back" href="#">← Books</a><div class="hero"><h1>⭐ Star Shop</h1><p>Buy a new avatar with your stars! You have: <b>⭐ ' + st + '</b></p></div>' +
    '<div class="shop">' + SHOP.map(([e, c]) => { const own = c === 0 || user.satin.includes(e); const cur = user.avatar === e;
      return '<button class="it' + (cur ? ' cur' : '') + (own ? ' own' : '') + '" data-e="' + e + '" data-c="' + c + '"><span>' + e + '</span><small>' + (cur ? 'Wearing' : own ? 'Choose' : '⭐ ' + c) + '</small></button>'; }).join('') + '</div>' +
    '<div class="prof"><p>👤 ' + esc(user.ad) + (user.sinif ? ' · ' + esc(user.sinif) : '') + '</p><p>🔑 Your code: <b>' + esc(user.kod) + '</b></p><button id="out" class="btn sec sm">Log out</button></div>';
  view.querySelectorAll('.it').forEach(b => b.onclick = () => {
    const e = b.dataset.e, c = +b.dataset.c;
    if (c === 0 || user.satin.includes(e)) { user.avatar = e; saveProfile(); viewShop(); return; }
    if (totalStars() < c) { toast('<b>Not enough ⭐</b><span>Read more books!</span>'); return; }
    user.satin.push(e); user.harcanan = (user.harcanan || 0) + c; user.avatar = e; saveProfile(); toast('<b>' + e + '</b><span>It’s yours!</span>'); viewShop();
  });
  document.getElementById('out').onclick = async () => {
    await flush(); const p = pending();
    const msg = (p ? '⚠️ ' + p + ' of your newest result' + (p > 1 ? 's are' : ' is') + ' not sent yet (no internet). Nothing is lost: it stays on this phone and is sent automatically next time this phone is online and the app is open.\n\n' : '') +
      'Log out? Have you written down your code: ' + user.kod;
    if (!confirm(msg)) return;
    remember();
    ['kt_user', 'kt_prog', 'kt_days', 'kt_medals', 'kt_odev', 'kt_newcode', 'kt_yaz'].forEach(k => localStorage.removeItem(k));
    user = null; prog = {}; LS.set('kt_prem', {}); location.hash = '#'; route();
  };
}

function viewWords(tab) {
  tab = tab || 'list';
  const L = learn(), K = known(), keys = Object.keys(L);
  view.innerHTML = '<a class="back" href="#">← Books</a><div class="hero"><h1>📝 My words</h1></div><div class="stats"><div><b>' + keys.length + '</b>to learn</div><div><b>' + K.length + '</b>words I know</div></div>' +
    '<div class="tabs"><a class="tb2' + (tab === 'list' ? ' on' : '') + '" href="#words">📋 Word list</a><a class="tb2' + (tab === 'prac' ? ' on' : '') + '" href="#practice">🎯 Practice</a></div><div id="wv"></div>';
  if (tab === 'prac') { practice(); return; }
  document.getElementById('wv').innerHTML = '<div class="wl">' + (keys.length ? keys.map(k => '<div class="wi"><button class="ib sp" data-k="' + esc(k) + '">🔊</button><div class="wt"><b>' + esc(k) + '</b><div>🇹🇷 ' + esc(L[k].tr) + ' · 🇷🇺 ' + esc(L[k].ru) + ' · 🇰🇬 ' + esc(L[k].ky) + '</div></div><button class="ib ok" data-k="' + esc(k) + '" title="I know it">✅</button><button class="ib rm" data-k="' + esc(k) + '" title="Remove">✕</button></div>').join('') : '<p class="empty">No words yet. While reading, tap a word and press “+ Learn”.</p>') + '</div>';
  view.querySelectorAll('.sp').forEach(b => b.onclick = () => say(b.dataset.k));
  view.querySelectorAll('.wi .ok').forEach(b => b.onclick = () => { markKnown(b.dataset.k); viewWords(); });
  view.querySelectorAll('.rm').forEach(b => b.onclick = () => { const L2 = learn(); delete L2[b.dataset.k]; LS.set('kt_learn', L2); updHead(); viewWords(); });
}
function markKnown(k) { const L = learn(); delete L[k]; LS.set('kt_learn', L); const K = known(); if (!K.includes(k)) K.push(k); LS.set('kt_known', K); const B = LS.get('kt_wbox', {}); delete B[k]; LS.set('kt_wbox', B); updHead(); checkMedals(); }

/* word practice: 3 kinds of questions, a word is learned after 3 correct answers in a row */
async function practice() {
  const wv = document.getElementById('wv');
  if (!Object.keys(learn()).length) { wv.innerHTML = '<p class="empty">Add some words first: while reading, tap a word and press “+ Learn”. Then practise them here.</p>'; return; }
  wv.innerHTML = '<p class="hint">Loading…</p>';
  for (const l of LEVELS) await loadLevel(l);
  const LN = { ky: '🇰🇬 KY', ru: '🇷🇺 RU', tr: '🇹🇷 TR' };
  let lang = LS.get('kt_wlang', 'ky'), n = 0, ok = 0, mastered = [];
  const TOTAL = 10;
  const meanOf = (k, L) => (L[k] && L[k][lang]) || (DICT[k] ? split3(DICT[k])[lang] : '');
  const pickOthers = (k, need, L, kind) => {
    // wrong answers come first from the student's own words, then from dictionary words of the levels they read
    const lv = new Set([LS.get('kt_lv', 'A1'), ...Object.keys(prog).map(id => id.slice(0, 2).toUpperCase())]);
    const pool = [...new Set([...shuffle(Object.keys(L)), ...shuffle(known()), ...shuffle(Object.keys(DICT).filter(w => lv.has(DLV[w]) && w.length <= k.length + 4))])]
      .filter(w => w !== k && meanOf(w, L) && meanOf(w, L) !== meanOf(k, L));
    const out = []; for (const w of pool) { if (out.length >= need) break; if (kind === 'm' && out.some(x => meanOf(x, L) === meanOf(w, L))) continue; out.push(w); }
    return out;
  };
  const next = () => {
    const L = learn(), keys = Object.keys(L).filter(k => meanOf(k, L));
    if (n >= TOTAL || !keys.length) {
      wv.innerHTML = '<div class="qend"><div class="big">' + (ok >= n * 0.8 ? '🏆 Excellent!' : ok >= n / 2 ? '👏 Good job!' : '💪 Keep practising!') + '</div><p class="score">' + ok + ' / ' + n + '</p>' +
        (mastered.length ? '<p class="hint">🎉 You learned: <b>' + mastered.map(esc).join(', ') + '</b></p>' : '') +
        '<p><button id="pa" class="btn">↻ Practise again</button> <a class="btn sec" href="#words">📋 Word list</a></p></div>';
      document.getElementById('pa').onclick = () => practice(); updHead(); return;
    }
    const B = LS.get('kt_wbox', {});
    const w8 = keys.flatMap(k => Array(4 - Math.min(3, B[k] || 0)).fill(k));      // weaker words come more often
    const k = w8[Math.floor(Math.random() * w8.length)], kind = ['m', 'w', 'a'][Math.floor(Math.random() * 3)];
    const opts = shuffle([k, ...pickOthers(k, 3, L, kind)]);
    const label = x => kind === 'm' ? meanOf(x, L) : x;
    const q = kind === 'm' ? 'What does this word mean?<div class="pqw">' + esc(k) + ' <button class="spk2" id="ps">🔊</button></div>'
      : kind === 'w' ? 'Which English word means…<div class="pqw">' + esc(meanOf(k, L)) + '</div>'
      : 'Listen and choose the word<div class="pqw"><button class="btn" id="ps">🔊 Listen</button></div>';
    wv.innerHTML = '<div class="quiz"><div class="plang">' + Object.keys(LN).map(c => '<button data-l="' + c + '" class="' + (c === lang ? 'on' : '') + '">' + LN[c] + '</button>').join('') + '</div>' +
      '<div class="qn">' + Array.from({ length: TOTAL }, (_, i) => '<i class="' + (i < n ? 'd' : i === n ? 'c' : '') + '"></i>').join('') + '</div>' +
      '<h2>' + q + '</h2><div class="opts">' + opts.map((o, i) => '<button class="opt" data-i="' + i + '">' + esc(label(o)) + '</button>').join('') + '</div><div id="fb"></div>' +
      '<p class="hint">' + '●'.repeat(Math.min(3, B[k] || 0)) + '○'.repeat(3 - Math.min(3, B[k] || 0)) + ' — 3 correct answers in a row and the word is learned.</p></div>';
    wv.querySelectorAll('.plang button').forEach(b => b.onclick = () => { lang = b.dataset.l; LS.set('kt_wlang', lang); next(); });
    const ps = document.getElementById('ps'); if (ps) ps.onclick = () => { speechSynthesis.cancel(); say(k); };
    if (kind !== 'w') say(k);
    wv.querySelectorAll('.opt').forEach(btn => btn.onclick = () => {
      const pick = opts[+btn.dataset.i], good = pick === k, B2 = LS.get('kt_wbox', {});
      wv.querySelectorAll('.opt').forEach((x, i) => { x.disabled = true; if (opts[i] === k) x.classList.add('right'); });
      n++;
      if (good) { ok++; B2[k] = (B2[k] || 0) + 1; } else { btn.classList.add('wrong'); B2[k] = 0; }
      LS.set('kt_wbox', B2);
      let extra = '';
      if (good && B2[k] >= 3) { markKnown(k); mastered.push(k); extra = ' 🎉 You learned “' + esc(k) + '”!'; }
      document.getElementById('fb').innerHTML = '<p class="fbm ' + (good ? 'g' : 'r') + '">' + (good ? '✓ Correct!' + extra : '✗ It is: ' + esc(k) + ' — ' + esc(meanOf(k, L))) + '</p><button id="nx" class="btn big">Next →</button>';
      if (kind === 'w' && good) say(k);
      document.getElementById('nx').onclick = next;
    });
  };
  next();
}

/* ---------- teacher ---------- */
const normName = x => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean).sort().join(' ');
async function viewTeacher(sub) {
  const adm = LS.get('kt_admin', '');
  if (!API) { view.innerHTML = '<a class="back" href="#">← Back</a><div class="hero"><h1>👩‍🏫 Teacher Panel</h1><p>The server is not connected yet.</p></div>'; return; }
  if (!adm) {
    view.innerHTML = '<a class="back" href="#">← Back</a><section class="login"><div class="box"><h2>👩‍🏫 Teacher code</h2><input id="ak" type="password" placeholder="Teacher code"><button id="ago" class="btn big">Log in</button><p id="ae" class="err"></p></div></section>';
    document.getElementById('ago').onclick = async () => { const k = document.getElementById('ak').value.trim(); try { const r = await api('panel', { admin: k }); if (!r.ok) { document.getElementById('ae').textContent = 'Wrong code.'; return; } LS.set('kt_admin', k); viewTeacher(sub); } catch (e) { document.getElementById('ae').textContent = 'No connection.'; } };
    return;
  }
  view.innerHTML = '<p class="hint">Loading…</p>';
  let r; try { r = await api('panel', { admin: adm }); } catch (e) { view.innerHTML = '<p>No connection.</p>'; return; }
  if (!r.ok) { LS.set('kt_admin', ''); viewTeacher(sub); return; }
  const v2 = r.v >= 2, v3 = r.v >= 3, v4 = r.v >= 4, v5 = r.v >= 5, OLD = '<div class="warn">⚠️ The server script is the old version. Update it (Apps Script → paste the new server.gs → Deploy → Manage deployments → Edit → New version) to use merging and homework.</div>';
  const all = {}; for (const l of LEVELS) all[l] = await loadLevel(l);
  const title = {}; LEVELS.forEach(l => all[l].forEach(b => title[b.id] = b));
  await pcat();
  const MARK = p => p == null ? '—' : p >= 80 ? 5 : p >= 60 ? 4 : p >= 40 ? 3 : 2;
  const isBook = k => !!title[k];
  const stat = (s, from) => {
    const ev = (s.olaylar || []).filter(o => !from || new Date(o.z) >= from), kit = {};
    ev.forEach(o => { const b = kit[o.k] = kit[o.k] || {}; if (o.t === 'q') b.q = Math.max(b.q || 0, o.p); else if (o.t) b[o.t] = 1; });
    const ks = Object.keys(kit).filter(isBook), qs = ks.filter(k => kit[k].q).map(k => kit[k].q);
    const avg = qs.length ? Math.round(qs.reduce((x, y) => x + y, 0) / qs.length / 5 * 100) : null;
    const lvls = LEVELS.filter(l => ks.some(k => k.startsWith(l.toLowerCase())));
    return { ...s, kitap: kit, yildiz: ev.reduce((x, o) => x + o.y, 0), done: ks.filter(k => isDone(kit[k])).length, read: ks.filter(k => kit[k].r).length, opened: ks.length, quizzes: qs.length, avg, mark: MARK(avg), lvl: lvls[lvls.length - 1] || '—', son: ev.length ? ev.reduce((m, x) => (x.z > m ? x.z : m), '') : (from ? '' : s.son) };
  };
  const startOf = per => { const d = new Date(); d.setHours(0, 0, 0, 0); if (per === 'week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; } if (per === 'month') { d.setDate(1); return d; } return null; };
  let per = LS.get('kt_per', 'all'), S = [];
  const full = {}; r.ogrenciler.forEach(s => full[s.kod] = stat(s, null));
  const calc = () => { S = r.ogrenciler.map(s => stat(s, startOf(per))).sort((a, b) => b.yildiz - a.yildiz); };
  calc();
  const classes = [...new Set(r.ogrenciler.map(s => s.sinif).filter(Boolean))].sort((a, b) => (a === 'Other') - (b === 'Other') || a.localeCompare(b, undefined, { numeric: true }));
  const fmt = d => { if (!d) return '—'; const x = new Date(d); return x.toLocaleDateString('ru-RU') + ' ' + x.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); };
  const merge = async (kaynak, hedef) => { const x = await api('birlestir', { admin: adm, kaynak, hedef }); if (!x.ok) throw new Error(x.err || 'failed'); };
  // possible duplicate accounts: same class + same words in the name
  const groups = {}; r.ogrenciler.forEach(s => { const k = (s.sinif || '') + '|' + normName(s.ad); (groups[k] = groups[k] || []).push(full[s.kod]); });
  const dups = Object.values(groups).filter(g => g.length > 1).map(g => g.sort((a, b) => b.yildiz - a.yildiz));
  // 🚩 activity a human can hardly do: too-fast listening/quizzes, many actions within a second, very late nights, 300⭐ days
  const hourOf = z => (new Date(z).getUTCHours() + 6) % 24, dayOf = z => new Date(new Date(z).getTime() + 6 * 3600e3).toISOString().slice(0, 10);
  const flagFrom = new Date(Date.now() - 7 * 864e5), starts = {};
  const flags = r.ogrenciler.map(s => {
    const ev = (s.olaylar || []).filter(o => new Date(o.z) >= flagFrom).sort((a, b) => new Date(a.z) - new Date(b.z));
    let fastL = 0, burst = 0, fastQ = 0, night = 0; const day = {};
    ev.forEach((o, i) => {
      const gap = i ? (new Date(o.z) - new Date(ev[i - 1].z)) / 1000 : 1e9, b = title[o.k], wc = b ? words(b.x) : 150;
      if (o.t === 'l' && gap < wc / 3 * 0.5) fastL++;
      if (o.t === 'q' && o.p >= 5 && gap < 20) fastQ++;
      if (gap < 1 && o.y > 0) burst++;
      if (hourOf(o.z) < 5) night++;
      day[dayOf(o.z)] = (day[dayOf(o.z)] || 0) + o.y;
      if (!i || gap > 1200) { const m = String(o.z).slice(0, 16); (starts[m] = starts[m] || []).push(s); }
    });
    const why = [];
    if (fastL >= 2) why.push('🎧 ' + fastL + ' books "listened" too fast');
    if (fastQ >= 5) why.push('✅ ' + fastQ + ' perfect quizzes in under 20 s');
    if (burst >= 10) why.push('⚡ ' + burst + ' actions less than 1 s apart');
    if (night >= 5) why.push('🌙 ' + night + ' actions between 00:00 and 05:00');
    const big = Object.keys(day).filter(d => day[d] >= 300); if (big.length) why.push('⭐ 300+ stars in one day: ' + big.map(d => d.slice(8) + '.' + d.slice(5, 7)).join(', '));
    return { s, why };
  });
  Object.values(starts).filter(g => g.length > 1).forEach(g => g.forEach(s => { const f = flags.find(x => x.s === s); const o = g.filter(x => x !== s).map(x => x.ad); if (!f.why.some(w => w.startsWith('👥'))) f.why.push('👥 started reading in the same minute as ' + o.join(', ')); }));
  const flagged = flags.filter(f => f.why.length).sort((a, b) => b.why.length - a.why.length);

  const draw = f => {
    const rows = S.filter(s => !f || s.sinif === f);
    const pname = { week: 'this week', month: 'this month', all: 'all time' }[per];
    const cs = classes.map(c => { const x = S.filter(s => s.sinif === c); return { c, n: x.length, act: x.filter(s => s.yildiz > 0).length, y: x.reduce((a, s) => a + s.yildiz, 0), d: x.reduce((a, s) => a + s.done, 0) }; }).sort((a, b) => b.y - a.y);
    view.innerHTML = '<div class="hero"><h1>👩‍🏫 Teacher Panel</h1><p>' + rows.length + ' students · ⭐ ' + rows.reduce((a, s) => a + s.yildiz, 0) + ' · ✅ ' + rows.reduce((a, s) => a + s.done, 0) + ' books finished</p></div>' + (v2 ? '' : OLD) +
      ((r.suranlar || []).length ? '<div class="warn"><b>🆘 Students who forgot their code</b> — tell them the code, then press ✓ Done.' +
        r.suranlar.map(q => '<div class="dup"><span>' + esc(q.ad) + ' · ' + esc(q.sinif || '—') + ' · ' + fmt(q.z) + ' →</span>' + (q.aday.length ? q.aday.map(a => '<span class="codechip">' + esc(a.ad) + ' (' + esc(a.sinif || '—') + '): <b>' + esc(a.kod) + '</b>' + (a.silindi ? ' 🗑' : '') + '</span>').join('') : '<span>no matching student — find them in the list</span>') + ' <button class="btn sm srok" data-id="' + esc(q.id) + '">✓ Done</button></div>').join('') + '</div>' : '') +
      ((() => { const ws = new Date(); ws.setHours(0, 0, 0, 0); ws.setDate(ws.getDate() - ((ws.getDay() + 6) % 7)); return LS.get('kt_rpseen', '') !== ymd(ws); })() ? '<div class="warn rpw"><b>🔔 New week!</b> Send last week\'s reports to parents. <button class="btn sm" id="rpgo">📤 Open reports</button></div>' : '') +
      (flagged.length ? '<details class="warn flg"><summary><b>🚩 Check these students (' + flagged.length + ')</b> — unusual activity in the last 7 days. It is not proof of cheating: ask the student to read a book in front of you.</summary>' +
        flagged.map(f => '<div class="dup"><b>' + esc(f.s.ad) + '</b> · ' + esc(f.s.sinif || '—') + '<ul>' + f.why.map(w => '<li>' + esc(w) + '</li>').join('') + '</ul></div>').join('') + '</details>' : '') +
      (dups.length ? '<div class="warn"><b>⚠️ Possible double accounts</b> — the same student registered twice. Merging moves all books and stars into the account with more stars; the old code keeps working and leads to the merged account.' +
        dups.map((g, i) => '<div class="dup">' + g.map(s => esc(s.ad) + ' (' + esc(s.sinif || '—') + ', ' + esc(s.kod) + ', ⭐ ' + s.yildiz + ')').join(' + ') + ' <button class="btn sm" data-g="' + i + '">🔗 Merge</button></div>').join('') + '</div>' : '') +
      '<div class="tabs">' + [['week', 'This week'], ['month', 'This month'], ['all', 'All time']].map(([k, t]) => '<button data-p="' + k + '" class="' + (per === k ? 'on' : '') + '">' + t + '</button>').join('') + '<button id="hwb">📌 Homework</button><button id="wrb">✍️ Writing' + (() => { const n = (r.yazilar || []).filter(x => !x.not && !x.yorum).length; return n ? ' <span class="cnt">' + n + '</span>' : ''; })() + '</button><button id="rpb">🔔 Parent reports</button><button id="ccb">🖨 Code cards</button><button id="cpb">🏆 Competition</button><button id="mrb">🏃 Marathon</button></div>' +
      '<div class="tw"><table class="tb"><thead><tr><th>#</th><th>Class</th><th>Students</th><th>Active</th><th>⭐ ' + pname + '</th><th>✅ Books</th></tr></thead><tbody class="ct">' + cs.map((c, i) => '<tr data-c="' + esc(c.c) + '"><td>' + (['🥇', '🥈', '🥉'][i] || i + 1) + '</td><td><b>' + esc(c.c) + '</b></td><td>' + c.n + '</td><td>' + c.act + '</td><td>' + c.y + '</td><td>' + c.d + '</td></tr>').join('') + '</tbody></table></div>' +
      '<div class="tabs"><button data-f="" class="' + (!f ? 'on' : '') + '">All classes</button>' + classes.map(c => '<button data-f="' + esc(c) + '" class="' + (f === c ? 'on' : '') + '">' + esc(c) + '</button>').join('') + '<button id="csv">⬇ CSV</button><button id="lo">Log out</button></div>' +
      '<div class="tw"><table class="tb"><thead><tr><th>#</th><th>Student</th><th>Class</th><th>⭐</th><th>✅ Done</th><th>📖 Read</th><th>📚 Opened</th><th>Quizzes</th><th>Quiz %</th><th>Mark</th><th>Level</th><th>Last</th></tr></thead><tbody class="st">' +
      rows.map((s, k) => '<tr data-k="' + esc(s.kod) + '"><td>' + (k + 1) + '</td><td>' + esc(s.avatar || '') + ' ' + esc(s.ad) + (s.premAktif ? ' 👑' : '') + '</td><td>' + esc(s.sinif || '') + '</td><td>' + s.yildiz + '</td><td>' + s.done + '</td><td>' + s.read + '</td><td>' + s.opened + '</td><td>' + s.quizzes + '</td><td>' + (s.avg == null ? '—' : s.avg + '%') + '</td><td><b class="mk m' + s.mark + '">' + s.mark + '</b></td><td>' + s.lvl + '</td><td>' + fmt(s.son) + '</td></tr>').join('') + '</tbody></table></div><p class="hint">✅ Done — китепти толук бүтүргөн (угуу + окуу + тест) · 📖 Read — окуп чыккан китептер · 📚 Opened — ачкан китептер. Tap a student’s name for full details.</p>' +
      ((r.silinenler || []).length ? '<details class="box del"><summary>🗑 Deleted students (' + r.silinenler.length + ')</summary>' + r.silinenler.map(x => '<div class="dup">' + esc(x.avatar || '') + ' ' + esc(x.ad) + ' · ' + esc(x.sinif || '—') + ' · ' + esc(x.kod) + ' <button class="btn sm sec rst" data-k="' + esc(x.kod) + '">↩ Restore</button></div>').join('') + '</details>' : '');
    view.querySelectorAll('.tabs button[data-f]').forEach(b => b.onclick = () => draw(b.dataset.f));
    view.querySelectorAll('tbody.ct tr').forEach(b => b.onclick = () => draw(b.dataset.c));
    view.querySelectorAll('.tabs button[data-p]').forEach(b => b.onclick = () => { per = b.dataset.p; LS.set('kt_per', per); calc(); draw(f); });
    document.getElementById('hwb').onclick = () => homework();
    document.getElementById('wrb').onclick = () => writings(f);
    document.getElementById('rpb').onclick = () => reports(f);
    const rg = document.getElementById('rpgo'); if (rg) rg.onclick = () => reports(f, true);
    document.getElementById('ccb').onclick = () => cards(f);
    document.getElementById('mrb').onclick = () => marathon(true);
    document.getElementById('cpb').onclick = () => marathon(false, COMP);
    view.querySelectorAll('.srok').forEach(b => b.onclick = async () => { b.disabled = true; try { await api('suran_ok', { admin: adm, id: b.dataset.id }); r.suranlar = r.suranlar.filter(x => x.id !== b.dataset.id); draw(f); } catch (e) { b.disabled = false; } });
    view.querySelectorAll('.dup button[data-g]').forEach(b => b.onclick = async () => {
      const g = dups[+b.dataset.g], keep = g[0];
      if (!v2) { alert('Update the server script first.'); return; }
      if (!confirm('Merge into ' + keep.ad + ' (' + keep.kod + ')?\n\n' + g.slice(1).map(s => s.kod + ' → ' + keep.kod).join('\n'))) return;
      b.disabled = true; try { for (const s of g.slice(1)) await merge(s.kod, keep.kod); viewTeacher(); } catch (e) { alert('Could not merge: ' + e.message); b.disabled = false; }
    });
    document.getElementById('lo').onclick = () => { LS.set('kt_admin', ''); location.hash = '#'; };
    document.getElementById('csv').onclick = () => {
      const lines = [['Name', 'Class', 'Code', 'Stars', 'Books done', 'Books read', 'Opened', 'Quizzes', 'Quiz %', 'Mark', 'Level', 'Last'].join(',')].concat(rows.map(s => ['"' + s.ad.replace(/"/g, '""') + '"', s.sinif || '', s.kod, s.yildiz, s.done, s.read, s.opened, s.quizzes, s.avg ?? '', s.mark, s.lvl, fmt(s.son)].join(',')));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' })); a.download = 'english-library.csv'; a.click();
    };
    view.querySelectorAll('.rst').forEach(b => b.onclick = async () => {
      b.disabled = true; try { const x = await api('geri', { admin: adm, kod: b.dataset.k }); if (!x.ok) throw 0; viewTeacher(); } catch (e) { alert('Could not restore. Try again.'); b.disabled = false; }
    });
    view.querySelectorAll('tbody.st tr').forEach(tr => tr.onclick = () => {
      const s = S.find(x => x.kod === tr.dataset.k);
      const others = r.ogrenciler.filter(x => x.kod !== s.kod).sort((a, b) => (b.sinif === s.sinif) - (a.sinif === s.sinif) || String(a.ad).localeCompare(b.ad));
      view.innerHTML = '<a class="back" href="#teacher" id="bk">← List</a><div class="hero"><h1>' + esc(s.avatar || '') + ' ' + esc(s.ad) + '</h1><p>' + esc(s.sinif || '') + ' · code ' + esc(s.kod) + ' · ⭐ ' + s.yildiz + ' · ✅ ' + s.done + ' · quiz ' + (s.avg == null ? '—' : s.avg + '%') + ' · mark ' + s.mark + '</p></div>' +
        LEVELS.map(l => { const bs = all[l].filter(b => s.kitap[b.id]); if (!bs.length) return ''; return '<h3>' + l + ' · ' + LV_NAME[l] + '</h3><div class="wl">' + bs.map(b => '<div class="wi"><div class="wt"><b>' + esc(b.t) + '</b></div>' + acts(s.kitap[b.id]) + '</div>').join('') + '</div>'; }).join('') +
        (s.opened ? '' : '<p class="empty">No books opened yet.</p>') +
        '<div class="box mg pbox"><h2>👑 Premium</h2><p class="hint">' + (r.v >= 6 ? (s.premAktif ? '✅ Active until <b>' + dmy(s.prem) + '</b>' : s.prem ? 'Ended ' + dmy(s.prem) : 'No Premium yet') + (s.deneme ? ' · free trial used' : '') : '⚠️ Update the server script to use Premium.') + '</p>' + (r.v >= 6 ? '<button class="btn" data-pm="1">+ 1 month · 300</button> <button class="btn" data-pm="12">+ 1 year · 2500</button> ' + (s.premAktif ? '<button class="btn sec" data-pm="0">Turn off</button>' : '') : '') + '<p class="pmok"></p></div>' +
        '<div class="box mg"><h2>🔗 Merge this account</h2><p class="hint">Did this student register twice? Move everything from <b>' + esc(s.ad) + ' (' + esc(s.kod) + ')</b> into their other account. Their old code will lead to the merged account.</p>' +
        '<select id="mt"><option value="">Choose the other account…</option>' + others.map(x => '<option value="' + esc(x.kod) + '">' + esc(x.ad) + ' · ' + esc(x.sinif || '—') + ' · ' + esc(x.kod) + ' · ⭐ ' + full[x.kod].yildiz + '</option>').join('') + '</select>' +
        '<button id="mg" class="btn">🔗 Merge into this account</button></div>' +
        '<div class="box mg"><h2>🔑 Change the code</h2><p class="hint">Give this student a new code (4–8 letters or numbers). All books and stars stay. The old code stops working.</p><input id="nk" maxlength="8" placeholder="New code" style="text-transform:uppercase"><button id="nkb" class="btn">🔑 Save the new code</button><p id="nke" class="err"></p></div>' +
        '<div class="box mg"><h2>🗑 Delete this student</h2><p class="hint">Removes <b>' + esc(s.ad) + ' (' + esc(s.kod) + ')</b> from the list, the leaderboard and the class race, and the code stops working. Nothing is erased: you can bring the student back from “Deleted students” at the bottom of the list.</p><button id="del" class="btn red">🗑 Delete</button></div>';
      document.getElementById('bk').onclick = e => { e.preventDefault(); draw(f); };
      view.querySelectorAll('[data-pm]').forEach(b => b.onclick = async () => {
        const ay = +b.dataset.pm, out = view.querySelector('.pmok');
        if (!confirm(ay ? '👑 ' + s.ad + ': add ' + (ay === 12 ? '1 year (2500 som)' : '1 month (300 som)') + '?' : 'Turn Premium off for ' + s.ad + '?')) return;
        view.querySelectorAll('[data-pm]').forEach(x => x.disabled = true);
        try { const x = await api('pset', { admin: adm, kod: s.kod, ay }); if (!x.ok) throw 0;
          [s, full[s.kod], r.ogrenciler.find(o => o.kod === s.kod)].forEach(o => { if (o) { o.prem = x.prem.bitis; o.premAktif = x.prem.aktif; } });
          view.querySelector('.pbox .hint').innerHTML = x.prem.aktif ? '✅ Active until <b>' + dmy(x.prem.bitis) + '</b>' : 'Premium is off.'; out.textContent = '✓ Saved';
        } catch (e) { out.textContent = 'Could not save. Try again.'; }
        view.querySelectorAll('[data-pm]').forEach(x => x.disabled = false);
      });
      document.getElementById('nkb').onclick = async e => {
        const k = document.getElementById('nk').value.trim().toUpperCase(), er = document.getElementById('nke');
        if (!/^[A-Z0-9]{4,8}$/.test(k)) { er.textContent = 'Use 4–8 letters or numbers.'; return; }
        if (!confirm('Change the code of ' + s.ad + ' from ' + s.kod + ' to ' + k + '?')) return;
        e.target.disabled = true;
        try { const x = await api('kod_degis', { admin: adm, eski: s.kod, yeni: k }); if (!x.ok) { er.textContent = x.err === 'taken' ? 'This code is already used by another student.' : x.err === 'unknown' ? 'Update the server script first.' : 'Could not change the code.'; e.target.disabled = false; return; } viewTeacher(); }
        catch (x) { er.textContent = 'No connection.'; e.target.disabled = false; }
      };
      document.getElementById('del').onclick = async e => {
        if (!v4) { alert('Update the server script first.'); return; }
        if (!confirm('Delete ' + s.ad + ' (' + s.sinif + ', ' + s.kod + ')?\n\nYou can restore the student later from “Deleted students”.')) return;
        e.target.disabled = true; try { const x = await api('sil', { admin: adm, kod: s.kod }); if (!x.ok) throw 0; viewTeacher(); } catch (x) { alert('Could not delete. Try again.'); e.target.disabled = false; }
      };
      document.getElementById('mg').onclick = async e => {
        const to = document.getElementById('mt').value; if (!to) return;
        if (!v2) { alert('Update the server script first.'); return; }
        const t = r.ogrenciler.find(x => x.kod === to);
        if (!confirm('Move all books and stars of ' + s.ad + ' (' + s.kod + ') into ' + t.ad + ' (' + t.kod + ')?')) return;
        e.target.disabled = true; try { await merge(s.kod, to); viewTeacher(); } catch (x) { alert('Could not merge: ' + x.message); e.target.disabled = false; }
      };
    });
  };

  const homework = () => {
    const od = (r.odevler || []).slice().sort((a, b) => String(b.son).localeCompare(String(a.son)));
    const cls = [...new Set([...CLASSES, ...classes])].sort((a, b) => (a === 'Other') - (b === 'Other') || a.localeCompare(b, undefined, { numeric: true }));
    const due = new Date(Date.now() + 7 * 864e5);
    view.innerHTML = '<a class="back" href="#teacher" id="bk">← Panel</a><div class="hero"><h1>📌 Homework</h1><p>Give a class a book to finish (Listen + Read + Quiz). Students see it on their home page.</p></div>' + (v2 ? '' : OLD) +
      '<div class="box"><h2>➕ New homework</h2><div class="hwf"><label>Class<select id="hc">' + cls.map(c => '<option>' + esc(c) + '</option>').join('') + '</select></label>' +
      '<label>Level<select id="hl">' + LEVELS.map(l => '<option value="' + l + '">' + l + ' · ' + LV_NAME[l] + '</option>').join('') + '</select></label>' +
      '<label class="w2">Book<select id="hb"></select></label><label>Until<input id="hd" type="date" value="' + ymd(due) + '"></label>' +
      '<label class="w2">Note (optional)<input id="hn" maxlength="200" placeholder="e.g. Learn 5 new words"></label></div><button id="ha" class="btn">➕ Give homework</button><p id="he" class="err"></p></div>' +
      (od.length ? od.map(o => {
        const b = title[o.kitap], st = r.ogrenciler.filter(x => x.sinif === o.sinif).map(x => ({ s: x, p: full[x.kod].kitap[o.kitap] }));
        const nd = st.filter(x => isDone(x.p)).length, ns = st.filter(x => x.p && !isDone(x.p)).length;
        return '<div class="box hwc"><div class="hwh">' + (b ? cover(b) : '') + '<div><b>' + esc(b ? b.t : o.kitap) + '</b><small>' + esc(o.sinif) + (b ? ' · ' + b.l : '') + (o.son ? ' · until ' + esc(fmtDate(o.son)) : '') + (o.not ? ' · ' + esc(o.not) : '') + '</small>' +
          '<small>✅ ' + nd + ' done · 🟡 ' + ns + ' started · ⬜ ' + (st.length - nd - ns) + ' not started</small></div><button class="ib hdel" data-id="' + esc(o.id) + '" title="Delete">🗑</button></div>' +
          '<div class="wl">' + st.sort((a, c) => isDone(c.p) - isDone(a.p) || !!c.p - !!a.p).map(x => '<div class="wi"><span>' + (isDone(x.p) ? '✅' : x.p ? '🟡' : '⬜') + '</span><div class="wt"><b>' + esc(x.s.ad) + '</b></div>' + acts(x.p) + '</div>').join('') + '</div></div>';
      }).join('') : '<p class="empty">No homework yet.</p>');
    document.getElementById('bk').onclick = e => { e.preventDefault(); draw(''); };
    const fill = () => { const l = document.getElementById('hl').value; document.getElementById('hb').innerHTML = all[l].map(b => '<option value="' + b.id + '">' + esc(b.t) + '</option>').join(''); };
    document.getElementById('hl').onchange = fill; fill();
    const reload = async () => { const x = await api('panel', { admin: adm }); if (x.ok) r.odevler = x.odevler || []; homework(); };
    document.getElementById('ha').onclick = async e => {
      if (!v2) { document.getElementById('he').textContent = 'Update the server script first.'; return; }
      e.target.disabled = true;
      try { const x = await api('odev_ekle', { admin: adm, sinif: document.getElementById('hc').value, kitap: document.getElementById('hb').value, son: document.getElementById('hd').value, not: document.getElementById('hn').value.trim() }); if (!x.ok) throw 0; await reload(); }
      catch (x) { document.getElementById('he').textContent = 'Could not save. Try again.'; e.target.disabled = false; }
    };
    view.querySelectorAll('.hdel').forEach(b => b.onclick = async () => { if (!confirm('Delete this homework?')) return; b.disabled = true; try { await api('odev_sil', { admin: adm, id: b.dataset.id }); await reload(); } catch (e) { b.disabled = false; } });
  };
  // students' writings: read them, give a mark 1–5 and a comment
  const writings = f => {
    const byKod = {}; r.ogrenciler.forEach(s => byKod[s.kod] = s);
    let list = (r.yazilar || []).filter(x => byKod[x.kod] && (!f || byKod[x.kod].sinif === f)).sort((a, b) => (!!a.not || !!a.yorum) - (!!b.not || !!b.yorum) || String(b.z).localeCompare(String(a.z)));
    view.innerHTML = '<a class="back" href="#teacher" id="bk">← Panel</a><div class="hero"><h1>✍️ Writing</h1><p>' + list.length + ' texts' + (f ? ' · ' + esc(f) : '') + '. Give a mark and a short comment — the student sees it in “My books”.</p></div>' + (v3 ? '' : '<div class="warn">⚠️ Update the server script to use writing.</div>') +
      '<div class="tabs"><button data-f="" class="' + (!f ? 'on' : '') + '">All classes</button>' + classes.map(c => '<button data-f="' + esc(c) + '" class="' + (f === c ? 'on' : '') + '">' + esc(c) + '</button>').join('') + '</div>' +
      (list.length ? list.map(x => { const s = byKod[x.kod], b = title[x.kitap]; return '<div class="box wrc" data-id="' + esc(x.id) + '"><div class="hwh">' + (b ? cover(b) : '') + '<div><b>' + esc(s.ad) + ' · ' + esc(s.sinif || '') + '</b><small>' + esc(b ? b.t + ' · ' + b.l : ptitle(x.kitap)) + ' · ' + fmt(x.z) + ' · ' + wordsOf(x.metin).length + ' words</small></div></div>' +
        '<p class="wtx">' + esc(x.metin) + '</p><div class="wmk">' + [1, 2, 3, 4, 5].map(n => '<button data-n="' + n + '" class="' + (x.not === n ? 'on' : '') + '">' + n + '</button>').join('') + '<input class="wcm" maxlength="500" placeholder="Comment (optional), e.g. Great! Check the past tense." value="' + esc(x.yorum) + '"><button class="btn sm wsv">Save</button><span class="wok"></span></div></div>'; }).join('') : '<p class="empty">No writing yet.</p>');
    document.getElementById('bk').onclick = e => { e.preventDefault(); draw(f); };
    view.querySelectorAll('.tabs [data-f]').forEach(b => b.onclick = () => writings(b.dataset.f));
    view.querySelectorAll('.wrc').forEach(card => {
      let mark = (r.yazilar.find(x => x.id === card.dataset.id) || {}).not || 0;
      card.querySelectorAll('.wmk [data-n]').forEach(b => b.onclick = () => { mark = +b.dataset.n; card.querySelectorAll('.wmk [data-n]').forEach(x => x.classList.toggle('on', +x.dataset.n === mark)); });
      card.querySelector('.wsv').onclick = async e => {
        const yorum = card.querySelector('.wcm').value.trim(), ok = card.querySelector('.wok'); e.target.disabled = true;
        try { const x = await api('yaz_not', { admin: adm, id: card.dataset.id, not: mark, yorum }); if (!x.ok) throw 0; const w = r.yazilar.find(y => y.id === card.dataset.id); w.not = mark; w.yorum = yorum; ok.textContent = '✓ Saved'; }
        catch (x) { ok.textContent = 'Not saved'; } e.target.disabled = false;
      };
    });
  };
  // printable weekly reports for the parents of one class
  const reports = (f, last) => {
    const ws = new Date(); ws.setHours(0, 0, 0, 0); ws.setDate(ws.getDate() - ((ws.getDay() + 6) % 7) - (last ? 7 : 0));
    const we = new Date(ws.getTime() + 7 * 864e5);
    const list = r.ogrenciler.filter(s => !f || s.sinif === f).sort((a, b) => String(a.ad).localeCompare(b.ad));
    LS.set('kt_rpseen', ymd(new Date(ws.getTime() + (last ? 7 * 864e5 : 0))));
    const plink = s => location.origin + location.pathname + '#parent/' + s.kod;
    const ptext = s => { const st = weekStats((s.olaylar || []).filter(o => { const t = new Date(o.z); return t >= ws && t < we; }), k => title[k]);
      return '📚 English Library — weekly report\n' + s.ad + (s.sinif && s.sinif !== 'Other' ? ' (' + s.sinif + ')' : '') + '\n📅 Days reading: ' + st.days + '/7\n⭐ Stars this week: ' + st.y + '\n🎯 Quiz average: ' + (st.avg == null ? '—' : st.avg + '%') + '\n\nFull report (updates every day):\n' + plink(s); };
    view.innerHTML = '<p class="noprint"><a class="back" href="#teacher" id="bk">← Panel</a></p><div class="hero noprint"><h1>🔔 Parent reports</h1><p>One page per student' + (f ? ' · ' + esc(f) : '') + '. Send each parent their child\'s report on WhatsApp with one tap, or print them / save as PDF.</p></div>' +
      '<section class="card noprint"><h2>📤 Send to parents</h2><p class="hint">📲 WhatsApp opens with the report text and a personal link. The parent can open the link any day to see the newest report — no login needed. Choose the parent\'s chat and press Send.</p><div class="tw"><table class="tb"><tbody>' +
        list.map((s, i) => '<tr><td>' + esc(s.ad) + '</td><td>' + esc(s.sinif || '') + '</td><td><button class="btn sm wa" data-i="' + i + '">📲 WhatsApp</button> <button class="btn sm sec cpl" data-i="' + i + '">🔗 Copy link</button></td></tr>').join('') + '</tbody></table></div></section>' +
      '<div class="tabs noprint"><button data-l="0" class="' + (!last ? 'on' : '') + '">This week</button><button data-l="1" class="' + (last ? 'on' : '') + '">Last week</button></div>' +
      '<div class="tabs noprint"><button data-f="" class="' + (!f ? 'on' : '') + '">All classes</button>' + classes.map(c => '<button data-f="' + esc(c) + '" class="' + (f === c ? 'on' : '') + '">' + esc(c) + '</button>').join('') + '<button id="prr">🖨 Print / PDF</button></div>' +
      list.map(s => reportHtml(s.ad, s.sinif, ws.toISOString(), weekStats((s.olaylar || []).filter(o => { const t = new Date(o.z); return t >= ws && t < we; }), k => title[k]), k => title[k], full[s.kod].kitap)).join('');
    document.getElementById('bk').onclick = e => { e.preventDefault(); draw(f); };
    document.getElementById('prr').onclick = () => print();
    view.querySelectorAll('[data-l]').forEach(b => b.onclick = () => reports(f, b.dataset.l === '1'));
    view.querySelectorAll('.wa').forEach(b => b.onclick = () => { open('https://wa.me/?text=' + encodeURIComponent(ptext(list[+b.dataset.i])), '_blank'); b.textContent = '✓ Sent'; });
    view.querySelectorAll('.cpl').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(plink(list[+b.dataset.i])); b.textContent = '✓ Copied'; } catch (e) { prompt('Copy the link:', plink(list[+b.dataset.i])); } });
    view.querySelectorAll('.tabs [data-f]').forEach(b => b.onclick = () => reports(b.dataset.f, last));
  };
  // printable code cards: cut them out and give each student their own
  const cards = f => {
    const list = r.ogrenciler.filter(s => !f || s.sinif === f).sort((a, b) => String(a.sinif).localeCompare(b.sinif, undefined, { numeric: true }) || String(a.ad).localeCompare(b.ad));
    view.innerHTML = '<p class="noprint"><a class="back" href="#teacher" id="bk">← Panel</a></p><div class="hero noprint"><h1>🖨 Code cards</h1><p>Print, cut and give each student their card.</p></div>' +
      '<div class="tabs noprint"><button data-f="" class="' + (!f ? 'on' : '') + '">All classes</button>' + classes.map(c => '<button data-f="' + esc(c) + '" class="' + (f === c ? 'on' : '') + '">' + esc(c) + '</button>').join('') + '<button id="prc">🖨 Print / PDF</button></div>' +
      '<div class="ccards">' + list.map(s => '<div class="ccard"><div class="cct">🚀 English Library</div><b>' + esc(s.ad) + '</b><small>' + esc(s.sinif || '') + '</small><div class="ccode">' + esc(s.kod) + '</div><small>arzykulkg.github.io/book</small></div>').join('') + '</div>';
    document.getElementById('bk').onclick = e => { e.preventDefault(); draw(f); };
    document.getElementById('prc').onclick = () => print();
    view.querySelectorAll('.tabs [data-f]').forEach(b => b.onclick = () => cards(b.dataset.f));
  };
  // English Week reading marathon: results for the marathon dates only, and printable certificates
  const marathon = (withAll, Z = MARATHON) => {
    const MARATHON = Z;
    const from = new Date(MARATHON.start + 'T00:00:00+06:00'), to = new Date(Date.parse(MARATHON.end + 'T00:00:00+06:00') + 864e5);
    const M = r.ogrenciler.map(s => { const ev = (s.olaylar || []).filter(o => { const t = new Date(o.z); return t >= from && t < to; }); const x = stat({ ...s, olaylar: ev }, null); return x; }).filter(x => x.yildiz > 0).sort((a, b) => b.yildiz - a.yildiz);
    const C = {}; M.forEach(x => { const c = C[x.sinif || 'Other'] = C[x.sinif || 'Other'] || { sinif: x.sinif || 'Other', y: 0, k: 0, n: 0 }; c.y += x.yildiz; c.k += x.done; c.n++; });
    const CL = Object.values(C).sort((a, b) => b.y - a.y), medal = i => ['🥇', '🥈', '🥉'][i] || (i + 1) + '.';
    const cert = (name, line, award, ico) => '<div class="cert"><div class="cin"><img class="clogo" src="logo.png" alt="Indigo Prime Academy"><div class="cs">' + MARATHON.ctx + '</div><h1>Certificate</h1><p class="cp">This certificate is proudly presented to</p><div class="cn">' + esc(name) + '</div><p class="cp">' + line + '</p><div class="cm"><span>' + ico + '</span>' + award + '</div><p class="cp">' + MARATHON.name + ' · ' + fmtDate(MARATHON.start) + ' – ' + fmtDate(MARATHON.end) + '</p><div class="cf"><div><b>' + fmtDate(MARATHON.end) + '</b><small>Date</small></div><div class="sig"><b>Kamalidin Hodjaev</b><small>Head of English Department</small></div></div></div></div>';
    const certs = CL.slice(0, 3).map((c, i) => cert('Class ' + c.sinif, c.n + ' readers · ' + c.y + ' stars · ' + c.k + ' books', [MARATHON.cup + ' — 1st place', '2nd place', '3rd place'][i], ['🏆', '🥈', '🥉'][i])).join('') +
      M.slice(0, 10).map((x, i) => cert(x.ad, (x.sinif && x.sinif !== 'Other' ? 'Class ' + esc(x.sinif) + ' · ' : '') + x.yildiz + ' stars · ' + x.done + ' books', i < 3 ? ['Best Reader of the School', '2nd Best Reader', '3rd Best Reader'][i] : 'Top 10 Reader', i < 3 ? ['🥇', '🥈', '🥉'][i] : '🌟')).join('') +
      (withAll ? M.slice(10).map(x => cert(x.ad, (x.sinif && x.sinif !== 'Other' ? 'Class ' + esc(x.sinif) + ' · ' : '') + x.yildiz + ' stars · ' + x.done + ' books', MARATHON.part, '📚')).join('') : '');
    const resHtml = CL.map((c, i) => '<div class="rr"><span class="rn">' + medal(i) + ' ' + esc(c.sinif) + '</span><span class="rv">⭐ ' + c.y + '<small>' + c.k + ' 📚 · ' + c.n + ' 👤</small></span></div>').join('');
    view.innerHTML = '<p class="noprint"><a class="back" href="#teacher" id="bk">← Panel</a></p><div class="hero noprint"><h1>' + (MARATHON === COMP ? '🏆 ' : '🏃 ') + MARATHON.name + '</h1><p>' + fmtDate(MARATHON.start) + ' – ' + fmtDate(MARATHON.end) + ' · only stars earned in these days count. ' + (today() < MARATHON.start ? 'It has not started yet.' : today() <= MARATHON.end ? 'It is running now — results change every minute.' : 'Final results.') + '</p></div>' +
      '<div class="noprint"><section class="card"><h2>🏫 Classes</h2>' + (resHtml || '<p class="empty">No stars yet.</p>') + '</section>' +
      '<section class="card"><h2>🌟 Readers (' + M.length + ')</h2><div class="tw"><table class="tb"><thead><tr><th>#</th><th>Student</th><th>Class</th><th>⭐</th><th>✅ Books</th><th>Quiz</th></tr></thead><tbody>' + M.map((x, i) => '<tr><td>' + medal(i) + '</td><td>' + esc(x.avatar || '') + ' ' + esc(x.ad) + '</td><td>' + esc(x.sinif || '') + '</td><td>' + x.yildiz + '</td><td>' + x.done + '</td><td>' + (x.avg == null ? '—' : x.avg + '%') + '</td></tr>').join('') + '</tbody></table></div></section>' +
      '<p class="spk-b">' + (MARATHON === COMP ? '' : '<a class="btn sec" href="#marathon/screen" target="_blank">📺 Big screen (live)</a>') + '<button id="ig" class="btn sec">🖼 Instagram image</button><button id="shr" class="btn sec">📤 Share text</button><button id="mp" class="btn">🖨 Print certificates (' + (Math.min(3, CL.length) + Math.min(10, M.length) + (withAll ? Math.max(0, M.length - 10) : 0)) + ')</button><label class="mall"><input type="checkbox" id="mall"' + (withAll ? ' checked' : '') + '> + a certificate for every participant</label></p></div>' +
      '<div class="mcerts">' + certs + '</div>';
    document.getElementById('bk').onclick = e => { e.preventDefault(); draw(''); };
    document.getElementById('mall').onchange = e => marathon(e.target.checked, Z);
    const shortName = n => { const w = String(n).trim().split(/\s+/); return w[0] + (w[1] ? ' ' + w[1][0] + '.' : ''); };
    const fin = today() > MARATHON.end;
    const txt = (fin ? '🏆 Results' : '📊 Standings') + ' · ' + MARATHON.name + ' (' + fmtDate(MARATHON.start) + ' – ' + fmtDate(MARATHON.end) + ')\n\n🏫 Classes:\n' + CL.slice(0, 5).map((c, i) => medal(i) + ' ' + c.sinif + ' — ⭐ ' + c.y).join('\n') + '\n\n🌟 Top readers:\n' + M.slice(0, 10).map((x, i) => medal(i) + ' ' + shortName(x.ad) + ' (' + (x.sinif || '') + ') — ⭐ ' + x.yildiz).join('\n') + '\n\n📚 arzykulkg.github.io/book';
    document.getElementById('shr').onclick = async () => { if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (e) { if (e.name === 'AbortError') return; } } open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank'); };
    document.getElementById('ig').onclick = () => {          // a 1080×1350 picture for an Instagram post
      if (!M.length) { toast('<b>🏆</b><span>No results yet</span>'); return; }
      const c = document.createElement('canvas'); c.width = 1080; c.height = 1350; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 1350); gr.addColorStop(0, '#0e1840'); gr.addColorStop(1, '#2747c9'); g.fillStyle = gr; g.fillRect(0, 0, 1080, 1350);
      const T = (t, x, y, sz, col, w = 800, al = 'center') => { g.font = w + ' ' + sz + 'px system-ui, -apple-system, Segoe UI, sans-serif'; g.fillStyle = col; g.textAlign = al; g.fillText(t, x, y); };
      T('ENGLISH LIBRARY', 540, 95, 34, '#f7be3c', 800); T(fin ? 'Final results' : 'Standings · ' + fmtDate(today()), 540, 165, 64, '#fff', 900);
      T(MARATHON.name + ' · ' + fmtDate(MARATHON.start) + ' – ' + fmtDate(MARATHON.end), 540, 215, 28, '#c8d7f5', 600);
      const rr = (x, y, w, h, col) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, 22); g.fill(); };
      T('🏫 Classes', 80, 300, 40, '#fff', 800, 'left');
      CL.slice(0, 3).forEach((k, i) => { const x = 80 + i * 315; rr(x, 330, 290, 150, i ? 'rgba(255,255,255,.92)' : '#ffe9a8'); T(['🥇', '🥈', '🥉'][i] + ' ' + k.sinif, x + 145, 395, 44, '#14204a', 900); T('⭐ ' + k.y, x + 145, 450, 34, '#d9800f', 800); });
      T('🌟 Top readers', 80, 560, 40, '#fff', 800, 'left');
      M.slice(0, 10).forEach((x, i) => { const y = 585 + i * 66; rr(80, y, 920, 56, i < 3 ? '#ffe9a8' : 'rgba(255,255,255,.92)'); T(medal(i), 125, y + 40, 30, '#14204a', 800); T(shortName(x.ad), 175, y + 39, 30, '#14204a', 800, 'left'); T(x.sinif || '', 640, y + 39, 26, '#5a6688', 700, 'left'); T('⭐ ' + x.yildiz, 975, y + 39, 30, '#d9800f', 900, 'right'); });
      T('📚 arzykulkg.github.io/book', 540, 1300, 34, '#fff', 800);
      const a = document.createElement('a'); a.download = (fin ? 'results-' : 'standings-') + today() + '.png'; a.href = c.toDataURL('image/png'); a.click();
    };
    document.getElementById('mp').onclick = () => { if (!M.length) { toast('<b>🏃</b><span>No results yet</span>'); return; } document.body.classList.add('printcerts'); print(); setTimeout(() => document.body.classList.remove('printcerts'), 500); };
  };
  if (sub === 'hw') homework(); else if (sub === 'marathon') marathon(true); else if (sub === 'comp') marathon(false, COMP); else draw('');
}

/* ---------- 👑 Premium: IELTS preparation (content comes from the server only for active Premium) ---------- */
let PCAT = null; const PDATA = {};
async function pcat() {
  if (PCAT) return PCAT;
  try { const r = await fetch('premium.json?v=1'); PCAT = await r.json(); } catch (e) { PCAT = { sections: [], price: { month: 300, year: 2500 }, trial: 3, contact: '' }; }
  return PCAT;
}
const ptitle = id => { if (!PCAT) return id; for (const s of PCAT.sections) { const it = s.items.find(x => x.id === id); if (it) return '👑 IELTS · ' + it.t; } return id; };
const premSt = () => LS.get('kt_prem', {});
const isPrem = () => { const p = premSt(); return !!(p.bitis && new Date(p.bitis) > new Date()); };
const isAdm = () => !!LS.get('kt_admin', '');
async function premRefresh(force) {
  if (!online()) return premSt();
  const p = premSt(); if (!force && p.at && Date.now() - p.at < 6e5) return p;
  try { const r = await api('prem', { kod: user.kod }); if (r.ok && r.prem) { r.prem.at = Date.now(); LS.set('kt_prem', r.prem); updHead(); } } catch (e) {}
  return premSt();
}
const dmy = iso => { const d = new Date(iso); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + d.getFullYear(); };
const daysLeft = iso => Math.max(0, Math.ceil((new Date(iso) - Date.now()) / 864e5));
const pres = () => LS.get('kt_pres', {});
function savePres(id, o) { const R = pres(); R[id] = Object.assign(R[id] || {}, o, { at: today() }); LS.set('kt_pres', R); }
function premCard() {
  if (!user) return '';
  const p = premSt();
  if (isPrem()) return '<a class="card place prem on" href="#premium"><span class="pe">👑</span><span><b>Premium · IELTS</b><small>Active until ' + dmy(p.bitis) + ' · ' + daysLeft(p.bitis) + ' days left</small></span><span class="sc">›</span></a>';
  return '<a class="card place prem" href="#premium"><span class="pe">👑</span><span><b>Premium: IELTS preparation</b><small>Reading · Listening · Writing · Speaking tests' + (p.denendi ? '' : ' · 3 days free') + '</small></span><span class="sc">›</span></a>';
}
const BAND_R = [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5]];
const BAND_L = [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5]];
function bandOf(raw, n, T) { const x = Math.round(raw / n * 40); for (const [m, b] of T) if (x >= m) return b; return 2; }

async function viewPremium() {
  const C = await pcat();
  const draw = () => {
    const p = premSt(), on = isPrem(), R = pres(), local = !online();
    const wa = 'https://wa.me/996' + String(C.contact || '').replace(/\D/g, '').replace(/^0/, '') + '?text=' + encodeURIComponent('Саламатсызбы! English Library Premium алгым келет.\nОкуучу: ' + user.ad + ', ' + (user.sinif || '') + '\nКод: ' + user.kod);
    view.innerHTML = '<a class="back" href="#">← Books</a>' +
      '<div class="phero"><div class="pcrown">👑</div><div><h1>English Library Premium</h1><p>IELTS preparation · Reading · Listening · Writing · Speaking · Vocabulary</p></div></div>' +
      (on ? '<div class="box pstat on">✅ <b>Your Premium is active</b> until <b>' + dmy(p.bitis) + '</b> · ' + daysLeft(p.bitis) + ' days left</div>'
        : (local ? '<div class="warn">Premium needs an online account. Ask your teacher for a code.</div>' :
          (p.bitis && p.denendi && new Date(p.bitis) < new Date() ? '<div class="box pstat">⏳ Your Premium has ended (' + dmy(p.bitis) + '). Renew it to keep practising.</div>' : '') +
          '<div class="pprice"><div class="pp"><b>' + C.price.month + ' сом</b><small>1 month · 1 ай</small></div><div class="pp best"><span class="ptag">−' + (C.price.month * 12 - C.price.year) + ' сом</span><b>' + C.price.year + ' сом</b><small>1 year · 1 жыл</small></div></div>' +
          (p.denendi ? '' : '<button id="trial" class="btn big ok">🎁 Try ' + C.trial + ' days free</button><p id="te" class="err"></p>') +
          '<div class="box ppay"><h2>💳 Кантип алуу керек? · Как купить?</h2><ol><li>Мугалимге жазыңыз же чалыңыз · Напишите учителю: <b>' + esc(C.contact) + '</b></li><li>Окуучунун кодун айтыңыз · Назовите код ученика: <b class="kod">' + esc(user.kod) + '</b></li><li>Төлөгөндөн кийин Premium ушул жерде ачылат · После оплаты Premium откроется здесь.</li></ol>' +
          '<a class="btn" href="' + wa + '" target="_blank" rel="noopener">💬 WhatsApp</a> <button id="chk" class="btn sec">↻ I have paid — check</button></div>')) +
      '<a class="card place gamesc" href="#pbooks"><span class="pe">📚</span><span><b>Premium books</b><small>500 books A1–C2 · Stories · 🕌 Prophets &amp; Companions</small></span><span class="sc">' + (on ? '›' : '🔒') + '</span></a>' +
      '<a class="card place gamesc" href="#pcols"><span class="pe">🗂</span><span><b>Collections &amp; certificates</b><small>Reading lists by theme · 🎓 Premium certificates</small></span><span class="sc">' + (on ? '›' : '🔒') + '</span></a>' +
      '<a class="card place gamesc" href="#wp"><span class="pe">🔤</span><span><b>Word Power</b><small>Synonyms · Opposites · Strong words · A1→C2 · Collocations · Phrasal verbs · 🇰🇬🇷🇺🇹🇷</small></span><span class="sc">' + (on ? '›' : '🔒') + '</span></a>' +
      '<a class="card place gamesc" href="#games"><span class="pe">🎮</span><span><b>Word games</b><small>Word Match · Spelling Bee · Hangman Balloons · Sentence Builder · Speed Quiz</small></span><span class="sc">' + (on ? '›' : '🔒') + '</span></a>' +
      C.sections.map(s => '<h2 class="psec">' + s.ico + ' ' + esc(s.t) + ' <small>' + s.items.length + '</small></h2><div class="plist">' + s.items.map(it => {
        const r = R[it.id]; const meta = it.band ? 'Band ' + it.band + ' · ' + it.n + ' questions · ' + it.mins + ' min' : it.kind ? it.kind + ' · ' + it.mins + ' min' : it.topic ? 'Part 1 · 2 · 3 · ' + esc(it.topic) : it.n ? it.n + ' words' : '';
        return '<a class="pit' + (on ? '' : ' lock') + (r ? ' did' : '') + '" href="#p/' + it.id + '"><b>' + esc(it.t) + '</b><small>' + meta + '</small>' + (r ? '<span class="pres">' + (r.band ? 'Band ' + r.band : r.s != null ? r.s + '/' + r.n : '✓') + '</span>' : '') + (on ? '' : '<span class="plk">🔒</span>') + '</a>';
      }).join('') + '</div>').join('') +
      '';
    const t = document.getElementById('trial');
    if (t) t.onclick = async () => {
      t.disabled = true; t.textContent = '…';
      try { const r = await api('deneme', { kod: user.kod }); if (r.prem) { r.prem.at = Date.now(); LS.set('kt_prem', r.prem); }
        if (!r.ok) { document.getElementById('te').textContent = r.err === 'used' ? 'The free trial was already used.' : 'Could not start the trial. Try again.'; t.disabled = false; t.textContent = '🎁 Try ' + C.trial + ' days free'; return; }
        toast('<b>👑</b><span>Premium is open for ' + C.trial + ' days!</span>'); updHead(); draw();
      } catch (e) { document.getElementById('te').textContent = 'No connection.'; t.disabled = false; t.textContent = '🎁 Try ' + C.trial + ' days free'; }
    };
    const ck = document.getElementById('chk'); if (ck) ck.onclick = async () => { ck.disabled = true; await premRefresh(true); if (isPrem()) toast('<b>👑</b><span>Premium is active!</span>'); else toast('<b>⏳</b><span>Not active yet — your teacher will turn it on.</span>'); draw(); };
  };
  draw();
  if (online()) { await premRefresh(true); if (location.hash === '#premium') draw(); }
}

async function viewP(id) {
  const C = await pcat(); let item = null, sec = null;
  for (const s of C.sections) { const it = s.items.find(x => x.id === id); if (it) { item = it; sec = s; } }
  const back = '<a class="back" href="#premium">← 👑 Premium</a>';
  if (!item) { view.innerHTML = back + '<p class="empty">Not found.</p>'; return; }
  const lock = () => { view.innerHTML = back + '<div class="box plock"><div class="big">🔒</div><h2>' + sec.ico + ' ' + esc(item.t) + '</h2><p>This is part of <b>👑 Premium</b>.</p><a class="btn big" href="#premium">👑 Open Premium</a></div>'; };
  const adm = isAdm() && !user;
  if (!adm && (!user || !online() || !isPrem())) { lock(); return; }
  let d = PDATA[id];
  if (!d) {
    view.innerHTML = back + '<p class="empty">Loading…</p>';
    let r; try { r = await api('pget', adm ? { admin: LS.get('kt_admin', ''), id } : { kod: user.kod, id }); } catch (e) { view.innerHTML = back + '<p class="empty">No connection. Try again.</p>'; return; }
    if (!r.ok) { if (r.err === 'premium') { const p = premSt(); p.bitis = ''; p.at = 0; LS.set('kt_prem', p); updHead(); lock(); } else view.innerHTML = back + '<p class="empty">' + (r.err === 'missing' ? 'This test is being prepared. Please try later.' : 'Could not open. Try again.') + '</p>'; return; }
    d = PDATA[id] = r.data;
  }
  if (location.hash !== '#p/' + id) return;
  ({ reading: pReading, listening: pListening, w1: pWriting, w2: pWriting, speaking: pSpeaking, vocab: pVocab })[d.type](d, back);
}

/* --- question groups (reading + listening) --- */
const ROM = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
const gnorm = s => String(s || '').toLowerCase().replace(/[£$€.,;:!?"“”]/g, '').replace(/\s+/g, ' ').trim();
function qGroups(groups, start, A) {
  let n = start; const html = groups.map((g, gi) => {
    let h = '<div class="qg"><p class="qi">' + esc(g.instr) + '</p>';
    if (g.type === 'headings') h += '<div class="hdl">' + g.headings.map((x, k) => '<div><b>' + ROM[k] + '</b> ' + esc(x) + '</div>').join('') + '</div>';
    h += g.items.map(it => {
      const q = n++, key = gi + ':' + q;
      let body = '';
      if (g.type === 'tfng' || g.type === 'ynng') { const L = g.type === 'tfng' ? [['T', 'TRUE'], ['F', 'FALSE'], ['NG', 'NOT GIVEN']] : [['Y', 'YES'], ['N', 'NO'], ['NG', 'NOT GIVEN']];
        body = '<p>' + esc(it.q) + '</p><div class="qo">' + L.map(([v, t]) => '<button data-v="' + v + '"' + (A[q] === v ? ' class="on"' : '') + '>' + t + '</button>').join('') + '</div>'; }
      else if (g.type === 'mcq') body = '<p>' + esc(it.q) + '</p><div class="qo col">' + it.o.map((o, k) => '<button data-v="' + k + '"' + (A[q] === String(k) ? ' class="on"' : '') + '><b>' + 'ABCD'[k] + '</b> ' + esc(o) + '</button>').join('') + '</div>';
      else if (g.type === 'headings') body = '<p>Paragraph <b>' + it.p + '</b></p><select data-q="' + q + '"><option value="">—</option>' + g.headings.map((x, k) => '<option value="' + k + '"' + (A[q] === String(k) ? ' selected' : '') + '>' + ROM[k] + '</option>').join('') + '</select>';
      else if (g.type === 'match') body = '<p>' + esc(it.q) + '</p><select data-q="' + q + '"><option value="">—</option>' + g.letters.map(x => '<option' + (A[q] === x ? ' selected' : '') + '>' + x + '</option>').join('') + '</select>';
      else if (g.type === 'gap') { const [a, b] = it.q.split('___'); body = '<p>' + esc(a) + '<input data-q="' + q + '" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(A[q] || '') + '">' + esc(b) + '</p>'; }
      return '<div class="qq" data-q="' + q + '" data-k="' + key + '"><span class="qn">' + q + '</span><div class="qb">' + body + '<div class="qx"></div></div></div>';
    }).join('');
    return h + '</div>';
  }).join('');
  return { html, next: n };
}
function wireQ(root, A, onch) {
  root.querySelectorAll('.qq').forEach(el => {
    const q = +el.dataset.q;
    el.querySelectorAll('.qo button').forEach(b => b.onclick = () => { if (root.classList.contains('checked')) return; A[q] = b.dataset.v; el.querySelectorAll('.qo button').forEach(x => x.classList.toggle('on', x === b)); onch(); });
    el.querySelectorAll('select,input').forEach(i => i.oninput = i.onchange = () => { A[q] = i.value; onch(); });
  });
}
function checkQ(root, groups, start, A) {
  let n = start, ok = 0;
  groups.forEach(g => g.items.forEach(it => {
    const q = n++, v = A[q], el = root.querySelector('.qq[data-q="' + q + '"]');
    let right, show;
    if (g.type === 'tfng' || g.type === 'ynng') { right = v === it.a; show = ({ T: 'TRUE', F: 'FALSE', Y: 'YES', N: 'NO', NG: 'NOT GIVEN' })[it.a]; }
    else if (g.type === 'mcq') { right = v === String(it.a); show = 'ABCD'[it.a] + ' — ' + it.o[it.a]; }
    else if (g.type === 'headings') { right = v === String(it.a); show = ROM[it.a] + ' — ' + g.headings[it.a]; }
    else if (g.type === 'match') { right = v === it.a; show = it.a; }
    else { right = it.a.some(x => gnorm(x) === gnorm(v)); show = it.a[0]; }
    if (right) ok++;
    el.classList.add(right ? 'ok' : 'no');
    el.querySelector('.qx').innerHTML = (right ? '✓ Correct' : '✗ Answer: <b>' + esc(show) + '</b>') + (it.ex ? '<small>' + esc(it.ex) + '</small>' : '');
    el.querySelectorAll('input,select').forEach(i => i.disabled = true);
  }));
  root.classList.add('checked');
  return ok;
}
function timerEl(mins) {
  const el = document.createElement('span'); el.className = 'ptimer'; let left = mins * 60, id = null;
  const show = () => { el.textContent = '⏱ ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); el.classList.toggle('low', left < 120); };
  el.start = () => { if (id) return; id = setInterval(() => { if (!document.body.contains(el)) { clearInterval(id); return; } left = Math.max(0, left - 1); show(); if (!left) { clearInterval(id); toast('<b>⏱</b><span>Time is up!</span>'); } }, 1000); };
  el.stop = () => { clearInterval(id); id = null; };
  show(); return el;
}
function resultBox(ok, n, band, again) {
  return '<div class="box pscore"><div class="big">' + (band >= 6.5 ? '🎉' : band >= 5 ? '👍' : '💪') + ' ' + ok + ' / ' + n + '</div>' + (band ? '<p class="pband">Estimated band <b>' + band + '</b></p><p class="hint">Estimate only: your score is scaled to 40 questions and compared with the usual IELTS conversion.</p>' : '') + '<p><button class="btn sec" id="' + again + '">↻ Try again</button> <a class="btn" href="#premium">More tests →</a></p></div>';
}

function pReading(d, back) {
  const A = {}, total = d.groups.reduce((a, g) => a + g.items.length, 0);
  const Q = qGroups(d.groups, 1, A);
  view.innerHTML = back + '<div class="phd"><h1>📖 ' + esc(d.title) + '</h1><p class="hint">Academic Reading · ' + total + ' questions · about ' + d.mins + ' minutes</p></div>' +
    '<div class="ptabs"><button data-t="p" class="on">📄 Passage</button><button data-t="q">❓ Questions <span id="qc">0/' + total + '</span></button><span id="tm"></span></div>' +
    '<div class="pane" id="pp"><article class="pas">' + d.passage.map(([l, t]) => '<p>' + (l ? '<b class="pl">' + l + '</b> ' : '') + esc(t) + '</p>').join('') + '</article><button class="btn big" id="goq">❓ Go to the questions →</button></div>' +
    '<div class="pane" id="pq" hidden><div id="qs">' + Q.html + '</div><button class="btn big ok" id="chk">✅ Check my answers</button><div id="res"></div></div>';
  const tm = timerEl(d.mins); document.getElementById('tm').appendChild(tm); tm.start();
  const tab = t => { view.querySelectorAll('.ptabs button').forEach(b => b.classList.toggle('on', b.dataset.t === t)); document.getElementById('pp').hidden = t !== 'p'; document.getElementById('pq').hidden = t !== 'q'; window.scrollTo(0, 0); };
  view.querySelectorAll('.ptabs button').forEach(b => b.onclick = () => tab(b.dataset.t));
  document.getElementById('goq').onclick = () => tab('q');
  const qs = document.getElementById('qs'), qc = document.getElementById('qc');
  wireQ(qs, A, () => { qc.textContent = Object.values(A).filter(v => v !== '' && v != null).length + '/' + total; });
  document.getElementById('chk').onclick = e => {
    const answered = Object.values(A).filter(v => v !== '' && v != null).length;
    if (answered < total && !confirm('You answered ' + answered + ' of ' + total + '. Check now?')) return;
    tm.stop(); const ok = checkQ(qs, d.groups, 1, A), band = bandOf(ok, total, BAND_R);
    savePres(d.id, { s: ok, n: total, band }); e.target.remove();
    document.getElementById('res').innerHTML = resultBox(ok, total, band, 'again');
    document.getElementById('again').onclick = () => pReading(d, back);
    document.getElementById('res').scrollIntoView({ behavior: 'smooth' });
  };
}

/* listening: the script is read by the phone's voices (a woman's and a man's voice where the phone has them) */
function voicesFor() {
  const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang) && !BADV.test(v.name) && !(IOS && v.localService === false));
  const F = /Samantha|Karen|Victoria|Zira|Susan|Moira|Tessa|Serena|Fiona|Female|Libby|Sonia|Jenny|Aria|Google US English$/i, M = /Daniel|Alex|Aaron|David|Mark|Male|Rishi|Oliver|Arthur|Guy|Ryan|Thomas|Google UK English Male/i;
  return { f: vs.find(v => F.test(v.name)) || enVoice(), m: vs.find(v => M.test(v.name)) || enVoice(), m2: vs.filter(v => M.test(v.name))[1] || vs.find(v => M.test(v.name)) || enVoice() };
}
function pListening(d, back) {
  const A = {}; let start = 1, tok = 0, plays = {};
  const parts = d.parts.map(p => { const Q = qGroups(p.groups, start, A), s = start; start = Q.next; return { p, html: Q.html, s }; });
  const total = start - 1;
  view.innerHTML = back + '<div class="phd"><h1>🎧 ' + esc(d.title) + '</h1><p class="hint">' + total + ' questions. Read the questions first, then press ▶ and answer while you listen. In the real exam you hear it <b>once</b>.</p></div>' +
    parts.map((x, i) => '<div class="box lpart" data-i="' + i + '"><h2>' + esc(x.p.title) + '</h2><p class="hint">' + esc(x.p.context) + '</p><div class="lctl"><button class="btn lp">▶ Play</button><button class="btn sec ls" hidden>■ Stop</button><span class="lpc"></span></div><div class="lq">' + x.html + '</div><details class="lsc" hidden><summary>📜 Transcript</summary>' + x.p.script.map(([s, t]) => '<p><b>' + esc(s) + ':</b> ' + esc(t) + '</p>').join('') + '</details></div>').join('') +
    '<button class="btn big ok" id="chk">✅ Check my answers</button><div id="res"></div>';
  const V = voicesFor();
  view.querySelectorAll('.lpart').forEach(box => {
    const i = +box.dataset.i, P = d.parts[i], pb = box.querySelector('.lp'), sb = box.querySelector('.ls'), pc = box.querySelector('.lpc');
    const stop = () => { tok++; speechSynthesis.cancel(); pb.hidden = false; sb.hidden = true; };
    pb.onclick = () => {
      view.querySelectorAll('.ls').forEach(b => { if (!b.hidden) b.click(); });
      speechSynthesis.cancel(); const my = ++tok; let k = 0; plays[i] = (plays[i] || 0) + 1; pc.textContent = plays[i] > 1 ? 'played ' + plays[i] + '×' : '';
      pb.hidden = true; sb.hidden = false;
      const next = () => {
        if (my !== tok) return;
        if (k >= P.script.length) { stop(); return; }
        const [s, t] = P.script[k++], kind = (P.voices || {})[s] || 'f';
        const u = new SpeechSynthesisUtterance(t); u.lang = 'en-GB'; const v = V[kind]; if (v) u.voice = v;
        u.pitch = kind === 'f' ? 1.1 : kind === 'm2' ? 0.8 : 0.9; u.rate = rate;
        u.onend = () => setTimeout(next, 450); u.onerror = () => setTimeout(next, 100); speechSynthesis.speak(u);
      };
      next();
    };
    sb.onclick = stop;
    wireQ(box.querySelector('.lq'), A, () => {});
  });
  document.getElementById('chk').onclick = e => {
    tok++; speechSynthesis.cancel(); let ok = 0;
    view.querySelectorAll('.lpart').forEach(box => { const i = +box.dataset.i; ok += checkQ(box.querySelector('.lq'), d.parts[i].groups, parts[i].s, A); box.querySelector('.lsc').hidden = false; box.querySelector('.lctl').hidden = true; });
    const band = bandOf(ok, total, BAND_L); savePres(d.id, { s: ok, n: total, band }); e.target.remove();
    document.getElementById('res').innerHTML = resultBox(ok, total, band, 'again');
    document.getElementById('again').onclick = () => pListening(d, back);
    document.getElementById('res').scrollIntoView({ behavior: 'smooth' });
  };
}

/* writing: chart for Task 1, timer, word count, self-check, model answer, send to the teacher */
function pChart(c) {
  const COL = ['#2f5bd8', '#ff7a1a', '#20a35a', '#c23fa0', '#e2453c', '#8a6d1f'];
  const W = 420, H = 280, L = 34, B = 48, T = 18;
  const leg = '<div class="clg">' + (c.kind === 'pie' ? c.labels : c.series.map(s => s.name)).map((n, k) => '<span><i style="background:' + COL[k % 6] + '"></i>' + esc(n) + '</span>').join('') + '</div>';
  if (c.kind === 'table') return '<div class="chart"><b>' + esc(c.title) + '</b><table class="ctb"><tr><th></th>' + c.series.map(s => '<th>' + esc(s.name) + '</th>').join('') + '</tr>' + c.labels.map((l, i) => '<tr><td>' + esc(l) + '</td>' + c.series.map(s => '<td>' + s.values[i] + '</td>').join('') + '</tr>').join('') + '</table></div>';
  if (c.kind === 'pie') {
    const pie = s => { let a = -Math.PI / 2, out = ''; const tot = s.values.reduce((x, y) => x + y, 0);
      s.values.forEach((v, k) => { const b = a + v / tot * 2 * Math.PI, x1 = 90 + 80 * Math.cos(a), y1 = 90 + 80 * Math.sin(a), x2 = 90 + 80 * Math.cos(b), y2 = 90 + 80 * Math.sin(b), m = (a + b) / 2;
        out += '<path d="M90 90 L' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' A80 80 0 ' + (b - a > Math.PI ? 1 : 0) + ' 1 ' + x2.toFixed(1) + ' ' + y2.toFixed(1) + 'Z" fill="' + COL[k % 6] + '" stroke="#fff" stroke-width="2"/>' + (v >= 5 ? '<text x="' + (90 + 55 * Math.cos(m)).toFixed(1) + '" y="' + (94 + 55 * Math.sin(m)).toFixed(1) + '" text-anchor="middle" fill="#fff" font-size="13" font-weight="800">' + v + '%</text>' : ''); a = b; });
      return '<div class="pie"><svg viewBox="0 0 180 180" width="170" height="170">' + out + '</svg><b>' + esc(s.name) + '</b></div>'; };
    return '<div class="chart"><b>' + esc(c.title) + '</b><div class="pies">' + c.series.map(pie).join('') + '</div>' + leg + '</div>';
  }
  const max = Math.max(...c.series.flatMap(s => s.values)), top = Math.ceil(max / (max > 100 ? 50 : 5)) * (max > 100 ? 50 : 5), y = v => T + (H - T - B) * (1 - v / top), n = c.labels.length, cw = (W - L - 10) / n;
  let g = ''; for (let k = 0; k <= 5; k++) { const v = top * k / 5; g += '<line x1="' + L + '" x2="' + (W - 10) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#d6e2f5"/><text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end" font-size="13" fill="#5f6b8a">' + Math.round(v) + '</text>'; }
  c.labels.forEach((l, i) => { g += '<text x="' + (L + cw * i + cw / 2) + '" y="' + (H - B + 18) + '" text-anchor="middle" font-size="10.5" fill="#5f6b8a">' + esc(l) + '</text>'; });
  if (c.kind === 'bar') { const bw = cw * 0.7 / c.series.length; c.series.forEach((s, j) => s.values.forEach((v, i) => { g += '<rect x="' + (L + cw * i + cw * 0.15 + bw * j) + '" y="' + y(v) + '" width="' + (bw - 2) + '" height="' + (y(0) - y(v)) + '" rx="3" fill="' + COL[j] + '"/>'; })); }
  else c.series.forEach((s, j) => { g += '<polyline fill="none" stroke="' + COL[j] + '" stroke-width="3" points="' + s.values.map((v, i) => (L + cw * i + cw / 2) + ',' + y(v)).join(' ') + '"/>' + s.values.map((v, i) => '<circle cx="' + (L + cw * i + cw / 2) + '" cy="' + y(v) + '" r="4" fill="' + COL[j] + '"/>').join(''); });
  return '<div class="chart"><b>' + esc(c.title) + '</b><svg viewBox="0 0 ' + W + ' ' + H + '" width="100%">' + g + '<text x="8" y="14" font-size="13" fill="#5f6b8a">' + esc(c.unit) + '</text></svg>' + leg + '</div>';
}
function pWriting(d, back) {
  const t1 = d.type === 'w1', min = t1 ? 150 : 250, DR = LS.get('kt_wdraft', {}), sent = (pres()[d.id] || {}).sent;
  const CHK = t1 ? ['I wrote an introduction that paraphrases the question', 'I wrote an overview with the main trends (Overall, …)', 'I compared the data and used numbers correctly', 'I did not give my opinion', 'At least 150 words'] : ['I answered every part of the question', 'My opinion is clear in the introduction and conclusion', 'Each body paragraph has one main idea with an example', 'I used linking words (However, Moreover, In contrast …)', 'At least 250 words'];
  view.innerHTML = back + '<div class="phd"><h1>' + (t1 ? '📊' : '✍️') + ' ' + esc(d.title) + '</h1><p class="hint">Writing Task ' + (t1 ? 1 : 2) + (d.kind && !t1 ? ' · ' + esc(d.kind) : '') + ' · ' + d.mins + ' minutes · at least ' + min + ' words</p></div>' +
    '<div class="box wprompt"><p>' + esc(d.prompt) + '</p>' + (t1 ? pChart(d.chart) : '') + '</div>' +
    '<details class="box"><summary>💡 ' + (t1 ? 'Tips' : 'Plan') + '</summary><ul>' + (t1 ? d.tips : d.plan).map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></details>' +
    '<div class="box"><div class="wtop"><span id="tm"></span><button class="btn sm sec" id="ts">⏱ Start timer</button><span id="wn" class="wn"></span></div>' +
    '<textarea id="wt" rows="14" placeholder="Write your answer here…">' + esc(DR[d.id] || '') + '</textarea>' +
    '<h3>✔️ Check yourself</h3>' + CHK.map((c, k) => '<label class="wck"><input type="checkbox" data-k="' + k + '"> ' + esc(c) + '</label>').join('') +
    '<button class="btn big" id="ws">' + (sent ? '✍️ Send again to my teacher' : '✍️ Send to my teacher') + '</button><p id="we" class="err"></p></div>' +
    '<button class="btn big sec" id="mb">👀 Show the model answer (Band 8–9)</button><div id="mdl"></div>';
  const tm = timerEl(d.mins); document.getElementById('tm').appendChild(tm);
  document.getElementById('ts').onclick = e => { tm.start(); e.target.remove(); };
  const ta = document.getElementById('wt'), wn = document.getElementById('wn');
  const cnt = () => { const n = wordsOf(ta.value).length; wn.textContent = n + ' words'; wn.classList.toggle('ok', n >= min); const D = LS.get('kt_wdraft', {}); D[d.id] = ta.value; LS.set('kt_wdraft', D); };
  ta.oninput = cnt; cnt();
  document.getElementById('mb').onclick = e => {
    e.target.remove();
    document.getElementById('mdl').innerHTML = '<div class="box model"><h2>⭐ Model answer</h2>' + d.model.split('\n\n').map(p => '<p>' + esc(p) + '</p>').join('') + '<h3>Useful phrases</h3><div class="phr">' + d.phrases.map(p => '<span>' + esc(p) + '</span>').join('') + '</div></div>';
  };
  document.getElementById('ws').onclick = async e => {
    const t = ta.value.trim(), n = wordsOf(t).length, er = document.getElementById('we');
    if (n < 40) { er.textContent = 'Please write more first (at least ' + min + ' words in the exam).'; return; }
    if (n < min && !confirm('You have ' + n + ' words. In the exam you need at least ' + min + '. Send anyway?')) return;
    if (!online()) { er.textContent = 'You need the internet to send your writing.'; return; }
    e.target.disabled = true; e.target.textContent = '…';
    try { const r = await api('yaz', { kod: user.kod, kitap: d.id, metin: t.slice(0, 2000) }); if (!r.ok) throw 0; savePres(d.id, { sent: 1, w: n }); toast('<b>✍️</b><span>Sent to your teacher!</span>'); e.target.textContent = '✓ Sent'; }
    catch (x) { er.textContent = 'Could not send. Try again.'; e.target.disabled = false; e.target.textContent = '✍️ Send to my teacher'; }
  };
}

/* speaking: the examiner's voice asks, the phone listens and counts your words and speed */
function recorder(onText) {
  if (!SRC) return null;
  let fin = '', live = true, r; const t0 = Date.now();
  const go = () => { r = new SRC(); curRec = r; r.lang = 'en-US'; r.continuous = true; r.interimResults = true;
    r.onresult = ev => { let inter = ''; for (let k = ev.resultIndex; k < ev.results.length; k++) { if (ev.results[k].isFinal) fin += ev.results[k][0].transcript + ' '; else inter += ev.results[k][0].transcript; } onText(fin + inter); };
    r.onerror = micError; r.onend = () => { if (live && curRec === r) setTimeout(go, 150); };
    try { r.start(); } catch (e) {} };
  go();
  return { stop: () => { live = false; stopRec(); return { text: fin.trim(), secs: (Date.now() - t0) / 1000 }; } };
}
function pSpeaking(d, back) {
  const steps = [];
  d.p1.qs.forEach((q, k) => steps.push({ part: 1, q, last: k === d.p1.qs.length - 1 }));
  steps.push({ part: 2 });
  d.p3.qs.forEach((q, k) => steps.push({ part: 3, q, last: k === d.p3.qs.length - 1 }));
  const res = []; let i = 0, rec = null;
  const hdr = p => '<div class="sbar">' + [1, 2, 3].map(n => '<span class="' + (n === p ? 'on' : n < p ? 'done' : '') + '">Part ' + n + '</span>').join('') + '</div>';
  const nomic = SRC ? '' : '<div class="warn">🎤 This browser cannot listen. Answer aloud anyway (or record yourself with the phone\'s voice recorder) and press Next.</div>';
  const stat = x => x ? '<p class="sst">🗣 ' + wordsOf(x.text).length + ' words · ' + Math.round(x.secs) + ' s · ' + (x.secs > 5 ? Math.round(wordsOf(x.text).length / (x.secs / 60)) : 0) + ' words/min</p>' : '';
  const model = (t, txt) => '<details class="box model"><summary>⭐ ' + t + '</summary>' + txt.split('\n\n').map(p => '<p>' + esc(p) + '</p>').join('') + '</details>';
  const draw = () => {
    if (rec) { rec.stop(); rec = null; } speechSynthesis.cancel();
    if (i >= steps.length) return finish();
    const s = steps[i];
    if (s.part === 2) return part2();
    view.innerHTML = back + '<div class="phd"><h1>🗣 ' + esc(d.title) + '</h1></div>' + hdr(s.part) + nomic +
      '<div class="box sq"><p class="hint">' + (s.part === 1 ? 'Part 1 · ' + esc(d.p1.topic) : 'Part 3 · Discussion') + ' · question ' + (steps.slice(0, i + 1).filter(x => x.part === s.part).length) + '</p><h2>' + esc(s.q) + '</h2><button class="btn sm sec" id="rp">🔊 Listen again</button></div>' +
      '<div class="box"><div id="tr" class="tr">' + (s.part === 1 ? 'Answer in 2–3 sentences.' : 'Give a longer answer: opinion + reason + example.') + '</div><div id="st"></div>' +
      '<p><button class="btn" id="mic">' + (SRC ? '🎤 Answer' : '✓ I answered') + '</button> <button class="btn sec" id="nx">Next →</button></p></div>' +
      (s.last ? model(s.part === 1 ? 'Example answer (question 1)' : 'Example answer (question 1)', s.part === 1 ? d.p1.model : d.p3.model) : '');
    say(s.q);
    document.getElementById('rp').onclick = () => { speechSynthesis.cancel(); say(s.q); };
    const tr = document.getElementById('tr'), mic = document.getElementById('mic');
    mic.onclick = () => {
      if (!SRC) { res[i] = { text: '', secs: 0 }; i++; draw(); return; }
      if (rec) { res[i] = rec.stop(); rec = null; mic.textContent = '🎤 Answer again'; document.getElementById('st').innerHTML = stat(res[i]); return; }
      speechSynthesis.cancel(); tr.textContent = '…'; mic.textContent = '■ Stop'; rec = recorder(t => tr.textContent = t);
    };
    document.getElementById('nx').onclick = () => { if (rec) { res[i] = rec.stop(); rec = null; } i++; draw(); };
  };
  const part2 = () => {
    const p = d.p2; let phase = 'prep', left = 60, tid = null;
    view.innerHTML = back + '<div class="phd"><h1>🗣 ' + esc(d.title) + '</h1></div>' + hdr(2) + nomic +
      '<div class="box cue"><h2>' + esc(p.card) + '</h2><p>You should say:</p><ul>' + p.bullets.map(b => '<li>' + esc(b) + '</li>').join('') + '</ul></div>' +
      '<div class="box"><div class="sclock" id="ck">1:00</div><p class="hint" id="ph">⏳ 1 minute to prepare. Make notes below.</p><textarea id="nt" rows="3" placeholder="Notes…"></textarea><div id="tr" class="tr" hidden></div><div id="st"></div>' +
      '<p><button class="btn" id="go">🎤 Start speaking now</button> <button class="btn sec" id="nx">Next →</button></p></div>' + model('Example answer', p.model);
    say(p.card);
    const ck = document.getElementById('ck'), go = document.getElementById('go'), tr = document.getElementById('tr');
    const tick = () => { left--; ck.textContent = Math.floor(Math.max(0, left) / 60) + ':' + String(Math.max(0, left) % 60).padStart(2, '0'); if (left <= 0) { if (phase === 'prep') speakNow(); else endSpeak(); } };
    tid = setInterval(() => { if (!document.body.contains(ck)) { clearInterval(tid); if (rec) { rec.stop(); rec = null; } return; } tick(); }, 1000);
    const speakNow = () => { phase = 'speak'; left = 120; ck.textContent = '2:00'; ck.classList.add('rec'); document.getElementById('ph').textContent = '🎤 Speak for 1–2 minutes. Cover every point on the card.'; tr.hidden = false; tr.textContent = SRC ? '…' : ''; go.textContent = '■ Finish'; speechSynthesis.cancel(); if (SRC) rec = recorder(t => tr.textContent = t); };
    const endSpeak = () => { clearInterval(tid); if (rec) { res[i] = rec.stop(); rec = null; } else res[i] = { text: '', secs: 120 - left }; ck.classList.remove('rec'); go.remove(); document.getElementById('st').innerHTML = stat(res[i]) + (res[i].secs < 60 ? '<p class="hint">Try to speak for at least 1 minute — 2 minutes is best.</p>' : ''); };
    go.onclick = () => phase === 'prep' ? speakNow() : endSpeak();
    document.getElementById('nx').onclick = () => { clearInterval(tid); if (rec) { res[i] = rec.stop(); rec = null; } i++; draw(); };
  };
  const finish = () => {
    const done = res.filter(Boolean), words = done.reduce((a, x) => a + wordsOf(x.text).length, 0), secs = done.reduce((a, x) => a + x.secs, 0), wpm = secs > 10 ? Math.round(words / (secs / 60)) : 0;
    const p2 = res[steps.findIndex(s => s.part === 2)];
    savePres(d.id, { w: words });
    view.innerHTML = back + '<div class="box pscore"><div class="big">🎉 Mock test finished!</div>' + (SRC && words ? '<p>🗣 <b>' + words + '</b> words · ⏱ ' + Math.round(secs / 60 * 10) / 10 + ' min · <b>' + wpm + '</b> words/min</p>' : '') +
      '<ul class="stips">' + (SRC && words ? [wpm && wpm < 90 ? 'Your speed is slow — practise speaking without long pauses.' : wpm > 170 ? 'You speak fast — slow down a little so every word is clear.' : wpm ? 'Good speaking speed (100–160 words/min is natural).' : '', p2 && p2.secs < 60 ? 'In Part 2 try to speak for the full 2 minutes.' : p2 ? 'Good: you kept talking in Part 2.' : ''].filter(Boolean).map(x => '<li>' + x + '</li>').join('') : '') +
      '<li>Give reasons and examples: “because…”, “for example…”, “in my experience…”.</li><li>Use a range of tenses and some less common words from 🔤 Topic vocabulary.</li></ul>' +
      '<p><button class="btn sec" id="again">↻ Try again</button> <a class="btn" href="#premium">More tests →</a></p></div>';
    document.getElementById('again').onclick = () => pSpeaking(d, back);
  };
  draw();
}

/* vocabulary: cards with translation, a quiz and spelling */
function pVocab(d, back) {
  let lang = LS.get('kt_wlang', 'ky'), mode = 'cards';
  const tix = () => ({ ky: 3, ru: 4, tr: 5 })[lang] || 3;
  const W = d.words;
  const draw = () => {
    view.innerHTML = back + '<div class="phd"><h1>🔤 ' + esc(d.title) + '</h1><p class="hint">' + W.length + ' IELTS words · tap 🔊 to hear</p></div>' +
      '<div class="ptabs"><button data-m="cards"' + (mode === 'cards' ? ' class="on"' : '') + '>📇 Cards</button><button data-m="quiz"' + (mode === 'quiz' ? ' class="on"' : '') + '>✅ Quiz</button><button data-m="spell"' + (mode === 'spell' ? ' class="on"' : '') + '>⌨️ Spelling</button><span class="plang">' + [['ky', 'KG'], ['ru', 'RU'], ['tr', 'TR']].map(([l, t]) => '<button data-l="' + l + '"' + (l === lang ? ' class="on"' : '') + '>' + t + '</button>').join('') + '</span></div><div id="vb"></div>';
    view.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });
    view.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { lang = b.dataset.l; LS.set('kt_wlang', lang); draw(); });
    const vb = document.getElementById('vb');
    if (mode === 'cards') {
      vb.innerHTML = W.map((w, k) => '<div class="box vw"><div class="vh"><b>' + esc(w[0]) + '</b><button class="btn sm sec" data-s="' + k + '">🔊</button></div><p class="vt">' + [['🇰🇬', w[3]], ['🇷🇺', w[4]], ['🇹🇷', w[5]]].filter(x => x[1]).map(x => x[0] + ' ' + esc(x[1])).join('<br>') + '</p><p>' + esc(w[1]) + '</p><p class="vx">“' + esc(w[2]) + '”</p></div>').join('');
      vb.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { speechSynthesis.cancel(); const w = W[+b.dataset.s]; say(w[0] + '. ' + w[2]); });
    } else quiz(vb, mode === 'spell');
  };
  const quiz = (vb, spell) => {
    const order = W.map((_, k) => k).sort(() => Math.random() - 0.5).slice(0, 10); let n = 0, ok = 0;
    const next = () => {
      if (n >= order.length) { const best = Math.max(ok, (pres()[d.id] || {}).s || 0); savePres(d.id, { s: best, n: 10 }); vb.innerHTML = '<div class="box pscore"><div class="big">' + (ok >= 8 ? '🎉' : '💪') + ' ' + ok + ' / ' + order.length + '</div><p><button class="btn sec" id="ag">↻ Again</button></p></div>'; document.getElementById('ag').onclick = () => quiz(vb, spell); return; }
      const w = W[order[n]];
      if (spell) {
        vb.innerHTML = '<div class="box vq"><p class="hint">' + (n + 1) + ' / 10 · Listen and write the word</p><button class="btn" id="hs">🔊 Listen</button><p class="vt">' + [['🇰🇬', w[3]], ['🇷🇺', w[4]], ['🇹🇷', w[5]]].filter(x => x[1]).map(x => x[0] + ' ' + esc(x[1])).join('<br>') + '</p><input id="si" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type the English word"><button class="btn ok" id="sc">Check</button><p id="sr"></p></div>';
        const hs = () => { speechSynthesis.cancel(); say(w[0]); }; hs(); document.getElementById('hs').onclick = hs;
        const si = document.getElementById('si'); si.focus();
        const check = () => { const good = gnorm(si.value) === gnorm(w[0]); if (good) ok++; document.getElementById('sr').innerHTML = good ? '✓ Correct!' : '✗ <b>' + esc(w[0]) + '</b>'; document.getElementById('sc').remove(); si.disabled = true; n++; setTimeout(next, good ? 900 : 1800); };
        document.getElementById('sc').onclick = check; si.onkeydown = e => { if (e.key === 'Enter') check(); };
      } else {
        const opts = [order[n]].concat(W.map((_, k) => k).filter(k => k !== order[n]).sort(() => Math.random() - 0.5).slice(0, 3)).sort(() => Math.random() - 0.5);
        vb.innerHTML = '<div class="box vq"><p class="hint">' + (n + 1) + ' / 10 · Which word means…</p><h2>' + esc(w[1]) + '</h2><div class="qo col">' + opts.map(k => '<button data-k="' + k + '">' + esc(W[k][0]) + '</button>').join('') + '</div></div>';
        vb.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const good = +b.dataset.k === order[n]; if (good) ok++; b.classList.add(good ? 'ok' : 'no'); vb.querySelector('[data-k="' + order[n] + '"]').classList.add('ok'); vb.querySelectorAll('[data-k]').forEach(x => x.disabled = true); speechSynthesis.cancel(); say(w[0]); n++; setTimeout(next, good ? 900 : 1700); });
      }
    };
    next();
  };
  draw();
}

/* ---------- 🎮 Premium games: words and sentences come from the library's books, by level ---------- */
const GAMES = [
  ['match', '🧩', 'Word Match', 'Match 6 English words with their meaning'],
  ['bee', '🐝', 'Spelling Bee', 'Listen and spell the word · 3 lives'],
  ['balloon', '🎈', 'Hangman Balloons', 'Guess the word letter by letter before the balloons pop'],
  ['builder', '🧱', 'Sentence Builder', 'Put the words in the right order'],
  ['speed', '⚡', 'Speed Quiz', '60 seconds · as many words as you can']
];
const gbest = () => LS.get('kt_gbest', {});
function setBest(k, v) { const B = gbest(); const key = k + ':' + gLevel(); if (!(B[key] >= v)) { B[key] = v; LS.set('kt_gbest', B); return true; } return false; }
const gLevel = () => LS.get('kt_glv', LS.get('kt_lv', 'A1'));
const shuf = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
async function gWords(lv) {
  const bs = await loadLevel(lv), seen = {}, out = [], ix = ({ tr: 0, ru: 1, ky: 2 })[LS.get('kt_wlang', 'ky')] ?? 2;
  bs.forEach(b => { for (const k in (b.g || {})) { const w = k.toLowerCase(); if (seen[w] || !/^[a-z]{3,12}$/.test(w)) continue; const t = String(b.g[k]).split('|')[ix]; if (!t) continue; seen[w] = 1; out.push({ w, t }); } });
  return out;
}
async function gSentences(lv) {
  const bs = await loadLevel(lv), out = [];
  bs.forEach(b => (String(b.x).replace(/\n+/g, ' ').match(/[^.!?]+[.!?]/g) || []).forEach(s => { s = s.trim(); const n = s.split(/\s+/).length; if (n >= 4 && n <= (lv < 'B1' ? 8 : 11) && !/["“”':;()—–-]/.test(s)) out.push(s); }));
  return out;
}
const gHead = (ico, t, extra) => '<a class="back" href="#games">← 🎮 Games</a><div class="phd"><h1>' + ico + ' ' + esc(t) + '</h1></div><div class="gbar"><span class="glv">Level <b>' + gLevel() + '</b></span>' + (extra || '') + '</div>';
function gEnd(k, score, total, again, note) {
  const rec = setBest(k, score);
  view.querySelector('#gb').innerHTML = '<div class="box pscore"><div class="big">' + ((total ? score / total : score / 12) >= 0.8 ? '🏆' : (total ? score / total : score / 12) >= 0.5 ? '🎉' : '💪') + ' ' + score + (total ? ' / ' + total : '') + '</div>' + (rec && score ? '<p class="pband">🥇 New best score!</p>' : '<p class="hint">Best: ' + (gbest()[k + ':' + gLevel()] || 0) + '</p>') + (note || '') + '<p><button class="btn" id="ga">↻ Play again</button> <a class="btn sec" href="#games">Other games</a></p></div>';
  document.getElementById('ga').onclick = again;
}
async function viewGames() {
  if (!isPrem()) { view.innerHTML = '<a class="back" href="#premium">← 👑 Premium</a><div class="box plock"><div class="big">🎮🔒</div><h2>Games are part of 👑 Premium</h2><p>Word Match · Spelling Bee · Hangman Balloons · Sentence Builder · Speed Quiz</p><a class="btn big" href="#premium">👑 Open Premium</a></div>'; return; }
  const lv = gLevel(), B = gbest();
  view.innerHTML = '<a class="back" href="#premium">← 👑 Premium</a><div class="phd"><h1>🎮 Word games</h1><p class="hint">Words come from the books of your level. Choose a level:</p></div>' +
    (npc ? '<div class="glvs pser">' + [['all', '📚 All'], ['st', '📖 Stories'], ['pc', '🕌 Prophets & Companions']].map(x => '<button data-s="' + x[0] + '"' + (x[0] === ser ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</div>' : '') +
    '<div class="glvs">' + LEVELS.map(l => '<button data-l="' + l + '"' + (l === lv ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div>' +
    '<div class="ggrid">' + GAMES.map(([k, i, t, d]) => '<a class="gcard" href="#game/' + k + '"><span class="gi">' + i + '</span><b>' + t + '</b><small>' + d + '</small>' + (B[k + ':' + lv] ? '<span class="gbs">🥇 ' + B[k + ':' + lv] + '</span>' : '') + '</a>').join('') + '</div>';
  view.querySelectorAll('.glvs button').forEach(b => b.onclick = () => { LS.set('kt_glv', b.dataset.l); viewGames(); });
}
async function viewGame(k) {
  if (!isPrem()) { viewGames(); return; }
  const G = GAMES.find(g => g[0] === k); if (!G) { location.hash = '#games'; return; }
  view.innerHTML = gHead(G[1], G[2]) + '<div id="gb"><p class="empty">Loading…</p></div>';
  const lv = gLevel();
  if (k === 'builder') { const S = await gSentences(lv); if (S.length < 5) { view.querySelector('#gb').innerHTML = '<p class="empty">Not enough sentences at this level.</p>'; return; } return gBuilder(S); }
  const W = await gWords(lv); if (W.length < 12) { view.querySelector('#gb').innerHTML = '<p class="empty">Not enough words at this level.</p>'; return; }
  ({ match: gMatch, bee: gBee, balloon: gBalloon, speed: gSpeed })[k](W);
}
function gMatch(W) {
  let round = 0, ok = 0, miss = 0; const ROUNDS = 3, t0 = Date.now();
  const gb = view.querySelector('#gb');
  const next = () => {
    if (round >= ROUNDS) { const secs = Math.round((Date.now() - t0) / 1000), score = Math.max(0, 18 - miss); return gEnd('match', score, 18, () => gMatch(W), '<p class="hint">⏱ ' + secs + ' s · ' + miss + ' mistakes</p>'); }
    const set = shuf(W).slice(0, 6), L = shuf(set), R = shuf(set); let sel = null, left = 6;
    gb.innerHTML = '<p class="hint">Round ' + (round + 1) + ' / ' + ROUNDS + ' · tap a word, then its meaning</p><div class="mgrid"><div>' + L.map(x => '<button class="mt en" data-w="' + esc(x.w) + '">' + esc(x.w) + '</button>').join('') + '</div><div>' + R.map(x => '<button class="mt tr" data-w="' + esc(x.w) + '">' + esc(x.t) + '</button>').join('') + '</div></div>';
    gb.querySelectorAll('.mt').forEach(b => b.onclick = () => {
      if (b.disabled) return;
      if (!sel || sel.classList.contains(b.classList.contains('en') ? 'en' : 'tr')) { gb.querySelectorAll('.mt.sel').forEach(x => x.classList.remove('sel')); sel = b; b.classList.add('sel'); if (b.classList.contains('en')) { speechSynthesis.cancel(); say(b.dataset.w); } return; }
      if (sel.dataset.w === b.dataset.w) { [sel, b].forEach(x => { x.classList.remove('sel'); x.classList.add('ok'); x.disabled = true; }); ok++; sel = null; if (--left === 0) { round++; setTimeout(next, 500); } }
      else { miss++; const a = sel; [a, b].forEach(x => x.classList.add('no')); setTimeout(() => [a, b].forEach(x => x.classList.remove('no', 'sel')), 500); sel = null; }
    });
  };
  next();
}
function gBee(W) {
  const list = shuf(W); let i = 0, score = 0, lives = 3;
  const gb = view.querySelector('#gb');
  const next = () => {
    if (lives <= 0 || i >= list.length) return gEnd('bee', score, 0, () => gBee(W), '<p class="hint">You spelled ' + score + ' words correctly.</p>');
    const w = list[i++];
    gb.innerHTML = '<div class="box vq"><p class="hint">' + '❤️'.repeat(lives) + '🤍'.repeat(3 - lives) + ' · score <b>' + score + '</b></p><button class="btn big" id="hs">🔊 Listen</button><p class="vt">' + esc(w.t) + '</p><input id="si" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="type the word"><button class="btn ok" id="sc">Check</button> <button class="btn sec" id="sl">🐢 Slowly</button><p id="sr"></p></div>';
    const hs = slow => { speechSynthesis.cancel(); if (slow) { const u = new SpeechSynthesisUtterance(w.w.split('').join(' ')); u.lang = 'en-US'; const v = enVoice(); if (v) u.voice = v; u.rate = 0.7; speechSynthesis.speak(u); } else say(w.w); };
    hs(); document.getElementById('hs').onclick = () => hs(); document.getElementById('sl').onclick = () => { hs(false); setTimeout(() => say(w.w), 900); };
    const si = document.getElementById('si'); si.focus();
    const check = () => { const good = si.value.trim().toLowerCase() === w.w; if (good) score++; else lives--; document.getElementById('sr').innerHTML = good ? '✓ Correct!' : '✗ <b>' + esc(w.w) + '</b>'; si.disabled = true; document.getElementById('sc').remove(); setTimeout(next, good ? 800 : 1800); };
    document.getElementById('sc').onclick = check; si.onkeydown = e => { if (e.key === 'Enter') check(); };
  };
  next();
}
function gBalloon(W) {
  const list = shuf(W.filter(x => x.w.length >= 4 && x.w.length <= 10)); let i = 0, score = 0, played = 0;
  const gb = view.querySelector('#gb'), COLS = ['#ff5a5f', '#ffb400', '#2f5bd8', '#20a35a', '#c23fa0', '#ff7a1a'];
  const round = () => {
    if (played >= 8) return gEnd('balloon', score, 8, () => gBalloon(W));
    const w = list[i++ % list.length]; let left = 6; const got = new Set(), tried = new Set();
    const draw = () => {
      const done = [...w.w].every(c => got.has(c)), lost = left <= 0;
      gb.innerHTML = '<p class="hint">Word ' + (played + 1) + ' / 8 · score <b>' + score + '</b></p><div class="balloons">' + COLS.map((c, k) => '<span class="bl' + (k >= left ? ' pop' : '') + '" style="--c:' + c + '"></span>').join('') + '</div>' +
        '<p class="vt" style="text-align:center">' + esc(w.t) + '</p><div class="hword">' + [...w.w].map(c => '<span>' + (got.has(c) || lost ? c : '') + '</span>').join('') + '</div>' +
        (done || lost ? '<p class="hres">' + (done ? '🎉 Well done!' : '💥 The word was <b>' + esc(w.w) + '</b>') + '</p><p style="text-align:center"><button class="btn" id="nx">Next →</button></p>' :
          '<div class="kbd">' + 'qwertyuiopasdfghjklzxcvbnm'.split('').map(c => '<button data-c="' + c + '"' + (tried.has(c) ? ' disabled class="' + (got.has(c) ? 'ok' : 'no') + '"' : '') + '>' + c + '</button>').join('') + '</div>');
      if (done || lost) { speechSynthesis.cancel(); say(w.w); document.getElementById('nx').onclick = () => { played++; if (done) score++; round(); }; return; }
      gb.querySelectorAll('.kbd button').forEach(b => b.onclick = () => { const c = b.dataset.c; tried.add(c); if (w.w.includes(c)) got.add(c); else left--; draw(); });
    };
    draw();
  };
  round();
}
function gBuilder(S) {
  const list = shuf(S); let i = 0, score = 0; const N = 8;
  const gb = view.querySelector('#gb');
  const next = () => {
    if (i >= N) return gEnd('builder', score, N, () => gBuilder(S));
    const s = list[i++], end = s.slice(-1), words = s.slice(0, -1).split(/\s+/), pool = shuf(words.map((w, k) => ({ w, k }))); const pick = [];
    if (pool.map(x => x.k).join() === words.map((_, k) => k).join()) pool.reverse();
    const draw = res => {
      gb.innerHTML = '<p class="hint">' + i + ' / ' + N + ' · score <b>' + score + '</b> · tap the words in order</p><div class="sline">' + (pick.length ? pick.map((x, k) => '<button data-k="' + k + '" class="sw on">' + esc(x.w) + '</button>').join('') : '<span class="hint">…</span>') + '<b>' + end + '</b></div>' +
        '<div class="spool">' + pool.map((x, k) => pick.includes(x) ? '' : '<button data-p="' + k + '" class="sw">' + esc(x.w) + '</button>').join('') + '</div>' + (res || '');
      if (res) return;
      gb.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { pick.push(pool[+b.dataset.p]); if (pick.length === words.length) { const good = pick.map(x => x.w).join(' ') === words.join(' '); if (good) score++; speechSynthesis.cancel(); say(s); draw('<p class="hres">' + (good ? '✓ Correct!' : '✗ ' + esc(s)) + '</p><p style="text-align:center"><button class="btn" id="nx">Next →</button></p>'); document.getElementById('nx').onclick = next; } else draw(); });
      gb.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { pick.splice(+b.dataset.k, 1); draw(); });
    };
    draw();
  };
  next();
}
function gSpeed(W) {
  let score = 0, left = 60, n = 0; const gb = view.querySelector('#gb');
  gb.innerHTML = '<div class="box vq"><p>Choose the right meaning as fast as you can.<br>✓ +1 · ✗ −2 seconds</p><button class="btn big ok" id="go">⚡ Start</button></div>';
  document.getElementById('go').onclick = () => {
    const tid = setInterval(() => { if (!document.body.contains(gb)) { clearInterval(tid); return; } left--; const t = document.getElementById('tl'); if (t) t.textContent = '⏱ ' + Math.max(0, left); if (left <= 0) { clearInterval(tid); gEnd('speed', score, 0, () => gSpeed(W), '<p class="hint">' + n + ' answers in 60 seconds</p>'); } }, 1000);
    const q = () => {
      const w = W[Math.floor(Math.random() * W.length)], opts = shuf([w].concat(shuf(W.filter(x => x.w !== w.w)).slice(0, 3)));
      gb.innerHTML = '<div class="box vq"><p class="spd"><span id="tl">⏱ ' + left + '</span> · ⭐ <b>' + score + '</b></p><h2>' + esc(w.w) + '</h2><div class="qo col">' + opts.map(o => '<button data-w="' + esc(o.w) + '">' + esc(o.t) + '</button>').join('') + '</div></div>';
      gb.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { if (left <= 0) return; n++; const good = b.dataset.w === w.w; if (good) score++; else left = Math.max(0, left - 2); b.classList.add(good ? 'ok' : 'no'); setTimeout(() => { if (left > 0) q(); }, good ? 250 : 600); });
    };
    q();
  };
}


let PBCAT = null;
async function pbcat() { if (PBCAT) return PBCAT; try { const r = await fetch('premium-books.json?v=51'); PBCAT = await r.json(); } catch (e) { PBCAT = []; } return PBCAT; }
async function viewPBooks() {
  const C = await pbcat(), on = isPrem(), lv = LS.get('kt_pblv', LS.get('kt_lv', 'A1'));
  const ser = LS.get('kt_pbser', 'all'), inS = b => ser === 'all' || (ser === 'pc' ? b.s === 'pc' : b.s !== 'pc');
  const by = {}; LEVELS.forEach(l => by[l] = C.filter(b => b.l === l && inS(b)));
  const list = by[lv] || [], npc = C.filter(b => b.s === 'pc').length;
  view.innerHTML = '<a class="back" href="#premium">← 👑 Premium</a><div class="phd"><h1>📚 Premium books</h1><p class="hint">New original stories and stories of the Prophets &amp; Companions, different from the free library. Every book: 🎧 Listen → 📖 Read → ✅ Quiz.' + (on ? '' : ' <b>🔒 Open Premium to read them.</b>') + '</p></div>' +
    (npc ? '<div class="glvs pser">' + [['all', '📚 All'], ['st', '📖 Stories'], ['pc', '🕌 Prophets & Companions']].map(x => '<button data-s="' + x[0] + '"' + (x[0] === ser ? ' class="on"' : '') + '>' + x[1] + '</button>').join('') + '</div>' : '') +
    '<div class="glvs">' + LEVELS.map(l => '<button data-l="' + l + '"' + (l === lv ? ' class="on"' : '') + '>' + l + ' <small>' + by[l].length + '</small></button>').join('') + '</div>' +
    (list.length ? '<div class="list">' + list.map(b => '<a class="card2' + (isDone(prog[b.id]) ? ' done' : '') + (on ? '' : ' plk2') + '" href="' + (on ? '#book/' + b.id : '#premium') + '">' + cover(b) + '<div class="cb"><span class="lvl ' + b.l + '">' + b.l + '</span>' + (on ? acts(prog[b.id]) : '<span>🔒</span>') + '<small>' + b.w + ' words</small></div></a>').join('') + '</div>' : '<div class="box psoon"><h2>🔜 Coming soon</h2><p>New ' + lv + ' books are being written. More books are being written.</p></div>');
  view.querySelectorAll('.glvs button').forEach(b => b.onclick = () => { if (b.dataset.s) LS.set('kt_pbser', b.dataset.s); else LS.set('kt_pblv', b.dataset.l); viewPBooks(); });
}
let PCOLS = null;
async function pcols() { if (PCOLS) return PCOLS; try { const r = await fetch('premium-collections.json?v=1'); PCOLS = await r.json(); } catch (e) { PCOLS = []; } return PCOLS; }
const PLV_N = 25;
function colStat(c) { const d = c.b.filter(id => isDone(prog[id])).length; return { d, n: c.b.length, full: d >= c.b.length }; }
function lvStat(C, l) { const ids = C.filter(b => b.l === l).map(b => b.id), d = ids.filter(id => isDone(prog[id])).length; return { d, n: PLV_N, full: d >= PLV_N }; }
function plockBox(t) { return '<a class="back" href="#premium">← 👑 Premium</a><div class="box plock"><div class="big">🗂🔒</div><h2>' + t + ' are part of 👑 Premium</h2><a class="btn big" href="#premium">👑 Open Premium</a></div>'; }
async function viewPCols() {
  if (!isPrem()) { view.innerHTML = plockBox('Collections & certificates'); return; }
  const [K, C] = await Promise.all([pcols(), pbcat()]), done = K.filter(c => colStat(c).full).length;
  view.innerHTML = '<a class="back" href="#premium">← 👑 Premium</a><div class="phd"><h1>🗂 Collections</h1><p class="hint">Reading lists by theme. Finish every book in a collection (🎧 Listen · 📖 Read · ✅ Quiz 3+) to earn a 🎓 Premium certificate. · Темалар боюнча жыйнактар: баарын окуп бүтсөң — сертификат.</p></div>' +
    '<div class="box pstat on">🎓 <b>' + done + ' of ' + K.length + '</b> collection certificates earned</div>' +
    '<div class="cols">' + K.map(c => { const s = colStat(c); return '<a class="card colc' + (s.full ? ' got' : '') + '" href="#pcol/' + c.id + '"><span class="ce">' + c.e + '</span><span class="ct"><b>' + esc(c.t) + '</b><small>' + esc(c.k) + '</small><span class="bar"><span style="width:' + Math.round(s.d / s.n * 100) + '%"></span></span><small>' + s.d + ' / ' + s.n + ' books' + (s.full ? ' · 🎓 certificate' : '') + '</small></span></a>'; }).join('') + '</div>' +
    '<h2 class="psec">🎓 Level certificates <small>read ' + PLV_N + ' Premium books of one level</small></h2><div class="cols">' + LEVELS.map(l => { const s = lvStat(C, l); return '<a class="card colc' + (s.full ? ' got' : '') + '" href="' + (s.full ? '#pcert/lv-' + l : '#pbooks') + '"><span class="ce"><span class="lvl ' + l + '">' + l + '</span></span><span class="ct"><b>Premium Reader ' + l + '</b><span class="bar"><span style="width:' + Math.min(100, Math.round(s.d / s.n * 100)) + '%"></span></span><small>' + Math.min(s.d, s.n) + ' / ' + s.n + (s.full ? ' · 🖨 certificate' : '') + '</small></span></a>'; }).join('') + '</div>';
}
async function viewPCol(id) {
  if (!isPrem()) { view.innerHTML = plockBox('Collections'); return; }
  const [K, C] = await Promise.all([pcols(), pbcat()]), c = K.find(x => x.id === id);
  if (!c) { view.innerHTML = '<a class="back" href="#pcols">← Collections</a><p>Not found.</p>'; return; }
  const s = colStat(c), by = {}; C.forEach(b => by[b.id] = b);
  view.innerHTML = '<a class="back" href="#pcols">← 🗂 Collections</a><div class="phd"><h1>' + c.e + ' ' + esc(c.t) + '</h1><p class="hint">' + esc(c.k) + ' · ' + s.d + ' / ' + s.n + ' books finished</p><span class="bar"><span style="width:' + Math.round(s.d / s.n * 100) + '%"></span></span></div>' +
    (s.full ? '<div class="box pstat on">🎓 <b>Collection complete!</b> <a class="btn sm" href="#pcert/' + c.id + '">🖨 Certificate</a></div>' : '') +
    '<div class="list">' + c.b.filter(i => by[i]).map(i => { const b = by[i]; return '<a class="card2' + (isDone(prog[i]) ? ' done' : '') + '" href="#book/' + i + '">' + cover(b) + '<div class="cb"><span class="lvl ' + b.l + '">' + b.l + '</span>' + acts(prog[i]) + '<small>' + b.w + ' words</small></div></a>'; }).join('') + '</div>';
}
async function viewPCert(id) {
  const back = '<a class="back" href="#pcols">← 🗂 Collections</a>';
  if (!isPrem()) { view.innerHTML = plockBox('Premium certificates'); return; }
  const [K, C] = await Promise.all([pcols(), pbcat()]);
  let title, sub, ico, ok;
  if (id.startsWith('lv-')) { const l = id.slice(3), s = lvStat(C, l); ok = LEVELS.includes(l) && s.full; title = 'Premium Reader ' + l; sub = 'for reading ' + PLV_N + ' Premium books at level ' + l + ' (CEFR)'; ico = '📚'; }
  else { const c = K.find(x => x.id === id); ok = c && colStat(c).full; if (c) { title = c.t; sub = 'for completing the collection of ' + c.b.length + ' books: listening, reading and quizzes'; ico = c.e; } }
  if (!ok) { view.innerHTML = back + '<p>This certificate is not earned yet.</p>'; return; }
  const dk = 'kt_pcert', D = LS.get(dk, {}); if (!D[id]) { D[id] = today(); LS.set(dk, D); }
  view.innerHTML = '<p class="noprint">' + back + ' <button id="pr" class="btn">🖨 Print / Save as PDF</button></p>' +
    '<div class="cert pcert"><div class="cin"><img class="clogo" src="logo.png" alt="Indigo Prime Academy"><div class="cs">👑 Premium · English Library</div><h1>Certificate of Excellence</h1><p class="cp">This certificate is proudly presented to</p>' +
    '<div class="cn">' + esc(user.ad) + '</div><p class="cp">' + (user.sinif && user.sinif !== 'Other' ? 'Class ' + esc(user.sinif) + ' · ' : '') + esc(sub) + '</p>' +
    '<div class="cm"><span>' + ico + '</span>' + esc(title) + '</div><p class="cp">No. ' + esc(String(user.kod || '').toUpperCase()) + '-' + esc(id.toUpperCase()) + '</p>' +
    '<div class="cf"><div><b>' + esc(fmtDate(D[id])) + '</b><small>Date</small></div><div class="sig"><b>Kamalidin Hodjaev</b><small>English teacher</small></div></div></div></div>';
  document.getElementById('pr').onclick = () => print();
}
/* ---------- 🔤 Word Power (Premium): synonyms · opposites · strong words · A1→C2 ladder ---------- */
let WPD = null;
async function wpData() {
  if (WPD) return WPD; if (!user || !online()) return null;
  try {
    const [r, r2] = await Promise.all([api('pget', { kod: user.kod, id: 'wp' }), api('pget', { kod: user.kod, id: 'wp2' }).catch(() => ({}))]);
    if (r.ok) WPD = Object.assign({}, r.data, r2 && r2.ok ? r2.data : {}); else if (r.err === 'premium') { const p = premSt(); p.bitis = ''; p.at = 0; LS.set('kt_prem', p); updHead(); }
  } catch (e) {}
  return WPD;
}
const WPM = { syn: ['🔁', 'Stop saying…', 'Synonyms · синонимдер', 'STOP SAYING'], ant: ['↔️', 'Opposites', 'Antonyms · антонимдер', 'OPPOSITES'], str: ['💪', 'Strong words', 'very hungry → starving · күчтүү сөздөр', 'DON\'T SAY · SAY'], lad: ['🪜', 'Level ladder A1 → C2', 'the same idea, level by level · деңгээл тепкичи', 'LEVEL UP'], col: ['🧩', 'Collocations', 'make a decision, do homework · сөз айкаштары', 'WORDS THAT GO WITH'], phv: ['🚀', 'Phrasal verbs', 'give up, look after · фразалык этиштер', 'PHRASAL VERBS'] };
const wpLang = () => { const l = LS.get('kt_wlang', 'ky'); return { tr: 0, ru: 1, ky: 2 }[l] ?? 2; };
const wpMean = m => { const a = String(m || '').split('|'); return a[wpLang()] || a[2] || ''; };
const m3 = m => { const a = String(m || '').split('|'); return '<span class="m3">' + [['🇰🇬', a[2]], ['🇷🇺', a[1]], ['🇹🇷', a[0]]].filter(x => x[1]).map(x => '<i>' + x[0] + ' ' + esc(x[1]) + '</i>').join('') + '</span>'; };
const m3t = m => { const a = String(m || '').split('|'); return [a[2], a[1], a[0]].filter(Boolean).join(' · '); };
const wpFlags = () => '<div class="wpl">' + [['ky', '🇰🇬'], ['ru', '🇷🇺'], ['tr', '🇹🇷']].map(([k, f]) => '<button data-lg="' + k + '"' + (LS.get('kt_wlang', 'ky') === k ? ' class="on"' : '') + '>' + f + '</button>').join('') + '</div>';
function wpLock() { view.innerHTML = '<a class="back" href="#premium">← 👑 Premium</a><div class="box plock"><div class="big">🔤🔒</div><h2>Word Power is part of 👑 Premium</h2><p>Synonyms · Opposites · Strong words · A1 → C2 ladder · Collocations · Phrasal verbs</p><a class="btn big" href="#premium">👑 Open Premium</a></div>'; }
async function viewWP() {
  if (!isPrem()) { wpLock(); return; }
  view.innerHTML = '<a class="back" href="#premium">← 👑 Premium</a><p class="hint">Loading…</p>';
  const D = await wpData(); if (!D) { view.innerHTML = '<a class="back" href="#premium">← 👑 Premium</a><p class="empty">No connection. Try again.</p>'; return; }
  const B = LS.get('kt_wpbest', {});
  view.innerHTML = '<a class="back" href="#premium">← 👑 Premium</a><div class="phd"><h1>🔤 Word Power</h1><p class="hint">Stop using the same easy words! Learn stronger, higher-level words — very useful for IELTS Writing &amp; Speaking (Lexical Resource). · Ар дайым бир эле сөздү колдонбо — күчтүүрөөк сөздөрдү үйрөн!</p></div>' +
    '<div class="wpg">' + Object.keys(WPM).filter(k => D[k]).map(k => '<div class="card wpc"><span class="wpi">' + WPM[k][0] + '</span><b>' + WPM[k][1] + '</b><small>' + WPM[k][2] + '</small><small>' + D[k].length + ' cards' + (B[k] != null ? ' · 🥇 ' + B[k] + '/10' : '') + '</small><div class="wpb"><a class="btn sm" href="#wp/' + k + '">📇 Cards</a><a class="btn sm sec" href="#wpq/' + k + '">✅ Practice</a></div></div>').join('') + '</div>';
}
function wpCardHtml(k, it, D) {
  const lv = l => '<span class="lvl ' + l + '">' + l + '</span>';
  if (k === 'syn') { const hi = it.s.findIndex(x => it.x.toLowerCase().includes(x[0].toLowerCase())); return '<div class="wptop">' + WPM[k][3] + '</div><div class="wpw" data-say="' + esc(it.w.replace(/ \(.*\)/, '')) + '">' + esc(it.w) + '</div><div class="wpmn">' + m3(it.m) + '</div><div class="wpln"><span></span></div>' +
    it.s.map((x, i) => '<button class="wpo' + (i === hi ? ' hi' : '') + '" style="animation-delay:' + (0.25 + i * 0.35) + 's" data-say="' + esc(x[0]) + '" data-m="' + esc(wpMean(x[2])) + '"><span class="wpa">➜</span><span class="wpt"><b>' + esc(x[0]) + '</b>' + m3(x[2]) + '</span>' + lv(x[1]) + '</button>').join('') +
    '<div class="wpm" hidden></div><p class="wpx">💬 ' + esc(it.x) + '</p>'; }
  if (k === 'ant') return '<div class="wptop">' + WPM[k][3] + '</div><div class="wpant"><button class="wpo2" data-say="' + esc(it.w) + '"><b>' + esc(it.w) + '</b>' + m3(it.m) + '</button><span class="wpvs">⟷</span><button class="wpo2 hi" style="animation-delay:.6s" data-say="' + esc(it.o) + '"><b>' + esc(it.o) + '</b>' + m3(it.om) + '</button></div><p class="wpx">' + lv(it.l) + '</p>';
  if (k === 'str') return '<div class="wptop">DON\'T SAY</div><button class="wpo2 no" data-say="very ' + esc(it.w.replace(/ \(.*\)/, '')) + '"><b>❌ very ' + esc(it.w) + '</b>' + m3(it.m) + '</button><div class="wptop" style="margin-top:14px">SAY</div><button class="wpo2 hi" style="animation-delay:.6s" data-say="' + esc(it.o) + '"><b>✅ ' + esc(it.o) + '</b>' + m3(it.om) + '</button><p class="wpx">💬 ' + esc(it.x) + '</p>';
  if (k === 'col' || k === 'phv') return '<div class="wptop">' + WPM[k][3] + '</div><div class="wpw sm" data-say="' + esc(it.w.replace(/ \/.*/, '')) + '">' + esc(it.w.toUpperCase()) + '</div><div class="wpln"><span></span></div>' +
    it.s.map((x, i) => '<button class="wpo" style="animation-delay:' + (0.25 + i * 0.3) + 's" data-say="' + esc(x[0]) + '" data-m="' + esc(m3t(x[2])) + '"><span class="wpa">➜</span><span class="wpt"><b>' + esc(x[0]) + '</b>' + m3(x[2]) + (k === 'phv' ? '<em class="wpex">💬 ' + esc(x[3]) + '</em>' : '') + '</span>' + lv(x[1]) + '</button>').join('') + '<div class="wpm" hidden></div>';
  return '<div class="wptop">' + WPM[k][3] + '</div><div class="wpw sm" data-say="' + esc(it.w) + '">' + esc(it.w) + '</div><div class="wplad">' + it.s.map((x, i) => '<button class="wpo st' + i + '" style="animation-delay:' + (0.2 + i * 0.35) + 's;margin-left:' + (i * 4) + '%" data-say="' + esc(x[0]) + '" data-m="' + esc(m3t(x[2])) + '">' + lv(x[1]) + '<span class="wpt"><b>' + esc(x[0]) + '</b>' + m3(x[2]) + '</span></button>').join('') + '</div><div class="wpm" hidden></div>';
}
async function viewWPCards(k) {
  if (!isPrem()) { wpLock(); return; }
  if (!WPM[k]) { location.hash = '#wp'; return; }
  const D = await wpData(); if (!D) { view.innerHTML = '<a class="back" href="#wp">← 🔤 Word Power</a><p class="empty">No connection. Try again.</p>'; return; }
  const L = D[k], key = 'kt_wpi_' + k; let i = Math.min(LS.get(key, 0), L.length - 1), auto = false, tok = 0;
  const draw = () => {
    LS.set(key, i);
    view.innerHTML = '<a class="back" href="#wp">← 🔤 Word Power</a><div class="wph"><b>' + WPM[k][0] + ' ' + WPM[k][1] + '</b><span>' + (i + 1) + ' / ' + L.length + '</span></div><div class="wpcard" id="wpc">' + wpCardHtml(k, L[i], D) + '</div>' +
      '<div class="wpnav"><button class="btn sec" id="pv">←</button><button class="btn" id="pl">' + (auto ? '⏸' : '▶ Listen') + '</button><button class="btn sec" id="nx">→</button></div><p class="hint" style="text-align:center">Tap a word to hear it · Сөздү бас — угасың</p><p style="text-align:center"><a class="btn sm ok" href="#wpq/' + k + '">✅ Practice</a></p>';
    const c = document.getElementById('wpc');
    c.querySelectorAll('[data-say]').forEach(b => b.onclick = () => { speechSynthesis.cancel(); say(b.dataset.say); c.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); const m = c.querySelector('.wpm'); if (false) { m.textContent = b.dataset.say + ' — ' + b.dataset.m; } });
    view.querySelectorAll('.wpl button').forEach(b => b.onclick = () => { LS.set('kt_wlang', b.dataset.lg); draw(); });
    document.getElementById('pv').onclick = () => { stopAuto(); i = (i - 1 + L.length) % L.length; draw(); };
    document.getElementById('nx').onclick = () => { stopAuto(); i = (i + 1) % L.length; draw(); };
    document.getElementById('pl').onclick = () => { if (auto) { stopAuto(); draw(); } else { auto = true; playCard(); document.getElementById('pl').textContent = '⏸'; } };
    let x0 = null; c.ontouchstart = e => x0 = e.touches[0].clientX; c.ontouchend = e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 60) { stopAuto(); i = (i + (dx < 0 ? 1 : -1) + L.length) % L.length; draw(); } };
  };
  const stopAuto = () => { auto = false; tok++; speechSynthesis.cancel(); };
  const playCard = () => {
    const my = ++tok, items = [...document.querySelectorAll('#wpc [data-say]')].map(b => b.dataset.say), x = (L[i].x || '');
    if (x) items.push(x); let n = 0;
    const nextW = () => { if (my !== tok || !auto) return; if (n >= items.length) { setTimeout(() => { if (my !== tok || !auto) return; i = (i + 1) % L.length; draw(); auto = true; document.getElementById('pl').textContent = '⏸'; playCard(); }, 900); return; } const b = [...document.querySelectorAll('#wpc [data-say]')][n]; document.querySelectorAll('#wpc .sel').forEach(z => z.classList.remove('sel')); if (b) b.classList.add('sel'); say(items[n++], () => setTimeout(nextW, 350)); };
    nextW();
  };
  draw();
}
async function viewWPQuiz(k) {
  if (!isPrem()) { wpLock(); return; }
  if (!WPM[k]) { location.hash = '#wp'; return; }
  const D = await wpData(); if (!D) { view.innerHTML = '<a class="back" href="#wp">← 🔤 Word Power</a><p class="empty">No connection. Try again.</p>'; return; }
  const L = D[k], sh = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]), pickO = (pool, n, not) => sh(pool.filter(x => !not.includes(x))).slice(0, n);
  const allSyn = [...new Set(D.syn.flatMap(x => x.s.map(y => y[0])))], allAnt = [...new Set(D.ant.map(x => x.o))], allStr = [...new Set(D.str.map(x => x.o))];
  const Q = sh(L).slice(0, 10).map(it => {
    if (k === 'syn') { const r = it.s[Math.floor(Math.random() * it.s.length)][0]; return { q: 'Which word means the same as <b>' + esc(it.w) + '</b>?', a: r, o: sh([r, ...pickO(allSyn, 3, it.s.map(x => x[0]).concat(it.w))]), say: it.w }; }
    if (k === 'ant') return { q: 'What is the opposite of <b>' + esc(it.w) + '</b>?', a: it.o, o: sh([it.o, ...pickO(allAnt, 3, [it.o, it.w])]), say: it.w };
    if (k === 'str') return { q: 'A stronger word for <b>very ' + esc(it.w) + '</b>:', a: it.o, o: sh([it.o, ...pickO(allStr, 3, [it.o])]), say: 'very ' + it.w };
    if (k === 'col') { const t = it.s[Math.floor(Math.random() * it.s.length)], sp = t[0].split(' '), key = sp[0], rest = sp.slice(1).join(' '), no = [key].concat(t[3] || []); const pool = [...new Set(D.col.flatMap(g => g.s.map(y => y[0].split(' ')[0])))].filter(x => it.s.every(y => y[0] !== x + ' ' + rest)); return { q: 'Complete: <b>___ ' + esc(rest) + '</b>', a: key, o: sh([key, ...pickO(pool, 3, no)]), say: rest, ex: t[0] }; }
    if (k === 'phv') { const t = it.s[Math.floor(Math.random() * it.s.length)], m = wpMean(t[2]), pool = [...new Set(D.phv.flatMap(g => g.s.filter(y => wpMean(y[2]) !== m).map(y => y[0])))]; return { q: 'Which phrasal verb means…' + m3(t[2]), a: t[0], o: sh([t[0], ...pickO(pool, 3, [t[0]])]), say: '', ex: t[3] }; }
    const j = 2 + Math.floor(Math.random() * 4), t = it.s[j]; return { q: 'Which word for <b>' + esc(it.w) + '</b> is level <span class="lvl ' + t[1] + '">' + t[1] + '</span>?', a: t[0], o: sh([t[0], ...sh(it.s.map(x => x[0]).filter(x => x !== t[0])).slice(0, 3)]), say: it.w };
  });
  let n = 0, ok = 0;
  const next = () => {
    if (n >= Q.length) {
      const B = LS.get('kt_wpbest', {}); if (B[k] == null || ok > B[k]) { B[k] = ok; LS.set('kt_wpbest', B); }
      view.innerHTML = '<a class="back" href="#wp">← 🔤 Word Power</a><div class="box" style="text-align:center"><div style="font-size:54px">' + (ok >= 9 ? '🏆' : ok >= 7 ? '🌟' : ok >= 5 ? '👍' : '💪') + '</div><h2>' + ok + ' / ' + Q.length + '</h2><p>' + WPM[k][0] + ' ' + WPM[k][1] + '</p><p><a class="btn" href="#wpq/' + k + '" id="again">↻ Again</a> <a class="btn sec" href="#wp/' + k + '">📇 Cards</a></p></div>';
      document.getElementById('again').onclick = e => { e.preventDefault(); viewWPQuiz(k); };
      return;
    }
    const x = Q[n];
    view.innerHTML = '<a class="back" href="#wp">← 🔤 Word Power</a><div class="wph"><b>' + WPM[k][0] + ' ' + WPM[k][1] + ' · Practice</b><span>' + (n + 1) + ' / ' + Q.length + ' · ✅ ' + ok + '</span></div><div class="wpcard"><p class="wpq">' + x.q + (x.say ? ' <button class="ib" id="sp">🔊</button>' : '') + '</p>' + x.o.map(o => '<button class="wpo qo" data-o="' + esc(o) + '"><b>' + esc(o) + '</b></button>').join('') + '</div>';
    if (x.say) document.getElementById('sp').onclick = () => { speechSynthesis.cancel(); say(x.say); };
    view.querySelectorAll('.qo').forEach(b => b.onclick = () => {
      const good = b.dataset.o === x.a; if (good) ok++; b.classList.add(good ? 'ok' : 'no');
      view.querySelectorAll('.qo').forEach(z => { z.disabled = true; if (z.dataset.o === x.a) z.classList.add('ok'); });
      speechSynthesis.cancel(); say(x.ex || x.a); n++; setTimeout(next, good ? 1000 : 1800);
    });
  };
  next();
}
/* ---------- router ---------- */
function route() {
  stopPlay(); hidePop(); onFinish = null; stopRec();
  const h = decodeURIComponent(location.hash.slice(1));
  updHead();
  document.body.classList.remove('tvmode');
  if (h === 'marathon/screen') { viewMarathon(true); return; }
  if (h === 'marathon') { viewMarathon(false); window.scrollTo(0, 0); return; }
  if (h.startsWith('parent/')) { viewParent(h.slice(7)); window.scrollTo(0, 0); return; }
  if (h === 'teacher' || h === 'ogretmen') viewTeacher();
  else if (h.startsWith('p/') && !user && isAdm()) viewP(h.slice(2));
  else if (!user) viewLogin();
  else if (h === 'premium') viewPremium();
  else if (h === 'games') viewGames();
  else if (h === 'pbooks') viewPBooks();
  else if (h === 'pcols') viewPCols();
  else if (h === 'wp') viewWP();
  else if (h.startsWith('wp/')) viewWPCards(h.slice(3));
  else if (h.startsWith('wpq/')) viewWPQuiz(h.slice(4));
  else if (h.startsWith('pcol/')) viewPCol(h.slice(5));
  else if (h.startsWith('pcert/')) viewPCert(h.slice(6));
  else if (h.startsWith('game/')) viewGame(h.slice(5));
  else if (h.startsWith('p/')) viewP(h.slice(2));
  else if (h.startsWith('book/')) viewBook(h.slice(5));
  else if (h.startsWith('listen/')) viewText(h.slice(7), 'l');
  else if (h.startsWith('read/')) viewText(h.slice(5), 'r');
  else if (h.startsWith('quiz/')) viewQuiz(h.slice(5));
  else if (h === 'words') viewWords();
  else if (h === 'practice') viewWords('prac');
  else if (h === 'medals') viewMedals();
  else if (h === 'top') viewTop();
  else if (h === 'mybooks') viewMyBooks();
  else if (h.startsWith('speak/')) viewSpeak(h.slice(6));
  else if (h.startsWith('write/')) viewWrite(h.slice(6));
  else if (h === 'report') viewReport();
  else if (h.startsWith('cert/')) viewCert(h.slice(5));
  else if (h === 'shop') viewShop();
  else if (h === 'place') viewPlace();
  else viewHome();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
addEventListener('online', flush);
route(); flush();
}
