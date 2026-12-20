{
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const view = document.getElementById('view');
const pop = document.getElementById('pop');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const cache = {};
const DICT = {};

async function loadLevel(l) {
  if (cache[l]) return cache[l];
  try {
    const r = await fetch('books/' + l.toLowerCase() + '.json?v=1');
    cache[l] = r.ok ? await r.json() : [];
  } catch (e) { cache[l] = []; }
  cache[l].forEach(b => { for (const k in (b.g || {})) if (!DICT[k]) DICT[k] = b.g[k]; });
  return cache[l];
}
async function findBook(id) {
  const l = id.slice(0, 2).toUpperCase();
  const list = await loadLevel(l);
  return list.find(b => b.id === id);
}
const words = t => t.split(/\s+/).filter(Boolean).length;
const norm = w => w.toLowerCase().replace(/[’']s$/, '').replace(/[’']/g, "'").replace(/^'+|'+$/g, '');
function lemmas(w) {
  const c = [w];
  const add = x => { if (x.length > 1 && !c.includes(x)) c.push(x); };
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
  for (const c of lemmas(w)) {
    if (g && g[c]) return { key: c, ...split3(g[c]) };
  }
  for (const c of lemmas(w)) {
    if (DICT[c]) return { key: c, ...split3(DICT[c]) };
  }
  return null;
}
async function gt(q, tl) {
  const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=' + tl + '&dt=t&q=' + encodeURIComponent(q);
  const r = await fetch(u);
  const j = await r.json();
  return j[0].map(x => x[0]).join('');
}
async function lookup(w, g) {
  const f = glossFind(w, g);
  if (f) return f;
  const tc = LS.get('kt_tc', {});
  if (tc[w]) return tc[w];
  try {
    const [tr, ru, ky] = await Promise.all(['tr', 'ru', 'ky'].map(l => gt(w, l)));
    const o = { key: w, tr, ru, ky };
    tc[w] = o; LS.set('kt_tc', tc);
    return o;
  } catch (e) { return null; }
}

/* ---------- speech ---------- */
let rate = LS.get('kt_rate', 0.9);
function enVoice() {
  const vs = speechSynthesis.getVoices();
  return vs.find(v => /en[-_]US/i.test(v.lang) && /Samantha|Google|Natural|Aaron|Nicky/i.test(v.name)) ||
         vs.find(v => /en[-_](US|GB)/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang));
}
function say(text, onend) {
  if (!('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US'; const v = enVoice(); if (v) u.voice = v;
  u.rate = rate;
  if (onend) u.onend = onend;
  speechSynthesis.speak(u);
}
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};
let playing = false;
function stopPlay() {
  playing = false;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  document.querySelectorAll('.s.now').forEach(e => e.classList.remove('now'));
  const b = document.getElementById('play'); if (b) b.textContent = '▶ Угуу';
}
function playFrom(i) {
  const ss = [...document.querySelectorAll('.text .s')];
  if (i >= ss.length) { stopPlay(); return; }
  playing = true;
  const b = document.getElementById('play'); if (b) b.textContent = '⏸ Токтотуу';
  ss.forEach(e => e.classList.remove('now'));
  const s = ss[i]; s.classList.add('now');
  const r = s.getBoundingClientRect();
  if (r.top < 120 || r.bottom > innerHeight - 40) s.scrollIntoView({ block: 'center', behavior: 'smooth' });
  say(s.textContent, () => { if (playing) playFrom(i + 1); });
}

/* ---------- word lists ---------- */
const learn = () => LS.get('kt_learn', {});
const known = () => LS.get('kt_known', []);
function updCount() { document.getElementById('wc').textContent = Object.keys(learn()).length || ''; }

/* ---------- popup ---------- */
function hidePop() { pop.hidden = true; pop.innerHTML = ''; }
document.addEventListener('click', e => {
  if (!pop.hidden && !pop.contains(e.target) && !e.target.classList.contains('w')) hidePop();
});
async function showPop(el, g, book) {
  const surf = el.textContent;
  const w = el.dataset.w;
  pop.innerHTML = '<div class="pw"><b>' + esc(surf) + '</b><button class="spk" aria-label="Угуу">🔊</button></div>' +
    '<div class="trl"><span>TR</span><i id="ptr">…</i></div>' +
    '<div class="trl"><span>RU</span><i id="pru">…</i></div>' +
    '<div class="trl"><span>KY</span><i id="pky">…</i></div>' +
    '<div class="pb"><button class="kn">✓ Билем</button><button class="le">+ Үйрөнөм</button></div>' +
    '<button class="sent">▶ Бул сүйлөмдү угуу</button>';
  pop.hidden = false;
  const r = el.getBoundingClientRect();
  const pw = pop.offsetWidth;
  let left = r.left + scrollX + r.width / 2 - pw / 2;
  left = Math.max(8 + scrollX, Math.min(left, scrollX + document.documentElement.clientWidth - pw - 8));
  pop.style.left = left + 'px';
  pop.style.top = (r.bottom + scrollY + 8) + 'px';
  pop.querySelector('.spk').onclick = () => { speechSynthesis.cancel(); say(surf); };
  say(surf);
  const res = await lookup(w, g);
  if (pop.hidden) return;
  const set = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = v || '—'; };
  if (res) { set('ptr', res.tr); set('pru', res.ru); set('pky', res.ky); }
  else { set('ptr', 'Интернет жок'); set('pru', ''); set('pky', ''); }
  const key = res && res.key ? res.key : w;
  pop.querySelector('.kn').onclick = () => {
    const L = learn(); delete L[key]; LS.set('kt_learn', L);
    const K = known(); if (!K.includes(key)) K.push(key); LS.set('kt_known', K);
    document.querySelectorAll('.w').forEach(x => { if (lemmas(x.dataset.w).includes(key)) x.classList.remove('lrn'); });
    updCount(); hidePop();
  };
  pop.querySelector('.le').onclick = () => {
    const L = learn(); L[key] = { tr: res ? res.tr : '', ru: res ? res.ru : '', ky: res ? res.ky : '', b: book.t };
    LS.set('kt_learn', L);
    document.querySelectorAll('.w').forEach(x => { if (lemmas(x.dataset.w).includes(key)) x.classList.add('lrn'); });
    updCount(); hidePop();
  };
  pop.querySelector('.sent').onclick = () => {
    const s = el.closest('.s');
    const ss = [...document.querySelectorAll('.text .s')];
    hidePop(); stopPlay(); playFrom(ss.indexOf(s));
  };
}

