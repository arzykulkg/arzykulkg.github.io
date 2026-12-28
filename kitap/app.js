{
/* English Library — Raz-Kids style: Listen → Read → Quiz, stars, levels, shop, teacher panel */
const API = 'https://script.google.com/macros/s/AKfycbwx4geY_uqhmL9QljC5MXo93NKGUrZ5XsrA6DsqtLCSlvENQXSs-52ihYcv3nDwM4ugmQ/exec';   // Google Apps Script web app URL (empty = local mode)
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const LV_NAME = { A1: 'Starter', A2: 'Elementary', B1: 'Intermediate', B2: 'Upper-Int.', C1: 'Advanced', C2: 'Mastery' };
const STAR = { l: 5, r: 5, qPer: 2 };
const view = document.getElementById('view');
const pop = document.getElementById('pop');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const cache = {}, DICT = {};
let user = LS.get('kt_user', null);
let prog = LS.get('kt_prog', {});

/* ---------- data ---------- */
async function loadLevel(l) {
  if (cache[l]) return cache[l];
  try { const r = await fetch('books/' + l.toLowerCase() + '.json?v=10'); cache[l] = r.ok ? await r.json() : []; }
  catch (e) { cache[l] = []; }
  cache[l].forEach(b => { for (const k in (b.g || {})) if (!DICT[k]) DICT[k] = b.g[k]; });
  return cache[l];
}
async function findBook(id) { return (await loadLevel(id.slice(0, 2).toUpperCase())).find(b => b.id === id); }
const words = t => t.split(/\s+/).filter(Boolean).length;

/* ---------- stars & progress ---------- */
function bookStars(p) { if (!p) return 0; return (p.l ? STAR.l : 0) + (p.r ? STAR.r : 0) + (p.q || 0) * STAR.qPer; }
function totalStars() { let s = 0; for (const k in prog) s += bookStars(prog[k]); return s - ((user && user.harcanan) || 0); }
const isDone = p => p && p.l && p.r && (p.q || 0) >= 3;
function updHead() {
  const h = document.getElementById('me');
  if (!h) return;
  h.innerHTML = user ? '<a href="#shop" class="av">' + esc(user.avatar || '🐣') + '</a><a href="#shop" class="st">⭐ ' + totalStars() + '</a>' : '';
  const wc = document.getElementById('wc'); if (wc) wc.textContent = Object.keys(learn()).length || '';
}
function toast(html) {
  const t = document.createElement('div'); t.className = 'toast'; t.innerHTML = html;
  document.body.appendChild(t); setTimeout(() => t.classList.add('on'), 20);
  setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 400); }, 2600);
}
function award(id, tur, puan) {
  const p = prog[id] = prog[id] || {};
  const before = bookStars(p);
  if (tur === 'q') p.q = Math.max(p.q || 0, puan); else p[tur] = 1;
  const gain = bookStars(p) - before;
  LS.set('kt_prog', prog);
  queue({ kitap: id, tur, puan: puan || 0, yildiz: gain, zaman: new Date().toISOString() });
  if (gain > 0) toast('<b>+' + gain + ' ⭐</b><span>Well done!</span>');
  updHead();
  return gain;
}

