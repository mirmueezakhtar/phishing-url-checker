// URL risk scoring. Pure functions, no browser APIs, so node --test can run it.

// Real domains people get tricked into thinking they're on.
export const BRANDS = {
  // Pakistani banks, wallets and government
  hbl: ['hbl.com'], ubl: ['ubl.com.pk', 'ubldigital.com'], mcb: ['mcb.com.pk'], meezan: ['meezanbank.com'],
  alfalah: ['bankalfalah.com'], alhabib: ['bankalhabib.com'], askari: ['askaribank.com'], nbp: ['nbp.com.pk'],
  allied: ['abl.com'], faysal: ['faysalbank.com'], bankislami: ['bankislami.com.pk'], jsbank: ['jsbl.com'],
  jazzcash: ['jazzcash.com.pk'], easypaisa: ['easypaisa.com.pk'], sadapay: ['sadapay.pk'], nayapay: ['nayapay.com'],
  daraz: ['daraz.pk'], jazz: ['jazz.com.pk'], telenor: ['telenor.com.pk'], zong: ['zong.com.pk'], ufone: ['ufone.com'],
  fbr: ['fbr.gov.pk'], nadra: ['nadra.gov.pk'], bisp: ['bisp.gov.pk'], pta: ['pta.gov.pk'], ehsaas: ['pass.gov.pk'],
  // global
  google: ['google.com', 'google.com.pk', 'youtube.com', 'gmail.com'], microsoft: ['microsoft.com', 'live.com', 'office.com', 'outlook.com', 'microsoftonline.com'],
  apple: ['apple.com', 'icloud.com'], facebook: ['facebook.com', 'fb.com', 'meta.com'], instagram: ['instagram.com'],
  whatsapp: ['whatsapp.com', 'whatsapp.net'], paypal: ['paypal.com'], amazon: ['amazon.com', 'amazon.co.uk'],
  netflix: ['netflix.com'], linkedin: ['linkedin.com'], github: ['github.com'], binance: ['binance.com'],
  coinbase: ['coinbase.com'], dropbox: ['dropbox.com'], yahoo: ['yahoo.com'], twitter: ['twitter.com', 'x.com'],
  tiktok: ['tiktok.com'], steam: ['steampowered.com', 'steamcommunity.com'], payoneer: ['payoneer.com'],
};

// Common two-level public suffixes. Not the full Public Suffix List, just what shows up a lot.
const MULTI_SUFFIX = new Set(['com.pk', 'gov.pk', 'edu.pk', 'org.pk', 'net.pk', 'web.pk', 'co.uk', 'org.uk', 'ac.uk',
  'gov.uk', 'com.au', 'net.au', 'co.in', 'com.cn', 'com.br', 'co.jp', 'com.sa', 'com.tr', 'co.za', 'com.my', 'com.sg',
  'com.bd', 'com.ng', 'co.nz', 'com.mx']);

const CHEAP_TLDS = new Set(['xyz', 'top', 'site', 'online', 'shop', 'live', 'click', 'help', 'icu', 'buzz', 'cfd', 'sbs',
  'rest', 'monster', 'quest', 'cyou', 'support', 'gq', 'tk', 'ml', 'cf', 'ga', 'work', 'loan', 'win', 'bond']);
const SHORTENERS = new Set(['bit.ly', 'tinyurl.com', 'is.gd', 't.co', 'cutt.ly', 'rb.gy', 'shorturl.at', 'tiny.cc', 'ow.ly', 's.id', 'rebrand.ly']);
const LURE_WORDS = ['login', 'signin', 'sign-in', 'verify', 'verification', 'secure', 'account', 'update', 'confirm',
  'wallet', 'bonus', 'reward', 'gift', 'free', 'prize', 'unlock', 'suspend', 'kyc', 'refund', 'claim', 'support', 'auth', 'billing'];

