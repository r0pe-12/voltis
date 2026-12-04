/**
 * @schema 2.11
 * @input mode: enum("browse", "selected", "draw", "missing") = "browse"
 * @input cx: number = 0.5
 * @input cy: number = 0.55
 * @input scale: number = 4
 * @input labels: boolean = true
 * @input fog: boolean = true
 * @input streets: string = "Aerodromska|Dositeja Obradovića|Kraljevačka|Hajduk Veljkova"
 * @input river: string = ""
 */
// Voltis – stilizovana 3D maketa grada (koncept za /mapa, MapLibre fill-extrusion).
// Svijetla podloga, ekstrudirane zgrade obojene po indikativnom potencijalu, bljeđe kad visina nije poznata.
// Izabrana zgrada ima STVARAN obris, visinu i azimut (eMapa). Okolina je proceduralna (nije stvarna Podgorica);
// nazivi ulica su stvarne ulice u blizini (eMapa), ali im položaj na maketi nije stvaran.
const W = pencil.width;
const Hh = pencil.height;
const { mode, cx, cy, scale: S, labels, fog } = pencil.input;

const B = (24 * Math.PI) / 180;
const K = 0.56;
const HK = 0.8;
const cb = Math.cos(B);
const sb = Math.sin(B);
const P = (u, v, h = 0) => [W * cx + (u * cb - v * sb) * S, Hh * cy + (u * sb + v * cb) * S * K - h * S * HK];
const f = (n) => Math.round(n * 10) / 10;
const poly = (pts) => "M" + pts.map((p) => f(p[0]) + " " + f(p[1])).join("L") + "Z";
const path = (name, d, o) => ({ type: "path", name, x: 0, y: 0, width: W, height: Hh, viewBox: [0, 0, W, Hh], geometry: d, ...o });

const INK = "#0A1220";
const LAND = "#EEF1F5";
const POT = ["#C5CFDD", "#E9DDB4", "#F8CD6B", "#F5A300", "#DD7A00"];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => {
  const A = rgb(a);
  const Bc = rgb(b);
  return "#" + A.map((x, i) => Math.round(x + (Bc[i] - x) * t).toString(16).padStart(2, "0")).join("");
};

const BW = 84;
const BH = 58;
const RD = 13;
const N = 8;
const R = Math.random;
const inRiver = (u, v) => Math.abs(u * 0.42 + v - 190) < 30;
const isPark = (i, j) => (i === -2 && j === 0) || (i === 1 && j === -2);

// --- generisanje (uvijek isti redoslijed slučajnih brojeva, bez obzira na veličinu okvira)
const buildings = [];
for (let i = -N; i <= N; i++) {
  for (let j = -N; j <= N; j++) {
    const u0 = i * (BW + RD);
    const v0 = j * (BH + RD);
    const tall = R() < 0.09;
    const lots = [];
    if (tall) {
      const k = 2;
      for (let a = 0; a < k; a++) lots.push({ u: u0 + 6 + R() * 6, v: v0 + 5 + a * (BH / k), w: BW - 20 - R() * 14, d: 13 + R() * 3, h: 14 + Math.floor(R() * 4) * 3, tall: true, r1: R(), r2: R() });
    } else {
      for (let a = 0; a < 4; a++) {
        for (let b = 0; b < 2; b++) {
          const w = 9.5 + R() * 6.5;
          const d = 8.5 + R() * 6;
          const lw = BW / 4;
          const lh = BH / 2;
          lots.push({ u: u0 + a * lw + (lw - w) * (0.25 + R() * 0.5), v: v0 + b * lh + (b === 0 ? 3 + R() * 3 : lh - d - 3 - R() * 3), w, d, h: 3.5 + R() * 4.5, tall: false, r1: R(), r2: R(), skip: R() < 0.13 });
        }
      }
    }
    if (isPark(i, j)) continue;
    for (const l of lots) {
      if (l.skip) continue;
      if (inRiver(l.u + l.w / 2, l.v + l.d / 2) || inRiver(l.u, l.v) || inRiver(l.u + l.w, l.v + l.d)) continue;
      const ridgeAlongU = l.w >= l.d;
      let p = l.r1 < 0.08 ? 0 : l.r1 < 0.22 ? 1 : l.r1 < 0.54 ? 2 : l.r1 < 0.86 ? 3 : 4;
      if (l.tall && p > 3) p = 2;
      if (!ridgeAlongU && p > 2) p -= 1;
      buildings.push({ ...l, p, known: l.tall ? l.r2 > 0.15 : l.r2 > 0.38 });
    }
  }
}

