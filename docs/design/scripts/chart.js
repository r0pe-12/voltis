/**
 * @schema 2.11
 * @input kind: enum("monthly", "daily", "hourly") = "monthly"
 * @input dark: boolean = false
 * @input progress: number = 1
 * @input axis: boolean = true
 * @input now: number = -1
 * @input monthly: string = "246,273,409,468,533,569,620,578,460,374,244,219"
 * @input days: string = "22.11.,23.11.,24.11.,25.11.,26.11.,27.11.,28.11.,29.11.,30.11.,1.12.,2.12.,3.12.,4.12.,5.12."
 * @input expected: string = "2.56,3.62,12.38,2.71,0.54,1.37,2.95,10.16,10.86,11.58,11.39,10.84,9.95,10.72"
 * @input measured: string = "3.94,3.23,11.86,2.88,1.55,3.66,1.83,6.66,11.72,12.06,12.01,11.8,1.69,"
 * @input actual: string = ""
 * @input partialLast: boolean = true
 * @input hours: string = "8,9,10,11,12,13,14,15,16"
 * @input hourly: string = "0.1,0.439,0.973,1.432,1.75,1.869,1.702,1.216,0.466"
 */
// Voltis – grafikoni za dizajn. Podaci dolaze kroz ulaze (CSV u stringu; prazno polje = nema podatka).
// Podrazumijevane vrijednosti su STVARNI podaci iz docs/design/data/real-data.json (krov na parceli 2090/144, 3,9 kWp):
// monthly = PVGIS kwh_month; days/expected/measured = monitoring.daily (posljednjih 14 dana, zadnji izmjereni dan je u toku);
// hours/hourly = monitoring.hourly_today_tomorrow za 4.12.; actual je prazno jer korisnik još nije unio proizvodnju.
// monthly: 12 mjesečnih kWh (zbir 14.200 kWh, primjer iz ugovora /api/assess)
// daily:   očekivano / izmjereno / stvarno po danima (kWh)
// hourly:  satna prognoza (kWh), najbolji sati istaknuti akcentom
const W = pencil.width;
const H = pencil.height;
const { kind, dark, progress, axis, now } = pencil.input;

const mu = dark ? "#B5BDCB" : "#5A6781";
const grid = dark ? "#FFFFFF24" : "#D8DEE7";
const bar = dark ? "#FFFFFF" : "#1B2740";
const C = { expected: dark ? "#B5BDCB" : "#5A6781", measured: dark ? "#6FA0FF" : "#2B66D9", actual: "#F5A300" };

const pad = { l: axis ? 44 : 0, r: 8, t: 10, b: 26 };
const pw = W - pad.l - pad.r;
const ph = H - pad.t - pad.b;
const out = [];
const r1 = (n) => Math.round(n * 10) / 10;
const fmt = (n) => (Number.isInteger(n) ? String(n).replace(/\B(?=(\d{3})+$)/g, ".") : String(Math.round(n * 10) / 10).replace(".", ","));
const nums = (str) => String(str).split(",").map((x) => (x.trim() === "" ? null : Number(x)));
const niceMax = (arr, ticks) => {
  const m = Math.max(1e-9, ...arr.filter((x) => x != null));
  const raw = m / ticks;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((k) => k >= raw - 1e-9);
  return step * ticks;
};
const txt = (c, x, y, o) => ({ type: "text", name: c, content: c, x, y, fontFamily: "IBM Plex Mono", fontSize: 11, fill: mu, ...o });
const full = (name, d, o) => ({ type: "path", name, x: 0, y: 0, width: W, height: H, viewBox: [0, 0, W, H], geometry: d, ...o });

const yAxis = (max, ticks) => {
  for (let i = 0; i <= ticks; i++) {
    const y = pad.t + ph - (ph * i) / ticks;
    out.push({ type: "rectangle", name: "mreža " + i, x: pad.l, y, width: pw, height: 1, fill: grid });
    if (axis) out.push(txt(fmt((max * i) / ticks), 0, y - 7, { textGrowth: "fixed-width", width: pad.l - 8, textAlign: "right" }));
  }
};

if (kind === "monthly") {
  const v = nums(pencil.input.monthly).map((x) => x || 0);
  const lab = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "avg", "sep", "okt", "nov", "dec"];
  const max = niceMax(v, 4);
  yAxis(max, 4);
  const slot = pw / 12;
  const bw = Math.min(slot * 0.62, 44);
  v.forEach((x, i) => {
    const h = (ph * x) / max * Math.min(1, Math.max(0, progress));
    out.push({ type: "rectangle", name: "stubić " + lab[i], x: pad.l + slot * i + (slot - bw) / 2, y: pad.t + ph - h, width: bw, height: h, fill: bar, cornerRadius: [3, 3, 0, 0] });
    out.push(txt(slot < 30 ? lab[i][0] : lab[i], pad.l + slot * i, pad.t + ph + 8, { textGrowth: "fixed-width", width: slot, textAlign: "center" }));
  });
}

