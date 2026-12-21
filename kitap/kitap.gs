/**
 * English Library — server (Google Apps Script).
 * Paste into the Google Sheet: Extensions → Apps Script. Set your teacher code below,
 * run setup() once, then Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone).
 */
const ADMIN = 'CHANGE-ME';   // teacher code for the Teacher Panel — change it before deploying

function setup() {
  const ss = SpreadsheetApp.getActive();
  sheet_(ss, 'Students', ['kod', 'ad', 'sinif', 'avatar', 'satin', 'harcanan', 'kayit', 'son']);
  sheet_(ss, 'Events', ['zaman', 'kod', 'kitap', 'tur', 'puan', 'yildiz']);
}
function sheet_(ss, name, head) {
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); }
  return sh;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function doGet() { return out_({ ok: true, app: 'English Library' }); }

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents || '{}');
    const ss = SpreadsheetApp.getActive();
    const S = sheet_(ss, 'Students', ['kod', 'ad', 'sinif', 'avatar', 'satin', 'harcanan', 'kayit', 'son']);
    const E = sheet_(ss, 'Events', ['zaman', 'kod', 'kitap', 'tur', 'puan', 'yildiz']);
    const rows = S.getDataRange().getValues();
    const find = kod => { for (let i = 1; i < rows.length; i++) if (String(rows[i][0]) === String(kod)) return i; return -1; };
    const now = new Date().toISOString();

    if (d.islem === 'kayit') {
      const ad = String(d.ad || '').trim().slice(0, 60), sinif = String(d.sinif || '').trim().slice(0, 20);
      if (ad.length < 2) return out_({ ok: false });
      let kod; do { kod = code_(); } while (find(kod) > 0);
      S.appendRow([kod, ad, sinif, '🐣', '[]', 0, now, now]);
      return out_({ ok: true, kod, ad, sinif });
    }
    if (d.islem === 'giris') {
      const i = find(String(d.kod || '').toUpperCase()); if (i < 0) return out_({ ok: false });
      const r = rows[i], kitap = books_(E.getDataRange().getValues(), r[0]);
      return out_({ ok: true, kod: r[0], ad: r[1], sinif: r[2], avatar: r[3], satin: JSON.parse(r[4] || '[]'), harcanan: Number(r[5]) || 0, ilerleme: kitap });
    }
    if (d.islem === 'kaydet') {
      const i = find(d.kod); if (i < 0) return out_({ ok: false });
      const ev = (d.olaylar || []).slice(0, 200).map(o => [o.zaman || now, d.kod, String(o.kitap || ''), String(o.tur || ''), Number(o.puan) || 0, Number(o.yildiz) || 0]);
      if (ev.length) E.getRange(E.getLastRow() + 1, 1, ev.length, 6).setValues(ev);
      S.getRange(i + 1, 8).setValue(now);
      return out_({ ok: true });
    }
    if (d.islem === 'profil') {
      const i = find(d.kod); if (i < 0) return out_({ ok: false });
      S.getRange(i + 1, 4, 1, 3).setValues([[String(d.avatar || '🐣'), JSON.stringify(d.satin || []), Number(d.harcanan) || 0]]);
      return out_({ ok: true });
    }
    if (d.islem === 'panel') {
      if (String(d.admin || '') !== ADMIN || ADMIN === 'CHANGE-ME') return out_({ ok: false });
      const ev = E.getDataRange().getValues().slice(1);
      const byKod = {};
      ev.forEach(r => { (byKod[r[1]] = byKod[r[1]] || []).push({ z: r[0], k: r[2], t: r[3], p: Number(r[4]) || 0, y: Number(r[5]) || 0 }); });
      const ogrenciler = rows.slice(1).filter(r => r[0]).map(r => {
        const list = byKod[r[0]] || [], kitap = {};
        list.forEach(o => { const b = kitap[o.k] = kitap[o.k] || {}; if (o.t === 'q') b.q = Math.max(b.q || 0, o.p); else if (o.t) b[o.t] = 1; });
        const yildiz = list.reduce((a, o) => a + o.y, 0) - (Number(r[5]) || 0);
        return { kod: r[0], ad: r[1], sinif: r[2], avatar: r[3], yildiz, kitap, son: r[7], olaylar: list };
      });
      return out_({ ok: true, ogrenciler });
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
