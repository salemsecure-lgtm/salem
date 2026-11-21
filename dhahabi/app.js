/* ذهبي — أسعار الذهب في السعودية، حاسبة، محفظة، وتوصية يومية */
'use strict';

/* ============================== constants & utils ============================== */
const OZ = 31.1034768;          // grams per troy ounce
const PEG = 3.75;               // SAR per USD (fixed peg)
const KARATS = [24, 22, 21, 18];
const TYPES = { jewelry: 'مشغولات', bullion: 'سبيكة', coin: 'جنيه/عملة' };
const BULLION_SIZES = [
  { g: 1, label: '1 غرام' }, { g: 2.5, label: '2.5 غرام' }, { g: 5, label: '5 غرام' }, { g: 10, label: '10 غرام' },
  { g: 20, label: '20 غرام' }, { g: 31.1035, label: 'أونصة (31.1 غ)' }, { g: 50, label: '50 غرام' }, { g: 100, label: '100 غرام' },
  { g: 250, label: '250 غرام' }, { g: 500, label: '500 غرام' }, { g: 1000, label: '1 كيلو' },
];
const SOVEREIGN = { g: 7.98, k: 22 };
const NISAB_G = 85;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/,/g, '').replace('٫', '.')); return isFinite(n) ? n : NaN; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

function fmt(n, d = 2) {
  if (n == null || !isFinite(n)) return '—';
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
function fmtW(w) { return w == null || !isFinite(w) ? '—' : String(+(+w).toFixed(2)); }
function fmtSigned(n, d = 2) { if (n == null || !isFinite(n)) return '—'; return (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), d); }
function pct(n, d = 2) { if (n == null || !isFinite(n)) return '—'; return fmtSigned(n * 100, d) + '%'; }
function N(n, d = 2) { return `<span class="num">${fmt(n, d)}</span>`; }
function cls(n) { return n > 0.00001 ? 'up' : n < -0.00001 ? 'down' : 'flat'; }
function isoDate(d = new Date()) { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
function utcIso(ms) { return new Date(ms).toISOString().slice(0, 10); }
function arDate(iso, opts) { try { return new Intl.DateTimeFormat('ar-u-ca-gregory-nu-latn', opts || { day: 'numeric', month: 'short' }).format(new Date(iso + 'T12:00:00')); } catch (e) { return iso; } }
function arTime(ms) { try { return new Date(ms).toLocaleTimeString('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }
function agoText(ms) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'الآن'; if (m < 60) return `قبل ${m} د`;
  const h = Math.round(m / 60); if (h < 24) return `قبل ${h} س`;
  return arDate(isoDate(new Date(ms)));
}

/* ============================== state ============================== */
function defaultState() {
  return {
    v: 1,
    settings: {
      premiumPct: 0,            // local market premium over international spot (%)
      manual24: 0,              // manual override for 24k gram price (SAR)
      vatRate: 15,
      bullionVatOnMaking: true, // investment gold value is zero-rated; making charge taxed by default
      making: { jewelry: { 24: 20, 22: 25, 21: 25, 18: 35 }, coin: 15 },
      bullionMaking: [
        { g: 1, m: 25 }, { g: 2.5, m: 15 }, { g: 5, m: 10 }, { g: 10, m: 7 }, { g: 20, m: 6 }, { g: 31.1035, m: 5 },
        { g: 50, m: 4.5 }, { g: 100, m: 3.5 }, { g: 250, m: 3 }, { g: 500, m: 2.5 }, { g: 1000, m: 2 },
      ],
      buyback: { jewelry: 1.5, bullion: 0.5, coin: 1 }, // % the shop deducts when buying from you
      profitTarget: 8,          // net % profit before suggesting to sell
      notify: { enabled: true, hour: 10 },
      alerts: [],
      zakatJewelry: true,
      theme: 'auto',
    },
    holdings: [],
    cache: { spot: null, history: null, analysis: null },
    myLog: {},       // {date: g24} self-recorded
    signalLog: [],   // [{d, s, k, p21}]
    ui: { calcMode: 'buy', calcType: 'jewelry', calcKarat: 21, calcWeight: '', chartRange: 130, chartKarat: 21 },
  };
}
function merge(def, saved) {
  if (saved == null || typeof saved !== typeof def) return def;
  if (Array.isArray(def)) return Array.isArray(saved) ? saved : def;
  if (typeof def !== 'object' || def === null) return saved;
  const out = { ...def };
  for (const k of Object.keys(saved)) out[k] = k in def ? merge(def[k], saved[k]) : saved[k];
  return out;
}
let S = defaultState();
function load() {
  let raw = null;
  try { raw = window.Native ? Native.load() : localStorage.getItem('goldapp'); } catch (e) { }
  try { S = merge(defaultState(), raw ? JSON.parse(raw) : {}); } catch (e) { S = defaultState(); }
}
let saveT = 0;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const s = JSON.stringify(S);
    try { window.Native ? Native.save(s) : localStorage.setItem('goldapp', s); } catch (e) { }
  }, 120);
}

