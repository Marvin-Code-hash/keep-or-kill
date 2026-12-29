"use strict";
const $ = (id) => document.getElementById(id),
  ORDER = ["scale", "test", "kill"],
  NAME = { scale: "Scale", test: "Test", kill: "Kill" };
let ads = [],
  target = 0,
  average = 0,
  cur = "EUR",
  geo = null,
  late = false,
  hovered = null;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  money = (x) => {
    const d = x < 10 && x % 1 ? 2 : 0,
      o = { minimumFractionDigits: d, maximumFractionDigits: d };
    return x.toLocaleString("en-US", cur ? { ...o, style: "currency", currency: cur } : o);
  },
  count = (n, word) => n.toLocaleString("en-US") + " " + word + (n === 1 ? "" : "s"),
  tidy = (x) => (x < 20 ? Math.round(x * 10) / 10 : Math.round(x));
const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text != null) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
const svg = (tag, at, text) => {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const k in at) e.setAttribute(k, at[k]);
  if (text != null) e.textContent = text;
  return e;
};
const say = (t, bad) => {
  $("msg").textContent = t;
  $("msg").className = bad ? "bad" : "";
};

function load(text, invented) {
  const r = readAds(openReport(text));
  ads = r.ads.sort((a, b) => a.spend - b.spend);
  cur = r.currency;
  average = ads.reduce((s, a) => s + a.spend, 0) / ads.reduce((s, a) => s + a.sales, 0);
  target = tidy(average);
  say(
    invented
      ? "Invented account"
      : r.mixed
        ? "This file mixes several kinds of results. Export purchases instead."
        : r.odd
          ? `${count(r.odd, "row")} could not be read.`
          : count(ads.length, "ad"),
    r.mixed || r.odd,
  );
  draw(true);
}

function draw(fresh) {
  const l = lines(target, average),
    sum = { kill: [0, 0], test: [0, 0], scale: [0, 0] };
  let past = 0,
    all = 0;
  for (const a of ads) {
    a.j = judge(l, a.spend, a.sales);
    sum[a.j.verdict][0]++;
    sum[a.j.verdict][1] += a.spend;
    past += a.j.past;
    all += a.spend;
  }
  const n = sum.kill[0];
  $("big").replaceChildren(
    ...(n
      ? [el("b", money(Math.round(past))), " was spent on ads you could already have killed."]
      : ["Nothing to kill. No ad is bad enough to rule out bad luck."]),
  );
  $("why").textContent = n
    ? `${count(n, "ad")} of ${ads.length.toLocaleString("en-US")} went past the point where bad luck explains it.`
    : `${count(sum.test[0], "ad")} still too early to call.`;
  $("copy").hidden = !n;
  $("copy").textContent = n === 1 ? "Copy its name" : `Copy the ${n} names`;
  $("share").replaceChildren(
    ...ORDER.filter((k) => sum[k][0]).map((k) => {
      const d = el("div", null, k),
        p = (sum[k][1] / all) * 100;
      d.style.flex = `${p} 1 0`;
      d.append(
        el("b", NAME[k]),
        " ",
        el("span", `${p < 1 ? "under 1" : Math.round(p)}% of spend`),
        " ",
        el("span", count(sum[k][0], "ad")),
      );
      d.onmouseenter = () => ($("svg").dataset.only = k);
      d.onmouseleave = () => delete $("svg").dataset.only;
      return d;
    }),
  );
  paint(l, fresh);
}

const ticks = (a, b, marks) => {
  const out = [];
  for (let e = Math.floor(Math.log10(a)); e <= Math.log10(b); e++)
    for (const k of marks) if (k * 10 ** e >= a && k * 10 ** e <= b) out.push(k * 10 ** e);
  return out;
};
// Numbers of sales at which the lines are drawn: tenths at first (whole numbers are exact, the rest joins them), then further apart.
const STEPS = [];
for (let n = 0.1; n < 60000; n = n < 5 ? Math.round(n * 10 + 1) / 10 : Math.round(n * 1.1 + 0.5))
  STEPS.push(n);
const between = (f, n) => {
  const a = Math.floor(n);
  return f(a) + (n - a) * (f(a + 1) - f(a));
};