// izabrana kuća: najbliža centru, niska, poznate visine
let sel = null;
let best = 1e9;
for (const b of buildings) {
  if (b.tall) continue;
  const dx = b.u + b.w / 2 - 6;
  const dy = b.v + b.d / 2 - 4;
  const dd = dx * dx + dy * dy;
  if (dd < best) { best = dd; sel = b; }
}
sel.known = true;
sel.p = 3;
sel.h = 12;

const out = [];
const L = (N + 1) * (BH + RD);
const Lu = (N + 1) * (BW + RD);

// --- podloga
out.push({ type: "rectangle", name: "podloga", x: 0, y: 0, width: W, height: Hh, fill: LAND });
let parks = "";
for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) if (isPark(i, j)) {
  const u0 = i * (BW + RD);
  const v0 = j * (BH + RD);
  parks += poly([P(u0, v0), P(u0 + BW, v0), P(u0 + BW, v0 + BH), P(u0, v0 + BH)]);
}
out.push(path("zelenilo", parks, { fill: "#DCE9DD" }));

const roadU = (i) => { const u = i * (BW + RD) - RD; return poly([P(u, -L), P(u + RD, -L), P(u + RD, L), P(u, L)]); };
const roadV = (j) => { const v = j * (BH + RD) - RD; return poly([P(-Lu, v), P(Lu, v), P(Lu, v + RD), P(-Lu, v + RD)]); };
let minor = "";
let major = "";
for (let i = -N; i <= N + 1; i++) (i % 3 === 0 ? (major += roadU(i)) : (minor += roadU(i)));
for (let j = -N; j <= N + 1; j++) (j % 3 === 0 ? (major += roadV(j)) : (minor += roadV(j)));
out.push(path("ulice", minor, { fill: "#FFFFFF" }));

// rijeka: traka |0.42u + v − 190| < 26
const rv = (u, off) => 190 + off - 0.42 * u;
out.push(path("rijeka", poly([P(-Lu, rv(-Lu, -26)), P(Lu, rv(Lu, -26)), P(Lu, rv(Lu, 26)), P(-Lu, rv(-Lu, 26))]), { fill: "#CFE0F2" }));
out.push(path("bulevari", major, { fill: "#FFFFFF" }));

// --- sjenke (jedan path, bez dvostrukog tamnjenja)
const vis = (b) => {
  const c = P(b.u + b.w / 2, b.v + b.d / 2);
  const m = 40 * S;
  return c[0] > -m && c[0] < W + m && c[1] > -m && c[1] < Hh + m + b.h * S;
};
const draw = buildings.filter(vis).filter((b) => !((mode === "draw" || mode === "missing") && b === sel));
draw.sort((a, b) => (a.u + a.w / 2) * sb + (a.v + a.d / 2) * cb - ((b.u + b.w / 2) * sb + (b.v + b.d / 2) * cb));
let sh = "";
for (const b of draw) {
  const a = b.h * 0.55;
  const c = -b.h * 0.42;
  sh += poly([P(b.u, b.v + b.d), P(b.u, b.v), P(b.u + a, b.v + c), P(b.u + b.w + a, b.v + c), P(b.u + b.w + a, b.v + b.d + c), P(b.u + b.w, b.v + b.d)]);
}
out.push(path("sjenke", sh, { fill: "#0A122017" }));

// --- nazivi ulica (ispod zgrada)
if (labels) {
  const angU = (Math.atan2(sb * K, cb) * 180) / Math.PI;
  const angV = (Math.atan2(cb * K, sb) * 180) / Math.PI;
  const lab = (c, u, v, rot) => {
    const p = P(u, v);
    if (!c) return;
    if (p[0] < -200 || p[0] > W || p[1] < 20 || p[1] > Hh) return;
    out.push({ type: "text", name: c, content: c, x: p[0], y: p[1], rotation: rot, fontFamily: "IBM Plex Sans", fontSize: 11, fontWeight: "500", letterSpacing: 0.6, fill: "#8691A6" });
  };
  const SN = String(pencil.input.streets).split("|");
  lab(SN[0] || "", -150, -RD + 1.5, -angU);
  lab(SN[1] || "", 3 * (BW + RD) - RD + 2.5, 60, angV);
  lab(SN[2] || "", -3 * (BW + RD) - RD + 2.5, 150, angV);
  lab(SN[3] || "", 40, 3 * (BH + RD) - RD + 1.5, -angU);
  lab(String(pencil.input.river), 150, 190 - 0.42 * 150 - 6, -(Math.atan2((sb - 0.42 * cb) * K, cb + 0.42 * sb) * 180) / Math.PI);
}