// Characters that look like Latin letters (Cyrillic, Greek) and digit swaps.
const CONFUSABLE = {
  'а': 'a', 'е': 'e', 'о': 'o', 'р': 'p', 'с': 'c', 'у': 'y', 'х': 'x', 'і': 'i', 'ј': 'j', 'ԁ': 'd', 'ӏ': 'l', 'ѕ': 's',
  'ο': 'o', 'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'ν': 'v', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x',
  '0': 'o', '1': 'l', '3': 'e', '4': 'a', '5': 's', '7': 't', '$': 's', '@': 'a',
};

export function skeleton(s) {
  let t = String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  t = [...t].map((ch) => CONFUSABLE[ch] ?? ch).join('');
  return t.replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/cl/g, 'd');
}

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length; const n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// Minimal punycode decoder (RFC 3492) so xn-- labels can be shown and compared.
export function decodePunycode(label) {
  if (!label.startsWith('xn--')) return label;
  const input = label.slice(4);
  const base = 36; const tMin = 1; const tMax = 26; const skew = 38; const damp = 700;
  let n = 128; let i = 0; let bias = 72;
  const d = input.lastIndexOf('-');
  const out = d > 0 ? [...input.slice(0, d)] : [];
  const adapt = (delta, numPoints, first) => {
    delta = first ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / numPoints);
    let k = 0;
    while (delta > ((base - tMin) * tMax) >> 1) { delta = Math.floor(delta / (base - tMin)); k += base; }
    return k + Math.floor(((base - tMin + 1) * delta) / (delta + skew));
  };
  for (let pos = d > 0 ? d + 1 : 0; pos < input.length;) {
    const oldi = i; let w = 1;
    for (let k = base; ; k += base) {
      if (pos >= input.length) return label;
      const c = input.charCodeAt(pos++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
      if (digit >= base) return label;
      i += digit * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < t) break;
      w *= base - t;
    }
    bias = adapt(i - oldi, out.length + 1, oldi === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    out.splice(i++, 0, String.fromCodePoint(n));
  }
  return out.join('');
}

export function splitHost(host) {
  const labels = host.toLowerCase().replace(/\.$/, '').split('.');
  if (labels.length < 2) return { registrable: host, sld: host, sub: [], tld: '' };
  const last2 = labels.slice(-2).join('.');
  const take = MULTI_SUFFIX.has(last2) && labels.length >= 3 ? 3 : 2;
  const registrable = labels.slice(-take).join('.');
  return { registrable, sld: labels[labels.length - take], sub: labels.slice(0, -take), tld: labels[labels.length - 1] };
}

const OFFICIAL = new Map();
for (const [brand, domains] of Object.entries(BRANDS)) for (const d of domains) OFFICIAL.set(d, brand);

function isIp(host) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[') || /^0x[0-9a-f]+$/i.test(host) || /^\d{8,10}$/.test(host);
}

function entropy(s) {
  const f = {}; for (const ch of s) f[ch] = (f[ch] || 0) + 1;
  return Object.values(f).reduce((e, c) => e - (c / s.length) * Math.log2(c / s.length), 0);
}

