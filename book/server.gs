/**
 * English Library — server (Google Apps Script).
 * Paste into the Google Sheet: Extensions → Apps Script. Set your teacher code below,
 * run setup() once, then Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).
 * Updating: paste the new code, keep your teacher code, then Deploy → Manage deployments → ✏️ Edit →
 * Version: New version → Deploy (the web app URL stays the same).
 */
const ADMIN = 'CHANGE-ME';   // teacher code for the Teacher Panel — change it before deploying
const SHEET_ID = '';         // standalone script: the Google Sheet's ID; leave empty when the script is inside the Sheet
const TZ_OFF = 6;            // school time zone, hours from UTC (Bishkek = +6)
const book_ = () => SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActive();

const H_STU = ['kod', 'ad', 'sinif', 'avatar', 'satin', 'harcanan', 'kayit', 'son', 'birlesti', 'silindi'];   // silindi = deleted by the teacher (hidden, can be restored)
const H_EV = ['zaman', 'kod', 'kitap', 'tur', 'puan', 'yildiz'];
const H_OD = ['id', 'sinif', 'kitap', 'son', 'olusturma', 'not'];
const H_SR = ['id', 'zaman', 'ad', 'sinif', 'durum'];   // 'I forgot my code' requests
const H_YZ = ['id', 'zaman', 'kod', 'kitap', 'metin', 'not', 'yorum', 'notZaman'];   // writings + teacher feedback
const H_PR = ['kod', 'bitis', 'deneme', 'tolomdor'];   // Premium: paid until, free trial date, payment log
/* Premium content lives in a PRIVATE Google Drive folder (never on GitHub). The server gives a file only to a student whose Premium is active. */
const PREM_FOLDER = '1ZkYrSDnqoLeBjmHx9rs2pbr-m55Ba_Yn';
const TRIAL_DAYS = 3;

function setup() {
  const ss = book_();
  sheet_(ss, 'Students', H_STU); sheet_(ss, 'Events', H_EV); sheet_(ss, 'Odevler', H_OD); sheet_(ss, 'Yazilar', H_YZ); sheet_(ss, 'Suranlar', H_SR); sheet_(ss, 'Premium', H_PR);
  DriveApp.getFolderById(PREM_FOLDER).getName();   // asks for Drive permission once
}
function sheet_(ss, name, head) {
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); }
  else if (sh.getLastColumn() < head.length) sh.getRange(1, 1, 1, head.length).setValues([head]);
  return sh;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out_({ ok: true, app: 'English Library', v: 6 }); }

/* same person = same words in the name, in any order, ignoring case and accents */
function norm_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean).sort().join(' ');
}
function day_(iso) { const t = new Date(iso).getTime(); return isNaN(t) ? '' : new Date(t + TZ_OFF * 3600e3).toISOString().slice(0, 10); }
function weekStart_() {
  const loc = new Date(Date.now() + TZ_OFF * 3600e3);
  const d = Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate()) - ((loc.getUTCDay() + 6) % 7) * 864e5;
  return new Date(d - TZ_OFF * 3600e3);
}
const isDone_ = b => b && b.l && b.r && (b.q || 0) >= 3;

/* ---------- fair stars ----------
   Stars are worked out here from what the student did, never taken from the phone.
   l/r/s: 5 each, once per book · q: 2 per quiz point (0–5), only the improvement counts
   y: 5, once, only if the writing really reached the teacher · 👑 books: 0
   A book started less than MIN_SEC after the student's previous book (nobody reads a story that fast)
   earns no stars, and a student can earn at most DAY_CAP stars a day. Such events are kept, marked 'fast' or 'cap'. */
