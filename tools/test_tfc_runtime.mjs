#!/usr/bin/env node
import fs from 'fs';
import zlib from 'zlib';

const jsPath  = process.argv[2];
const inpPath = process.argv[3];
const dataDir = process.argv[4];

const jsSrc  = fs.readFileSync(jsPath, 'utf8');
const inputs = JSON.parse(fs.readFileSync(inpPath, 'utf8'));
const defInp = {};
for (const it of inputs) {
  if (!('defval' in it)) throw new Error('Missing defval on ' + it.id);
  defInp[it.id] = it.defval;
}

function loadBars(gzPath, maxBars) {
  const txt = zlib.gunzipSync(fs.readFileSync(gzPath)).toString('utf8').trim().split('\n');
  return txt.slice(Math.max(1, txt.length - maxBars)).map(line => {
    const p = line.split(',');
    return { timestamp: Date.parse(p[0].replace(' ', 'T') + 'Z'), open: +p[1], high: +p[2], low: +p[3], close: +p[4], volume: +p[5] || 1 };
  }).filter(b => Number.isFinite(b.timestamp) && Number.isFinite(b.close));
}
function makeCtx() {
  let ops = 0;
  return {
    ops: () => ops,
    save(){ops++}, restore(){ops++}, setLineDash(){ops++}, beginPath(){ops++},
    moveTo(){ops++}, lineTo(){ops++}, closePath(){ops++}, stroke(){ops++}, fill(){ops++},
    fillRect(){ops++}, strokeRect(){ops++}, fillText(){ops++},
    measureText(s){ return { width: String(s).length * 6.5 }; },
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: ''
  };
}
function runOne(ticker, csvName, maxBars, overlayOn, overrides = {}) {
  const bars = loadBars(`${dataDir}/${csvName}`, maxBars);
  globalThis.bv = { syminfo: () => ({ ticker }) };
  const indObj = (new Function(jsSrc))();
  const ind = { extendData: { inputs: { ...defInp, ...overrides } }, result: null };
  const res = indObj.calc(bars, ind);
  ind.result = res;
  const pl = res[res.length - 1]._payload;
  if (!pl) throw new Error('Missing _payload');
  let bAl = 0, sAl = 0;
  for (let i = 0; i < res.length; i++) {
    if (res[i].buySig  > bars[i].close) bAl++;
    if (res[i].sellSig > bars[i].close) sAl++;
  }
  const ctx = makeCtx();
  const lo = Math.min(...bars.map(b => b.low)), hi = Math.max(...bars.map(b => b.high));
  const bounding = overlayOn ? { left: 0, top: 0, width: 1200, height: 600 } : { left: 0, top: 0, width: 1200, height: 140 };
  const xAxis = { convertToPixel: (idx) => (idx / bars.length) * 1150 };
  const yAxis = { convertToPixel: (px) => overlayOn ? (550 - ((px - lo) / Math.max(1e-6, hi - lo)) * 500) : (100 - px * 0.001) };
  const chart = { getDataList: () => bars, getVisibleRange: () => ({ from: Math.max(0, bars.length - 200), to: bars.length - 1 }) };
  const ret = indObj.draw({ ctx, chart, indicator: ind, bounding, xAxis, yAxis });
  if (ret !== false) throw new Error('draw() MUST return false');
  console.log(`[ZIP RUNTIME PASS] ${ticker} ${csvName.replace('.csv.gz','')} (Ov=${overlayOn?'ON':'OFF'}) | ${pl.activeLabel} | T=${pl.stats.closedN} WR=${pl.stats.wrPct.toFixed(1)}% AvgRR=${pl.stats.avgRr.toFixed(2)}x | Alerts=${bAl}/${sAl} | Ops=${ctx.ops()}`);
}
runOne('XAUUSD', 'XAUUSD_M5.csv.gz',  4500, true);
runOne('XAUUSD', 'XAUUSD_M10.csv.gz', 3500, true);
runOne('XAUUSD', 'XAUUSD_M30.csv.gz', 2500, true);
runOne('NAS100', 'NAS100_M15.csv.gz', 3500, true);
runOne('NAS100', 'NAS100_M15.csv.gz', 3500, false);