/* ---------- sync ---------- */
const online = () => API && user && !String(user.kod).startsWith('L-');
async function api(islem, ek) {
  const r = await fetch(API, { method: 'POST', body: JSON.stringify({ islem, ...ek }) });
  return r.json();
}
function queue(ev) { const q = LS.get('kt_queue', []); q.push(ev); LS.set('kt_queue', q); flush(); }
let flushing = false;
async function flush() {
  if (!online() || flushing) return;
  const q = LS.get('kt_queue', []); if (!q.length) return;
  flushing = true;
  try { const r = await api('kaydet', { kod: user.kod, olaylar: q }); if (r.ok) LS.set('kt_queue', LS.get('kt_queue', []).slice(q.length)); }
  catch (e) {} finally { flushing = false; }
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
let rate = LS.get('kt_rate', 0.9);
function enVoice() {
  const vs = speechSynthesis.getVoices();
  return vs.find(v => /en[-_]US/i.test(v.lang) && /Samantha|Google|Natural|Aaron|Nicky/i.test(v.name)) || vs.find(v => /en[-_](US|GB)/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang));
}
function say(text, onend) {
  if (!('speechSynthesis' in window)) { if (onend) setTimeout(onend, 50); return; }
  const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; const v = enVoice(); if (v) u.voice = v; u.rate = rate;
  if (onend) u.onend = onend; speechSynthesis.speak(u);
}
let playing = false, onFinish = null;
function stopPlay() {
  playing = false; if ('speechSynthesis' in window) speechSynthesis.cancel();
  document.querySelectorAll('.s.now').forEach(e => e.classList.remove('now'));
  const b = document.getElementById('play'); if (b) b.innerHTML = '▶ Listen';
}
function playFrom(i) {
  const ss = [...document.querySelectorAll('.text .s')];
  if (i >= ss.length) { stopPlay(); if (onFinish) onFinish(); return; }
  playing = true; const b = document.getElementById('play'); if (b) b.innerHTML = '⏸ Pause';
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
    '<div class="pb"><button class="kn">✓ I know it</button><button class="le">+ Learn</button></div>';
  pop.hidden = false;
  const r = el.getBoundingClientRect(), pw = pop.offsetWidth;
  let left = r.left + scrollX + r.width / 2 - pw / 2;
  left = Math.max(8 + scrollX, Math.min(left, scrollX + document.documentElement.clientWidth - pw - 8));
  pop.style.left = left + 'px'; pop.style.top = (r.bottom + scrollY + 8) + 'px';
  pop.querySelector('.spk').onclick = () => { if (!playing) { speechSynthesis.cancel(); say(surf); } };
  if (!playing) say(surf);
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
  return '<div class="acts"><i class="' + (p && p.l ? 'on' : '') + '">🎧</i><i class="' + (p && p.r ? 'on' : '') + '">📖</i><i class="' + (p && p.q ? 'on' : '') + '">✅' + (p && p.q ? '<sup>' + p.q + '/5</sup>' : '') + '</i></div>';
}

/* ---------- views ---------- */
function viewLogin() {
  view.innerHTML = '<section class="login"><div class="logo">🚀📚</div><h1>English Library</h1>' +
    '<p class="sub">Listen · Read · Take the quiz · Collect stars!</p>' +
    '<div class="box"><h2>New student</h2><input id="ad" placeholder="Your first and last name" maxlength="60" autocomplete="name">' +
    '<select id="sn" aria-label="Your class"><option value="">Choose your class…</option><option>7-A</option><option>7-B</option><option>8-A</option><option>8-B</option><option>9-A</option><option>10-A</option><option>11-A</option><option value="Other">Other</option></select>' +
    '<button id="new" class="btn big">Start 🚀</button><p id="e1" class="err"></p></div>' +
    '<div class="box"><h2>I have a code</h2><input id="kd" placeholder="Your code, e.g. K7P2QX" maxlength="8" autocapitalize="characters" style="text-transform:uppercase">' +
    '<button id="in" class="btn sec big">Log in</button><p id="e2" class="err"></p></div>' +
    '<p class="tl"><a href="#ogretmen">👩‍🏫 For teachers</a></p></section>';
  document.getElementById('new').onclick = async e => {
    const ad = document.getElementById('ad').value.trim(), sn = document.getElementById('sn').value.trim();
    const er = document.getElementById('e1');
    if (ad.length < 2) { er.textContent = 'Enter your name.'; return; }
    if (!sn) { er.textContent = 'Choose your class.'; return; }
    e.target.disabled = true; e.target.textContent = '…';
    try {
      if (API) { const r = await api('kayit', { ad, sinif: sn }); if (!r.ok) throw 0; user = { kod: r.kod, ad: r.ad, sinif: r.sinif, avatar: '🐣', satin: [], harcanan: 0 }; }
      else user = { kod: 'L-' + Math.random().toString(36).slice(2, 8).toUpperCase(), ad, sinif: sn, avatar: '🐣', satin: [], harcanan: 0 };
      LS.set('kt_user', user); LS.set('kt_newcode', 1); flush(); location.hash = '#'; route();
    } catch (x) { er.textContent = 'No connection. Please try again.'; e.target.disabled = false; e.target.textContent = 'Start 🚀'; }
  };
  document.getElementById('in').onclick = async e => {
    const kod = document.getElementById('kd').value.trim().toUpperCase(); const er = document.getElementById('e2');
    if (kod.length < 4) { er.textContent = 'Enter your code.'; return; }
    if (!API) { er.textContent = 'The server is not connected yet.'; return; }
    e.target.disabled = true; e.target.textContent = '…';
    try {
      const r = await api('giris', { kod }); if (!r.ok) { er.textContent = 'This code does not exist.'; e.target.disabled = false; e.target.textContent = 'Log in'; return; }
      user = { kod: r.kod, ad: r.ad, sinif: r.sinif, avatar: r.avatar, satin: r.satin, harcanan: r.harcanan };
      for (const k in r.ilerleme) { const a = prog[k] = prog[k] || {}, b = r.ilerleme[k]; if (b.l) a.l = 1; if (b.r) a.r = 1; if (b.q) a.q = Math.max(a.q || 0, b.q); }
      LS.set('kt_user', user); LS.set('kt_prog', prog); location.hash = '#'; route();
    } catch (x) { er.textContent = 'No connection.'; e.target.disabled = false; e.target.textContent = 'Log in'; }
  };
}