if (kind === "daily") {
  const days = String(pencil.input.days).split(",").map((x) => x.trim());
  const E = nums(pencil.input.expected);
  const S = nums(pencil.input.measured);
  const A = nums(pencil.input.actual);
  const max = niceMax([...E, ...S, ...A], 3);
  yAxis(max, 3);
  const n = days.length;
  const step = pw / (n - 1);
  const X = (i) => pad.l + step * i;
  const Y = (v) => pad.t + ph - (ph * v) / max;
  const upto = Math.max(1, Math.ceil(n * Math.min(1, Math.max(0, progress))));
  const line = (arr) => {
    let d = "";
    let pen = false;
    arr.slice(0, upto).forEach((v, i) => {
      if (v == null) { pen = false; return; }
      d += (pen ? "L" : "M") + r1(X(i)) + " " + r1(Y(v));
      pen = true;
    });
    return d;
  };
  if (line(E)) out.push(full("očekivano", line(E), { stroke: C.expected, strokeWidth: 2, strokeDash: [5, 4], strokeLinecap: "round", strokeLinejoin: "round" }));
  let lastS = -1;
  S.forEach((v, i) => { if (v != null) lastS = i; });
  const part = pencil.input.partialLast && lastS > 0 && lastS < upto;
  const Sline = part ? S.map((v, i) => (i >= lastS ? null : v)) : S;
  if (line(Sline)) out.push(full("izmjereno", line(Sline), { stroke: C.measured, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }));
  if (part) {
    out.push(full("izmjereno – dan u toku", "M" + r1(X(lastS - 1)) + " " + r1(Y(S[lastS - 1])) + "L" + r1(X(lastS)) + " " + r1(Y(S[lastS])), { stroke: C.measured, strokeWidth: 1.5, strokeDash: [2, 4], strokeLinecap: "round", opacity: 0.7 }));
    out.push({ type: "ellipse", name: "izmjereno – zbir do sada", x: X(lastS) - 5, y: Y(S[lastS]) - 5, width: 10, height: 10, fill: dark ? "#111B2E" : "#FFFFFF", stroke: C.measured, strokeWidth: 2 });
  }
  if (line(A)) out.push(full("stvarno", line(A), { stroke: C.actual, strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" }));
  A.slice(0, upto).forEach((v, i) => {
    if (v == null) return;
    out.push({ type: "ellipse", name: "tačka " + days[i], x: X(i) - 4, y: Y(v) - 4, width: 8, height: 8, fill: C.actual, stroke: dark ? "#0A1220" : "#FFFFFF", strokeWidth: 2 });
  });
  const every = step < 44 ? 3 : step < 70 ? 2 : 1;
  days.forEach((d, i) => {
    if (i % every !== 0 && i !== n - 1) return;
    if (i === n - 1 && (n - 1) % every !== 0 && every > 1 && (n - 1) % every < 2) return;
    out.push(txt(d, X(i) - 30, pad.t + ph + 8, { textGrowth: "fixed-width", width: 60, textAlign: i === 0 ? "center" : "center" }));
  });
}

if (kind === "hourly") {
  const hrs = nums(pencil.input.hours);
  const v = nums(pencil.input.hourly).map((x) => x || 0);
  const max = niceMax(v, 3);
  yAxis(max, 3);
  let best = 0;
  let bestSum = -1;
  for (let i = 0; i + 3 <= v.length; i++) {
    const s = v[i] + v[i + 1] + v[i + 2];
    if (s > bestSum) { bestSum = s; best = i; }
  }
  const slot = pw / hrs.length;
  const bw = Math.min(slot * 0.68, 48);
  out.push({ type: "rectangle", name: "najbolji sati", x: pad.l + slot * best, y: pad.t, width: slot * 3, height: ph, fill: dark ? "#F5A30026" : "#FFF3D6", cornerRadius: 6 });
  v.forEach((x, i) => {
    const h = Math.max(2, (ph * x) / max);
    const isBest = i >= best && i < best + 3;
    const past = now >= 0 && hrs[i] < now;
    out.push({ type: "rectangle", name: "sat " + hrs[i], x: pad.l + slot * i + (slot - bw) / 2, y: pad.t + ph - h, width: bw, height: h, fill: isBest ? "#F5A300" : dark ? "#FFFFFF73" : "#B5BDCB", opacity: past ? 0.45 : 1, cornerRadius: [3, 3, 0, 0] });
    out.push(txt(String(hrs[i]), pad.l + slot * i, pad.t + ph + 8, { textGrowth: "fixed-width", width: slot, textAlign: "center", fill: isBest ? (dark ? "#FFBE3D" : "#8F5200") : mu, fontWeight: isBest ? "600" : "400" }));
  });
  if (now >= 0) {
    const x = pad.l + slot * (now - hrs[0]) + slot / 2;
    out.push({ type: "rectangle", name: "sada", x, y: pad.t, width: 1.5, height: ph, fill: dark ? "#FFFFFF" : "#0A1220" });
  }
}

return out;
