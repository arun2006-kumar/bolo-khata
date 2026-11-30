'use strict';
// ===== 1. Text helpers: Devanagari -> Latin and a canonical form =====
const DIG = '०१२३४५६७८९';
const CONS = {'क':'k','ख':'kh','ग':'g','घ':'gh','च':'ch','छ':'chh','ज':'j','झ':'jh','ट':'t','ठ':'th','ड':'d','ढ':'dh','ण':'n','त':'t','थ':'th','द':'d','ध':'dh','न':'n','प':'p','फ':'f','ब':'b','भ':'bh','म':'m','य':'y','र':'r','ल':'l','व':'v','श':'sh','ष':'sh','स':'s','ह':'h'};
const VOW = {'अ':'a','आ':'a','इ':'i','ई':'i','उ':'u','ऊ':'u','ए':'e','ऐ':'ai','ओ':'o','औ':'au','ऑ':'o'};
const MAT = {'ा':'a','ि':'i','ी':'i','ु':'u','ू':'u','े':'e','ै':'ai','ो':'o','ौ':'au','ृ':'ri','ॉ':'o'};
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
function toLatin(s) {
  s = String(s).normalize('NFD'); let o = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (DIG.includes(c)) o += DIG.indexOf(c);
    else if (has(VOW, c)) o += VOW[c];
    else if (has(MAT, c)) o += MAT[c];
    else if (c === 'ं' || c === 'ँ') o += 'n';
    else if (has(CONS, c)) {
      let b = CONS[c], n = s[i + 1];
      if (n === '़') { b = c === 'ड' ? 'r' : c === 'ढ' ? 'rh' : b; i++; n = s[i + 1]; }
      o += b;
      if (n === '्') i++;
      else if (n && !has(MAT, n) && /[\u0915-\u0939\u0958-\u095F\u0901\u0902]/.test(n)) o += 'a'; // inherent 'a', dropped at word end
    } else if (c !== '़' && c !== '्') o += c;
  }
  return o;
}
const canon = s => toLatin(String(s).replace(/(\d),(?=\d)/g, '$1')).toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
  .replace(/aa+/g, 'a').replace(/ee+|ii+/g, 'i').replace(/oo+|uu+/g, 'u').replace(/\s+/g, ' ').trim();
const words = t => canon(t).split(' ').filter(Boolean);
const title = s => s.replace(/[^a-zA-Z ]/g, '').trim().toLowerCase().replace(/\b\w/g, c => c.toUpperCase());

// ===== 2. Amounts: digits, Hindi/English number words, dedh/dhai/sade/paune =====
const NUM = {}, FR = {}, MUL = {};
'ek do teen char panch chhe saat aath nau das gyarah barah terah chaudah pandrah solah satrah atharah unnis bees'.split(' ').forEach((w, i) => NUM[canon(w)] = i + 1);
'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ').forEach((w, i) => NUM[canon(w)] = i + 1);
Object.entries({pachchis:25,pachis:25,tees:30,thirty:30,chalis:40,forty:40,pachas:50,fifty:50,saath:60,sixty:60,pachhattar:75,sattar:70,seventy:70,assi:80,eighty:80,nabbe:90,ninety:90}).forEach(([w, v]) => NUM[canon(w)] = v);
Object.entries({dedh:{set:1.5},derh:{set:1.5},der:{set:1.5},dhai:{set:2.5},sava:{set:1.25},sade:{add:.5},sadhe:{add:.5},sarhe:{add:.5},paune:{add:-.25},pone:{add:-.25}}).forEach(([w, v]) => FR[canon(w)] = v);
Object.entries({sau:100,hundred:100,hazar:1000,hajar:1000,thousand:1000}).forEach(([w, v]) => MUL[canon(w)] = v);
const FILL = new Set('rupaye rupee rupees rupiye rupya rs hai he h hain aur and only ka ki ke ko'.split(' '));
function parseAmount(tk) {
  let tot = 0, cur = 0, pa = 0, seen = false;
  for (const t of tk) {
    if (FILL.has(t)) continue;
    if (/^\d+$/.test(t)) { cur += +t; seen = true; }
    else if (has(NUM, t)) { cur += NUM[t]; seen = true; }
    else if (has(FR, t)) { if (FR[t].set) cur = FR[t].set; else pa += FR[t].add; seen = true; }
    else if (has(MUL, t)) { tot += ((cur || 1) + pa) * MUL[t]; cur = 0; pa = 0; seen = true; }
    else return { err: 'unclear' };               // unknown word: never guess
  }
  tot += cur + pa;
  return seen && tot > 0 && tot <= 1000000 ? { val: Math.round(tot) } : { err: seen ? 'unclear' : 'missing' };
}