// --- stvarni obris izabrane zgrade: eMapa, parcela 2090/144, K.O. Podgorica III (docs/design/data/real-data.json)
// tačke su u metrima od centroida: [istok, sjever]; visina 12 m; sljeme 144,4°; izabrana voda gleda na jugozapad (kompas 234°, aspect 54°)
const REAL = [[19.2772361, 42.4323531], [19.2773565, 42.4322291], [19.2772613, 42.4321798], [19.2772139, 42.43223], [19.2771435, 42.4323044]].map(([lo, la]) => [(lo - 19.27724) * 111320 * Math.cos((42.43226 * Math.PI) / 180), (la - 42.43226) * 110574]);
const scu = sel.u + sel.w / 2;
const scv = sel.v + sel.d / 2;
const realPts = (h) => REAL.map(([e, n]) => P(scu + e, scv - n, h));
const dirUV = (compassDeg) => { const t = (compassDeg * Math.PI) / 180; return [Math.sin(t), -Math.cos(t)]; };
const drawReal = (isSel) => {
  const base = isSel ? "#FFBE3D" : POT[sel.p];
  const top = realPts(sel.h);
  const bot = realPts(0);
  const walls = REAL.map((_, i) => {
    const j = (i + 1) % REAL.length;
    const de = REAL[j][0] - REAL[i][0];
    const dn = REAL[j][1] - REAL[i][1];
    return { i, j, depth: ((REAL[i][0] + REAL[j][0]) / 2) * sb - ((REAL[i][1] + REAL[j][1]) / 2) * cb, shade: 0.14 + (0.18 * Math.abs(dn)) / Math.hypot(de, dn) };
  }).sort((x, y) => x.depth - y.depth);
  for (const w of walls) out.push(path("izabrana zgrada · zid", poly([top[w.i], top[w.j], bot[w.j], bot[w.i]]), { fill: mix(base, INK, w.shade) }));
  out.push(path("izabrana zgrada · krov (obris iz eMape)", poly(top), isSel ? { fill: base, stroke: INK, strokeWidth: 3, strokeLinejoin: "round" } : { fill: base }));
};

// --- zgrade
const box = (b, i) => {
  if (b === sel) { drawReal(mode === "selected"); return; }
  const { u, v, w, d, h } = b;
  const base = b.known ? POT[b.p] : mix(POT[b.p], LAND, 0.62);
  const A = P(u, v, h);
  const Bc = P(u + w, v, h);
  const C = P(u + w, v + d, h);
  const Dd = P(u, v + d, h);
  const C0 = P(u + w, v + d);
  const B0 = P(u + w, v);
  const D0 = P(u, v + d);
  const sideT = b.known ? 1 : 0.5;
  out.push(path("zgrada " + i + " · istok", poly([Bc, C, C0, B0]), { fill: mix(base, INK, 0.3 * sideT) }));
  out.push(path("zgrada " + i + " · jug", poly([Dd, C, C0, D0]), { fill: mix(base, INK, 0.15 * sideT) }));
  out.push(path("zgrada " + i + " · krov", poly([A, Bc, C, Dd]), { fill: base }));
};
draw.forEach(box);