export function scoreUrl(raw, opts = {}) {
  const allow = new Set((opts.allowlist || []).map((d) => d.toLowerCase()));
  let url;
  try { url = new URL(raw); } catch { return { score: 0, level: 'unknown', reasons: [], host: '' }; }
  if (!/^https?:$/.test(url.protocol)) return { score: 0, level: 'safe', reasons: [], host: url.hostname };

  const host = url.hostname.toLowerCase();
  const reasons = [];
  let score = 0;
  const add = (points, en) => { score += points; reasons.push({ points, text: en }); };

  if (isIp(host)) {
    // routers and local dev servers live on private addresses; that's normal
    if (/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) {
      return { score: 0, level: 'safe', reasons: [{ points: 0, text: 'Local network address.' }], host, registrable: host };
    }
    add(45, 'The address is a raw IP number instead of a website name.');
    return finish();
  }
  const parts = splitHost(host);
  if (OFFICIAL.has(parts.registrable) || allow.has(parts.registrable) || allow.has(host)) {
    return { score: 0, level: 'safe', reasons: [{ points: 0, text: OFFICIAL.has(parts.registrable) ? `Official ${OFFICIAL.get(parts.registrable)} domain.` : 'On your allow list.' }], host, registrable: parts.registrable };
  }

  const labels = host.split('.');
  const decoded = labels.map(decodePunycode);
  const shown = decoded.join('.');
  if (labels.some((l) => l.startsWith('xn--'))) add(25, `The name uses special characters (shown as ${shown}) that can imitate normal letters.`);

  const sldSkel = skeleton(decodePunycode(parts.sld));
  const pieces = sldSkel.split(/[-_]/).filter(Boolean);
  let brandHit = null;
  for (const brand of Object.keys(BRANDS)) {
    const b = brand;
    if (sldSkel === b) { brandHit = { brand, how: 'look-alike' }; break; }
    if (pieces.includes(b) || (b.length >= 5 && sldSkel.includes(b))) { brandHit = { brand, how: 'contains' }; break; }
    if (b.length >= 5 && levenshtein(sldSkel, b) <= (b.length >= 8 ? 2 : 1)) { brandHit = { brand, how: 'typo' }; break; }
  }
  if (brandHit) {
    const real = BRANDS[brandHit.brand].join(', ');
    if (brandHit.how === 'typo') add(55, `"${parts.sld}" is a misspelling of ${brandHit.brand}. The real site is ${real}.`);
    else if (brandHit.how === 'look-alike') add(60, `"${shown}" imitates ${brandHit.brand} but is not ${real}.`);
    else {
      add(45, `Uses the name "${brandHit.brand}" but the real site is ${real}.`);
      // "brand-online", "brand-verify": a brand glued to an extra word is a classic fake
      if (/[-_]/.test(sldSkel)) add(15, 'Adds extra words to the brand name with a hyphen.');
    }
  } else {
    // brand name hidden in a subdomain, like hbl.com.secure-login.xyz
    const subText = skeleton(parts.sub.join('.'));
    for (const brand of Object.keys(BRANDS)) {
      if (brand.length >= 3 && subText.split(/[.\-_]/).includes(brand)) {
        add(40, `"${brand}" appears in the subdomain, but the site you're on is ${parts.registrable}.`);
        break;
      }
    }
  }

  if (CHEAP_TLDS.has(parts.tld)) add(15, `Ends in .${parts.tld}, a cheap domain ending often used for throwaway sites.`);
  if (SHORTENERS.has(parts.registrable)) add(10, 'This is a link shortener; the real destination is hidden.');
  if (parts.sub.length >= 3) add(10, `Has ${parts.sub.length} subdomain levels, which is unusual for real sites.`);
  if (url.username || raw.includes('@')) add(25, 'Contains "@", which can hide the real address.');
  const hyphens = (decodePunycode(parts.sld).match(/-/g) || []).length;
  if (hyphens >= 2) add(10, 'The name has many hyphens.');
  const lure = LURE_WORDS.filter((w) => (host + url.pathname).toLowerCase().includes(w));
  if (lure.length && (brandHit || CHEAP_TLDS.has(parts.tld))) add(10, `Uses words like "${lure.slice(0, 3).join('", "')}".`);
  if (url.protocol === 'http:' && lure.length) add(10, 'Asks for sign-in style pages without HTTPS.');
  if (parts.sld.length >= 12 && entropy(parts.sld) > 3.6 && !/[aeiou]{1}/.test(parts.sld.slice(0, 4))) add(10, 'The name looks randomly generated.');
  if (raw.length > 150) add(5, 'Very long address.');

  return finish();

  function finish() {
    score = Math.min(100, score);
    const level = score >= 60 ? 'danger' : score >= 30 ? 'warning' : 'safe';
    return { score, level, reasons: reasons.sort((a, b) => b.points - a.points), host, shown: display(), registrable: splitHost(host).registrable };
  }

  function display() { return host.split('.').map(decodePunycode).join('.'); }
}