async function viewHome() {
  const all = {}; for (const l of LEVELS) all[l] = await loadLevel(l);
  const stat = l => { const n = all[l].length, d = all[l].filter(b => isDone(prog[b.id])).length; return { n, d }; };
  let rec = LEVELS.find(l => { const s = stat(l); return s.n && s.d / s.n < 0.7; }) || 'C2';
  const lv = LS.get('kt_lv', rec);
  let banner = '';
  if (LS.get('kt_newcode', 0)) banner = '<div class="code">🔑 Your code: <b>' + esc(user.kod) + '</b><br><small>Write it down! Use this code to log in on another phone.</small><button id="okc" class="btn sm">Done ✓</button></div>';
  view.innerHTML = banner +
    '<section class="hello"><div class="bigav">' + esc(user.avatar) + '</div><div><h1>Hi, ' + esc(user.ad.split(' ')[0]) + '!</h1>' +
    '<p>⭐ ' + totalStars() + ' stars · ✅ ' + Object.values(prog).filter(isDone).length + ' books finished</p></div></section>' +
    '<div class="lvmap">' + LEVELS.map(l => { const s = stat(l); const pc = s.n ? Math.round(s.d / s.n * 100) : 0;
      return '<button class="lvb' + (l === lv ? ' on' : '') + (l === rec ? ' rec' : '') + '" data-l="' + l + '"><b>' + l + '</b><small>' + LV_NAME[l] + '</small><span class="bar"><span style="width:' + pc + '%"></span></span><small>' + s.d + '/' + s.n + (l === rec ? ' · 🚀' : '') + '</small></button>';
    }).join('') + '</div>' +
    '<p class="hint">🚀 — your recommended level. Every book: <b>🎧 Listen → 📖 Read → ✅ Quiz</b>.</p>' +
    '<div class="list">' + all[lv].map(b => '<a class="card2' + (isDone(prog[b.id]) ? ' done' : '') + '" href="#book/' + b.id + '">' + cover(b) + '<div class="cb"><span class="lvl ' + b.l + '">' + b.l + '</span>' + acts(prog[b.id]) + '<small>⭐ ' + bookStars(prog[b.id]) + '/20</small></div></a>').join('') + '</div>';
  const okc = document.getElementById('okc'); if (okc) okc.onclick = () => { LS.set('kt_newcode', 0); viewHome(); };
  view.querySelectorAll('.lvb').forEach(b => b.onclick = () => { LS.set('kt_lv', b.dataset.l); viewHome(); });
}