function paint(l, fresh) {
  late = !$("plot").clientWidth && fresh; // no size yet: drawn as soon as there is one
  if (!$("plot").clientWidth) return;
  const w = $("plot").clientWidth,
    h = $("plot").clientHeight,
    small = w < 600,
    L = 52,
    R = 106,
    T = 26,
    B = 38,
    NO = 30, // strip at the bottom for ads with no sale
    end = h - B - NO,
    x0 = average * 0.4,
    x1 = Math.max(ads[ads.length - 1].spend * 1.25, average * 40),
    y0 = average / 5, // cheap sales at the top
    y1 = average * 5,
    X = (s) => L + (Math.log(clamp(s, x0, x1) / x0) / Math.log(x1 / x0)) * (w - L - R),
    Y = (c) => T + (Math.log(clamp(c, y0, y1) / y0) / Math.log(y1 / y0)) * (end - T),
    zero = h - B - NO / 2 + 2,
    out = [];
  geo = { w, h, T, end, y0, y1, X, Y, l, x1, zero };

  const px = (s) => L + (Math.log(s / x0) / Math.log(x1 / x0)) * (w - L - R),
    py = (c) => T + (Math.log(c / y0) / Math.log(y1 / y0)) * (end - T),
    right = X(x1),
    curve = (f, unit, from) => {
      const d = [];
      for (const n of STEPS) {
        if (n < from) continue;
        const e = between(f, n) * unit;
        d.push(`${px(e).toFixed(1)} ${py(e / n).toFixed(1)}`);
        if (e > x1) break;
      }
      return d.join("L");
    },
    first = X(killFrom(0) * l.cut).toFixed(1),
    killPath = curve(killFrom, l.cut, 0),
    scalePath = curve(scaleTo, l.target, MIN_SALES),
    inside = svg("clipPath", { id: "inside" }),
    clip = { "clip-path": "url(#inside)" };
  inside.append(svg("rect", { x: L, y: T, width: right - L, height: end - T }));
  out.push(inside);
  for (const c of ticks(y0, y1, small ? [1, 3] : [1, 2, 5]))
    out.push(
      svg("path", { d: `M${L} ${Y(c)}H${right}`, stroke: "#ffffff0d" }),
      svg("text", { x: L - 8, y: Y(c) + 4, "text-anchor": "end" }, money(c)),
    );
  const marks = ticks(x0, x1, small ? [1] : [1, 3]);
  for (const s of marks) out.push(svg("text", { x: X(s), y: h - 16, "text-anchor": "middle" }, money(s)));
  const warm = { fill: "#fb923c", "fill-opacity": 0.12 },
    cool = { fill: "#34d399", "fill-opacity": 0.11 },
    stroke = { "stroke-width": 2, fill: "none" };
  out.push(
    svg("path", { d: `M${killPath}V${end + 999}H0Z`, ...warm, ...clip }),
    svg("path", { d: `M${first} ${end}H${right}V${h - B}H${first}Z`, ...warm }),
    svg("path", { d: `M${killPath}`, stroke: "#fb923c", ...stroke, ...clip }),
    svg("path", { d: `M${first} ${h - B}V${end}`, stroke: "#fb923c", ...stroke }),
    svg("path", { d: `M${px(scaleTo(MIN_SALES) * l.target)} 0L${scalePath}V0Z`, ...cool, ...clip }),
    svg("path", { d: `M${scalePath}`, stroke: "#34d399", ...stroke, ...clip }),
    svg("path", { d: `M${L} ${h - B}H${right}`, stroke: "#ffffff24" }),
    svg("path", { d: `M${L} ${Y(l.target)}H${right}`, stroke: "#ffffff8c", "stroke-dasharray": "2 5" }),
    svg("text", { x: 0, y: 12 }, "Cost per sale"),
    svg("text", { x: L - 8, y: zero + 4, "text-anchor": "end" }, "No sale"),
    svg("text", { x: right, y: h - 1, "text-anchor": "end" }, "Spent on the ad"),
  );
  if (l.cut > l.target * 1.06)
    out.push(
      svg("path", { d: `M${L} ${Y(l.cut)}H${right}`, stroke: "#fb923c80", "stroke-dasharray": "2 5" }),
      svg("text", { x: right + 8, y: Math.max(Y(l.cut) + 4, Y(l.target) + 34) }, `Average ${money(l.cut)}`),
    );
  const guide = svg("path", { id: "guide", stroke: "#f5f5f7", "stroke-dasharray": "3 4", fill: "none" });
  out.push(guide);
  const r = ads.length > 400 ? 3.5 : small ? 4 : 5;
  ads.forEach((a, i) => {
    a.x = X(a.spend);
    a.y = a.sales ? Y(a.spend / a.sales) : zero + ((i * 7) % 15) - 7;
    a.dot = svg("circle", { class: "ad " + a.j.verdict, cx: a.x.toFixed(1), cy: a.y.toFixed(1), r });
    if (fresh) a.dot.style.setProperty("--from", (L - a.x).toFixed(0) + "px");
    out.push(a.dot);
  });
  const word = (x, y, k, color, side) =>
    out.push(svg("text", { x, y, class: "zone", "text-anchor": side, style: "fill:" + color }, NAME[k]));
  word(right - 14, T + 26, "scale", "#34d399", "end");
  word(right - 14, end - 8, "kill", "#fb923c", "end");
  word(L + 8, Y(l.target) - 10, "test", "#a3a3ae", "start");
  const box = $("svg");
  box.setAttribute("viewBox", `0 0 ${w} ${h}`);
  box.setAttribute(
    "aria-label",
    `Map of ${ads.length} ads. ${$("big").textContent} ${$("share").textContent}`,
  );
  box.replaceChildren(...out);
  if (fresh) {
    box.classList.remove("run");
    box.getBoundingClientRect();
    if (ads.length <= 800) box.classList.add("run");
  } else box.classList.remove("run");
  $("target").style.top = Y(target) + "px";
  $("target").style.left = right - 8 + "px";
  $("unit").textContent = cur ? money(0).replace(/[\d.\s]/g, "") : "";
  if (document.activeElement !== $("t") || dragging) $("t").value = target;
  $("t").style.width = Math.max(2, $("t").value.length) + 0.3 + "ch";
  hover(null);
}