// ===== 3. Command parsing (wake phrase + 3 fixed commands) =====
const PART = new Set(['ko', 'ne', 'ka', 'ki', 'ke']);
const ACT = /^(udhar|udhari|credit|diy\w*|di|die|diya|jama|paid|pay|payment)$/;
function parseCommand(raw, needWake) {
  let t = canon(raw);
  const w = /\bbol[ou]? ?kh?ata\b/.exec(t);
  if (needWake && !w) return null;                 // no wake phrase: ignore speech
  if (w) t = t.slice(w.index + w[0].length).trim();
  const tk = t.split(' ').filter(Boolean);
  if (!tk.length) return { err: 'wake' };
  const pi = tk.findIndex(x => PART.has(x));
  if (pi < 1) return { err: 'unknown' };
  const name = tk.slice(0, pi).join(' '), rest = tk.slice(pi + 1);
  let type = null;
  if (rest.some(x => /^(udhar|udhari|credit)$/.test(x))) type = 'credit';
  else if (rest.some(x => /^(diy\w*|di|die|diya|jama|paid|pay|payment)$/.test(x))) type = 'payment';
  else if (rest.some(x => /^(baki|baqi|balance|kitna|kitne)$/.test(x))) type = 'balance';
  if (!type) return { err: 'unknown' };
  if (type === 'balance') return { name, type };
  return { name, type, ...parseAmount(rest.filter(x => !ACT.test(x))) };
}

// ===== 4. Name matching: sound-based fuzzy match, never guesses =====
function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return d[a.length][b.length];
}
const kt = w => w.replace(/sh|ch|kh|gh|th|dh|bh|ph|jh/g, m => m[0]).replace(/z/g, 'j').replace(/w/g, 'v').replace(/y/g, 'i')
  .replace(/q/g, 'k').replace(/f/g, 'p').replace(/[aeiouh]/g, '').replace(/(.)\1+/g, '$1') || w;
