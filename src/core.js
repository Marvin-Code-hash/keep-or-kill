"use strict";
// Sales fall at random around an ad's true pace (Poisson). Spend is counted in "costs per sale":
// an ad that truly sells at that cost makes one sale per unit on average.
const LUCK = 0.1, // a verdict needs a result that luck alone gives less than 1 time in 10
  MIN_SALES = 3; // no ad is scaled before 3 sales

const lnFact = (() => {
  const t = [0];
  return (n) => {
    for (let i = t.length; i <= n; i++) t[i] = t[i - 1] + Math.log(i);
    return t[n];
  };
})();
// Chance of n sales or fewer when m are expected.
function atMost(n, m) {
  if (n < 0) return 0;
  if (m <= 0) return 1;
  let p = Math.exp(-m + n * Math.log(m) - lnFact(n)),
    sum = 0;
  if (n <= m) {
    for (let k = n; k >= 0 && p > 1e-18; k--) {
      sum += p;
      p *= k / m;
    }
    return Math.min(1, sum);
  }
  for (let k = n + 1; p > 1e-18; k++) {
    p *= m / k;
    sum += p;
  }
  return Math.max(0, 1 - sum);
}
const solve = (f, lo, hi) => {
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (f(m)) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
};
const once = (f) => {
  const known = new Map();
  return (n) => known.get(n) ?? (known.set(n, f(n)), known.get(n));
};
// With n sales, spend from which the ad is too dear for it to be bad luck.
const killFrom = once((n) => solve((e) => atMost(n, e) <= LUCK, n, n + 12 + 12 * Math.sqrt(n + 1)));
// With n sales, spend up to which the ad is too cheap for it to be good luck.
const scaleTo = once((n) => (n < MIN_SALES ? 0 : solve((e) => 1 - atMost(n - 1, e) > LUCK, 0, n)));

// An ad is killed only when it is worse than both the target and the account average, and scaled only when it beats the target.
function lines(target, average) {
  return { target, cut: Math.max(target, average) };
}
function judge({ target, cut }, spend, sales) {
  const past = spend - killFrom(sales) * cut;
  if (past >= 0) return { verdict: "kill", past };
  return { verdict: spend <= scaleTo(sales) * target ? "scale" : "test", past: 0 };
}
// If the ad keeps selling at this cost, the spend that settles it. Null when that is too far away to matter.
function settles({ target, cut }, spend, sales) {
  if (!sales) return { verdict: "kill", at: killFrom(0) * cut };
  const cost = spend / sales,
    kill = cost > cut,
    done = (n) => (kill ? n * cost >= killFrom(n) * cut : n * cost <= scaleTo(n) * target);
  if (!kill && cost >= target) return null;
  let lo = sales,
    hi = Math.max(sales, MIN_SALES);
  while (!done(hi)) {
    lo = hi;
    hi *= 2;
    if (hi > 3000) return null;
  }
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (done(m)) hi = m;
    else lo = m;
  }
  return { verdict: kill ? "kill" : "scale", at: hi * cost };
}