// ---- One ad under the pointer ----
function hover(a) {
  hovered?.dot.classList.remove("on");
  hovered = a;
  const tip = $("tip"),
    guide = $("guide");
  tip.hidden = !a;
  guide?.removeAttribute("d");
  if (!a) return;
  a.dot.classList.add("on");
  let line = "";
  if (a.j.verdict === "kill") line = `Kill. ${money(Math.round(a.j.past))} past the line.`;
  else if (a.j.verdict === "scale") line = "Scale. Luck rarely does this well.";
  else {
    const to = settles(geo.l, a.spend, a.sales);
    line = !to
      ? "Test. Too close to the line to call."
      : !a.sales
        ? `Test. Kill at ${money(Math.ceil(to.at))} if still no sale.`
        : `Test. At this pace, ${to.verdict} at ${money(Math.ceil(to.at))}.`;
    if (to) guide.setAttribute("d", `M${a.x} ${a.y}H${geo.X(to.at)}`);
  }
  tip.replaceChildren(
    el("b", a.name),
    `${money(a.spend)} spent, ${a.sales ? `${count(a.sales, "sale")} at ${money(a.spend / a.sales)}` : "no sale"}`,
    el("div", line, a.j.verdict),
  );
  const tw = tip.offsetWidth,
    th = tip.offsetHeight;
  tip.style.left = clamp(a.x - tw / 2, 0, geo.w - tw) + "px";
  tip.style.top = (a.y > th + 14 ? a.y - th - 14 : a.y + 14) + "px";
}
const point = (e) => {
  if (dragging) return;
  const b = $("plot").getBoundingClientRect(),
    x = e.clientX - b.left,
    y = e.clientY - b.top;
  let best = null,
    d = 26 ** 2;
  if (!e.target.closest?.("#target"))
    for (const a of ads) {
      const q = (a.x - x) ** 2 + (a.y - y) ** 2;
      if (q < d) [best, d] = [a, q];
    }
  if (best !== hovered) hover(best);
};
$("plot").addEventListener("pointermove", point);
$("plot").addEventListener("pointerdown", point);
$("plot").addEventListener("pointerleave", (e) => e.pointerType === "mouse" && hover(null));

// ---- The target: drag the line, or type ----
let dragging = false;
const aim = (x) => {
  target = Math.round(clamp(x, tidy(average / 4.5), tidy(average * 4.5)) * 100) / 100;
  draw();
};
$("target").onpointerdown = (e) => {
  const from = e.clientY,
    start = $("target").offsetTop + 16;
  const move = (m) => {
      if (!dragging && Math.abs(m.clientY - from) < 4) return;
      dragging = true;
      $("t").blur();
      const { T, end, y0, y1 } = geo,
        p = clamp((start + m.clientY - from - T) / (end - T), 0, 1);
      aim(tidy(y0 * (y1 / y0) ** p));
    },
    up = () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      setTimeout(() => (dragging = false));
    };
  addEventListener("pointermove", move);
  addEventListener("pointerup", up);
  addEventListener("pointercancel", up);
};
$("target").onclick = (e) => dragging && e.preventDefault();
$("t").oninput = () => +$("t").value > 0 && aim(+$("t").value);
$("t").onblur = () => {
  $("t").value = target;
  draw();
};

// ---- Files ----
const open = async (f) => {
  if (!f) return;
  try {
    load(await f.text());
  } catch (e) {
    say(e.message, true);
  }
};
$("mine").onclick = () => $("file").click();
$("file").onchange = () => {
  open($("file").files[0]);
  $("file").value = "";
};
addEventListener("dragover", (e) => {
  e.preventDefault();
  document.body.classList.add("drop");
});
addEventListener("dragleave", (e) => e.relatedTarget || document.body.classList.remove("drop"));
addEventListener("drop", (e) => {
  e.preventDefault();
  document.body.classList.remove("drop");
  open(e.dataTransfer.files[0]);
});
$("copy").onclick = async () => {
  const names = ads
    .filter((a) => a.j.verdict === "kill")
    .sort((a, b) => b.j.past - a.j.past)
    .map((a) => a.name)
    .join("\n");
  try {
    await navigator.clipboard.writeText(names);
  } catch {
    const t = el("textarea", names);
    document.body.append(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  $("copy").textContent = "Copied";
};
let size = "";
new ResizeObserver(() => {
  const now = $("plot").clientWidth + "x" + $("plot").clientHeight;
  if (now !== size && ads.length) draw(late);
  size = now;
}).observe($("plot"));
load(inventedReport(), true);