/* ============================== network ============================== */
let reqSeq = 0; const pending = {};
window.__nh = (id, code, body) => {
  const p = pending[id]; if (!p) return; delete pending[id];
  if (code >= 200 && code < 300) p.res(body); else p.rej(new Error('HTTP ' + code + ' ' + String(body).slice(0, 80)));
};
function httpGet(url, timeout = 15000) {
  if (window.Native && Native.http) {
    return new Promise((res, rej) => {
      const id = String(++reqSeq); pending[id] = { res, rej };
      setTimeout(() => { if (pending[id]) { delete pending[id]; rej(new Error('timeout')); } }, timeout + 2000);
      Native.http(id, url);
    });
  }
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
  return fetch(url, { cache: 'no-store', signal: ctl.signal }).then(r => { clearTimeout(t); if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
}
const getJSON = async url => JSON.parse(await httpGet(url));

async function fetchSpot() {
  const sources = [
    async () => {
      const j = await getJSON('https://api.gold-api.com/price/XAU');
      if (!(j.price > 300)) throw new Error('bad');
      return { usd: +j.price, ts: Date.parse(j.updatedAt) || Date.now(), src: 'gold-api.com' };
    },
    async () => {
      if (!window.Native) throw new Error('no-cors'); // Swissquote sends no CORS headers; usable only through the native bridge
      const j = await getJSON('https://forex-data-feed.swissquote.com/public-quotes/bboquotes/instrument/XAU/USD');
      const p = j[0].spreadProfilePrices[0];
      if (!(p.bid > 300)) throw new Error('bad');
      return { usd: (p.bid + p.ask) / 2, bid: p.bid, ask: p.ask, ts: j[0].ts || Date.now(), src: 'Swissquote' };
    },
    async () => {
      const j = await getJSON('https://data-api.binance.vision/api/v3/ticker/price?symbol=PAXGUSDT');
      if (!(+j.price > 300)) throw new Error('bad');
      return { usd: +j.price, ts: Date.now(), src: 'PAXG / Binance' };
    },
    async () => {
      const j = await getJSON('https://api.exchange.coinbase.com/products/PAXG-USD/ticker');
      if (!(+j.price > 300)) throw new Error('bad');
      return { usd: +j.price, ts: Date.now(), src: 'PAXG / Coinbase' };
    },
  ];
  for (const s of sources) { try { return await s(); } catch (e) { } }
  throw new Error('spot-failed');
}

async function fetchHistory() {
  const sources = [
    async () => {
      const j = await getJSON('https://data-api.binance.vision/api/v3/klines?symbol=PAXGUSDT&interval=1d&limit=1000');
      return { src: 'PAXG / Binance', rows: j.map(k => [k[0], +k[4]]) };
    },
    async () => {
      const j = await getJSON('https://api.kraken.com/0/public/OHLC?pair=PAXGUSD&interval=1440');
      const key = Object.keys(j.result || {}).find(k => k !== 'last');
      return { src: 'PAXG / Kraken', rows: j.result[key].map(k => [k[0] * 1000, +k[4]]) };
    },
    async () => {
      const j = await getJSON('https://api.exchange.coinbase.com/products/PAXG-USD/candles?granularity=86400');
      return { src: 'PAXG / Coinbase', rows: j.map(k => [k[0] * 1000, +k[4]]) };
    },
  ];
  for (const s of sources) {
    try {
      const r = await s();
      const map = new Map();
      for (const [ms, c] of r.rows) {
        if (!(c > 300)) continue;
        const wd = new Date(ms).getUTCDay();
        if (wd === 0 || wd === 6) continue; // gold market is closed on weekends
        map.set(utcIso(ms), c);
      }
      const data = [...map.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1);
      if (data.length < 60) throw new Error('short');
      return { src: r.src, ts: Date.now(), data };
    } catch (e) { }
  }
  throw new Error('history-failed');
}

/* ============================== pricing ============================== */
const set = () => S.settings;
function spotUsd() { return S.cache.spot ? S.cache.spot.usd : null; }
function g24() {
  if (set().manual24 > 0) return set().manual24;
  const u = spotUsd(); if (!u) return null;
  return u * PEG / OZ * (1 + (set().premiumPct || 0) / 100);
}
function rawK(k) { const g = g24(); return g == null ? null : g * k / 24; }
function bullionMaking(w) {
  const t = [...set().bullionMaking].sort((a, b) => a.g - b.g);
  let m = t[0] ? t[0].m : 0;
  for (const r of t) if (w + 1e-6 >= r.g) m = r.m;
  return m;
}
function defaultMaking(type, k, w) {
  if (type === 'bullion') return bullionMaking(w || 10);
  if (type === 'coin') return set().making.coin;
  return set().making.jewelry[k] ?? 25;
}
function vatRule(type, k) {
  const v = (set().vatRate || 0) / 100;
  // Investment gold (purity ≥ 99%) is zero-rated in KSA; jewellery and non-qualifying coins are 15%.
  if (type === 'bullion' || (type === 'coin' && k === 24)) return { gold: 0, making: set().bullionVatOnMaking ? v : 0 };
  return { gold: v, making: v };
}
function buybackPct(type) { return (set().buyback[type] ?? 1.5) / 100; }
function buyQuote(type, k, w, making) {
  const r = rawK(k); if (r == null || !(w > 0)) return null;
  const gold = r * w, mk = (making || 0) * w, vr = vatRule(type, k);
  const vatGold = gold * vr.gold, vatMk = mk * vr.making, vat = vatGold + vatMk;
  const total = gold + mk + vat;
  const d = buybackPct(type);
  const resale = gold * (1 - d);
  return { r, gold, mk, vat, vatGold, vatMk, vr, total, perG: total / w, resale, d, rise: total / resale - 1 };
}
function sellQuote(type, k, w) {
  const r = rawK(k); if (r == null || !(w > 0)) return null;
  const gross = r * w, d = buybackPct(type), ded = gross * d;
  return { r, gross, d, ded, net: gross - ded, perG: (gross - ded) / w };
}
function holdingCalc(h) {
  const r = rawK(h.karat); if (r == null) return null;
  const gross = r * h.weight, d = buybackPct(h.type), net = gross * (1 - d);
  const paid = h.paid > 0 ? h.paid : null;
  const pl = paid ? net - paid : null, plPct = paid ? pl / paid : null;
  const be = paid ? paid / (h.weight * (1 - d)) : null; // break-even price per gram of this karat
  return { r, gross, net, d, paid, pl, plPct, be, pure: h.weight * h.karat / 24 };
}

/* ============================== indicators & signal ============================== */
function smaAt(a, n, i) { if (i + 1 < n) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) s += a[j]; return s / n; }
function smaSeries(a, n) { const out = new Array(a.length).fill(null); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; if (i >= n) s -= a[i - n]; if (i >= n - 1) out[i] = s / n; } return out; }
function stdAt(a, n, i) { const m = smaAt(a, n, i); if (m == null) return null; let v = 0; for (let j = i - n + 1; j <= i; j++) v += (a[j] - m) ** 2; return Math.sqrt(v / n); }
function rsi(a, n = 14) {
  if (a.length < n + 2) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = a[i] - a[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= n; l /= n;
  for (let i = n + 1; i < a.length; i++) { const d = a[i] - a[i - 1]; g = (g * (n - 1) + Math.max(d, 0)) / n; l = (l * (n - 1) + Math.max(-d, 0)) / n; }
  if (l === 0) return 100; return 100 - 100 / (1 + g / l);
}

function analyze(c) {
  const i = c.length - 1, P = c[i];
  const s50 = smaAt(c, 50, i), s200 = smaAt(c, 200, i), s20 = smaAt(c, 20, i), sd20 = stdAt(c, 20, i);
  const R = rsi(c, 14);
  const bbU = s20 + 2 * sd20, bbL = s20 - 2 * sd20, pB = (P - bbL) / (bbU - bbL);
  const yr = c.slice(-252), hi = Math.max(...yr), lo = Math.min(...yr), pos = hi > lo ? (P - lo) / (hi - lo) : 0.5;
  const r5 = c.length > 6 ? P / c[i - 5] - 1 : 0;
  const parts = [];

  // 1) Long-term trend
  let t = 0, tn = 'متذبذب: لا يوجد اتجاه واضح على المدى المتوسط.';
  if (s200 != null && s50 != null) {
    if (P > s200 && s50 > s200) { t = 10; tn = 'صاعد: السعر ومتوسط 50 يوم فوق متوسط 200 يوم، والانخفاضات غالباً فرص.'; }
    else if (P < s200 && s50 < s200) { t = -10; tn = 'هابط: السعر ومتوسط 50 يوم تحت متوسط 200 يوم، فالشراء المبكر محفوف بالمخاطر.'; }
  }
  parts.push({ key: 'trend', t: 'الاتجاه العام', v: s200 ? `م50 ${fmt(s50, 0)} • م200 ${fmt(s200, 0)}` : '—', pts: t, note: tn });

  // 2) Distance from 200-day average
  let dv = 0, dn = 'السعر قريب من متوسطه الطويل.'; const dev = s200 ? P / s200 - 1 : 0;
  if (s200) {
    if (dev > 0.20) { dv = -10; dn = 'السعر أعلى بكثير من متوسط 200 يوم، وهذا تمدد يرفع احتمال التصحيح.'; }
    else if (dev < -0.15) { dv = 10; dn = 'السعر أقل بكثير من متوسط 200 يوم، أي أنه مخفّض تاريخياً.'; }
  }
  parts.push({ key: 'dev', t: 'البعد عن متوسط 200 يوم', v: s200 ? pct(dev, 1) : '—', pts: dv, note: dn });

  // 3) RSI 14
  let r = 0, rn = 'زخم متوازن.';
  if (R != null) {
    if (R < 30) { r = 30; rn = 'تشبّع بيعي: هبوط حاد قد يتبعه ارتداد.'; }
    else if (R < 40) { r = 15; rn = 'ضعف في الزخم يقترب من التشبّع البيعي.'; }
    else if (R > 70) { r = -30; rn = 'تشبّع شرائي: صعود سريع قد يتبعه تصحيح.'; }
    else if (R > 60) { r = -15; rn = 'زخم مرتفع يقترب من التشبّع الشرائي.'; }
  }
  parts.push({ key: 'rsi', t: 'مؤشر القوة النسبية (14)', v: R != null ? fmt(R, 0) : '—', pts: r, note: rn });

  // 4) Bollinger %B
  let b = 0, bn = 'السعر داخل نطاقه الطبيعي لآخر 20 يوماً.';
  if (isFinite(pB)) {
    if (pB < 0) { b = 20; bn = 'السعر تحت الحد السفلي لنطاق بولينجر، أي انخفاض غير معتاد.'; }
    else if (pB < 0.2) { b = 10; bn = 'السعر قرب الحد السفلي لنطاق بولينجر.'; }
    else if (pB > 1) { b = -20; bn = 'السعر فوق الحد العلوي لنطاق بولينجر، أي ارتفاع غير معتاد.'; }
    else if (pB > 0.8) { b = -10; bn = 'السعر قرب الحد العلوي لنطاق بولينجر.'; }
  }
  parts.push({ key: 'bb', t: 'نطاق بولينجر (20 يوم)', v: isFinite(pB) ? fmt(pB * 100, 0) + '%' : '—', pts: b, note: bn });

  // 5) Position in 52-week range
  let y = 0, yn = 'في منتصف نطاق السنة.';
  if (pos < 0.2) { y = 10; yn = 'قرب أدنى مستوى في 52 أسبوعاً.'; }
  else if (pos > 0.9) { y = -10; yn = 'قرب أعلى مستوى في 52 أسبوعاً.'; }
  parts.push({ key: 'y52', t: 'الموقع في نطاق السنة', v: fmt(pos * 100, 0) + '%', pts: y, note: yn });

  // 6) Short-term momentum
  let m = 0, mn = 'حركة الأسبوع طبيعية.';
  if (r5 < -0.04) { m = 10; mn = 'هبوط حاد خلال 5 جلسات.'; }
  else if (r5 > 0.04) { m = -10; mn = 'صعود حاد خلال 5 جلسات.'; }
  parts.push({ key: 'mom', t: 'تغيّر آخر 5 جلسات', v: pct(r5, 1), pts: m, note: mn });

  let score = parts.reduce((s, p) => s + p.pts, 0), cap = null;
  // Trend filter: in a confirmed downtrend never go beyond "gradual buying"; in a confirmed uptrend never beyond "partial profit-taking".
  if (t < 0 && score > 35) { score = 35; cap = 'down'; }
  if (t > 0 && score < -35) { score = -35; cap = 'up'; }
  return { P, s20, s50, s200, R, bbU, bbL, pB, hi, lo, pos, r5, dev, parts, score, cap };
}
function verdict(score) {
  if (score >= 40) return { key: 'strongbuy', tone: 'buy', label: 'فرصة شراء', desc: 'معظم المؤشرات تميل للشراء. الأفضل أن تشتري على دفعات لا دفعة واحدة، وأن تختار السبائك إذا كان الهدف استثماراً.' };
  if (score >= 20) return { key: 'buy', tone: 'buy', label: 'شراء تدريجي', desc: 'الأسعار جذابة نسبياً مقارنة بالأسابيع الماضية. اشترِ جزءاً الآن واحتفظ بسيولة لدفعة أخرى إن واصل السعر النزول.' };
  if (score > -20) return { key: 'hold', tone: 'hold', label: 'انتظار / محايد', desc: 'لا توجد إشارة واضحة اليوم. إن كنت تدّخر على المدى الطويل فالشراء الدوري المنتظم مناسب، ولا داعي للبيع.' };
  if (score > -40) return { key: 'trim', tone: 'sell', label: 'جني أرباح جزئي', desc: 'الأسعار مرتفعة نسبياً على المدى القصير. لمن يحقق ربحاً صافياً بعد خصم المحل: بيع جزء مناسب، وأجّل الشراء الجديد.' };
  return { key: 'sell', tone: 'sell', label: 'منطقة بيع', desc: 'تشبّع شرائي واضح. فرصة جيدة لجني الأرباح لمن هو رابح، والشراء الآن مكلف نسبياً.' };
}
function levels(c) {
  const base = c.slice(-300), P = base[base.length - 1];
  let buyAt = null, sellAt = null;
  for (let f = 0.75; f <= 1.25001; f += 0.0025) {
    const t = base.slice(); t[t.length - 1] = P * f;
    const s = analyze(t).score;
    if (s >= 20) buyAt = P * f;                  // highest price that still gives a buy signal
    if (s <= -20 && sellAt == null) sellAt = P * f; // lowest price that gives a sell signal
  }
  if (buyAt != null && sellAt != null && buyAt >= sellAt) { buyAt = null; sellAt = null; }
  return { buyAt, sellAt };
}

/* series of 24k SAR/g: PAXG daily closes corrected by the PAXG↔spot basis, with today's point = live price */
function series24() {
  const h = S.cache.history; const g = g24(); const u = spotUsd();
  if (!h || !h.data || h.data.length < 60 || g == null) return null;
  const local = u ? g / (u * PEG / OZ) : 1;           // local premium or manual-price factor
  const k = (h.basis || 1) * PEG / OZ * local;
  const data = h.data.map(([d, c]) => ({ d, v: c * k }));
  const today = utcIso(Date.now()), wd = new Date().getUTCDay(), last = data[data.length - 1];
  if (last.d === today || wd === 0 || wd === 6) last.v = g;   // live session (or weekend: market closed at last close)
  else data.push({ d: today, v: g });
  return data;
}

function runAnalysis() {
  const s = series24(); if (!s) return null;
  const c = s.map(x => x.v);
  const a = analyze(c), lv = levels(c), v = verdict(a.score);
  const res = {
    date: isoDate(), score: a.score, key: v.key, tone: v.tone, label: v.label, desc: v.desc,
    parts: a.parts, cap: a.cap, P: a.P, prev: c[c.length - 2], s50: a.s50, s200: a.s200, R: a.R, hi: a.hi, lo: a.lo,
    buyAt24: lv.buyAt, sellAt24: lv.sellAt, prevDate: s[s.length - 2].d,
  };
  S.cache.analysis = res;
  const p21 = a.P * 21 / 24;
  const today = res.date;
  S.signalLog = (S.signalLog || []).filter(x => x.d !== today);
  S.signalLog.push({ d: today, s: a.score, k: v.key, l: v.label, t: v.tone, p21 });
  S.signalLog = S.signalLog.slice(-90);
  return res;
}

function holdingAdvice(hc, an) {
  if (!hc) return null;
  const tgt = (set().profitTarget || 0) / 100;
  if (!an) return { tone: 'hold', text: 'افتح التطبيق مع اتصال بالإنترنت لتحديث التوصية' };
  if (hc.paid == null) {
    if (an.tone === 'sell') return { tone: 'sell', text: 'السوق في منطقة مرتفعة. إن كنت تنوي البيع فهذا وقت مناسب نسبياً' };
    return { tone: 'hold', text: 'احتفظ. أضف المبلغ المدفوع لحساب الربح والتعادل' };
  }
  if (an.tone === 'sell') {
    if (hc.plPct >= tgt) return { tone: 'sell', text: `مناسب للبيع / جني الربح: صافي ربحك ${pct(hc.plPct, 1)} بعد الخصم` };
    if (hc.plPct > 0) return { tone: 'hold', text: `احتفظ: الربح الصافي ${pct(hc.plPct, 1)} أقل من هدفك ${fmt(tgt * 100, 0)}%` };
    return { tone: 'hold', text: `احتفظ: البيع الآن يحقق خسارة ${pct(hc.plPct, 1)}` };
  }
  if (an.tone === 'buy') return { tone: 'buy', text: hc.plPct < 0 ? `احتفظ، ويمكن تعزيز المركز لخفض متوسط التكلفة (${pct(hc.plPct, 1)})` : 'احتفظ، والسوق في منطقة شراء لمن يريد الزيادة' };
  return { tone: 'hold', text: hc.plPct >= 0 ? `احتفظ. ربح صافٍ ${pct(hc.plPct, 1)}` : `احتفظ. يحتاج السعر ارتفاع ${pct(-hc.pl / hc.net, 1).replace('+', '')} للتعادل` };
}

/* ============================== data refresh ============================== */
let busy = false;
async function refresh(opts = {}) {
  if (busy) return; busy = true; $('#btnRefresh').classList.add('spin');
  let okSpot = false;
  try {
    const sp = await fetchSpot();
    S.cache.spot = { ...sp, fetched: Date.now() }; okSpot = true;
    const g = g24(); if (g) S.myLog[isoDate()] = +g.toFixed(2);
    const keys = Object.keys(S.myLog).sort(); while (keys.length > 400) delete S.myLog[keys.shift()];
  } catch (e) { if (!opts.silent) toast('تعذّر تحديث السعر — يُعرض آخر سعر محفوظ'); }
  try {
    const h = S.cache.history;
    const stale = !h || (Date.now() - h.ts) > 3 * 3600 * 1000 || opts.force;
    if (stale) {
      const nh = await fetchHistory();
      const sp = S.cache.spot, last = nh.data[nh.data.length - 1], wd = new Date().getUTCDay();
      let basis = h && h.basis || 1;
      // PAXG trades slightly off spot; measure the gap when both quotes are live (weekday, fresh spot)
      if (sp && Date.now() - (sp.fetched || 0) < 180000 && last[0] === utcIso(Date.now()) && wd !== 0 && wd !== 6) {
        const b = sp.usd / last[1]; if (b > 0.97 && b < 1.03) basis = b;
      }
      nh.basis = basis; S.cache.history = nh;
    }
  } catch (e) { }
  if (okSpot || !S.cache.analysis) runAnalysis();
  checkAlertsInApp();
  mergeJobLog();
  save(); syncNative();
  busy = false; $('#btnRefresh').classList.remove('spin');
  render();
}
let alertHits = [];
function checkAlertsInApp() {
  if (window.Native) return; // the Android app posts real notifications from the background job
  const today = isoDate(); S.ui.alertHits = S.ui.alertHits || {}; alertHits = [];
  for (const a of set().alerts || []) {
    if (!a.on) continue;
    const p = rawK(a.karat); if (p == null) continue;
    if (a.op === 'below' ? p <= a.price : p >= a.price) {
      alertHits.push({ a, p });
      if (S.ui.alertHits[a.id] !== today) { S.ui.alertHits[a.id] = today; toast(`تنبيه: عيار ${a.karat} ${a.op === 'below' ? 'نزل إلى' : 'ارتفع إلى'} ${fmt(p)} ريال`); }
    }
  }
}
function isIOS() { return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
function isStandalone() { try { return navigator.standalone === true || matchMedia('(display-mode: standalone)').matches; } catch (e) { return false; } }
function mergeJobLog() {
  try { if (!window.Native || !Native.getJobLog) return; const j = JSON.parse(Native.getJobLog() || '{}'); for (const d in j) if (!S.myLog[d]) S.myLog[d] = j[d]; } catch (e) { }
}
function syncNative() {
  if (!window.Native || !Native.setConfig) return;
  const a = S.cache.analysis, s = set();
  const cfg = {
    enabled: !!s.notify.enabled, hour: s.notify.hour | 0, premiumPct: s.premiumPct || 0, manual24: s.manual24 || 0,
    buyAt24: a && a.buyAt24 || 0, sellAt24: a && a.sellAt24 || 0, label: a ? a.label : '', prevClose24: a ? a.prev : 0,
    alerts: (s.alerts || []).filter(x => x.on).map(x => ({ id: x.id, k: x.karat, op: x.op, p: x.price })),
  };
  try { Native.setConfig(JSON.stringify(cfg)); } catch (e) { }
}

/* ============================== router & render ============================== */
let route = 'prices', prevRoute = 'prices';
function go(r) {
  if (r === 'settings') prevRoute = route === 'settings' ? prevRoute : route;
  route = r;
  $$('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === r));
  window.scrollTo(0, 0);
  render();
}
function render() {
  const v = $('#view');
  $('#dateLine').textContent = dateLine();
  if (route === 'prices') v.innerHTML = viewPrices();
  else if (route === 'calc') { v.innerHTML = viewCalc(); updateCalc(); }
  else if (route === 'holdings') v.innerHTML = viewHoldings();
  else if (route === 'signal') { v.innerHTML = viewSignal(); drawChart(); }
  else if (route === 'settings') v.innerHTML = viewSettings();
  $('#tabs').classList.toggle('hidden', route === 'settings');
}
function dateLine() {
  const d = new Date();
  let g = '', h = '';
  try { g = new Intl.DateTimeFormat('ar-u-ca-gregory-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }).format(d); } catch (e) { }
  try { h = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(d); } catch (e) { }
  return [g, h].filter(Boolean).join(' • ');
}
function noData() {
  return `<div class="skeleton"></div><div class="card"><div class="empty">
    <div class="big-ic"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M12 8v5m0 3h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></div>
    <div>لم يتم تحميل السعر بعد. تأكد من الاتصال بالإنترنت ثم اضغط تحديث.</div>
    <div class="btns"><button class="btn gold" data-action="refresh">تحديث الآن</button></div></div></div>`;
}

/* ---------- prices ---------- */
function viewPrices() {
  const g = g24(); if (g == null) return noData();
  const sp = S.cache.spot, a = S.cache.analysis, s = set();
  const p21 = g * 21 / 24;
  let chg = null, chgP = null;
  if (a && a.prev) { chg = (g - a.prev) * 21 / 24; chgP = g / a.prev - 1; }
  else { const prevKey = Object.keys(S.myLog).filter(k => k < isoDate()).sort().pop(); if (prevKey) { chg = (g - S.myLog[prevKey]) * 21 / 24; chgP = g / S.myLog[prevKey] - 1; } }
  const v = a ? verdict(a.score) : null;
  const rows = KARATS.map(k => {
    const bq = buyQuote('jewelry', k, 1, defaultMaking('jewelry', k));
    const sq = sellQuote('jewelry', k, 1);
    return `<tr><td class="k"><span class="kbadge num">${k}</span></td><td>${N(rawK(k))}</td><td class="em">${N(bq.perG)}</td><td>${N(sq.perG)}</td></tr>`;
  }).join('');
  const brow = BULLION_SIZES.map(b => {
    const q = buyQuote('bullion', 24, b.g, bullionMaking(b.g));
    const r = sellQuote('bullion', 24, b.g);
    return `<tr><td class="k">${b.label}</td><td class="em">${N(q.total, b.g >= 100 ? 0 : 2)}</td><td>${N(q.perG)}</td><td>${N(r.net, b.g >= 100 ? 0 : 2)}</td></tr>`;
  }).join('');
  const cq = buyQuote('coin', SOVEREIGN.k, SOVEREIGN.g, s.making.coin), cs = sellQuote('coin', SOVEREIGN.k, SOVEREIGN.g);
  const vr = vatRule('bullion', 24);
  return `
  <section class="hero">
    <div class="hero-top"><span class="pill">عيار 21 • سعر الجرام</span><span>${sp ? 'آخر تحديث ' + agoText(sp.fetched || sp.ts) : ''}</span></div>
    <div class="hero-price"><span class="num big">${fmt(p21)}</span><span class="cur">ريال</span></div>
    ${chg != null ? `<div class="chg ${cls(chg)}"><span>${chg > 0 ? '▲' : chg < 0 ? '▼' : '■'}</span><span class="num">${fmtSigned(chg)} (${pct(chgP)})</span><span style="color:var(--hero-muted);font-weight:500">عن الإغلاق السابق</span></div>` : ''}
    <div class="hero-meta">
      <div><span class="lbl">الأونصة (دولار)</span><span class="num">${sp && !s.manual24 ? '$' + fmt(sp.usd) : '—'}</span></div>
      <div><span class="lbl">الأونصة (ريال)</span><span class="num">${fmt(g * OZ, 0)}</span></div>
      <div><span class="lbl">عيار 24</span><span class="num">${fmt(g)}</span></div>
    </div>
    ${v ? `<button class="signal-chip tone-${v.tone}" data-go="signal"><span style="display:flex;align-items:center;gap:8px"><i class="dot"></i>توصية اليوم: <b>${v.label}</b></span><span>‹</span></button>` : ''}
  </section>
  ${alertHits.map(h => `<div class="banner alert-hit"><svg width="15" height="15" viewBox="0 0 24 24" style="vertical-align:-2px;margin-left:4px"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10.3 20a2 2 0 0 0 3.4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>عيار ${h.a.karat} ${h.a.op === 'below' ? 'نزل إلى' : 'ارتفع إلى'} <span class="num">${fmt(h.p)}</span> ريال (حدّك <span class="num">${fmt(h.a.price)}</span>)</div>`).join('')}
  ${!window.Native && isIOS() && !isStandalone() && !S.ui.hideInstall ? `<div class="card install"><div class="card-h"><h2>ثبّته كتطبيق على iPhone</h2><button class="link" data-action="hide-install">إخفاء</button></div><div class="small" style="color:var(--ink-2);line-height:1.8">في Safari اضغط زر المشاركة <svg width="16" height="16" viewBox="0 0 24 24" style="vertical-align:-3px"><path d="M12 3v12M8 7l4-4 4 4M5 11v9h14v-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg> ثم «إضافة إلى الشاشة الرئيسية». سيفتح بملء الشاشة بأيقونته الخاصة ويعمل بدون إنترنت بآخر سعر محفوظ.</div></div>` : ''}
  ${s.manual24 > 0 ? `<div class="banner">تستخدم سعراً يدوياً لعيار 24 (${fmt(s.manual24)} ريال). عدّله أو احذفه من الإعدادات.</div>` : ''}
  ${s.premiumPct ? `<div class="banner">يتضمن السعر فرق سوق محلي ${fmtSigned(s.premiumPct, 2)}% على السعر العالمي.</div>` : ''}

  <section class="card">
    <div class="card-h"><h2>المشغولات: سعر الجرام حسب العيار</h2><span class="muted tiny">ريال/غ</span></div>
    <table class="tbl">
      <thead><tr><th>العيار</th><th>سعر الذهب</th><th>شراء شامل*</th><th>بيع للمحل</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="foot">* شامل المصنعية الافتراضية (21: ${fmt(s.making.jewelry[21], 0)} • 18: ${fmt(s.making.jewelry[18], 0)} ريال/غ) وضريبة ${fmt(s.vatRate, 0)}% على الذهب والمصنعية. «بيع للمحل» بعد خصم ${fmt(s.buyback.jewelry, 1)}%، والمصنعية لا تُسترد عند البيع.</p>
  </section>

  <section class="card">
    <div class="card-h"><h2>السبائك: عيار 24 (999.9)</h2><span class="muted tiny">ريال</span></div>
    <table class="tbl">
      <thead><tr><th>الوزن</th><th>سعر الشراء</th><th>للجرام</th><th>سعر الاسترداد</th></tr></thead>
      <tbody>${brow}</tbody>
    </table>
    <p class="foot">الضريبة ${fmt(vr.gold * 100, 0)}% على قيمة الذهب الاستثماري (نقاء 99% فأعلى)${vr.making ? ` و${fmt(vr.making * 100, 0)}% على المصنعية` : ' وعلى المصنعية'}. المصنعية تقل كلما كبر وزن السبيكة. الاسترداد بعد خصم ${fmt(s.buyback.bullion, 1)}%.</p>
  </section>

  <section class="card">
    <div class="card-h"><h2>الجنيه الذهب</h2><span class="muted tiny">${fmt(SOVEREIGN.g, 2)} غ • عيار ${SOVEREIGN.k}</span></div>
    <div class="lines">
      <div class="line"><span class="l">سعر الشراء (مع المصنعية والضريبة 15%)</span><span class="v">${N(cq.total)}</span></div>
      <div class="line"><span class="l">سعر البيع للمحل</span><span class="v">${N(cs.net)}</span></div>
    </div>
  </section>

  <section class="card">
    <details class="how"><summary>كيف تُحسب الأسعار؟</summary>
      <ol>
        <li>جرام عيار 24 = سعر الأونصة بالدولار × 3.75 ÷ 31.1035</li>
        <li>بقية العيارات بنسبة النقاء: 22 = ×22/24، و21 = ×21/24، و18 = ×18/24</li>
        <li>المشغولات: (قيمة الذهب + المصنعية) × (1 + 15%)</li>
        <li>السبائك الاستثمارية: ضريبة 0% على الذهب، والمصنعية حسب إعدادك</li>
        <li>عند البيع: قيمة الذهب − خصم المحل، ولا ضريبة على بيع الأفراد، والمصنعية لا تُسترد</li>
      </ol>
      <p class="foot">مصدر السعر: ${esc(sp ? sp.src : '—')}${S.cache.history ? ' • التاريخ: ' + esc(S.cache.history.src) : ''}. السعر عالمي فوري، وقد تختلف أسعار المحلات قليلاً. اضبط «فرق السوق المحلي» من الإعدادات إن لزم.</p>
    </details>
  </section>`;
}

/* ---------- calculator ---------- */
function karatOptions(type) { return type === 'bullion' ? [24] : type === 'coin' ? [22, 24, 21] : KARATS; }
function viewCalc() {
  if (g24() == null) return noData();
  const u = S.ui; const ks = karatOptions(u.calcType);
  if (!ks.includes(u.calcKarat)) u.calcKarat = ks[0];
  const w = num(u.calcWeight);
  const mk = u.calcMaking != null && u.calcMaking !== '' ? u.calcMaking : '';
  const defMk = defaultMaking(u.calcType, u.calcKarat, w);
  return `
  <div class="card">
    <div class="seg" data-seg="calcMode">
      <button data-v="buy" class="${u.calcMode === 'buy' ? 'on' : ''}">شراء</button>
      <button data-v="sell" class="${u.calcMode === 'sell' ? 'on' : ''}">بيع</button>
      <button data-v="check" class="${u.calcMode === 'check' ? 'on' : ''}">فحص فاتورة</button>
    </div>
    <div class="field"><span class="lbl2">النوع</span>
      <div class="chips" data-chips="calcType">${Object.entries(TYPES).map(([k, l]) => `<button class="chip ${u.calcType === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
    </div>
    <div class="field"><span class="lbl2">العيار</span>
      <div class="chips" data-chips="calcKarat">${ks.map(k => `<button class="chip ${u.calcKarat === k ? 'on' : ''}" data-v="${k}">عيار ${k}</button>`).join('')}</div>
    </div>
    <div class="field"><label for="cW">الوزن</label>
      <div class="inp-wrap"><input id="cW" class="inp num" inputmode="decimal" placeholder="0.00" value="${esc(u.calcWeight)}" data-calc="calcWeight"><span class="unit">غرام</span></div>
      ${u.calcType === 'bullion' ? `<div class="chips" style="margin-top:8px">${BULLION_SIZES.map(b => `<button class="chip" data-wpick="${b.g}">${b.label.replace(' غرام', 'غ')}</button>`).join('')}</div>` : ''}
    </div>
    ${u.calcMode === 'buy' ? `
    <div class="field"><label for="cM">المصنعية للجرام (قبل الضريبة)</label>
      <div class="inp-wrap"><input id="cM" class="inp num" inputmode="decimal" placeholder="${fmt(defMk, 2)}" value="${esc(mk)}" data-calc="calcMaking"><span class="unit">ريال/غ</span></div>
      <div class="tiny muted" style="margin-top:4px">اتركها فارغة لاستخدام الافتراضي (${fmt(defMk, 2)} ريال/غ)</div>
    </div>` : ''}
    ${u.calcMode === 'sell' ? `
    <div class="field"><label for="cO">عرض المحل (اختياري)</label>
      <div class="inp-wrap"><input id="cO" class="inp num" inputmode="decimal" placeholder="المبلغ الذي عرضه المحل" value="${esc(u.calcOffer || '')}" data-calc="calcOffer"><span class="unit">ريال</span></div>
    </div>` : ''}
    ${u.calcMode === 'check' ? `
    <div class="field"><label for="cT">الإجمالي في الفاتورة (شامل الضريبة)</label>
      <div class="inp-wrap"><input id="cT" class="inp num" inputmode="decimal" placeholder="0.00" value="${esc(u.calcTotal || '')}" data-calc="calcTotal"><span class="unit">ريال</span></div>
    </div>` : ''}
  </div>
  <div id="calcOut"></div>`;
}
function updateCalc() {
  const out = $('#calcOut'); if (!out) return;
  const u = S.ui, w = num(u.calcWeight), k = u.calcKarat, type = u.calcType;
  if (!(w > 0)) { out.innerHTML = `<div class="card"><div class="empty" style="padding:14px">أدخل الوزن لعرض التفاصيل</div></div>`; return; }
  if (u.calcMode === 'buy') {
    const m = num(u.calcMaking); const mk = isFinite(m) ? m : defaultMaking(type, k, w);
    const q = buyQuote(type, k, w, mk);
    const vatTxt = q.vr.gold > 0 ? `الضريبة ${fmt(q.vr.gold * 100, 0)}% على الذهب والمصنعية` : (q.vr.making > 0 ? `الضريبة: 0% على الذهب + ${fmt(q.vr.making * 100, 0)}% على المصنعية` : 'الضريبة: 0%');
    out.innerHTML = `<div class="card">
      <div class="card-h"><h2>تفاصيل الشراء</h2><span class="muted tiny">${TYPES[type]} • عيار ${k} • ${fmt(w, 2)} غ</span></div>
      <div class="lines">
        <div class="line"><span class="l">سعر جرام عيار ${k}</span><span class="v">${N(q.r)}</span></div>
        <div class="line"><span class="l">قيمة الذهب</span><span class="v">${N(q.gold)}</span></div>
        <div class="line"><span class="l">المصنعية (${fmt(mk, 2)} × ${fmt(w, 2)})</span><span class="v">${N(q.mk)}</span></div>
        <div class="line"><span class="l">${vatTxt}</span><span class="v">${N(q.vat)}</span></div>
      </div>
      <div class="total"><span class="l">الإجمالي</span><span class="v num">${fmt(q.total)} <small style="font-size:13px">ريال</small></span></div>
      <div class="lines">
        <div class="line"><span class="l">التكلفة الفعلية للجرام</span><span class="v">${N(q.perG)}</span></div>
        <div class="line"><span class="l">لو بعتها فوراً تسترد</span><span class="v">${N(q.resale)} <span class="down small num">(${fmtSigned(q.resale - q.total)})</span></span></div>
      </div>
      <div class="note ${q.rise > 0.1 ? 'warn' : 'info'}">يحتاج السعر أن يرتفع <b class="num">&nbsp;${fmt(q.rise * 100, 1)}%&nbsp;</b> لتتعادل عند البيع. ${type === 'jewelry' && q.rise > 0.08 ? 'إن كان الهدف ادّخاراً فالسبائك أقل تكلفة بكثير.' : ''}</div>
      <div class="btns"><button class="btn gold" data-action="calc-to-holding">أضف إلى ذهبي</button><button class="btn" data-action="share-calc">مشاركة</button></div>
    </div>`;
  } else if (u.calcMode === 'sell') {
    const q = sellQuote(type, k, w);
    const off = num(u.calcOffer);
    let offTxt = '';
    if (off > 0) {
      const dPer = (q.gross - off) / w, dPct = 1 - off / q.gross;
      const good = off >= q.net * 0.995;
      offTxt = `<div class="note ${good ? 'good' : dPct > q.d * 2 + 0.01 ? 'bad' : 'warn'}">خصم المحل الفعلي: <b class="num">&nbsp;${fmt(dPer, 2)} ريال/غ (${fmt(dPct * 100, 1)}%)&nbsp;</b>. ${good ? 'العرض جيد أو ضمن المعتاد.' : 'العرض أقل من المتوقع، فقارن مع محل آخر.'}</div>`;
    }
    out.innerHTML = `<div class="card">
      <div class="card-h"><h2>تفاصيل البيع</h2><span class="muted tiny">${TYPES[type]} • عيار ${k} • ${fmt(w, 2)} غ</span></div>
      <div class="lines">
        <div class="line"><span class="l">سعر جرام عيار ${k}</span><span class="v">${N(q.r)}</span></div>
        <div class="line"><span class="l">قيمة الذهب الخام</span><span class="v">${N(q.gross)}</span></div>
        <div class="line"><span class="l">خصم المحل المتوقع (${fmt(q.d * 100, 1)}%)</span><span class="v down">${N(-q.ded)}</span></div>
      </div>
      <div class="total"><span class="l">المبلغ المتوقع لك</span><span class="v num">${fmt(q.net)} <small style="font-size:13px">ريال</small></span></div>
      <div class="note info">لا تُفرض ضريبة على بيعك كفرد، والمصنعية التي دفعتها لا تُسترد. يُفضّل البيع لمحل يزن أمامك ويحدد العيار.</div>
      ${offTxt}
    </div>`;
  } else {
    const T = num(u.calcTotal), gold = rawK(k) * w, vr = vatRule(type, k);
    if (!(T > 0)) { out.innerHTML = `<div class="card"><div class="empty" style="padding:14px">أدخل إجمالي الفاتورة لمعرفة المصنعية الفعلية</div></div>`; return; }
    let mkPerG, exVat;
    if (vr.gold > 0) { exVat = T / (1 + vr.gold); mkPerG = (exVat - gold) / w; }
    else { mkPerG = (T - gold) / (w * (1 + vr.making)); exVat = gold + mkPerG * w; }
    const def = defaultMaking(type, k, w), prem = T / gold - 1;
    let tone = 'good', msg = 'المصنعية ضمن المعتاد.';
    if (mkPerG < 0) { tone = 'warn'; msg = 'الإجمالي أقل من قيمة الذهب الخام. تأكد من الوزن والعيار، أو أن المحل يستخدم سعراً أقل.'; }
    else if (mkPerG > def * 1.6) { tone = 'bad'; msg = 'المصنعية مرتفعة مقارنة بالمعتاد. فاوض أو قارن مع محل آخر.'; }
    else if (mkPerG > def * 1.15) { tone = 'warn'; msg = 'المصنعية أعلى قليلاً من الافتراضي.'; }
    out.innerHTML = `<div class="card">
      <div class="card-h"><h2>تحليل الفاتورة</h2><span class="muted tiny">${TYPES[type]} • عيار ${k} • ${fmt(w, 2)} غ</span></div>
      <div class="lines">
        <div class="line"><span class="l">قيمة الذهب بسعر اليوم</span><span class="v">${N(gold)}</span></div>
        <div class="line"><span class="l">الإجمالي قبل الضريبة</span><span class="v">${N(exVat)}</span></div>
        <div class="line"><span class="l">الضريبة المتضمنة</span><span class="v">${N(T - exVat)}</span></div>
        <div class="line"><span class="l">الزيادة عن قيمة الذهب</span><span class="v">${N(T - gold)} <span class="muted small num">(${fmt(prem * 100, 1)}%)</span></span></div>
      </div>
      <div class="total"><span class="l">المصنعية الفعلية</span><span class="v num">${fmt(mkPerG)} <small style="font-size:13px">ريال/غ</small></span></div>
      <div class="note ${tone}">${msg} (الافتراضي لديك ${fmt(def, 1)} ريال/غ)</div>
    </div>`;
  }
}

/* ---------- holdings ---------- */
function viewHoldings() {
  const H = S.holdings, an = S.cache.analysis;
  if (g24() == null && H.length) return noData();
  if (!H.length) return `<div class="card"><div class="empty">
      <div class="big-ic"><svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 19h7l-1.6-5H5.6zM13 19h7l-1.6-5h-3.8zM8.5 12h7l-1.6-5h-3.8z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg></div>
      <div style="font-weight:600;color:var(--ink);margin-bottom:4px">لم تضف أي ذهب بعد</div>
      <div class="small">أضف مشغولاتك وسبائكك لتعرف قيمتها اليوم، وربحك الصافي بعد خصم المحل، وسعر التعادل لكل قطعة.</div>
      <div class="btns"><button class="btn gold" data-action="add-holding">+ إضافة ذهب</button></div></div></div>`;
  let net = 0, paid = 0, paidNet = 0, gross = 0, pure = 0, pureZ = 0, grossZ = 0; const byK = {};
  const items = H.map(h => {
    const c = holdingCalc(h); if (!c) return '';
    net += c.net; gross += c.gross; pure += c.pure;
    if (h.type !== 'jewelry' || set().zakatJewelry) { pureZ += c.pure; grossZ += c.gross; }
    if (c.paid) { paid += c.paid; paidNet += c.net; }
    byK[h.karat] = (byK[h.karat] || 0) + h.weight;
    const adv = holdingAdvice(c, an);
    return `<div class="hcard" data-action="edit-holding" data-id="${h.id}">
      <div class="h-top">
        <div><div class="h-name">${esc(h.label || (TYPES[h.type] + ' ' + fmtW(h.weight) + ' غ'))}</div>
          <div class="tags"><span class="tag g">عيار ${h.karat}</span><span class="tag">${TYPES[h.type]}</span><span class="tag num">${fmt(h.weight, 2)} غ</span>${h.date ? `<span class="tag">${arDate(h.date, { day: 'numeric', month: 'short', year: 'numeric' })}</span>` : ''}</div></div>
        <div class="h-val"><span class="num">${fmt(c.net)}</span><span class="tiny muted">قيمة البيع الآن</span></div>
      </div>
      <div class="h-grid">
        <div><div class="lbl">المدفوع</div>${c.paid ? N(c.paid) : '<span class="muted">—</span>'}</div>
        <div><div class="lbl">الربح الصافي</div>${c.paid ? `<span class="num ${cls(c.pl)}">${fmtSigned(c.pl, 0)} (${pct(c.plPct, 1)})</span>` : '<span class="muted">—</span>'}</div>
        <div><div class="lbl">سعر التعادل/غ</div>${c.be ? N(c.be) : '<span class="muted">—</span>'}</div>
      </div>
      ${adv ? `<div class="advice ${adv.tone}"><i class="dot ${adv.tone}"></i>${adv.text}</div>` : ''}
    </div>`;
  }).join('');
  const pl = paidNet - paid, plPct = paid ? pl / paid : null;
  const zakat = pureZ >= NISAB_G ? grossZ * 0.025 : 0;
  return `
  <section class="card">
    <div class="card-h"><h2>ملخص ذهبي</h2><span class="muted tiny">${H.length} ${H.length === 1 ? 'قطعة' : H.length === 2 ? 'قطعتان' : H.length <= 10 ? 'قطع' : 'قطعة'}</span></div>
    <div class="sum-grid">
      <div class="stat"><div class="lbl">قيمة البيع الآن</div><div class="val num">${fmt(net, 0)} <small>ريال</small></div></div>
      <div class="stat"><div class="lbl">الربح / الخسارة الصافي</div><div class="val num ${paid ? cls(pl) : ''}">${paid ? fmtSigned(pl, 0) : '—'} <small>${paid ? pct(plPct, 1) : ''}</small></div></div>
      <div class="stat"><div class="lbl">إجمالي المدفوع</div><div class="val num">${paid ? fmt(paid, 0) : '—'}</div></div>
      <div class="stat"><div class="lbl">ذهب صافٍ (عيار 24)</div><div class="val num">${fmt(pure, 2)} <small>غ</small></div></div>
    </div>
    <div class="tags" style="margin-top:10px">${Object.keys(byK).sort((a, b) => b - a).map(k => `<span class="tag">عيار ${k}: <span class="num">${fmt(byK[k], 2)}</span> غ</span>`).join('')}</div>
    <div class="note ${pureZ >= NISAB_G ? 'warn' : 'info'}" style="margin-top:12px">${pureZ >= NISAB_G
      ? `بلغ ذهبك النصاب (${NISAB_G} غ ذهب صافٍ). الزكاة التقريبية 2.5% = <b class="num">&nbsp;${fmt(zakat, 0)} ريال&nbsp;</b> عند حولان الحول.`
      : `الذهب الصافي المحتسب للزكاة <span class="num">&nbsp;${fmt(pureZ, 1)}&nbsp;</span> غ، والنصاب ${NISAB_G} غ.`} <span class="tiny">${set().zakatJewelry ? 'يشمل الحلي.' : 'بدون الحلي.'}</span></div>
  </section>
  <div class="sec-title">القطع (اضغط للتعديل)</div>
  ${items}
  <div style="height:64px"></div>
  <button class="fab" data-action="add-holding"><span style="font-size:20px;line-height:1">+</span> إضافة</button>`;
}
function holdingForm(h) {
  const isNew = !h; h = h || { id: uid(), type: 'jewelry', karat: 21, weight: '', date: isoDate(), paid: '', label: '', notes: '' };
  const ks = karatOptions(h.type);
  return `<h2>${isNew ? 'إضافة ذهب' : 'تعديل'}</h2>
  <form id="hForm" data-id="${h.id}" data-new="${isNew ? 1 : 0}" autocomplete="off">
    <div class="field"><span class="lbl2">النوع</span>
      <div class="chips" data-hchips="type">${Object.entries(TYPES).map(([k, l]) => `<button type="button" class="chip ${h.type === k ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div></div>
    <div class="field"><span class="lbl2">العيار</span>
      <div class="chips" data-hchips="karat">${ks.map(k => `<button type="button" class="chip ${+h.karat === k ? 'on' : ''}" data-v="${k}">عيار ${k}</button>`).join('')}</div></div>
    <input type="hidden" name="type" value="${h.type}"><input type="hidden" name="karat" value="${h.karat}">
    <div class="row2">
      <div class="field"><label>الوزن (غ)</label><input name="weight" class="inp num" inputmode="decimal" value="${esc(h.weight)}" placeholder="0.00" required></div>
      <div class="field"><label>تاريخ الشراء</label><input name="date" type="date" class="inp" value="${esc(h.date || '')}"></div>
    </div>
    <div class="field"><label>المبلغ المدفوع إجمالاً (شامل المصنعية والضريبة)</label>
      <div class="inp-wrap"><input name="paid" class="inp num" inputmode="decimal" value="${esc(h.paid || '')}" placeholder="اختياري"><span class="unit">ريال</span></div>
      <div class="tiny muted" style="margin-top:4px">اتركه فارغاً للهدايا والورث، وتظهر القيمة فقط.</div></div>
    <div class="field"><label>الاسم</label><input name="label" class="inp" value="${esc(h.label || '')}" placeholder="مثال: طقم الزواج، سبيكة 10غ"></div>
    <div class="field"><label>ملاحظات</label><input name="notes" class="inp" value="${esc(h.notes || '')}" placeholder="اسم المحل، رقم الفاتورة..."></div>
    <div class="btns"><button type="submit" class="btn gold">حفظ</button>${isNew ? '<button type="button" class="btn" data-action="close-sheet">إلغاء</button>' : `<button type="button" class="btn danger" data-action="del-holding" data-id="${h.id}">حذف</button>`}</div>
  </form>`;
}

/* ---------- signal ---------- */
function viewSignal() {
  const a = S.cache.analysis;
  if (!a) return g24() == null ? noData() : `<div class="card"><div class="empty">جارٍ تحميل البيانات التاريخية لحساب التوصية… تأكد من الاتصال ثم اضغط تحديث.<div class="btns"><button class="btn gold" data-action="refresh">تحديث</button></div></div></div>`;
  const v = verdict(a.score); const k = 21, f = k / 24;
  const gPos = clamp((a.score + 90) / 180, 0, 1) * 100;
  const reasons = a.parts.map(p => `<div class="reason"><div class="t">${p.t} <span class="muted num small">${esc(p.v)}</span></div><div class="d">${p.note}</div><div class="p ${p.pts > 0 ? 'pos' : p.pts < 0 ? 'neg' : 'zero'} num">${p.pts > 0 ? '+' : ''}${p.pts}</div></div>`).join('');
  const an = a;
  const holds = S.holdings.map(h => ({ h, c: holdingCalc(h) })).filter(x => x.c);
  const advRows = holds.slice(0, 8).map(({ h, c }) => { const ad = holdingAdvice(c, an); return `<div class="hist-row"><span>${esc(h.label || TYPES[h.type] + ' ' + fmtW(h.weight) + ' غ')} <span class="muted tiny">عيار ${h.karat}</span></span><span class="advice ${ad.tone}" style="margin:0;font-size:11.5px">${ad.text.split(':')[0].split('،')[0].split('.')[0]}</span></div>`; }).join('');
  const bar = buyQuote('bullion', 24, 10, bullionMaking(10)), jew = buyQuote('jewelry', 21, 10, defaultMaking('jewelry', 21));
  const log = (S.signalLog || []).slice(-10).reverse().map(x => `<div class="hist-row"><span>${arDate(x.d, { weekday: 'short', day: 'numeric', month: 'short' })}</span><span class="num muted">${fmt(x.p21)}</span><span style="display:flex;align-items:center;gap:6px;min-width:110px;justify-content:flex-end"><i class="dot ${x.t}"></i>${x.l}</span></div>`).join('');
  const rng = S.ui.chartRange;
  return `
  <section class="sig-card ${v.tone}">
    <div class="muted small">توصية اليوم • ${arDate(a.date, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
    <div class="sig-label">${v.label}</div>
    <div class="sig-desc">${v.desc}</div>
    <div class="gauge"><i style="left:${gPos}%"></i></div>
    <div class="gauge-l"><span>بيع</span><span>محايد</span><span>شراء</span></div>
    ${a.cap === 'down' ? '<div class="cap-note">المؤشرات تشير لتشبّع بيعي قوي، لكن الاتجاه العام هابط، لذلك حُدّدت التوصية بالشراء التدريجي. لا تدخل بكامل المبلغ، فقد يواصل السعر النزول.</div>' : ''}
    ${a.cap === 'up' ? '<div class="cap-note">المؤشرات تشير لتشبّع شرائي، لكن الاتجاه العام صاعد، لذلك اكتفينا بجني الأرباح الجزئي بدل البيع الكامل.</div>' : ''}
    <div class="tiny muted" style="margin-top:6px">درجة المؤشر <b class="num">${a.score > 0 ? '+' : ''}${a.score}</b> من ±90 • تُحدّث مع كل تحديث للسعر</div>
  </section>

  <section class="card">
    <div class="card-h"><h2>مستويات اليوم</h2><span class="muted tiny">عيار 21 • ريال/غ</span></div>
    <div class="lv">
      <div class="stat buy"><div class="lbl">منطقة الشراء</div><div class="val num">${a.buyAt24 ? '≤ ' + fmt(a.buyAt24 * f) : '—'}</div>${a.buyAt24 && a.buyAt24 >= a.P ? '<div class="tiny up">السعر داخلها الآن</div>' : ''}</div>
      <div class="stat"><div class="lbl">السعر الحالي</div><div class="val num">${fmt(a.P * f)}</div></div>
      <div class="stat sell"><div class="lbl">منطقة البيع</div><div class="val num">${a.sellAt24 ? '≥ ' + fmt(a.sellAt24 * f) : '—'}</div>${a.sellAt24 && a.sellAt24 <= a.P ? '<div class="tiny down">السعر داخلها الآن</div>' : ''}</div>
    </div>
    <div class="foot">أدنى وأعلى سعر خلال 52 أسبوعاً: <span class="num">${fmt(a.lo * f)}</span> – <span class="num">${fmt(a.hi * f)}</span> ريال/غ</div>
  </section>

  <section class="card">
    <div class="card-h"><h2>حركة السعر</h2>
      <div class="chips" data-chips="chartRange">${[[65, '3 أشهر'], [130, '6 أشهر'], [260, 'سنة'], [700, 'الكل']].map(([n, l]) => `<button class="chip ${rng === n ? 'on' : ''}" data-v="${n}" style="padding:4px 10px;font-size:12px">${l}</button>`).join('')}</div></div>
    <div class="chart-wrap" id="chart"></div>
    <div class="legend"><span><i style="background:var(--gold-2)"></i>عيار 21</span><span><i style="background:#5B8DEF"></i>متوسط 50</span><span><i style="background:#9A7BD8"></i>متوسط 200</span><span><i style="background:var(--up);height:0;border-top:2px dashed var(--up)"></i>منطقة الشراء</span><span><i style="background:var(--down);height:0;border-top:2px dashed var(--down)"></i>منطقة البيع</span></div>
  </section>

  <section class="card">
    <div class="card-h"><h2>لماذا هذه التوصية؟</h2></div>
    ${reasons}
  </section>

  ${holds.length ? `<section class="card"><div class="card-h"><h2>لذهبك</h2><button class="link" data-go="holdings">التفاصيل ‹</button></div>${advRows}</section>` : ''}

  <section class="card">
    <div class="card-h"><h2>إن كنت تنوي الشراء</h2><span class="muted tiny">مقارنة 10 غرام</span></div>
    <table class="tbl"><thead><tr><th></th><th>التكلفة</th><th>تسترد فوراً</th><th>ارتفاع للتعادل</th></tr></thead><tbody>
      <tr><td class="k">سبيكة 24</td><td>${N(bar.total, 0)}</td><td>${N(bar.resale, 0)}</td><td class="em num">${fmt(bar.rise * 100, 1)}%</td></tr>
      <tr><td class="k">مشغولات 21</td><td>${N(jew.total, 0)}</td><td>${N(jew.resale, 0)}</td><td class="em num">${fmt(jew.rise * 100, 1)}%</td></tr>
    </tbody></table>
    <p class="foot">للادخار والاستثمار، السبائك أقل تكلفة دخول بكثير لأن ضريبتها 0% ومصنعيتها منخفضة. المشغولات للزينة.</p>
  </section>

  ${log ? `<section class="card"><div class="card-h"><h2>سجل التوصيات</h2><span class="muted tiny">عيار 21</span></div>${log}</section>` : ''}

  <p class="disc">مؤشر فني آلي يعتمد على حركة السعر التاريخية (متوسطات، RSI، بولينجر، نطاق السنة). ليس توقعاً مضموناً ولا نصيحة مالية، والقرار لك.<br>البيانات التاريخية: ${esc(S.cache.history ? S.cache.history.src : '—')} معايَرة على السعر الفوري.</p>`;
}

/* ---------- chart ---------- */
function drawChart() {
  const el = $('#chart'); const s = series24(); if (!el || !s) return;
  const f = (S.ui.chartKarat || 21) / 24;
  const full = s.map(x => x.v * f), s50 = smaSeries(full, 50), s200 = smaSeries(full, 200);
  const n = Math.min(S.ui.chartRange || 130, full.length), st = full.length - n;
  const ys = full.slice(st), a50 = s50.slice(st), a200 = s200.slice(st), ds = s.slice(st).map(x => x.d);
  const a = S.cache.analysis;
  const lines = [];
  if (a && a.buyAt24) lines.push({ v: a.buyAt24 * f, c: 'var(--up)' });
  if (a && a.sellAt24) lines.push({ v: a.sellAt24 * f, c: 'var(--down)' });
  const W = Math.max(300, el.clientWidth || 340), H = 210, pl = 6, pr = 44, pt = 10, pb = 22;
  const vals = ys.concat(a50.filter(Boolean), a200.filter(Boolean), lines.map(l => l.v));
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * 0.06 || 1; lo -= pad; hi += pad;
  const X = i => pl + (W - pl - pr) * (n === 1 ? 0 : i / (n - 1));
  const Y = v => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo));
  const path = arr => { let d = '', m = false; arr.forEach((v, i) => { if (v == null) { m = false; return; } d += (m ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); m = true; }); return d; };
  const ticks = 4; let grid = '';
  for (let t = 0; t <= ticks; t++) { const v = lo + (hi - lo) * t / ticks, y = Y(v); grid += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/><text x="${W - pr + 6}" y="${y + 4}" font-size="10.5" fill="var(--muted)">${fmt(v, 0)}</text>`; }
  let xl = '';
  for (let q = 0; q < 4; q++) { const i = Math.round((n - 1) * (q + 0.5) / 4); xl += `<text x="${X(i)}" y="${H - 6}" font-size="10" fill="var(--muted)" text-anchor="middle">${arDate(ds[i], n > 300 ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' })}</text>`; }
  const area = path(ys) + `L${X(n - 1)} ${H - pb}L${X(0)} ${H - pb}Z`;
  const lv = lines.map(l => `<line x1="${pl}" x2="${W - pr}" y1="${Y(l.v)}" y2="${Y(l.v)}" stroke="${l.c}" stroke-width="1.4" stroke-dasharray="5 4"/>`).join('');
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" dir="ltr">
    <defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#C9971F" stop-opacity=".28"/><stop offset="1" stop-color="#C9971F" stop-opacity="0"/></linearGradient></defs>
    ${grid}${xl}<path d="${area}" fill="url(#ga)"/>
    <path d="${path(a200)}" fill="none" stroke="#9A7BD8" stroke-width="1.5"/>
    <path d="${path(a50)}" fill="none" stroke="#5B8DEF" stroke-width="1.5"/>
    ${lv}
    <path d="${path(ys)}" fill="none" stroke="var(--gold-2)" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="${X(n - 1)}" cy="${Y(ys[n - 1])}" r="4" fill="var(--gold-2)" stroke="var(--card)" stroke-width="2"/>
    <line id="cx" x1="0" x2="0" y1="${pt}" y2="${H - pb}" stroke="var(--ink-2)" stroke-width="1" opacity="0"/>
    <circle id="cdot" r="4" fill="var(--ink)" opacity="0"/>
  </svg><div class="chart-tip hidden" id="ctip"></div>`;
  const svg = el.querySelector('svg'), tip = $('#ctip'), cx = $('#cx'), cd = $('#cdot');
  const move = e => {
    const r = svg.getBoundingClientRect(); const px = (e.clientX - r.left) * W / r.width;
    const i = clamp(Math.round((px - pl) / (W - pl - pr) * (n - 1)), 0, n - 1);
    cx.setAttribute('x1', X(i)); cx.setAttribute('x2', X(i)); cx.setAttribute('opacity', '.5');
    cd.setAttribute('cx', X(i)); cd.setAttribute('cy', Y(ys[i])); cd.setAttribute('opacity', '1');
    tip.classList.remove('hidden'); tip.innerHTML = `${arDate(ds[i], { day: 'numeric', month: 'short', year: 'numeric' })} • <span class="num">${fmt(ys[i])}</span>`;
    tip.style.left = clamp(X(i) * r.width / W, 70, r.width - 70) + 'px';
  };
  const leave = () => { tip.classList.add('hidden'); cx.setAttribute('opacity', '0'); cd.setAttribute('opacity', '0'); };
  svg.addEventListener('pointerdown', move); svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerup', () => setTimeout(leave, 1600)); svg.addEventListener('pointerleave', leave);
}

/* ---------- settings ---------- */
function sRow(t, d, control) { return `<div class="set-row"><div><div class="t">${t}</div>${d ? `<div class="d">${d}</div>` : ''}</div>${control}</div>`; }
function sNum(path, val, step = 'any') { return `<input class="inp num" inputmode="decimal" data-bind="${path}" value="${val === 0 ? '0' : esc(val ?? '')}" step="${step}">`; }
function sSwitch(path, on) { return `<label class="switch"><input type="checkbox" data-bind="${path}" ${on ? 'checked' : ''}><span></span></label>`; }
function viewSettings() {
  const s = set();
  const hours = Array.from({ length: 17 }, (_, i) => i + 6).map(h => `<option value="${h}" ${s.notify.hour === h ? 'selected' : ''}>${h <= 11 ? h + ' ص' : h === 12 ? '12 م' : (h - 12) + ' م'}</option>`).join('');
  const alerts = (s.alerts || []).map(a => `<div class="set-row"><div><div class="t">عيار ${a.karat} ${a.op === 'below' ? 'ينزل إلى' : 'يرتفع إلى'} <span class="num">${fmt(a.price)}</span></div><div class="d">${window.Native ? 'يُرسل مرة واحدة يومياً عند تحقق الشرط' : 'يظهر داخل التطبيق عند فتحه'}</div></div><div style="display:flex;gap:8px;align-items:center">${sSwitch('alert:' + a.id, a.on)}<button class="icon-btn" style="width:36px;height:36px" data-action="del-alert" data-id="${a.id}" aria-label="حذف">✕</button></div></div>`).join('');
  return `
  <div class="back-row"><button class="icon-btn" data-action="back" aria-label="رجوع"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><h2>الإعدادات</h2></div>

  <div class="sec-title">السوق والسعر</div>
  <div class="set-group">
    ${sRow('فرق السوق المحلي %', 'إضافة أو خصم على السعر العالمي ليطابق محلك', sNum('premiumPct', s.premiumPct))}
    ${sRow('سعر يدوي لعيار 24', 'اختياري (ريال/غ). يلغي السعر التلقائي. اتركه 0', sNum('manual24', s.manual24))}
  </div>

  <div class="sec-title">الضريبة</div>
  <div class="set-group">
    ${sRow('نسبة ضريبة القيمة المضافة %', 'على المشغولات والجنيهات (الذهب + المصنعية)', sNum('vatRate', s.vatRate))}
    ${sRow('ضريبة على مصنعية السبائك', 'الذهب الاستثماري (نقاء 99% فأعلى) بنسبة 0%، والمصنعية خاضعة غالباً', sSwitch('bullionVatOnMaking', s.bullionVatOnMaking))}
  </div>

  <div class="sec-title">المصنعية الافتراضية للمشغولات (ريال/غ قبل الضريبة)</div>
  <div class="set-group">
    ${KARATS.map(k => sRow('عيار ' + k, '', sNum('making.jewelry.' + k, s.making.jewelry[k]))).join('')}
    ${sRow('الجنيهات والعملات', '', sNum('making.coin', s.making.coin))}
  </div>

  <div class="sec-title">مصنعية السبائك حسب الوزن (ريال/غ)</div>
  <div class="set-group">
    ${s.bullionMaking.map((r, i) => sRow(BULLION_SIZES.find(b => Math.abs(b.g - r.g) < 0.01)?.label || r.g + ' غ', '', sNum('bullionMaking.' + i + '.m', r.m))).join('')}
  </div>

  <div class="sec-title">خصم المحل عند البيع (%)</div>
  <div class="set-group">
    ${sRow('المشغولات', 'كم يخصم المحل من سعر الذهب عند شرائه منك', sNum('buyback.jewelry', s.buyback.jewelry))}
    ${sRow('السبائك', '', sNum('buyback.bullion', s.buyback.bullion))}
    ${sRow('الجنيهات', '', sNum('buyback.coin', s.buyback.coin))}
  </div>

  <div class="sec-title">التوصيات</div>
  <div class="set-group">
    ${sRow('هدف الربح الصافي للبيع %', 'لا يُقترح البيع لقطعة ربحها الصافي أقل من هذا', sNum('profitTarget', s.profitTarget))}
    ${sRow('احتساب الحلي في الزكاة', 'في زكاة الحلي المعدّ للبس خلاف فقهي', sSwitch('zakatJewelry', s.zakatJewelry))}
  </div>

  ${window.Native ? `<div class="sec-title">الإشعارات</div>
  <div class="set-group">
    ${sRow('ملخص يومي بالسعر والتوصية', 'إشعار يومي بسعر العيارات ومنطقة التوصية', sSwitch('notify.enabled', s.notify.enabled))}
    ${sRow('وقت الملخص', 'تقريبي، فقد يتأخر قليلاً لتوفير البطارية', `<select class="inp" data-bind="notify.hour">${hours}</select>`)}
    <div class="set-row"><div class="t">تجربة الإشعار الآن</div><button class="btn sm" data-action="test-notif">إرسال</button></div>
  </div>` : ''}
  <div class="sec-title">تنبيهات السعر</div>
  <div class="set-group">
    ${window.Native ? '' : '<div class="set-row"><div class="d">على iPhone لا تصل إشعارات في الخلفية لتطبيقات الويب، لذلك تظهر التنبيهات داخل التطبيق عند فتحه أو تحديثه.</div></div>'}
    ${alerts || '<div class="set-row"><div class="d">لا توجد تنبيهات. أضف تنبيهاً عند وصول السعر لحد معين.</div></div>'}
    <div class="set-row"><div class="t">إضافة تنبيه</div><button class="btn sm" data-action="add-alert">+ تنبيه</button></div>
  </div>

  <div class="sec-title">المظهر</div>
  <div class="set-group">
    ${sRow('السمة', '', `<select class="inp" data-bind="theme"><option value="auto" ${s.theme === 'auto' ? 'selected' : ''}>تلقائي</option><option value="light" ${s.theme === 'light' ? 'selected' : ''}>فاتح</option><option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>داكن</option></select>`)}
  </div>

  <div class="sec-title">البيانات</div>
  <div class="set-group">
    <div class="set-row"><div><div class="t">نسخة احتياطية</div><div class="d">احفظها قبل تثبيت نسخة جديدة أو تغيير الجوال</div></div><button class="btn sm" data-action="backup">تصدير</button></div>
    <div class="set-row"><div class="t">استعادة نسخة</div><button class="btn sm" data-action="restore">استيراد</button></div>
    <div class="set-row"><div class="t">إعادة الإعدادات الافتراضية</div><button class="btn sm" data-action="reset-settings">إعادة</button></div>
  </div>

  <p class="disc">ذهبي ${esc(appVersion())} • السعر الفوري: gold-api.com (احتياطي: ${window.Native ? 'Swissquote و' : ''}PAXG) • التاريخي: PAXG من Binance/Kraken/Coinbase • الريال مربوط بالدولار عند 3.75.<br>الأسعار استرشادية وقد تختلف عن أسعار المحلات. التوصية مؤشر فني آلي وليست نصيحة مالية.</p>
  <div style="height:20px"></div>`;
}
function appVersion() { try { return window.Native && Native.version ? Native.version() : 'iPhone/ويب 1.0'; } catch (e) { return ''; } }
function setPath(path, value) {
  const parts = path.split('.'); let o = S.settings;
  for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]];
  o[parts[parts.length - 1]] = value;
}
function getPath(path) { return path.split('.').reduce((o, k) => o && o[k], S.settings); }

/* ============================== sheet, toast ============================== */
function openSheet(html) { $('#sheetBody').innerHTML = html; const s = $('#sheet'); s.classList.add('open'); s.setAttribute('aria-hidden', 'false'); }
function closeSheet() { const s = $('#sheet'); s.classList.remove('open'); s.setAttribute('aria-hidden', 'true'); }
const sheetOpen = () => $('#sheet').classList.contains('open');
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }

/* ============================== theme ============================== */
function applyTheme() {
  const t = set().theme;
  let dark = t === 'dark';
  if (t === 'auto') { try { dark = window.Native && Native.isDark ? Native.isDark() : matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { } }
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  try { if (window.Native && Native.setBars) Native.setBars(dark ? '#0D0E11' : '#F6F4EF', !dark); } catch (e) { }
  $$('meta[name="theme-color"]').forEach(m => m.setAttribute('content', dark ? '#0D0E11' : '#F6F4EF'));
}
window.__onTheme = () => applyTheme();

/* ============================== events ============================== */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-go],[data-action],[data-seg] button,[data-chips] button,[data-hchips] button,[data-wpick]');
  if (!t) return;
  if (t.dataset.tab) { closeSheet(); go(t.dataset.tab); return; }
  if (t.dataset.go) { go(t.dataset.go); return; }
  if (t.dataset.wpick) { S.ui.calcWeight = String(+t.dataset.wpick); S.ui.calcMaking = ''; save(); render(); return; }
  const seg = t.closest('[data-seg]');
  if (seg) { S.ui[seg.dataset.seg] = t.dataset.v; save(); render(); return; }
  const ch = t.closest('[data-chips]');
  if (ch) {
    const key = ch.dataset.chips; const v = isNaN(+t.dataset.v) ? t.dataset.v : +t.dataset.v;
    S.ui[key] = v; if (key === 'calcType' || key === 'calcKarat') S.ui.calcMaking = '';
    save(); render(); return;
  }
  const hc = t.closest('[data-hchips]');
  if (hc) {
    const f = $('#hForm'), key = hc.dataset.hchips; f.elements[key].value = t.dataset.v;
    $$('button', hc).forEach(b => b.classList.toggle('on', b === t));
    if (key === 'type') {
      const ks = karatOptions(t.dataset.v); if (!ks.includes(+f.elements.karat.value)) f.elements.karat.value = ks[0];
      const kc = $('[data-hchips="karat"]', f);
      kc.innerHTML = ks.map(k => `<button type="button" class="chip ${+f.elements.karat.value === k ? 'on' : ''}" data-v="${k}">عيار ${k}</button>`).join('');
    }
    return;
  }
  const act = t.dataset.action;
  switch (act) {
    case 'refresh': refresh({ force: true }); break;
    case 'hide-install': S.ui.hideInstall = true; save(); render(); break;
    case 'close-sheet': closeSheet(); break;
    case 'back': go(prevRoute || 'prices'); break;
    case 'add-holding': openSheet(holdingForm(null)); break;
    case 'edit-holding': openSheet(holdingForm(S.holdings.find(h => h.id === t.dataset.id))); break;
    case 'del-holding':
      if (confirmTwice(t)) { S.holdings = S.holdings.filter(h => h.id !== t.dataset.id); save(); closeSheet(); render(); toast('تم الحذف'); }
      break;
    case 'calc-to-holding': {
      const u = S.ui, w = num(u.calcWeight), m = num(u.calcMaking);
      const q = buyQuote(u.calcType, u.calcKarat, w, isFinite(m) ? m : defaultMaking(u.calcType, u.calcKarat, w));
      openSheet(holdingForm(null));
      const f = $('#hForm'); f.elements.type.value = u.calcType; f.elements.karat.value = u.calcKarat; f.elements.weight.value = w; f.elements.paid.value = q ? q.total.toFixed(2) : '';
      $$('[data-hchips="type"] button', f).forEach(b => b.classList.toggle('on', b.dataset.v === u.calcType));
      const kc = $('[data-hchips="karat"]', f); kc.innerHTML = karatOptions(u.calcType).map(k => `<button type="button" class="chip ${u.calcKarat === k ? 'on' : ''}" data-v="${k}">عيار ${k}</button>`).join('');
      break;
    }
    case 'share-calc': shareText(calcShareText()); break;
    case 'add-alert': openSheet(alertForm()); break;
    case 'del-alert': set().alerts = set().alerts.filter(a => a.id !== t.dataset.id); save(); syncNative(); render(); break;
    case 'test-notif':
      if (!window.Native) { toast('الإشعارات تعمل في تطبيق الأندرويد'); break; }
      try { if (Native.notifAllowed && !Native.notifAllowed()) { Native.requestNotif(); toast('اسمح بالإشعارات ثم أعد المحاولة'); break; } syncNative(); Native.testNotification(); toast('سيصلك إشعار خلال ثوانٍ'); } catch (e) { }
      break;
    case 'backup': {
      const data = JSON.stringify({ app: 'gold-sa', v: 1, at: new Date().toISOString(), holdings: S.holdings, settings: S.settings, signalLog: S.signalLog });
      openSheet(`<h2>نسخة احتياطية</h2><p class="small muted">انسخ النص واحفظه في مكان آمن (ملاحظات، بريد، واتساب لنفسك).</p><textarea class="inp" readonly id="bk">${esc(data)}</textarea><div class="btns"><button class="btn gold" data-action="copy-bk">نسخ</button><button class="btn" data-action="share-bk">مشاركة</button></div>`);
      break;
    }
    case 'copy-bk': copyText($('#bk').value); break;
    case 'share-bk': shareText($('#bk').value); break;
    case 'restore': openSheet(`<h2>استعادة نسخة</h2><p class="small muted">الصق نص النسخة الاحتياطية هنا. ستُستبدل القطع والإعدادات الحالية.</p><textarea class="inp" id="rs" placeholder='{"app":"gold-sa",...}'></textarea><div class="btns"><button class="btn gold" data-action="do-restore">استعادة</button><button class="btn" data-action="close-sheet">إلغاء</button></div>`); break;
    case 'do-restore':
      try {
        const j = JSON.parse($('#rs').value.trim());
        if (j.app !== 'gold-sa' || !Array.isArray(j.holdings)) throw new Error('bad');
        S.holdings = j.holdings; if (j.settings) S.settings = merge(defaultState().settings, j.settings); if (Array.isArray(j.signalLog)) S.signalLog = j.signalLog;
        save(); syncNative(); applyTheme(); closeSheet(); render(); toast('تمت الاستعادة');
      } catch (err) { toast('النص غير صالح'); }
      break;
    case 'reset-settings':
      if (confirmTwice(t)) { const al = set().alerts; S.settings = defaultState().settings; S.settings.alerts = al; save(); syncNative(); applyTheme(); runAnalysis(); render(); toast('تمت الإعادة'); }
      break;
  }
});
function confirmTwice(btn) {
  if (btn.dataset.armed) return true;
  btn.dataset.armed = '1'; const old = btn.textContent; btn.textContent = 'اضغط مرة أخرى للتأكيد';
  setTimeout(() => { delete btn.dataset.armed; btn.textContent = old; }, 3000);
  return false;
}
function alertForm() {
  const p = rawK(21);
  return `<h2>تنبيه سعر</h2>
  <form id="aForm" autocomplete="off">
    <div class="field"><span class="lbl2">العيار</span><div class="seg" id="aK">${KARATS.map(k => `<button type="button" data-v="${k}" class="${k === 21 ? 'on' : ''}">${k}</button>`).join('')}</div></div>
    <div class="field"><span class="lbl2">الشرط</span><div class="seg" id="aOp"><button type="button" data-v="below" class="on">ينزل إلى أو أقل</button><button type="button" data-v="above">يرتفع إلى أو أعلى</button></div></div>
    <div class="field"><label>السعر للجرام</label><div class="inp-wrap"><input name="price" class="inp num" inputmode="decimal" placeholder="${p ? fmt(p * 0.97) : ''}" required><span class="unit">ريال</span></div>
    <div class="tiny muted" style="margin-top:4px">السعر الحالي لعيار 21: ${p ? fmt(p) : '—'}</div></div>
    <div class="btns"><button type="submit" class="btn gold">حفظ التنبيه</button><button type="button" class="btn" data-action="close-sheet">إلغاء</button></div>
  </form>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest('#aK button,#aOp button'); if (!b) return;
  $$('button', b.parentElement).forEach(x => x.classList.toggle('on', x === b));
  if (b.parentElement.id === 'aK') { const p = rawK(+b.dataset.v); const f = $('#aForm'); if (f && p) { f.elements.price.placeholder = fmt(p * 0.97); $('.tiny', f.elements.price.closest('.field')).textContent = `السعر الحالي لعيار ${b.dataset.v}: ${fmt(p)}`; } }
});
document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'hForm') {
    const w = num(f.elements.weight.value); if (!(w > 0)) { toast('أدخل الوزن'); return; }
    const paid = num(f.elements.paid.value);
    const h = {
      id: f.dataset.id, type: f.elements.type.value, karat: +f.elements.karat.value, weight: w,
      date: f.elements.date.value || '', paid: paid > 0 ? paid : null, label: f.elements.label.value.trim(), notes: f.elements.notes.value.trim(),
    };
    const i = S.holdings.findIndex(x => x.id === h.id);
    if (i >= 0) S.holdings[i] = h; else S.holdings.push(h);
    save(); closeSheet(); if (route !== 'holdings') go('holdings'); else render(); toast('تم الحفظ');
  } else if (f.id === 'aForm') {
    const price = num(f.elements.price.value); if (!(price > 0)) { toast('أدخل السعر'); return; }
    const k = +$('#aK .on').dataset.v, op = $('#aOp .on').dataset.v;
    set().alerts.push({ id: uid(), karat: k, op, price, on: true });
    save(); syncNative(); closeSheet(); render(); toast('تم حفظ التنبيه');
    try { if (window.Native && Native.notifAllowed && !Native.notifAllowed()) Native.requestNotif(); } catch (err) { }
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.calc) { S.ui[t.dataset.calc] = t.value; save(); updateCalc(); }
});
document.addEventListener('change', e => {
  const t = e.target; const b = t.dataset.bind; if (!b) return;
  if (b.startsWith('alert:')) { const a = set().alerts.find(x => x.id === b.slice(6)); if (a) a.on = t.checked; save(); syncNative(); return; }
  let v;
  if (t.type === 'checkbox') v = t.checked;
  else if (t.tagName === 'SELECT') v = isNaN(+t.value) ? t.value : +t.value;
  else { v = num(t.value); if (!isFinite(v)) { v = 0; t.value = '0'; } }
  setPath(b, v); save();
  if (b === 'theme') applyTheme();
  if (b === 'notify.enabled' && v) { try { if (window.Native && Native.notifAllowed && !Native.notifAllowed()) Native.requestNotif(); } catch (err) { } }
  if (['premiumPct', 'manual24'].includes(b)) runAnalysis();
  syncNative();
});
window.addEventListener('scroll', () => $('.top').classList.toggle('scrolled', window.scrollY > 4), { passive: true });
$('#btnRefresh').addEventListener('click', () => refresh({ force: true }));
$('#btnSettings').addEventListener('click', () => go(route === 'settings' ? prevRoute : 'settings'));

function calcShareText() {
  const u = S.ui, w = num(u.calcWeight), m = num(u.calcMaking);
  const q = buyQuote(u.calcType, u.calcKarat, w, isFinite(m) ? m : defaultMaking(u.calcType, u.calcKarat, w)); if (!q) return '';
  return `حساب شراء ذهب — ${TYPES[u.calcType]} عيار ${u.calcKarat}، ${fmt(w)} غ\nسعر الجرام: ${fmt(q.r)} ريال\nقيمة الذهب: ${fmt(q.gold)}\nالمصنعية: ${fmt(q.mk)}\nالضريبة: ${fmt(q.vat)}\nالإجمالي: ${fmt(q.total)} ريال (${fmt(q.perG)}/غ)`;
}
function shareText(txt) { if (!txt) return; try { if (window.Native && Native.share) { Native.share(txt); return; } } catch (e) { } if (navigator.share) navigator.share({ text: txt }).catch(() => { }); else copyText(txt); }
function copyText(txt) { try { if (window.Native && Native.copy) { Native.copy(txt); toast('تم النسخ'); return; } } catch (e) { } navigator.clipboard && navigator.clipboard.writeText(txt).then(() => toast('تم النسخ')).catch(() => toast('تعذّر النسخ')); }

/* ============================== native hooks ============================== */
window.__onBack = () => {
  if (sheetOpen()) { closeSheet(); return true; }
  if (route === 'settings') { go(prevRoute || 'prices'); return true; }
  if (route !== 'prices') { go('prices'); return true; }
  return false;
};
let lastResume = 0;
window.__onResume = () => {
  applyTheme();
  if (Date.now() - lastResume < 30000) return; lastResume = Date.now();
  refresh({ silent: true });
};

/* ============================== web (iPhone) hooks ============================== */
if (!window.Native) {
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme); } catch (e) { }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) window.__onResume(); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
  }
}

/* ============================== init ============================== */
load();
applyTheme();
render();
refresh({ silent: !!S.cache.spot });
setInterval(() => { if (!document.hidden) refresh({ silent: true }); }, 5 * 60 * 1000);
try { if (window.Native && S.settings.notify.enabled && Native.notifAllowed && !Native.notifAllowed() && !S.ui.askedNotif) { S.ui.askedNotif = true; save(); setTimeout(() => Native.requestNotif(), 1500); } } catch (e) { }