async function viewBook(id) {
  const b = await findBook(id); if (!b) { view.innerHTML = '<p>Book not found.</p>'; return; }
  const p = prog[id] || {};
  const step = (k, ico, ttl, sub, href) => '<a class="step' + (p[k] ? ' ok' : '') + '" href="' + href + '"><span class="si">' + ico + '</span><span><b>' + ttl + '</b><small>' + sub + '</small></span><span class="sc">' + (p[k] ? '✓' : '›') + '</span></a>';
  view.innerHTML = '<a class="back" href="#">← Books</a><div class="bookhead">' + cover(b, true) + '<div><span class="lvl ' + b.l + '">' + b.l + '</span><h1>' + esc(b.t) + '</h1><p class="meta">' + esc(b.a) + ' · ' + words(b.x) + ' words</p><p class="meta">⭐ ' + bookStars(p) + ' / 20</p></div></div>' +
    '<div class="steps">' + step('l', '🎧', '1. Listen', 'Listen to the whole book · +5 ⭐', '#listen/' + id) +
    step('r', '📖', '2. Read', 'Read it yourself, tap new words · +5 ⭐', '#read/' + id) +
    '<a class="step' + (p.q ? ' ok' : '') + '" href="#quiz/' + id + '"><span class="si">✅</span><span><b>3. Quiz</b><small>' + (b.q ? b.q.length : 5) + ' questions · +2 ⭐ for each correct answer' + (p.q ? ' · best: ' + p.q + '/5' : '') + '</small></span><span class="sc">' + (p.q ? p.q + '/5' : '›') + '</span></a></div>';
}