// ---- Reading a report ----
function table(text) {
  text = text.replace(/^\uFEFF/, "");
  const top = text.slice(0, 4000),
    many = (c) => top.split(c).length,
    delim = ["\t", ";", ","].reduce((a, c) => (many(c) > many(a) ? c : a), ","),
    rows = [];
  let row = [],
    field = "",
    quoted = false;
  const endRow = () => {
    row.push(field);
    if (row.some((x) => x.trim())) rows.push(row);
    row = [];
    field = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') field += text[++i];
      else quoted = false;
    } else if (c === '"' && !field) quoted = true;
    else if (c === delim) {
      row.push(field);
      field = "";
    } else if (c === "\n") endRow();
    else if (c !== "\r") field += c;
  }
  endRow();
  return rows;
}
// 1234.56, 1,234.56, 1 234,56 or 1.234,56. NaN when it is not a number.
function number(t) {
  t = String(t ?? "").replace(/[^\d.,-]/g, "");
  const dot = t.lastIndexOf("."),
    comma = t.lastIndexOf(",");
  if (comma > dot && !(dot < 0 && /^-?\d{1,3}(,\d{3})+$/.test(t))) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(/,/g, "");
  return t === "" ? NaN : Number(t);
}
const HEAD = {
  name: [/^ad name$/, /^nom de la publicite$/, /^nom de l'annonce$/, /^ad$/, /^publicite$/],
  spend: [/^amount spent/, /^montant depense/, /^(spend|cost|cout|depenses?)( \(.*\))?$/],
  sales: [
    /^(purchases|achats)$/,
    /^(website purchases|achats sur le site web)$/,
    /^(results|resultats)$/,
    /^(conversions|sales|ventes)$/,
  ],
  id: [/^ad id$/, /^identifiant de la publicite$/],
  set: [/^ad set name$/, /^nom de l'ensemble de publicites$/],
  kind: [/^result (indicator|type)$/, /^(indicateur|type) de resultats?$/],
};
const plain = (t) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u2019/g, "'")
    .trim()
    .toLowerCase();
const findColumns = (head) => {
  const h = head.map(plain),
    out = {};
  for (const k in HEAD) out[k] = HEAD[k].map((r) => h.findIndex((x) => r.test(x))).find((i) => i >= 0) ?? -1;
  return out;
};
// Finds the header row and the columns.
function openReport(text) {
  if (/^PK\x03\x04/.test(text)) throw new Error("This is an Excel file. Export again and pick CSV.");
  const rows = table(text);
  if (rows.length < 2 || rows[0].length < 2) throw new Error("There is no table in this file.");
  let at = 0;
  for (let i = 0; i < Math.min(10, rows.length); i++)
    if (findColumns(rows[i]).spend >= 0) {
      at = i;
      break;
    }
  const cols = findColumns(rows[at]),
    miss = [
      ["name", "ad name"],
      ["spend", "amount spent"],
      ["sales", "purchases"],
    ].filter(([k]) => cols[k] < 0);
  if (miss.length) throw new Error(`Column not found: ${miss.map((m) => m[1]).join(", ")}.`);
  return { head: rows[at], rows: rows.slice(at + 1), cols };
}
// One line per ad: the days or countries of a split report are added up, rows without a name are totals.
function readAds({ head, rows, cols }) {
  const ads = new Map(),
    kinds = new Set();
  let odd = 0;
  for (const r of rows) {
    const name = (r[cols.name] || "").trim(),
      spend = number(r[cols.spend]);
    if (!name) continue;
    if (!Number.isFinite(spend) || spend <= 0) {
      if (/\d/.test(r[cols.spend] || "") && !(spend === 0)) odd++;
      continue;
    }
    const sales = number(r[cols.sales]),
      set = cols.set >= 0 ? (r[cols.set] || "").trim() : "",
      key = cols.id >= 0 && r[cols.id] ? r[cols.id] : name + "\n" + set,
      ad = ads.get(key) || { name, set, spend: 0, sales: 0 };
    ad.spend += spend;
    if (sales > 0) ad.sales += sales;
    if (cols.kind >= 0 && r[cols.kind]) kinds.add(r[cols.kind].trim());
    ads.set(key, ad);
  }
  if (!ads.size) throw new Error("No ad with spend in this file.");
  const list = [...ads.values()];
  for (const a of list) a.sales = Math.round(a.sales);
  if (!list.some((a) => a.sales)) throw new Error("No sale in this file, so no average to compare with.");
  return {
    ads: list,
    odd,
    counted: head[cols.sales].trim(),
    mixed: /^results?$|^resultats?$/.test(plain(head[cols.sales])) && kinds.size > 1,
    currency: /\(([A-Z]{3})\)/.exec(head[cols.spend])?.[1] || null,
  };
}

// ---- An invented account ----
function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// Sales after spending e targets, at a true pace per target.
function sell(r, pace, e) {
  let n = 0;
  for (let at = -Math.log(1 - r()) / pace; at <= e; at -= Math.log(1 - r()) / pace) n++;
  return n;
}
function inventedReport(seed = 11) {
  const r = random(seed),
    who = ["Creator Lea", "Creator Sam", "Founder", "Customer review", "Unboxing", "Static", "Before after"],
    what = ["price", "question", "proof", "problem", "routine", "gift"],
    out = ["Ad name,Amount spent (EUR),Purchases,Reporting starts,Reporting ends"];
  for (const a of who)
    for (const b of what)
      for (const v of [1, 2, 3, 4]) {
        const luck = (r() + r() + r() + r() - 2) * 1.7, // roughly a bell curve
          pace = Math.exp(-0.12 + 0.24 * luck),
          spend = +(30 * Math.exp(-0.5 + 4.4 * r() ** 1.3 + 1.1 * Math.max(0, luck - 0.2))).toFixed(2);
        out.push(`"${a}, ${b} v${v}",${spend},${sell(r, pace, spend / 30) || ""},2026-11-01,2026-11-30`);
      }
  return out.join("\n") + "\n";
}