const toks = s => canon(s).split(' ').filter(Boolean).map(kt);
function score(sp, nm) {
  const s = toks(sp), n = toks(nm);
  if (!s.length || !n.length) return 0;
  let t = 0;
  for (const x of s) t += Math.max(...n.map(y => 1 - lev(x, y) / Math.max(x.length, y.length)));
  return (t / s.length) * (s.length < n.length ? .95 : s.length > n.length ? .8 : 1);
}
function matchName(sp, cs) {
  const r = cs.map(c => ({ c, s: score(sp, c.name) })).filter(x => x.s >= .6).sort((a, b) => b.s - a.s);
  if (!r.length) return { k: 'none' };
  if (r.length === 1 || r[0].s - r[1].s >= .15) return { k: 'one', c: r[0].c };
  return { k: 'many', list: r.filter(x => r[0].s - x.s < .15).slice(0, 3).map(x => x.c) };
}
if (typeof window === 'undefined') { module.exports = { parseCommand, matchName, parseAmount, canon, toLatin }; }
else {
// ===== 5. Storage: IndexedDB, every confirmed entry saved immediately =====
const $ = s => document.querySelector(s);
const DB = new Promise((res, rej) => {
  const r = indexedDB.open('bolokhata', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('customers', { keyPath: 'id' }); r.result.createObjectStore('entries', { keyPath: 'id' }); };
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = async (st, mode, fn) => { const db = await DB; return new Promise((res, rej) => { const t = db.transaction(st, mode), q = fn(t.objectStore(st)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };
const put = (st, o) => tx(st, 'readwrite', s => s.put(o));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2));
let C = [], E = [];
async function load() {
  C = await tx('customers', 'readonly', s => s.getAll()); E = await tx('entries', 'readonly', s => s.getAll());
  if (!C.length) for (const n of ['Ramesh Sharma', 'Ramesh Verma', 'Suresh']) { const c = { id: uid(), name: n, phone: '' }; C.push(c); await put('customers', c); }
}
const eff = e => e.type === 'credit' ? e.amount : e.type === 'payment' ? -e.amount : (e.orig === 'credit' ? -e.amount : e.amount);
const bal = id => E.filter(e => e.cid === id).reduce((s, e) => s + eff(e), 0);
const byName = (a, b) => a.name.localeCompare(b.name);
const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
const btn = (t, f, cls) => { const b = document.createElement('button'); b.textContent = t; b.onclick = f; if (cls) b.className = cls; return b; };

// ===== 6. Messages (Devanagari + Roman) =====
const m = (d, r) => ({ d, r });
const M = {
  nohear: m('आवाज़ साफ़ नहीं आई, दोबारा बोलिए।', 'Awaaz saaf nahi aayi, dobara boliye.'),
  unk: m('मैं समझा नहीं। बोलिए: रमेश को 200 उधार।', 'Main samjha nahi. Bolein: Ramesh ko 200 udhaar.'),
  boliye: m('बोलिए।', 'Boliye.'), howmuch: m('कितने रुपये?', 'Kitne rupaye?'),
  newc: m('नया कस्टमर है। नाम बोलिए।', 'Naya customer hai. Naam boliye.'),
  again: m('दोबारा बोलिए।', 'Dobara boliye.'), nosave: m('सेव नहीं किया।', 'Save nahi kiya.'),
  net: m('वॉइस के लिए इंटरनेट चाहिए।', 'Voice ke liye internet chahiye.'),
  which: l => m(l.map(c => c.name).join(' या ') + '?', l.map(c => c.name).join(' ya ') + '?'),
  confn: n => m(`नाम ${n}, सेव करूँ?`, `Naam ${n}, save karun?`),
  conf: (n, t, a) => t === 'credit' ? m(`${n}, ${a} रुपये उधार, ठीक है?`, `${n}, ${a} rupaye udhaar, theek hai?`) : m(`${n} ने ${a} रुपये दिए, ठीक है?`, `${n} ne ${a} rupaye diye, theek hai?`),
  adv: (o, a, x) => m(`${o} बाकी था, ${a} दिए। ${x} एडवांस रखूँ?`, `${o} baaki tha, ${a} diye. ${x} advance rakhun?`),
  sure: a => m(`${a} रुपये। पक्का? दोबारा हाँ बोलिए।`, `${a} rupaye. Pakka? Dobara haan boliye.`),
  bal: (n, b) => b > 0 ? m(`${n} का ${b} रुपये बाकी है।`, `${n} ka ${b} rupaye baaki hai.`) : b < 0 ? m(`${n} का ${-b} रुपये एडवांस है।`, `${n} ka ${-b} rupaye advance hai.`) : m(`${n} का हिसाब बराबर है।`, `${n} ka hisaab barabar hai.`),
  done: (n, b) => { const x = M.bal(n, b); return m('हो गया। ' + x.d, 'Ho gaya. ' + x.r); }
};

// ===== 7. Status banner and speech (listening, speaking, recognition) =====
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let R = null, shop = false, speaking = false, restarts = 0, fails = 0, D = null, last = { t: '', at: 0 };
const STAT = { idle: 'Shop Mode off', listening: 'Listening — सुन रहा है', processing: 'Processing…', confirm: 'Waiting for confirmation — हाँ / नहीं', stopped: 'Listening stopped', denied: 'Microphone permission denied' };
function setStatus(k, extra) {
  const s = $('#status'); s.className = k; s.textContent = STAT[k] + (extra ? ' · ' + extra : '');
  $('#resume').hidden = !(k === 'stopped' && SR); $('#shop').textContent = shop ? 'Stop Shop Mode' : 'Start Shop Mode';
}
function stopRec() { if (R) { R.onend = null; try { R.abort(); } catch (e) {} R = null; } }
function resume() { if (speaking) return; if (shop) listen(false); else if (D && D.onS) listen(true); }
function say(p) {
  $('#said').innerHTML = `${esc(p.d)}<small>${esc(p.r)}</small>`;
  return new Promise(res => {
    stopRec(); speaking = true;                     // pause mic so the app never hears itself
    const fin = () => { if (!speaking) return; speaking = false; res(); resume(); };
    if (!window.speechSynthesis) return fin();
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(p.d); u.lang = 'hi-IN'; u.onend = u.onerror = fin;
    speechSynthesis.speak(u); setTimeout(fin, 9000);
  });
}
function listen(once) {
  if (!SR) return setStatus('stopped', 'Is browser mein voice nahi hai (Chrome use karein)');
  stopRec(); const r = R = new SR(), t0 = Date.now();
  r.lang = 'hi-IN'; r.continuous = !once; r.interimResults = false;
  r.onstart = () => setStatus(D ? 'confirm' : 'listening');
  r.onresult = e => { restarts = 0; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) heard(e.results[i][0].transcript, once); };
  r.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { shop = false; stopRec(); setStatus('denied'); }
    else if (e.error === 'network') { shop = false; stopRec(); setStatus('stopped', 'internet nahi'); say(M.net); fail(true); }
    else if (e.error === 'no-speech' && once) { if (D) resume(); else { say(M.nohear); fail(); } }
  };
  r.onend = () => {
    if (R !== r) return; R = null;
    if (shop && !speaking) { restarts = Date.now() - t0 < 1500 ? restarts + 1 : 0; if (restarts > 6) { shop = false; setStatus('stopped'); } else setTimeout(() => shop && !R && listen(false), 300); }
  };
  try { r.start(); } catch (e) { setStatus('stopped'); }
}

// ===== 8. Dialogs: one question at a time, 8s timeout on confirmations =====
const yn = (y, n) => t => { const c = canon(t); if (/\b(no|nahi|nahin|na|galat|cancel)\b/.test(c)) n(); else if (/\b(han|ha|ji|yes|theek|thik|sahi|ok|okay)\b/.test(c)) y(); };
function closeD() { if (D) clearTimeout(D.timer); D = null; $('#dlg').hidden = true; }
async function ask(p, btns, onS, ms = 15000) {
  closeD(); const my = D = { onS };
  $('#dlg').hidden = false; $('#dp').innerHTML = `${esc(p.d)}<small>${esc(p.r)}</small>`; const b = $('#db'); b.innerHTML = '';
  [...btns, { t: 'Cancel / रद्द', f: () => { closeD(); say(M.nosave); } }].forEach(x => {
    const e = btn(x.t, () => { e.disabled = true; x.f(); }, x.cls); b.append(e);   // disabled after first tap: no double save
  });
  setStatus('confirm'); await say(p);
  if (D === my) my.timer = setTimeout(() => { if (D === my) { closeD(); say(M.nosave); } }, ms);
}
const YES = f => ({ t: 'हाँ / Haan', cls: 'yes', f }), NO = f => ({ t: 'नहीं / Nahi', cls: 'no', f });
function heard(text, once) {
  const k = text.trim(); if (!k || (k === last.t && Date.now() - last.at < 3000)) return;   // ignore duplicate transcripts
  last = { t: k, at: Date.now() }; $('#heard').textContent = '“' + k + '”'; run(k, once || !shop);
}
function fail(net) { fails++; if (fails >= 2 || net) { fails = 0; openPad(null); } }

// ===== 9. Core flow: command -> customer -> amount -> confirm -> save =====
function run(txt, noWake) {
  if (D) { if (D.onS) D.onS(txt); return; }          // answers need no wake phrase; new commands ignored meanwhile
  const c = parseCommand(txt, !noWake); if (!c) return;
  if (c.err === 'wake') return say(M.boliye);
  if (c.err === 'unknown') { fail(); return say(M.unk); }
  setStatus('processing');
  resolve(c.name, cu => {
    if (c.type === 'balance') return say(M.bal(cu.name, bal(cu.id)));
    if (c.val) return txn(cu, c.type, c.val);
    ask(M.howmuch, [{ t: '🔢 Number pad', f: () => openPad(cu) }], t => { const a = parseAmount(words(t)); if (a.val) txn(cu, c.type, a.val); else say(M.howmuch); });
  });
}
function resolve(name, cb) {
  const r = matchName(name, C);
  if (r.k === 'one') return cb(r.c);
  if (r.k === 'many') return ask(M.which(r.list), r.list.map(c => ({ t: c.name, f: () => { closeD(); cb(c); } })),
    t => { const x = matchName(t, r.list); if (x.k === 'one') { closeD(); cb(x.c); } else say(M.which(r.list)); });
  ask(M.newc, [], t => {                               // unknown name: create only after confirmation
    const nm = title(toLatin(t)); if (!nm) return;
    const make = () => { const c = { id: uid(), name: nm, phone: '' }; C.push(c); put('customers', c); closeD(); render(); cb(c); };
    ask(M.confn(nm), [YES(make), NO(() => { closeD(); say(M.newc); })], yn(make, () => { closeD(); say(M.newc); }));
  });
}
function txn(c, type, amt) {
  const e = { id: uid(), cid: c.id, type, amount: amt, ts: Date.now() }, b = bal(c.id); let done = 0;
  const commit = async () => { if (done++) return; await put('entries', e); E.push(e); fails = 0; closeD(); render(); say(M.done(c.name, bal(c.id))); };
  const no = () => { closeD(); say(M.again); };
  const step2 = () => ask(M.sure(amt), [YES(commit), NO(no)], yn(commit, no), 8000);
  const yes = () => (amt > 5000 ? step2() : commit());
  const over = type === 'payment' && amt > Math.max(b, 0);
  const p = over ? M.adv(Math.max(b, 0), amt, amt - Math.max(b, 0)) : M.conf(c.name, type, amt);
  ask(p, [YES(yes), NO(no)], yn(yes, no), 8000);
}

// ===== 10. UI: list, history, undo, fallback pad, backup =====
function render() {
  const L = $('#list'); L.innerHTML = '';
  [...C].sort(byName).forEach(c => {
    const b = bal(c.id), d = document.createElement('div'); d.className = 'row';
    d.innerHTML = `<span class="nm">${esc(c.name)}</span>` + (b > 0 ? `<b class="red">Baaki ₹${b}</b>` : b < 0 ? `<b class="green">Advance ₹${-b}</b>` : '<b>₹0</b>');
    d.querySelector('.nm').onclick = () => hist(c);
    if (b > 0) { const a = document.createElement('a'); a.className = 'btn'; a.textContent = 'Remind'; a.href = 'sms:' + (c.phone || '') + '?body=' + encodeURIComponent(`Namaste, aapka ${b} rupaye baaki hai. Dhanyavaad.`); d.append(a); }
    L.append(d);
  });
}
function hist(c) {
  const h = $('#hist'); h.hidden = false;
  const rows = E.filter(e => e.cid === c.id).sort((a, b) => b.ts - a.ts).map(e => `<div>${new Date(e.ts).toLocaleString('en-IN')} · ${e.type === 'credit' ? 'Udhaar' : e.type === 'payment' ? 'Payment' : 'Undo (' + e.orig + ')'} · ₹${e.amount}</div>`);
  h.innerHTML = `<b>${esc(c.name)}</b>` + (rows.join('') || '<div>Koi entry nahi</div>');
  h.append(btn('Band karein', () => { h.hidden = true; }));
}
function undo() {
  const l = E.filter(e => e.type !== 'reversal' && !E.some(r => r.ref === e.id)).sort((a, b) => a.ts - b.ts).pop();
  if (!l) return say(m('कुछ उलटने के लिए नहीं है।', 'Undo ke liye koi entry nahi.'));
  const c = C.find(x => x.id === l.cid), what = `${c.name}, ${l.type === 'credit' ? 'udhaar' : 'payment'} ₹${l.amount}`;
  const go = async () => { const r = { id: uid(), cid: l.cid, type: 'reversal', orig: l.type, amount: l.amount, ref: l.id, ts: Date.now() }; await put('entries', r); E.push(r); closeD(); render(); say(M.done(c.name, bal(c.id))); };
  ask(m('यह एंट्री उलट दूँ? ' + what, 'Ye entry ulat doon? ' + what), [YES(go), NO(() => { closeD(); say(M.nosave); })], yn(go, () => { closeD(); say(M.nosave); }), 10000);
}
let pSel = null, pAmt = '';
function openPad(sel) { closeD(); pSel = sel; pAmt = ''; $('#pad').hidden = false; drawPad(); }
function drawPad() {
  const pc = $('#pc'); pc.innerHTML = '';
  [...C].sort(byName).forEach(c => pc.append(btn(c.name, () => { pSel = c; drawPad(); }, pSel === c ? 'sel' : '')));
  $('#pd').textContent = '₹ ' + (pAmt || '0') + (pSel ? '  →  ' + pSel.name : '');
}
function padGo(type) { const a = +pAmt; if (!pSel || !a) return; $('#pad').hidden = true; txn(pSel, type, a); }
function init() {
  ['1','2','3','4','5','6','7','8','9','C','0','⌫'].forEach(k => $('#keys').append(btn(k, () => { pAmt = k === 'C' ? '' : k === '⌫' ? pAmt.slice(0, -1) : (pAmt + k).slice(0, 7); drawPad(); })));
  $('#pcr').onclick = () => padGo('credit'); $('#ppy').onclick = () => padGo('payment'); $('#pcl').onclick = () => { $('#pad').hidden = true; };
  $('#shop').onclick = () => { if (shop) { shop = false; stopRec(); setStatus('idle'); } else { shop = true; restarts = 0; listen(false); } };
  $('#resume').onclick = () => { shop = true; restarts = 0; listen(false); };
  $('#mic').onclick = () => { speechSynthesis.cancel(); listen(true); };
  $('#undo').onclick = undo;
  $('#tg').onclick = () => { const v = $('#tt').value.trim(); if (v) { $('#heard').textContent = '“' + v + '”'; run(v, true); } };
  $('#aa').onclick = async () => { const n = title($('#an').value); if (!n) return; const c = { id: uid(), name: n, phone: $('#ap').value.replace(/[^\d+]/g, '') }; C.push(c); await put('customers', c); $('#an').value = $('#ap').value = ''; render(); };
  $('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ C, E })], { type: 'application/json' })); a.download = 'bolo-khata-backup.json'; a.click(); };
  $('#imp').onchange = async ev => {
    try {
      const d = JSON.parse(await ev.target.files[0].text()); if (!Array.isArray(d.C) || !Array.isArray(d.E)) throw 0;
      if (!confirm('Backup merge karein? Same ID wali entries badal jayengi.')) return;
      for (const c of d.C) await put('customers', c); for (const x of d.E) await put('entries', x); await load(); render();
    } catch (e) { alert('File sahi nahi hai'); }
  };
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
load().then(() => { render(); init(); setStatus('idle'); });
}
