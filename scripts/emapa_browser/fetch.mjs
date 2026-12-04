// One-shot fetch of eMapa vector layers via a real Chromium, driven by
// Playwright. Runs on the user's machine, with their own Chrome session
// semantics — Cloudflare's __cf_bm (HttpOnly) is handled by the browser.
//
// Uses only the endpoints and methods eMapa's own map uses. Owner of
// the site (TELETEH DOO) authorized this in writing; see
// docs/permissions/emapa-2026-12-04.md.
//
// Guarantees:
//   * ≤ 1 request per second (promised to the owner);
//   * resumes from disk — a cell whose file already exists is skipped;
//   * no writes to the DB — downstream code imports from the files;
//   * stops on 401/403 and tells you to reopen eMapa in the browser.
//
// Usage:
//   cd scripts/emapa_browser
//   npm install
//   npx playwright install chromium --with-deps
//   node fetch.mjs                      # full plan from PLAN below
//   node fetch.mjs --area podgorica     # just one area
//   node fetch.mjs --list               # show planned areas and cell counts

import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(new URL('.', import.meta.url).pathname, '../..');
const OUT = path.join(ROOT, 'storage/app/emapa');
const BASE = 'https://emapa.me';

// A small, phased plan: urban centres first; add rural coverage later.
// stepDeg is in WGS-84 degrees; 0.02 ≈ 2 km inside Montenegro.
const PLAN = [
  { name: 'podgorica', lonMin: 19.18, latMin: 42.38, lonMax: 19.32, latMax: 42.52, stepDeg: 0.02 },
  { name: 'niksic',    lonMin: 18.90, latMin: 42.72, lonMax: 19.00, latMax: 42.84, stepDeg: 0.02 },
  { name: 'bar',       lonMin: 19.05, latMin: 42.07, lonMax: 19.15, latMax: 42.15, stepDeg: 0.02 },
  { name: 'hnovi',     lonMin: 18.52, latMin: 42.42, lonMax: 18.62, latMax: 42.48, stepDeg: 0.02 },
  { name: 'budva',     lonMin: 18.82, latMin: 42.26, lonMax: 18.90, latMax: 42.32, stepDeg: 0.02 },
  { name: 'berane',    lonMin: 19.85, latMin: 42.82, lonMax: 19.92, latMax: 42.90, stepDeg: 0.02 },
  { name: 'kolasin',   lonMin: 19.50, latMin: 42.80, lonMax: 19.55, latMax: 42.85, stepDeg: 0.02 },
  { name: 'zabljak',   lonMin: 19.10, latMin: 43.14, lonMax: 19.18, latMax: 43.18, stepDeg: 0.02 },
];

const LAYERS = ['addresses', 'streets'];  // parcele/objekti come from PMTiles — not here
const GAP_MS = 1000;                       // 1 req/s hard cap
const R = 6_378_137;

function toMetres(lon, lat) {
  const x = R * (lon * Math.PI) / 180;
  const y = R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return [x, y];
}

function tileArea(area) {
  const cells = [];
  for (let lat = area.latMin; lat < area.latMax; lat = Math.min(lat + area.stepDeg, area.latMax)) {
    const lat2 = Math.min(lat + area.stepDeg, area.latMax);
    for (let lon = area.lonMin; lon < area.lonMax; lon = Math.min(lon + area.stepDeg, area.lonMax)) {
      const lon2 = Math.min(lon + area.stepDeg, area.lonMax);
      const [x0, y0] = toMetres(lon, lat);
      const [x1, y1] = toMetres(lon2, lat2);
      cells.push({ x0, y0, x1, y1 });
      if (lon2 >= area.lonMax) break;
    }
    if (lat2 >= area.latMax) break;
  }
  return cells;
}

const cellKey = (c) =>
  `${Math.round(c.x0)}_${Math.round(c.y0)}_${Math.round(c.x1)}_${Math.round(c.y1)}`;

async function ensureDir(p) { await fs.mkdir(p, { recursive: true }); }

async function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