// --- izabrani krov: sljeme, strelica azimuta, ručka
if (mode === "selected") {
  const h = sel.h;
  const [ru, rv] = dirUV(144.4);
  const r0 = P(scu - ru * 7.5, scv - rv * 7.5, h);
  const r1 = P(scu + ru * 7.5, scv + rv * 7.5, h);
  out.push(path("sljeme (144°)", "M" + f(r0[0]) + " " + f(r0[1]) + "L" + f(r1[0]) + " " + f(r1[1]), { stroke: INK, strokeWidth: 1.5, strokeDash: [4, 4] }));
  const len = 15;
  const c = P(scu, scv, h);
  const [au, av] = dirUV(234);
  const tip = P(scu + au * len, scv + av * len, h);
  let arc = "";
  for (let a = -50; a <= 50; a += 5) {
    const [du, dv] = dirUV(234 + a);
    const p = P(scu + du * len, scv + dv * len, h);
    arc += (a === -50 ? "M" : "L") + f(p[0]) + " " + f(p[1]);
  }
  out.push(path("luk rotacije", arc, { stroke: INK, strokeWidth: 1.5, strokeDash: [2, 5], strokeLinecap: "round", opacity: 0.55 }));
  out.push(path("strelica azimuta (jugozapad, 54°)", "M" + f(c[0]) + " " + f(c[1]) + "L" + f(tip[0]) + " " + f(tip[1]), { stroke: INK, strokeWidth: 3.5, strokeLinecap: "round" }));
  const dx = tip[0] - c[0];
  const dy = tip[1] - c[1];
  const n = Math.hypot(dx, dy);
  const ux = dx / n;
  const uy = dy / n;
  const hx = tip[0] + ux * 6;
  const hy = tip[1] + uy * 6;
  out.push({ type: "ellipse", name: "centar krova", x: c[0] - 4.5, y: c[1] - 4.5, width: 9, height: 9, fill: INK });
  out.push({ type: "ellipse", name: "ručka strelice", x: hx - 15, y: hy - 15, width: 30, height: 30, fill: "#FFFFFF", stroke: INK, strokeWidth: 3, effect: { type: "shadow", offset: { x: 0, y: 4 }, blur: 10, color: "#0A122040" } });
  const ax = hx + ux * 5;
  const ay = hy + uy * 5;
  const bx = hx - ux * 4;
  const by = hy - uy * 4;
  out.push(path("vrh strelice", poly([[ax, ay], [bx - uy * 6, by + ux * 6], [bx + uy * 6, by - ux * 6]]), { fill: INK }));
}

// --- crtanje poligona (zgrada nije ucrtana): korisnik prati stvarni obris
if (mode === "draw") {
  const pts = realPts(0);
  const k = pts.length;
  out.push(path("poligon – ispuna", poly(pts), { fill: "#F5A3003D" }));
  out.push(path("poligon – ivice", "M" + pts.map((p) => f(p[0]) + " " + f(p[1])).join("L"), { stroke: "#D98600", strokeWidth: 2.5, strokeLinejoin: "round" }));
  out.push(path("poligon – sljedeća ivica", "M" + f(pts[k - 1][0]) + " " + f(pts[k - 1][1]) + "L" + f(pts[0][0]) + " " + f(pts[0][1]), { stroke: "#D98600", strokeWidth: 2, strokeDash: [5, 5] }));
  pts.forEach((p, i) => out.push({ type: "ellipse", name: "tjeme " + (i + 1), x: p[0] - 6, y: p[1] - 6, width: 12, height: 12, fill: "#FFFFFF", stroke: i === 0 ? INK : "#D98600", strokeWidth: 2.5 }));
  out.push({ type: "ellipse", name: "prvo tjeme – zatvori", x: pts[0][0] - 12, y: pts[0][1] - 12, width: 24, height: 24, stroke: INK, strokeWidth: 1.5, strokeDash: [3, 3] });
}

// --- klik na mjesto bez ucrtane zgrade
if (mode === "missing") {
  const c = P(scu, scv);
  out.push({ type: "ellipse", name: "klik – talas", x: c[0] - 34, y: c[1] - 19, width: 68, height: 38, stroke: INK, strokeWidth: 1.5, strokeDash: [3, 4], opacity: 0.5 });
  out.push({ type: "ellipse", name: "klik – oreol", x: c[0] - 18, y: c[1] - 10, width: 36, height: 20, fill: "#0A122026" });
  out.push({ type: "ellipse", name: "klik – tačka", x: c[0] - 7, y: c[1] - 7, width: 14, height: 14, fill: "#FFFFFF", stroke: INK, strokeWidth: 3 });
}

// --- magla / nebo pri vrhu
if (fog) {
  out.push({ type: "rectangle", name: "magla", x: 0, y: 0, width: W, height: Hh * 0.26, fill: { type: "gradient", gradientType: "linear", rotation: 180, colors: [{ color: "#F5F7FAFF", position: 0 }, { color: "#F5F7FA00", position: 1 }] } });
}

return out;