/* ---------- views ---------- */
async function viewLib() {
  const lv = LS.get('kt_lv', 'ALL');
  const done = LS.get('kt_done', {});
  view.innerHTML = '<section class="hero"><h1>Китеп окуп англисче үйрөн</h1>' +
    '<p>Окуңуз, угуңуз. Каалаган сөздү басып, анын <b>түркчө, орусча жана кыргызча</b> маанисин көрүңүз.</p></section>' +
    '<div class="tabs">' + ['ALL', ...LEVELS].map(l => '<button data-l="' + l + '" class="' + (l === lv ? 'on' : '') + '">' + (l === 'ALL' ? 'Баары' : l) + '</button>').join('') + '</div>' +
    '<div id="list" class="list"><p class="empty">Жүктөлүүдө…</p></div>';
  view.querySelectorAll('.tabs button').forEach(b => b.onclick = () => { LS.set('kt_lv', b.dataset.l); viewLib(); });
  const lvls = lv === 'ALL' ? LEVELS : [lv];
  const all = [];
  for (const l of lvls) all.push(...(await loadLevel(l)));
  const list = document.getElementById('list');
  if (!all.length) { list.innerHTML = '<p class="empty">Бул деңгээлдеги китептер жакында кошулат.</p>'; return; }
  list.innerHTML = all.map(b => {
    const n = words(b.x); const m = Math.max(1, Math.round(n / 130));
    return '<a class="card' + (done[b.id] ? ' done' : '') + '" href="#read/' + esc(b.id) + '"><span class="lvl ' + esc(b.l) + '">' + esc(b.l) + '</span>' +
      '<h3>' + esc(b.t) + '</h3><p>' + esc(b.a) + '</p><small>' + n + ' сөз · ~' + m + ' мүн' + (done[b.id] ? ' · ✓ окулду' : '') + '</small></a>';
  }).join('');
}