function parseArgs(argv) {
  const out = { listOnly: false, area: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--list') out.listOnly = true;
    else if (a === '--area') out.area = argv[++i];
    else if (a === '--help' || a === '-h') {
      console.log(
        'Usage: node fetch.mjs [--list] [--area <name>]\n' +
        'Areas: ' + PLAN.map((p) => p.name).join(', '),
      );
      process.exit(0);
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv);
  const plan = args.area ? PLAN.filter((p) => p.name === args.area) : PLAN;
  if (plan.length === 0) {
    console.error(`No area matches ${JSON.stringify(args.area)}. Known: ${PLAN.map((p) => p.name).join(', ')}`);
    process.exit(2);
  }

  if (args.listOnly) {
    for (const area of plan) {
      const cells = tileArea(area);
      console.log(`${area.name}: ${cells.length} cells × ${LAYERS.length} layers`);
    }
    return;
  }

  await ensureDir(OUT);
  for (const layer of LAYERS) await ensureDir(path.join(OUT, layer));
  const logDir = path.join(OUT, '_log');
  await ensureDir(logDir);
  const runLog = path.join(logDir, `run-${Date.now()}.ndjson`);
  const logFd = await fs.open(runLog, 'a');

  // Headful real Chrome. A visible window is important: if Cloudflare
  // decides to show its Turnstile challenge, you solve it once in the
  // window and every subsequent fetch in this run goes through with the
  // __cf_bm cookie the browser just received. We do not touch the
  // browser's own bot-detection flags.
  const browser = await chromium.launch({
    headless: false,
    channel: 'chrome',
  });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    locale: 'en-US',
  });
  const page = await context.newPage();

  console.log(`[emapa] opening ${BASE}/ — solve a Cloudflare prompt here if one appears.`);
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60_000 });

  // Keep probing until a /api/vector request returns 200; up to 60 s
  // so a human has time to solve Turnstile.
  const deadline = Date.now() + 60_000;
  let warmed = false;
  while (Date.now() < deadline) {
    const warm = await page.evaluate(async () => {
      const r = await fetch('/api/vector/addresses?bbox=2201000,5311000,2202000,5312000', { credentials: 'include' });
      return r.status;
    });
    if (warm === 200) { warmed = true; break; }
    await page.waitForTimeout(3000);
  }
  if (!warmed) {
    console.error('[emapa] warm-up did not succeed in 60 s. Close the browser and retry.');
    await browser.close();
    process.exit(3);
  }
  console.log('[emapa] warm-up OK, starting.');

  let total = 0, kept = 0, skipped = 0, failed = 0, hard = 0;
  for (const area of plan) {
    const cells = tileArea(area);
    console.log(`[emapa] ${area.name}: ${cells.length} cells`);
    for (const cell of cells) {
      for (const layer of LAYERS) {
        total++;
        const key = cellKey(cell);
        const target = path.join(OUT, layer, `${area.name}_${key}.geojson`);
        try {
          const stat = await fs.stat(target);
          if (stat.size > 2) { skipped++; continue; }
        } catch {}
        const started = Date.now();
        const url = `${BASE}/api/vector/${layer}?bbox=${cell.x0},${cell.y0},${cell.x1},${cell.y1}`;
        let status = 0, bytes = 0;
        try {
          const response = await page.evaluate(async (u) => {
            const r = await fetch(u, { credentials: 'include' });
            const text = await r.text();
            return { status: r.status, text };
          }, url);
          status = response.status;
          bytes = response.text.length;
          if (status === 200) {
            await fs.writeFile(target, response.text);
            kept++;
          } else if (status === 401 || status === 403) {
            hard++;
            console.error(`[emapa] hard refusal ${status} for ${layer}/${key}; stopping.`);
            await logFd.write(JSON.stringify({ ts: Date.now(), area: area.name, layer, key, status, bytes, ms: Date.now() - started }) + '\n');
            await logFd.close();
            await browser.close();
            process.exit(3);
          } else {
            failed++;
            console.warn(`[emapa] ${status} for ${layer}/${key}`);
          }
        } catch (err) {
          failed++;
          console.warn(`[emapa] error for ${layer}/${key}: ${err.message}`);
        }
        await logFd.write(JSON.stringify({ ts: Date.now(), area: area.name, layer, key, status, bytes, ms: Date.now() - started }) + '\n');
        await sleep(GAP_MS);
      }
    }
    console.log(`[emapa] ${area.name} done.`);
  }

  await logFd.close();
  await browser.close();
  console.log(`[emapa] total=${total} kept=${kept} skipped=${skipped} failed=${failed} hard=${hard}`);
  console.log(`[emapa] log: ${runLog}`);
}

main().catch((err) => {
  console.error('[emapa] fatal:', err);
  process.exit(1);
});
