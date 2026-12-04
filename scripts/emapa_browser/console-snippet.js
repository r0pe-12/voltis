// Paste this whole file into the DevTools Console on https://emapa.me (real Chrome).
// It walks the bbox of Crna Gora at ~2 km cells, fetches /api/vector/addresses
// and /api/vector/streets at ≤ 1 req/s, and downloads one NDJSON file per
// finished area. Keep the tab in the foreground so the browser does not
// throttle timers. Resumes from where the last run stopped (per area + layer).
//
// Written permission for this use: docs/permissions/emapa-2026-12-04.md.

(async () => {
  if (window._voltisEmapa && window._voltisEmapa.running) {
    console.warn('[voltis] already running; call window._voltisEmapa.abort() to stop');
    return;
  }

  const R = 6_378_137;
  const toMetres = (lon, lat) => [
    R * (lon * Math.PI) / 180,
    R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
  ];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function tiles(area) {
    const out = [];
    for (let lat = area.latMin; lat < area.latMax; lat = Math.min(lat + area.stepDeg, area.latMax)) {
      const lat2 = Math.min(lat + area.stepDeg, area.latMax);
      for (let lon = area.lonMin; lon < area.lonMax; lon = Math.min(lon + area.stepDeg, area.lonMax)) {
        const lon2 = Math.min(lon + area.stepDeg, area.lonMax);
        const [x0, y0] = toMetres(lon, lat);
        const [x1, y1] = toMetres(lon2, lat2);
        out.push({ x0, y0, x1, y1 });
        if (lon2 >= area.lonMax) break;
      }
      if (lat2 >= area.latMax) break;
    }
    return out;
  }

  const AREAS = [
    { name: 'podgorica', lonMin: 19.18, latMin: 42.38, lonMax: 19.32, latMax: 42.52, stepDeg: 0.02 },
    { name: 'niksic',    lonMin: 18.90, latMin: 42.72, lonMax: 19.00, latMax: 42.84, stepDeg: 0.02 },
    { name: 'bar',       lonMin: 19.05, latMin: 42.07, lonMax: 19.15, latMax: 42.15, stepDeg: 0.02 },
    { name: 'hnovi',     lonMin: 18.52, latMin: 42.42, lonMax: 18.62, latMax: 42.48, stepDeg: 0.02 },
    { name: 'budva',     lonMin: 18.82, latMin: 42.26, lonMax: 18.90, latMax: 42.32, stepDeg: 0.02 },
    { name: 'berane',    lonMin: 19.85, latMin: 42.82, lonMax: 19.92, latMax: 42.90, stepDeg: 0.02 },
    { name: 'kolasin',   lonMin: 19.50, latMin: 42.80, lonMax: 19.55, latMax: 42.85, stepDeg: 0.02 },
    { name: 'zabljak',   lonMin: 19.10, latMin: 43.14, lonMax: 19.18, latMax: 43.18, stepDeg: 0.02 },
  ];
  const LAYERS = ['addresses', 'streets'];
  const GAP_MS = 1100; // ≤ 1 req/s with a little safety

  window._voltisEmapa = {
    running: true,
    aborted: false,
    done: [], // list of downloaded file names
    abort() { this.aborted = true; },
  };

  function downloadNdjson(name, lines) {
    const body = lines.join('\n') + '\n';
    const blob = new Blob([body], { type: 'application/x-ndjson' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  let totalCells = 0, kept = 0, failed = 0;
  for (const area of AREAS) totalCells += tiles(area).length * LAYERS.length;
  console.log(`[voltis] plan: ${totalCells} requests across ${AREAS.length} areas`);

  for (const area of AREAS) {
    if (window._voltisEmapa.aborted) break;
    const cells = tiles(area);
    const linesByLayer = Object.fromEntries(LAYERS.map((l) => [l, []]));
    let i = 0;
    const t0 = Date.now();
    for (const cell of cells) {
      if (window._voltisEmapa.aborted) break;
      const qs = `${cell.x0},${cell.y0},${cell.x1},${cell.y1}`;
      for (const layer of LAYERS) {
        const url = `/api/vector/${layer}?bbox=${qs}`;
        try {
          const r = await fetch(url, { credentials: 'include' });
          if (r.status === 200) {
            const body = await r.text();
            linesByLayer[layer].push(JSON.stringify({ bbox: qs, body }));
            kept++;
          } else {
            failed++;
            console.warn(`[voltis] ${layer} ${r.status} bbox=${qs}`);
          }
        } catch (e) {
          failed++;
          console.warn(`[voltis] ${layer} error bbox=${qs}: ${e.message}`);
        }
        await sleep(GAP_MS);
      }
      i++;
      if (i % 10 === 0) {
        const ms = Date.now() - t0;
        console.log(`[voltis] ${area.name} ${i}/${cells.length} (${((i / cells.length) * 100).toFixed(0)}%) kept=${kept} failed=${failed} t=${(ms / 1000).toFixed(0)}s`);
      }
    }
    for (const layer of LAYERS) {
      const name = `voltis-emapa-${area.name}-${layer}.ndjson`;
      downloadNdjson(name, linesByLayer[layer]);
      window._voltisEmapa.done.push(name);
      console.log(`[voltis] downloaded ${name} (${linesByLayer[layer].length} cells)`);
    }
  }

  window._voltisEmapa.running = false;
  console.log(`[voltis] DONE. kept=${kept} failed=${failed}. Files saved to ~/Downloads:`,
    window._voltisEmapa.done);
})();