function renderText(b, g) {
  const L = learn();
  const lrnKeys = Object.keys(L);
  let si = 0;
  return b.x.split(/\n\s*\n/).map(p => {
    const sents = p.match(/[^.!?]+[.!?]+["”’)]*\s*|[^.!?]+$/g) || [p];
    return '<p>' + sents.map(s => {
      const toks = s.split(/(\s+)/);
      const html = toks.map(t => {
        if (/^\s+$/.test(t) || !t) return t;
        const m = t.match(/^([^A-Za-z]*)([A-Za-z][A-Za-z'’-]*[A-Za-z]|[A-Za-z])?(.*)$/);
        if (!m || !m[2]) return esc(t);
        const w = norm(m[2]);
        const lm = lemmas(w);
        const isK = g && lm.some(c => g[c]);
        const isL = lm.some(c => lrnKeys.includes(c));
        return esc(m[1]) + '<span class="w' + (isK ? ' k' : '') + (isL ? ' lrn' : '') + '" data-w="' + esc(w) + '">' + esc(m[2]) + '</span>' + esc(m[3]);
      }).join('');
      return '<span class="s" data-i="' + (si++) + '">' + html + '</span>';
    }).join('') + '</p>';
  }).join('');
}

async function viewRead(id) {
  const b = await findBook(id);
  if (!b) { view.innerHTML = '<a class="back" href="#">← Китептер</a><p>Китеп табылган жок.</p>'; return; }
  const g = b.g || {};
  const done = LS.get('kt_done', {});
  const n = words(b.x);
  view.innerHTML = '<article class="book"><a class="back" href="#">← Китептер</a>' +
    '<div><span class="lvl ' + esc(b.l) + '">' + esc(b.l) + '</span></div>' +
    '<h1>' + esc(b.t) + '</h1><div class="meta">' + esc(b.a) + ' · ' + n + ' сөз</div>' +
    '<div class="bar"><button id="play" class="btn">▶ Угуу</button>' +
    '<select id="rate" aria-label="Ылдамдык">' + [0.6, 0.75, 0.9, 1, 1.15].map(v => '<option value="' + v + '"' + (v == rate ? ' selected' : '') + '>' + v + '×</option>').join('') + '</select></div>' +
    '<p class="hint">Сөздү басыңыз: маанисин көрөсүз жана угасыз. Боёлгон сөздөр — ушул китептин негизги сөздөрү.</p>' +
    '<div class="text">' + renderText(b, g) + '</div>' +
    '<p style="margin-top:18px"><button id="done" class="btn ' + (done[b.id] ? 'sec' : 'ok') + '">' + (done[b.id] ? '✓ Окулду' : '✓ Окуп бүттүм') + '</button></p></article>';
  document.getElementById('play').onclick = () => {
    if (playing) { stopPlay(); return; }
    const cur = document.querySelector('.s.now');
    playFrom(cur ? +cur.dataset.i : 0);
  };
  document.getElementById('rate').onchange = e => { rate = +e.target.value; LS.set('kt_rate', rate); };
  document.getElementById('done').onclick = e => {
    const d = LS.get('kt_done', {}); d[b.id] = !d[b.id]; if (!d[b.id]) delete d[b.id]; LS.set('kt_done', d);
    e.target.textContent = d[b.id] ? '✓ Окулду' : '✓ Окуп бүттүм';
    e.target.className = 'btn ' + (d[b.id] ? 'sec' : 'ok');
  };
  view.querySelector('.text').addEventListener('click', e => {
    const el = e.target.closest('.w');
    if (el) { e.stopPropagation(); showPop(el, g, b); }
  });
}

function viewWords() {
  const L = learn(); const K = known();
  const keys = Object.keys(L);
  view.innerHTML = '<a class="back" href="#">← Китептер</a><div class="hero"><h1>Сөздөрүм</h1></div>' +
    '<div class="stats"><div><b>' + keys.length + '</b>үйрөнө турган</div><div><b>' + K.length + '</b>билген сөздөр</div></div>' +
    (keys.length ? '<div class="fc" id="fc"></div>' : '') +
    '<div class="wl">' + (keys.length ? keys.map(k => '<div class="wi"><button class="ib sp" data-k="' + esc(k) + '" aria-label="Угуу">🔊</button>' +
      '<div class="wt"><b>' + esc(k) + '</b><div>🇹🇷 ' + esc(L[k].tr) + ' · 🇷🇺 ' + esc(L[k].ru) + ' · 🇰🇬 ' + esc(L[k].ky) + '</div></div>' +
      '<button class="ib ok" data-k="' + esc(k) + '" aria-label="Билем">✅</button><button class="ib rm" data-k="' + esc(k) + '" aria-label="Өчүрүү">✕</button></div>').join('')
      : '<p class="empty">Азырынча сөз жок. Китеп окуп жатканда сөздү басып, «+ Үйрөнөм» дегенди тандаңыз.</p>') + '</div>';
  view.querySelectorAll('.sp').forEach(b => b.onclick = () => say(b.dataset.k));
  view.querySelectorAll('.ok').forEach(b => b.onclick = () => {
    const L2 = learn(); delete L2[b.dataset.k]; LS.set('kt_learn', L2);
    const K2 = known(); if (!K2.includes(b.dataset.k)) K2.push(b.dataset.k); LS.set('kt_known', K2);
    updCount(); viewWords();
  });
  view.querySelectorAll('.rm').forEach(b => b.onclick = () => { const L2 = learn(); delete L2[b.dataset.k]; LS.set('kt_learn', L2); updCount(); viewWords(); });
  if (keys.length) {
    const fc = document.getElementById('fc');
    const next = () => {
      const k = keys[Math.floor(Math.random() * keys.length)];
      fc.innerHTML = '<div class="hint">Өзүңдү текшер</div><div class="big">' + esc(k) + '</div><div id="ans" hidden><p>🇹🇷 ' + esc(L[k].tr) + '<br>🇷🇺 ' + esc(L[k].ru) + '<br>🇰🇬 ' + esc(L[k].ky) + '</p></div>' +
        '<button class="btn sec" id="show">Маанисин көрсөт</button> <button class="btn" id="nx">Кийинки →</button>';
      document.getElementById('show').onclick = () => { document.getElementById('ans').hidden = false; say(k); };
      document.getElementById('nx').onclick = next;
    };
    next();
  }
}

function route() {
  stopPlay(); hidePop();
  const h = decodeURIComponent(location.hash.slice(1));
  if (h.startsWith('read/')) viewRead(h.slice(5));
  else if (h === 'words') viewWords();
  else viewLib();
  window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
updCount();
route();
}