const MIN_SEC = 40, DAY_CAP = 300, BOOK_ID = /^[abc][12]-\d{2,3}$/;
function fair_(list, wrote) {             // list: this student's Event rows; returns copies with col 5 = fair stars, col 6 = flag
  const out = list.map(r => r.slice(0, 6)).sort((a, b) => new Date(a[0]) - new Date(b[0]));
  const st = {}, day = {};
  let lastK = '', lastZ = -Infinity;
  out.forEach(r => {
    const k = String(r[2]), t = String(r[3]), z = new Date(r[0]).getTime();
    let g = 0, f = '';
    if (BOOK_ID.test(k)) {
      let b = st[k];
      if (!b) b = st[k] = { q: 0, fast: lastK !== '' && z - lastZ < MIN_SEC * 1000 };
      if (t === 'q') { const v = Math.max(0, Math.min(5, Number(r[4]) || 0)); if (v > b.q) { g = Math.round((v - b.q) * 2); b.q = v; } }
      else if ((t === 'l' || t === 'r' || t === 's' || (t === 'y' && wrote[k])) && !b[t]) { b[t] = 1; g = 5; }
      if (g && b.fast) { g = 0; f = 'fast'; }
      const d = day_(r[0]);
      if (g && (day[d] || 0) + g > DAY_CAP) { g = Math.max(0, DAY_CAP - (day[d] || 0)); f = 'cap'; }
      day[d] = (day[d] || 0) + g;
      if (k !== lastK || z > lastZ) { lastK = k; lastZ = z; }
    }
    r[5] = g; r[6] = f;
  });
  return out;
}

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    const ss = book_();
    const S = sheet_(ss, 'Students', H_STU), E = sheet_(ss, 'Events', H_EV), O = sheet_(ss, 'Odevler', H_OD), Y = sheet_(ss, 'Yazilar', H_YZ), SR = sheet_(ss, 'Suranlar', H_SR);
    const rows = S.getRange(1, 1, S.getLastRow(), H_STU.length).getValues();
    const find = kod => { for (let i = 1; i < rows.length; i++) if (String(rows[i][0]) === String(kod)) return i; return -1; };
    const resolve = kod => {            // follow merges: an old code points to the account it was merged into
      let i = find(String(kod || '').toUpperCase()), n = 0;
      while (i > 0 && rows[i][8] && n++ < 10) { const j = find(rows[i][8]); if (j < 0) break; i = j; }
      return i > 0 && rows[i][9] ? -1 : i;      // a deleted student cannot log in
    };
    const admin = () => String(d.admin || '') === ADMIN && ADMIN !== 'CHANGE-ME';
    const odevler = sinif => O.getDataRange().getValues().slice(1).filter(r => r[0] && (!sinif || String(r[1]) === String(sinif)))
      .map(r => ({ id: String(r[0]), sinif: String(r[1]), kitap: String(r[2]), son: r[3] instanceof Date ? Utilities.formatDate(r[3], 'GMT+' + TZ_OFF, 'yyyy-MM-dd') : String(r[3]), not: String(r[5] || '') }));
    const yazilar = kod => Y.getDataRange().getValues().slice(1).filter(r => r[0] && (!kod || String(r[2]) === String(kod)))
      .map(r => ({ id: String(r[0]), z: r[1], kod: String(r[2]), kitap: String(r[3]), metin: String(r[4]), not: Number(r[5]) || 0, yorum: String(r[6] || '') }));
    const now = new Date().toISOString();
    let evAll = null, wroteAll = null;
    const fairOf = kod => {                // this student's events with fair stars (cached per request)
      if (!evAll) { evAll = {}; E.getDataRange().getValues().slice(1).forEach(r => { (evAll[r[1]] = evAll[r[1]] || []).push(r); });
        wroteAll = {}; Y.getDataRange().getValues().slice(1).forEach(r => { if (r[0]) (wroteAll[r[2]] = wroteAll[r[2]] || {})[r[3]] = 1; }); }
      return fair_(evAll[kod] || [], wroteAll[kod] || {});
    };
    const P = sheet_(ss, 'Premium', H_PR), pv = P.getDataRange().getValues();
    const prow = kod => { for (let i = 1; i < pv.length; i++) if (String(pv[i][0]) === String(kod)) return i; return -1; };
    const pdate = v => { const t = v ? new Date(v) : null; return t && !isNaN(t) ? t : null; };
    const premOf = kod => { const i = prow(kod), b = i > 0 ? pdate(pv[i][1]) : null; return { bitis: b ? b.toISOString() : '', aktif: !!(b && b > new Date()), denendi: !!(i > 0 && pv[i][2]) }; };
    const pput = (kod, bitis, deneme, log) => {     // insert or update one student's Premium row
      let i = prow(kod);
      if (i < 0) { pv.push([kod, '', '', '[]']); i = pv.length - 1; P.appendRow([kod, '', '', '[]']); }
      const L = JSON.parse(pv[i][3] || '[]'); if (log) L.push(log);
      pv[i] = [kod, bitis.toISOString(), deneme || pv[i][2] || '', JSON.stringify(L.slice(-50))];
      P.getRange(i + 1, 1, 1, 4).setValues([pv[i]]);
    };
    const pmove = (from, to) => {                   // keep Premium when accounts are merged or a code changes
      const a = prow(from); if (a < 0) return;
      const b = prow(to), ba = pdate(pv[a][1]), bb = b > 0 ? pdate(pv[b][1]) : null;
      if (b < 0) { pv[a][0] = to; P.getRange(a + 1, 1).setValue(to); return; }
      if (ba && (!bb || ba > bb)) pput(to, ba, pv[a][2], { z: now, ay: 0, not: 'merged from ' + from });
    };

    if (d.islem === 'kayit') {
      const ad = String(d.ad || '').trim().slice(0, 60), sinif = String(d.sinif || '').trim().slice(0, 20);
      if (ad.length < 2) return out_({ ok: false });
      if (!d.yeni) {
        const n = norm_(ad);
        for (let i = 1; i < rows.length; i++) if (rows[i][0] && !rows[i][8] && !rows[i][9] && String(rows[i][2]) === sinif && norm_(rows[i][1]) === n) return out_({ ok: false, err: 'exists' });
      }
      let kod; do { kod = code_(); } while (find(kod) > 0);
      S.appendRow([kod, ad, sinif, '🐣', '[]', 0, now, now, '', '']);
      return out_({ ok: true, kod, ad, sinif });
    }
    if (d.islem === 'giris') {
      const i = resolve(d.kod); if (i < 0) return out_({ ok: false });
      const r = rows[i], ev = E.getDataRange().getValues(), gunler = {};
      ev.slice(1).forEach(x => { if (String(x[1]) === String(r[0])) gunler[day_(x[0])] = 1; });
      return out_({ ok: true, kod: r[0], ad: r[1], sinif: r[2], avatar: r[3], satin: JSON.parse(r[4] || '[]'), harcanan: Number(r[5]) || 0,
        ilerleme: books_(ev, r[0]), gunler: Object.keys(gunler).filter(Boolean), odevler: odevler(r[2]),
        yeniKod: String(r[0]) !== String(d.kod).toUpperCase() ? r[0] : null, prem: premOf(r[0]) });
    }
    if (d.islem === 'kaydet') {
      const i = resolve(d.kod); if (i < 0) return out_({ ok: false });
      const kod = rows[i][0];
      const tz = o => { const t = new Date(o.zaman).getTime(), n = Date.now(); return isNaN(t) || t > n || t < n - 3 * 864e5 ? now : new Date(t).toISOString(); };   // no future or very old times
      const ev = (d.olaylar || []).slice(0, 200).map(o => [tz(o), kod, String(o.kitap || ''), String(o.tur || ''), Number(o.puan) || 0, Number(o.yildiz) || 0]);
      if (ev.length) E.getRange(E.getLastRow() + 1, 1, ev.length, 6).setValues(ev);
      S.getRange(i + 1, 8).setValue(now);
      return out_({ ok: true, yeni: String(kod) !== String(d.kod) ? kod : null });
    }
    if (d.islem === 'profil') {
      const i = resolve(d.kod); if (i < 0) return out_({ ok: false });
      S.getRange(i + 1, 4, 1, 3).setValues([[String(d.avatar || '🐣'), JSON.stringify(d.satin || []), Number(d.harcanan) || 0]]);
      return out_({ ok: true });
    }
    if (d.islem === 'yaz') {               // a student's writing about a book
      const i = resolve(d.kod); if (i < 0) return out_({ ok: false });
      const metin = String(d.metin || '').trim().slice(0, 2000), kitap = String(d.kitap || '').trim();
      if (metin.split(/\s+/).length < 5 || !kitap) return out_({ ok: false, err: 'short' });
      const v = Y.getDataRange().getValues(); let row = -1;
      for (let j = 1; j < v.length; j++) if (String(v[j][2]) === String(rows[i][0]) && String(v[j][3]) === kitap) row = j;
      if (row > 0) Y.getRange(row + 1, 2, 1, 4).setValues([[now, rows[i][0], kitap, metin]]);    // rewrite keeps the teacher's earlier feedback
      else Y.appendRow([Utilities.getUuid().slice(0, 8), now, rows[i][0], kitap, metin, '', '', '']);
      return out_({ ok: true });
    }
    if (d.islem === 'yazilarim') {
      const i = resolve(d.kod); if (i < 0) return out_({ ok: false });
      return out_({ ok: true, yazilar: yazilar(rows[i][0]).map(x => ({ kitap: x.kitap, metin: x.metin, not: x.not, yorum: x.yorum })) });
    }
    if (d.islem === 'rapor') {             // weekly report for parents: this week's activity of one student
      const i = resolve(d.kod); if (i < 0) return out_({ ok: false });
      const from = weekStart_().getTime() - (d.gecen ? 7 * 864e5 : 0), to = from + 7 * 864e5;
      const ev = fairOf(rows[i][0]).map(r => ({ z: r[0], k: r[2], t: r[3], p: Number(r[4]) || 0, y: r[5] }));
      return out_({ ok: true, ad: rows[i][1], sinif: rows[i][2], hafta: new Date(from).toISOString(), olaylar: ev.filter(o => { const t = new Date(o.z).getTime(); return t >= from && t < to; }), tumu: ev.length });
    }
    if (d.islem === 'unuttum') {           // a student forgot the code: the teacher sees the request in the panel
      const ad = String(d.ad || '').trim().slice(0, 60), sinif = String(d.sinif || '').trim().slice(0, 20);
      if (ad.length < 2) return out_({ ok: false });
      const open = SR.getDataRange().getValues().slice(1).filter(r => r[0] && !r[4]);
      if (open.length >= 200 || open.some(r => norm_(r[2]) === norm_(ad) && String(r[3]) === sinif)) return out_({ ok: true });
      SR.appendRow([Utilities.getUuid().slice(0, 8), now, ad, sinif, '']);
      return out_({ ok: true });
    }
    if (d.islem === 'prem') {              // a student's Premium status
      const i = resolve(d.kod); if (i < 0) return out_({ ok: false });
      return out_({ ok: true, prem: premOf(rows[i][0]) });
    }
    if (d.islem === 'deneme') {            // start the free trial: once per student (same name + class counts as the same student)
      const i = resolve(d.kod); if (i < 0) return out_({ ok: false });
      const kod = rows[i][0], n = norm_(rows[i][1]), sinif = String(rows[i][2]);
      const same = rows.slice(1).filter(x => x[0] && String(x[2]) === sinif && norm_(x[1]) === n).map(x => String(x[0]));
      if (same.some(k => premOf(k).denendi) || premOf(kod).aktif) return out_({ ok: false, err: 'used', prem: premOf(kod) });
      pput(kod, new Date(Date.now() + TRIAL_DAYS * 864e5), now, { z: now, ay: 0, not: 'trial' });
      return out_({ ok: true, prem: premOf(kod) });
    }
    if (d.islem === 'pget') {              // one Premium item (book, test, …) — only for active Premium or the teacher
      const id = String(d.id || '');
      if (!/^[a-z0-9-]{2,60}$/.test(id)) return out_({ ok: false, err: 'bad' });
      if (!admin()) { const i = resolve(d.kod); if (i < 0 || !premOf(rows[i][0]).aktif) return out_({ ok: false, err: 'premium' }); }
      const C = CacheService.getScriptCache(); let txt = C.get('p:' + id);
      if (!txt) {
        const it = DriveApp.getFolderById(PREM_FOLDER).getFilesByName(id + '.json');
        if (!it.hasNext()) return out_({ ok: false, err: 'missing' });
        txt = it.next().getBlob().getDataAsString('UTF-8');
        if (txt.length < 95000) C.put('p:' + id, txt, 21600);
      }
      return out_({ ok: true, data: JSON.parse(txt) });
    }
    if (d.islem === 'pset') {              // teacher: add Premium months (ay: 1 / 3 / 12) or cancel (ay: 0)
      if (!admin()) return out_({ ok: false, err: 'admin' });
      const i = resolve(d.kod); if (i < 0) return out_({ ok: false });
      const kod = rows[i][0], ay = Number(d.ay) || 0, cur = pdate(prow(kod) > 0 ? pv[prow(kod)][1] : '');
      let b;
      if (ay > 0) { b = cur && cur > new Date() ? new Date(cur) : new Date(); b.setMonth(b.getMonth() + ay); }
      else b = new Date();
      pput(kod, b, '', { z: now, ay, not: String(d.not || '').slice(0, 100) });
      return out_({ ok: true, prem: premOf(kod) });
    }
    if (d.islem === 'odevlerim') {
      return out_({ ok: true, odevler: odevler(d.sinif) });
    }
    if (d.islem === 'tablo') {            // public leaderboard: weekly class race + every student (no codes, short names)
      const from = weekStart_().getTime();
      const me = d.kod ? resolve(d.kod) : -1;
      const td = day_(new Date().toISOString()), dn = s => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5);
      const sinif = {}, top = [], herkes = [];
      rows.slice(1).forEach((r, ix) => {
        if (!r[0] || r[8] || r[9]) return;
        const list = fairOf(r[0]), st = {}, gun = {};
        let y = 0, k = 0, Y = 0, K = 0;
        list.forEach(x => {
          const t = new Date(x[0]).getTime(), b = st[x[2]] = st[x[2]] || {}, was = isDone_(b);
          if (x[3] === 'q') b.q = Math.max(b.q || 0, Number(x[4]) || 0); else if (x[3]) b[x[3]] = 1;
          const nowDone = !was && isDone_(b);
          Y += Number(x[5]) || 0; if (nowDone) K++;
          if (t >= from) { y += Number(x[5]) || 0; if (nowDone) k++; }
          gun[day_(x[0])] = 1;
        });
        let seri = 0, g = gun[td] ? dn(td) : dn(td) - 1; const set = {}; Object.keys(gun).forEach(x => { if (x) set[dn(x)] = 1; });
        while (set[g]) { seri++; g--; }
        const c = String(r[2] || 'Other'), s = sinif[c] = sinif[c] || { sinif: c, yildiz: 0, kitap: 0, aktif: 0, ogrenci: 0 };
        s.ogrenci++; s.yildiz += y; s.kitap += k; if (y > 0) s.aktif++;
        const p = String(r[1]).trim().split(/\s+/), ad = p[0] + (p[1] ? ' ' + p[1][0] + '.' : '');
        if (y > 0) top.push({ ad, sinif: c, avatar: r[3], yildiz: y, kitap: k });
        herkes.push({ ad, sinif: c, avatar: r[3], h: y, hk: k, t: Y, tk: K, seri, ben: ix + 1 === me || undefined });
      });
      top.sort((a, b) => b.yildiz - a.yildiz);
      return out_({ ok: true, hafta: weekStart_().toISOString(), siniflar: Object.keys(sinif).map(k => sinif[k]).sort((a, b) => b.yildiz - a.yildiz), enIyi: top.slice(0, 10), herkes });
    }

    /* ---------- teacher only ---------- */
    if (!admin()) return out_({ ok: false });
    if (d.islem === 'panel') {
      const ogrenciler = rows.slice(1).filter(r => r[0] && !r[8] && !r[9]).map(r => {
        const list = fairOf(r[0]).map(x => ({ z: x[0], k: x[2], t: x[3], p: Number(x[4]) || 0, y: x[5], f: x[6] || undefined })), kitap = {};
        list.forEach(o => { const b = kitap[o.k] = kitap[o.k] || {}; if (o.t === 'q') b.q = Math.max(b.q || 0, o.p); else if (o.t) b[o.t] = 1; });
        const yildiz = list.reduce((a, o) => a + o.y, 0) - (Number(r[5]) || 0);
        const supheli = Object.keys(list.reduce((m, o) => { if (o.f === 'fast') m[o.k] = 1; return m; }, {})).length;   // books 'read' impossibly fast
        return { kod: r[0], ad: r[1], sinif: r[2], avatar: r[3], yildiz, kitap, son: r[7], olaylar: list, supheli };
      });
      const silinenler = rows.slice(1).filter(r => r[0] && !r[8] && r[9]).map(r => ({ kod: r[0], ad: r[1], sinif: r[2], avatar: r[3], silindi: r[9] }));
      const suranlar = SR.getDataRange().getValues().slice(1).filter(r => r[0] && !r[4]).map(r => {
        const w = norm_(r[2]).split(' ').filter(x => x.length > 1);
        const aday = rows.slice(1).filter(x => x[0] && !x[8] && (!r[3] || String(x[2]) === String(r[3])) && w.some(t => norm_(x[1]).split(' ').indexOf(t) >= 0)).map(x => ({ kod: x[0], ad: x[1], sinif: x[2], silindi: !!x[9] }));
        return { id: String(r[0]), z: r[1], ad: String(r[2]), sinif: String(r[3]), aday };
      });
      ogrenciler.forEach(o => { const p = premOf(o.kod); o.prem = p.bitis; o.premAktif = p.aktif; o.deneme = p.denendi; });
      return out_({ ok: true, v: 7, ogrenciler, silinenler, suranlar, odevler: odevler(''), yazilar: yazilar('') });
    }
    if (d.islem === 'birlestir') {        // move everything from account "kaynak" into account "hedef"
      const a = find(String(d.kaynak || '')), b = find(String(d.hedef || ''));
      if (a < 0 || b < 0 || a === b || rows[a][8] || rows[b][8] || rows[b][9]) return out_({ ok: false, err: 'bad' });
      const n = E.getLastRow() - 1;
      if (n > 0) {
        const col = E.getRange(2, 2, n, 1).getValues();
        let ch = false; col.forEach(c => { if (String(c[0]) === String(rows[a][0])) { c[0] = rows[b][0]; ch = true; } });
        if (ch) E.getRange(2, 2, n, 1).setValues(col);
      }
      const satin = JSON.parse(rows[b][4] || '[]'); JSON.parse(rows[a][4] || '[]').forEach(x => { if (satin.indexOf(x) < 0) satin.push(x); });
      S.getRange(b + 1, 5, 1, 2).setValues([[JSON.stringify(satin), (Number(rows[b][5]) || 0) + (Number(rows[a][5]) || 0)]]);
      S.getRange(a + 1, 9).setValue(rows[b][0]);
      pmove(rows[a][0], rows[b][0]);
      return out_({ ok: true });
    }
    if (d.islem === 'yaz_not') {           // teacher feedback on a writing: mark 1–5 and a comment
      const v = Y.getDataRange().getValues();
      for (let j = 1; j < v.length; j++) if (String(v[j][0]) === String(d.id)) {
        const not = Math.max(0, Math.min(5, Number(d.not) || 0));
        Y.getRange(j + 1, 6, 1, 3).setValues([[not || '', String(d.yorum || '').slice(0, 500), now]]);
        return out_({ ok: true });
      }
      return out_({ ok: false });
    }
    if (d.islem === 'kod_degis') {         // give a student a new code; all their history moves with it
      const a = find(String(d.eski || '')), yeni = String(d.yeni || '').trim().toUpperCase();
      if (a < 0 || !/^[A-Z0-9]{4,8}$/.test(yeni)) return out_({ ok: false, err: 'bad' });
      if (find(yeni) > 0) return out_({ ok: false, err: 'taken' });
      const eski = String(rows[a][0]);
      const move = (sh, col) => { const n = sh.getLastRow() - 1; if (n < 1) return; const r = sh.getRange(2, col, n, 1), v = r.getValues(); let ch = false; v.forEach(c => { if (String(c[0]) === eski) { c[0] = yeni; ch = true; } }); if (ch) r.setValues(v); };
      move(E, 2); move(Y, 3); move(S, 9);     // events, writings, accounts merged into this one
      S.getRange(a + 1, 1).setValue(yeni);
      pmove(eski, yeni);
      return out_({ ok: true, kod: yeni });
    }
    if (d.islem === 'suran_ok') {
      const v = SR.getDataRange().getValues();
      for (let j = 1; j < v.length; j++) if (String(v[j][0]) === String(d.id)) SR.getRange(j + 1, 5).setValue(now);
      return out_({ ok: true });
    }
    if (d.islem === 'sil' || d.islem === 'geri') {     // hide a student (delete) or bring them back (restore)
      const i = find(String(d.kod || '')); if (i < 0 || rows[i][8]) return out_({ ok: false });
      S.getRange(i + 1, 10).setValue(d.islem === 'sil' ? now : '');
      return out_({ ok: true });
    }
    if (d.islem === 'odev_ekle') {
      const sinif = String(d.sinif || '').trim(), kitap = String(d.kitap || '').trim();
      if (!sinif || !kitap) return out_({ ok: false });
      const id = Utilities.getUuid().slice(0, 8);
      O.appendRow([id, sinif, kitap, String(d.son || ''), now, String(d.not || '').slice(0, 200)]);
      return out_({ ok: true, id });
    }
    if (d.islem === 'odev_sil') {
      const v = O.getDataRange().getValues();
      for (let i = v.length - 1; i >= 1; i--) if (String(v[i][0]) === String(d.id)) O.deleteRow(i + 1);
      return out_({ ok: true });
    }
    return out_({ ok: false, err: 'unknown' });
  } catch (x) {
    return out_({ ok: false, err: String(x) });
  } finally { lock.releaseLock(); }
}
function books_(ev, kod) {
  const kitap = {};
  ev.slice(1).forEach(r => { if (String(r[1]) !== String(kod)) return; const b = kitap[r[2]] = kitap[r[2]] || {}; if (r[3] === 'q') b.q = Math.max(b.q || 0, Number(r[4]) || 0); else if (r[3]) b[r[3]] = 1; });
  return kitap;
}
function code_() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)]; return s; }