async function viewText(id, mode) {
  const b = await findBook(id); if (!b) return;
  const g = b.g || {};
  view.innerHTML = '<a class="back" href="#book/' + id + '">← ' + esc(b.t) + '</a>' +
    '<div class="bar2">' + (mode === 'l' ? '<button id="play" class="btn">▶ Listen</button><select id="rate" aria-label="Speed">' + [0.6, 0.75, 0.9, 1, 1.15].map(v => '<option value="' + v + '"' + (v == rate ? ' selected' : '') + '>' + v + '×</option>').join('') + '</select><span class="pbw"><span id="pbar"></span></span>' : '<span class="mode">📖 Read by yourself</span>') + '</div>' +
    '<p class="hint">' + (mode === 'l' ? 'Listen and follow the words with your eyes. Listen to the end for +5 ⭐.' : 'Tap a word to see its meaning. Read to the end, then press the button below.') + '</p>' +
    '<div class="text">' + renderText(b, g) + '</div>' +
    (mode === 'r' ? '<p class="endbtn"><button id="rdone" class="btn ok big" disabled>✓ I finished reading (+5 ⭐)</button></p>' : '<p class="endbtn"><a class="btn sec big" href="#read/' + id + '">Next: 📖 Read →</a></p>');
  view.querySelector('.text').addEventListener('click', e => { const el = e.target.closest('.w'); if (el) { e.stopPropagation(); showPop(el, g, b); } });
  if (mode === 'l') {
    onFinish = () => { award(id, 'l'); };
    document.getElementById('play').onclick = () => { if (playing) { stopPlay(); return; } const cur = document.querySelector('.s.now'); playFrom(cur ? +cur.dataset.i : 0); };
    document.getElementById('rate').onchange = e => { rate = +e.target.value; LS.set('kt_rate', rate); };
  } else {
    onFinish = null;
    const btn = document.getElementById('rdone');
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
  let i = 0, score = 0;
  const qs = b.q.map(([q, opts, c]) => ({ q, opts: shuffle(opts.map((t, k) => ({ t, ok: k === c }))) }));
  const draw = () => {
    if (i >= qs.length) {
      const gain = award(id, 'q', score);
      const msg = score === qs.length ? '🏆 Excellent!' : score >= 3 ? '👏 Good job!' : '💪 Keep trying!';
      view.innerHTML = '<a class="back" href="#book/' + id + '">← ' + esc(b.t) + '</a><div class="qend"><div class="big">' + msg + '</div><p class="score">' + score + ' / ' + qs.length + '</p>' +
        '<p>' + '⭐'.repeat(score) + '<span class="dim">' + '☆'.repeat(qs.length - score) + '</span></p>' + (gain ? '' : '<p class="hint">Stars are given only for your best score.</p>') +
        '<p><button id="again" class="btn sec">↻ Try again</button> <a class="btn" href="#">Another book →</a></p></div>';
      document.getElementById('again').onclick = () => viewQuiz(id);
      return;
    }
    const Q = qs[i];
    view.innerHTML = '<a class="back" href="#book/' + id + '">← ' + esc(b.t) + '</a><div class="quiz"><div class="qn">' + qs.map((_, k) => '<i class="' + (k < i ? 'd' : k === i ? 'c' : '') + '"></i>').join('') + '</div>' +
      '<h2>' + esc(Q.q) + ' <button class="spk2" aria-label="Listen">🔊</button></h2><div class="opts">' + Q.opts.map((o, k) => '<button class="opt" data-k="' + k + '">' + esc(o.t) + '</button>').join('') + '</div><div id="fb"></div></div>';
    view.querySelector('.spk2').onclick = () => { speechSynthesis.cancel(); say(Q.q + ' ' + Q.opts.map(o => o.t).join('. ')); };
    view.querySelectorAll('.opt').forEach(btn => btn.onclick = () => {
      const o = Q.opts[+btn.dataset.k];
      view.querySelectorAll('.opt').forEach((x, k) => { x.disabled = true; if (Q.opts[k].ok) x.classList.add('right'); });
      if (o.ok) { score++; } else btn.classList.add('wrong');
      document.getElementById('fb').innerHTML = '<p class="fbm ' + (o.ok ? 'g' : 'r') + '">' + (o.ok ? '✓ Correct!' : '✗ Wrong') + '</p><button id="nx" class="btn big">Next →</button>';
      document.getElementById('nx').onclick = () => { i++; draw(); };
    });
  };
  draw();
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
  document.getElementById('out').onclick = () => { if (!confirm('Log out? Have you written down your code: ' + user.kod)) return; localStorage.removeItem('kt_user'); localStorage.removeItem('kt_prog'); localStorage.removeItem('kt_queue'); user = null; prog = {}; location.hash = '#'; route(); };
}

function viewWords() {
  const L = learn(), K = known(), keys = Object.keys(L);
  view.innerHTML = '<a class="back" href="#">← Books</a><div class="hero"><h1>My words</h1></div><div class="stats"><div><b>' + keys.length + '</b>to learn</div><div><b>' + K.length + '</b>words I know</div></div>' +
    (keys.length ? '<div class="fc" id="fc"></div>' : '') + '<div class="wl">' + (keys.length ? keys.map(k => '<div class="wi"><button class="ib sp" data-k="' + esc(k) + '">🔊</button><div class="wt"><b>' + esc(k) + '</b><div>🇹🇷 ' + esc(L[k].tr) + ' · 🇷🇺 ' + esc(L[k].ru) + ' · 🇰🇬 ' + esc(L[k].ky) + '</div></div><button class="ib ok" data-k="' + esc(k) + '">✅</button><button class="ib rm" data-k="' + esc(k) + '">✕</button></div>').join('') : '<p class="empty">No words yet. While reading, tap a word and press “+ Learn”.</p>') + '</div>';
  view.querySelectorAll('.sp').forEach(b => b.onclick = () => say(b.dataset.k));
  view.querySelectorAll('.wi .ok').forEach(b => b.onclick = () => { const L2 = learn(); delete L2[b.dataset.k]; LS.set('kt_learn', L2); const K2 = known(); if (!K2.includes(b.dataset.k)) K2.push(b.dataset.k); LS.set('kt_known', K2); updHead(); viewWords(); });
  view.querySelectorAll('.rm').forEach(b => b.onclick = () => { const L2 = learn(); delete L2[b.dataset.k]; LS.set('kt_learn', L2); updHead(); viewWords(); });
  if (keys.length) { const fc = document.getElementById('fc'); const next = () => { const k = keys[Math.floor(Math.random() * keys.length)]; fc.innerHTML = '<div class="hint">Test yourself</div><div class="big">' + esc(k) + '</div><div id="ans" hidden><p>🇹🇷 ' + esc(L[k].tr) + '<br>🇷🇺 ' + esc(L[k].ru) + '<br>🇰🇬 ' + esc(L[k].ky) + '</p></div><button class="btn sec" id="show">Show meaning</button> <button class="btn" id="nx">Next →</button>'; document.getElementById('show').onclick = () => { document.getElementById('ans').hidden = false; say(k); }; document.getElementById('nx').onclick = next; }; next(); }
}

/* ---------- teacher ---------- */
async function viewTeacher() {
  const adm = LS.get('kt_admin', '');
  if (!API) { view.innerHTML = '<a class="back" href="#">← Back</a><div class="hero"><h1>👩‍🏫 Teacher Panel</h1><p>The server is not connected yet.</p></div>'; return; }
  if (!adm) {
    view.innerHTML = '<a class="back" href="#">← Back</a><section class="login"><div class="box"><h2>👩‍🏫 Teacher code</h2><input id="ak" type="password" placeholder="Teacher code"><button id="ago" class="btn big">Log in</button><p id="ae" class="err"></p></div></section>';
    document.getElementById('ago').onclick = async () => { const k = document.getElementById('ak').value.trim(); try { const r = await api('panel', { admin: k }); if (!r.ok) { document.getElementById('ae').textContent = 'Wrong code.'; return; } LS.set('kt_admin', k); viewTeacher(); } catch (e) { document.getElementById('ae').textContent = 'No connection.'; } };
    return;
  }
  view.innerHTML = '<p class="hint">Loading…</p>';
  let r; try { r = await api('panel', { admin: adm }); } catch (e) { view.innerHTML = '<p>No connection.</p>'; return; }
  if (!r.ok) { LS.set('kt_admin', ''); viewTeacher(); return; }
  const all = {}; for (const l of LEVELS) all[l] = await loadLevel(l);
  const title = {}; LEVELS.forEach(l => all[l].forEach(b => title[b.id] = b));
  const MARK = p => p == null ? '—' : p >= 80 ? 5 : p >= 60 ? 4 : p >= 40 ? 3 : 2;
  const stat = (s, from) => {
    const ev = (s.olaylar || []).filter(o => !from || new Date(o.z) >= from), kit = {};
    ev.forEach(o => { const b = kit[o.k] = kit[o.k] || {}; if (o.t === 'q') b.q = Math.max(b.q || 0, o.p); else if (o.t) b[o.t] = 1; });
    const ks = Object.keys(kit), qs = ks.filter(k => kit[k].q).map(k => kit[k].q);
    const avg = qs.length ? Math.round(qs.reduce((x, y) => x + y, 0) / qs.length / 5 * 100) : null;
    const lvls = LEVELS.filter(l => ks.some(k => k.startsWith(l.toLowerCase())));
    return { ...s, kitap: kit, yildiz: ev.reduce((x, o) => x + o.y, 0), done: ks.filter(k => isDone(kit[k])).length, opened: ks.length, quizzes: qs.length, avg, mark: MARK(avg), lvl: lvls[lvls.length - 1] || '—', son: ev.length ? ev.reduce((m, x) => (x.z > m ? x.z : m), '') : (from ? '' : s.son) };
  };
  const startOf = per => { const d = new Date(); d.setHours(0, 0, 0, 0); if (per === 'week') { d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; } if (per === 'month') { d.setDate(1); return d; } return null; };
  let per = LS.get('kt_per', 'all'), S = [];
  const calc = () => { S = r.ogrenciler.map(s => stat(s, startOf(per))).sort((a, b) => b.yildiz - a.yildiz); };
  calc();
  const classes = [...new Set(r.ogrenciler.map(s => s.sinif).filter(Boolean))].sort((a, b) => (a === 'Other') - (b === 'Other') || a.localeCompare(b, undefined, { numeric: true }));
  const fmt = d => { if (!d) return '—'; const x = new Date(d); return x.toLocaleDateString('ru-RU') + ' ' + x.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); };
  const draw = f => {
    const rows = S.filter(s => !f || s.sinif === f);
    view.innerHTML = '<div class="hero"><h1>👩‍🏫 Teacher Panel</h1><p>' + rows.length + ' students · ⭐ ' + rows.reduce((a, s) => a + s.yildiz, 0) + ' · ✅ ' + rows.reduce((a, s) => a + s.done, 0) + ' books finished</p></div>' +
      '<div class="tabs">' + [['week', 'This week'], ['month', 'This month'], ['all', 'All time']].map(([k, t]) => '<button data-p="' + k + '" class="' + (per === k ? 'on' : '') + '">' + t + '</button>').join('') + '</div><div class="tabs"><button data-f="" class="' + (!f ? 'on' : '') + '">All classes</button>' + classes.map(c => '<button data-f="' + esc(c) + '" class="' + (f === c ? 'on' : '') + '">' + esc(c) + '</button>').join('') + '<button id="csv">⬇ CSV</button><button id="lo">Log out</button></div>' +
      '<div class="tw"><table class="tb"><thead><tr><th>#</th><th>Student</th><th>Class</th><th>⭐</th><th>✅ Done</th><th>📚 Opened</th><th>Quizzes</th><th>Quiz %</th><th>Mark</th><th>Level</th><th>Last</th></tr></thead><tbody>' +
      rows.map((s, k) => '<tr data-k="' + esc(s.kod) + '"><td>' + (k + 1) + '</td><td>' + esc(s.avatar || '') + ' ' + esc(s.ad) + '</td><td>' + esc(s.sinif || '') + '</td><td>' + s.yildiz + '</td><td>' + s.done + '</td><td>' + s.opened + '</td><td>' + s.quizzes + '</td><td>' + (s.avg == null ? '—' : s.avg + '%') + '</td><td><b class="mk m' + s.mark + '">' + s.mark + '</b></td><td>' + s.lvl + '</td><td>' + fmt(s.son) + '</td></tr>').join('') + '</tbody></table></div><p class="hint">Tap a student’s name for full details.</p>';
    view.querySelectorAll('.tabs button[data-f]').forEach(b => b.onclick = () => draw(b.dataset.f));
    view.querySelectorAll('.tabs button[data-p]').forEach(b => b.onclick = () => { per = b.dataset.p; LS.set('kt_per', per); calc(); draw(f); });
    document.getElementById('lo').onclick = () => { LS.set('kt_admin', ''); location.hash = '#'; };
    document.getElementById('csv').onclick = () => {
      const lines = [['Name', 'Class', 'Code', 'Stars', 'Books done', 'Opened', 'Quizzes', 'Quiz %', 'Mark', 'Level', 'Last'].join(',')].concat(rows.map(s => ['"' + s.ad.replace(/"/g, '""') + '"', s.sinif || '', s.kod, s.yildiz, s.done, s.opened, s.quizzes, s.avg ?? '', s.mark, s.lvl, fmt(s.son)].join(',')));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv' })); a.download = 'english-library.csv'; a.click();
    };
    view.querySelectorAll('tbody tr').forEach(tr => tr.onclick = () => {
      const s = S.find(x => x.kod === tr.dataset.k);
      view.innerHTML = '<a class="back" href="#ogretmen" id="bk">← List</a><div class="hero"><h1>' + esc(s.avatar || '') + ' ' + esc(s.ad) + '</h1><p>' + esc(s.sinif || '') + ' · code ' + esc(s.kod) + ' · ⭐ ' + s.yildiz + ' · ✅ ' + s.done + ' · quiz ' + (s.avg == null ? '—' : s.avg + '%') + ' · mark ' + s.mark + '</p></div>' +
        LEVELS.map(l => { const bs = all[l].filter(b => s.kitap[b.id]); if (!bs.length) return ''; return '<h3>' + l + ' · ' + LV_NAME[l] + '</h3><div class="wl">' + bs.map(b => '<div class="wi"><div class="wt"><b>' + esc(b.t) + '</b></div>' + acts(s.kitap[b.id]) + '</div>').join('') + '</div>'; }).join('') +
        (s.opened ? '' : '<p class="empty">No books opened yet.</p>');
      document.getElementById('bk').onclick = e => { e.preventDefault(); draw(f); };
    });
  };
  draw('');
}

/* ---------- router ---------- */
function route() {
  stopPlay(); hidePop(); onFinish = null;
  const h = decodeURIComponent(location.hash.slice(1));
  updHead();
  if (h === 'ogretmen') viewTeacher();
  else if (!user) viewLogin();
  else if (h.startsWith('book/')) viewBook(h.slice(5));
  else if (h.startsWith('listen/')) viewText(h.slice(7), 'l');
  else if (h.startsWith('read/')) viewText(h.slice(5), 'r');
  else if (h.startsWith('quiz/')) viewQuiz(h.slice(5));
  else if (h === 'words') viewWords();
  else if (h === 'shop') viewShop();
  else viewHome();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
addEventListener('online', flush);
route(); flush();
}
