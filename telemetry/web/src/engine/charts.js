/**
 * High-DPI Interactive Equity Curve & Underwater Drawdown Chart Engine (v3.0)
 * Strictly Zero-Blue Palette: Deep Emerald (#059669 / #10B981), Coral (#DC2626 / #EF4444),
 * Warm Amber (#D97706 / #F59E0B), Pure Neutral Stone/Carbon Grays.
 */

export class EquityDrawdownChart {
  constructor(canvas, tooltipEl) {
    this.canvas = canvas;
    this.tooltipEl = tooltipEl;
    this.ctx = canvas.getContext("2d");
    this.data = [];
    this.oosSplitTs = 0;
    this.hoverIdx = -1;
    this.rafId = 0;
    this.boundMove = this.onPointerMove.bind(this);
    this.boundLeave = this.onPointerLeave.bind(this);
    this.boundResize = this.scheduleRender.bind(this);

    canvas.addEventListener("pointermove", this.boundMove, { passive: true });
    canvas.addEventListener("pointerdown", this.boundMove, { passive: true });
    canvas.addEventListener("pointerleave", this.boundLeave, { passive: true });
    window.addEventListener("resize", this.boundResize, { passive: true });
  }

  destroy() {
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener("pointermove", this.boundMove);
    this.canvas.removeEventListener("pointerdown", this.boundMove);
    this.canvas.removeEventListener("pointerleave", this.boundLeave);
    window.removeEventListener("resize", this.boundResize);
  }

  scheduleRender() {
    if (this.rafId) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = 0;
      this.render();
    });
  }

  setData(equityCurve, oosSplitTs = 0) {
    this.data = equityCurve || [];
    this.oosSplitTs = oosSplitTs || 0;
    this.hoverIdx = -1;
    this.hideTooltip();
    this.render();
  }

  getPalette() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    return isDark
      ? {
          text: "#9ca3a0",
          grid: "rgba(255, 255, 255, 0.08)",
          lineEq: "#10b981",
          fillEqTop: "rgba(16, 185, 129, 0.22)",
          fillEqBot: "rgba(16, 185, 129, 0.0)",
          lineDd: "#ef4444",
          fillDdTop: "rgba(239, 68, 68, 0.24)",
          fillDdBot: "rgba(239, 68, 68, 0.02)",
          accent: "#f59e0b",
          crosshair: "rgba(244, 245, 244, 0.28)",
          dotRing: "#17191b",
        }
      : {
          text: "#5a615e",
          grid: "rgba(17, 19, 18, 0.075)",
          lineEq: "#059669",
          fillEqTop: "rgba(5, 150, 105, 0.16)",
          fillEqBot: "rgba(5, 150, 105, 0.0)",
          lineDd: "#dc2626",
          fillDdTop: "rgba(220, 38, 38, 0.16)",
          fillDdBot: "rgba(220, 38, 38, 0.01)",
          accent: "#d97706",
          crosshair: "rgba(17, 19, 18, 0.24)",
          dotRing: "#ffffff",
        };
  }

  getLayout() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(260, rect.width);
    const h = Math.max(220, rect.height);
    const padL = w < 480 ? 44 : 56;
    const padR = 14;
    const padT = 16;
    const padB = 26;
    const splitGap = 18;
    const usableH = h - padT - padB - splitGap;
    const eqH = Math.round(usableH * 0.68);
    const ddH = usableH - eqH;
    const ddTop = padT + eqH + splitGap;
    return { w, h, padL, padR, padT, padB, eqH, ddH, ddTop, plotW: w - padL - padR };
  }

  onPointerMove(ev) {
    if (!this.data || this.data.length < 2) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const lay = this.getLayout();
    const ratio = Math.max(0, Math.min(1, (x - lay.padL) / Math.max(1, lay.plotW)));
    const idx = Math.round(ratio * (this.data.length - 1));
    if (idx !== this.hoverIdx) {
      this.hoverIdx = idx;
      this.scheduleRender();
    }
    this.showTooltip(idx, lay);
  }

  onPointerLeave() {
    this.hoverIdx = -1;
    this.hideTooltip();
    this.scheduleRender();
  }

  hideTooltip() {
    if (this.tooltipEl) this.tooltipEl.classList.remove("visible");
  }

  showTooltip(idx, lay) {
    if (!this.tooltipEl || idx < 0 || idx >= this.data.length) return;
    const pt = this.data[idx];
    const x = lay.padL + (idx / Math.max(1, this.data.length - 1)) * lay.plotW;
    const sign = pt.retPct >= 0 ? "+" : "";
    const dSign = pt.dayPct >= 0 ? "+" : "";
    const phase = this.oosSplitTs > 0 ? (pt.ts >= this.oosSplitTs ? "OOS 6M" : "IS 6M") : "LIVE";

    this.tooltipEl.innerHTML = `
      <div class="tt-head"><span>${pt.ymd}</span><span class="tt-phase">${phase}</span></div>
      <div class="tt-row"><span>Vốn (Equity)</span><strong class="mono">$${pt.equity.toLocaleString("en-US", { maximumFractionDigits: 0 })}</strong></div>
      <div class="tt-row"><span>Lãi tích lũy</span><strong class="mono ${pt.retPct >= 0 ? "pos" : "neg"}">${sign}${pt.retPct.toFixed(2)}%</strong></div>
      <div class="tt-row"><span>Trong ngày</span><strong class="mono ${pt.dayPct >= 0 ? "pos" : "neg"}">${dSign}${pt.dayPct.toFixed(2)}%</strong></div>
      <div class="tt-row"><span>Underwater DD</span><strong class="mono neg">${pt.ddPct.toFixed(2)}%</strong></div>
      <div class="tt-row"><span>Tổng lệnh</span><strong class="mono">${pt.cumTrades}</strong></div>
    `;
    const flipLeft = x > lay.w * 0.62;
    const tx = flipLeft ? Math.max(8, x - 188) : Math.min(lay.w - 188, x + 14);
    this.tooltipEl.style.transform = `translate3d(${tx}px, 14px, 0)`;
    this.tooltipEl.classList.add("visible");
  }

  render() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const lay = this.getLayout();
    const { w, h, padL, padR, padT, eqH, ddH, ddTop, plotW } = lay;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pal = this.getPalette();
    const pts = this.data;

    if (!pts || pts.length < 2) {
      ctx.fillStyle = pal.text;
      ctx.font = "500 13px 'Inter', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Chưa có đủ dữ liệu lệnh để vẽ đường cong vốn", w / 2, h / 2);
      return;
    }

    let minEq = Infinity, maxEq = -Infinity, minDd = 0;
    for (const p of pts) {
      if (p.retPct < minEq) minEq = p.retPct;
      if (p.retPct > maxEq) maxEq = p.retPct;
      if (p.ddPct < minDd) minDd = p.ddPct;
    }
    const eqPad = Math.max(2, (maxEq - minEq) * 0.08);
    minEq -= eqPad;
    maxEq += eqPad;
    const ddFloor = Math.min(-5.5, minDd * 1.18);

    const xOf = (i) => padL + (i / (pts.length - 1)) * plotW;
    const yEq = (v) => padT + ((maxEq - v) / Math.max(1e-6, maxEq - minEq)) * eqH;
    const yDd = (v) => ddTop + ((0 - v) / Math.max(1e-6, 0 - ddFloor)) * ddH;

    ctx.font = "500 10.5px 'JetBrains Mono', monospace";
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    const eqSteps = 4;
    for (let s = 0; s <= eqSteps; s++) {
      const val = minEq + ((maxEq - minEq) * s) / eqSteps;
      const y = Math.round(yEq(val)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();

      ctx.fillStyle = pal.text;
      ctx.textAlign = "right";
      ctx.fillText(`${val >= 0 ? "+" : ""}${val.toFixed(0)}%`, padL - 7, y + 3.5);
    }

    const ddTicks = [0, -5, Math.floor(ddFloor)];
    for (const t of ddTicks) {
      if (t < ddFloor - 0.1) continue;
      const y = Math.round(yDd(t)) + 0.5;
      ctx.save();
      ctx.strokeStyle = t === -5 ? "rgba(217, 119, 6, 0.42)" : pal.grid;
      if (t === -5) ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = pal.text;
      ctx.textAlign = "right";
      ctx.fillText(`${t}%`, padL - 7, y + 3.5);
    }

    if (this.oosSplitTs > 0) {
      let splitIdx = -1;
      for (let i = 0; i < pts.length; i++) {
        if (pts[i].ts >= this.oosSplitTs) { splitIdx = i; break; }
      }
      if (splitIdx > 0 && splitIdx < pts.length - 1) {
        const sx = Math.round(xOf(splitIdx)) + 0.5;
        ctx.save();
        ctx.strokeStyle = pal.accent;
        ctx.globalAlpha = 0.7;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sx, padT);
        ctx.lineTo(sx, ddTop + ddH);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = pal.accent;
        ctx.font = "600 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText("OOS 6M →", Math.min(w - padR - 54, sx + 6), padT + 11);
        ctx.restore();
      }
    }

    const gradEq = ctx.createLinearGradient(0, padT, 0, padT + eqH);
    gradEq.addColorStop(0, pal.fillEqTop);
    gradEq.addColorStop(1, pal.fillEqBot);
    ctx.beginPath();
    ctx.moveTo(xOf(0), padT + eqH);
    for (let i = 0; i < pts.length; i++) ctx.lineTo(xOf(i), yEq(pts[i].retPct));
    ctx.lineTo(xOf(pts.length - 1), padT + eqH);
    ctx.closePath();
    ctx.fillStyle = gradEq;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = xOf(i), py = yEq(pts[i].retPct);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = pal.lineEq;
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.stroke();

    const gradDd = ctx.createLinearGradient(0, ddTop, 0, ddTop + ddH);
    gradDd.addColorStop(0, pal.fillDdBot);
    gradDd.addColorStop(1, pal.fillDdTop);
    ctx.beginPath();
    ctx.moveTo(xOf(0), yDd(0));
    for (let i = 0; i < pts.length; i++) ctx.lineTo(xOf(i), yDd(pts[i].ddPct));
    ctx.lineTo(xOf(pts.length - 1), yDd(0));
    ctx.closePath();
    ctx.fillStyle = gradDd;
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const px = xOf(i), py = yDd(pts[i].ddPct);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = pal.lineDd;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = pal.text;
    ctx.font = "500 10px 'JetBrains Mono', monospace";
    const xTicks = w < 500 ? 4 : 6;
    for (let k = 0; k < xTicks; k++) {
      const idx = Math.round((k / (xTicks - 1)) * (pts.length - 1));
      const x = xOf(idx);
      ctx.textAlign = k === 0 ? "left" : k === xTicks - 1 ? "right" : "center";
      ctx.fillText(pts[idx].ymd.slice(2, 7), x, h - 7);
    }

    if (this.hoverIdx >= 0 && this.hoverIdx < pts.length) {
      const pt = pts[this.hoverIdx];
      const hx = xOf(this.hoverIdx);
      const hyEq = yEq(pt.retPct);
      const hyDd = yDd(pt.ddPct);

      ctx.save();
      ctx.strokeStyle = pal.crosshair;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, ddTop + ddH);
      ctx.stroke();
      ctx.restore();

      for (const [cy, col] of [[hyEq, pal.lineEq], [hyDd, pal.lineDd]]) {
        ctx.beginPath();
        ctx.arc(hx, cy, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = pal.dotRing;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
}

export function renderMiniSparkline(points, width = 200, height = 44, uid = "sp") {
  if (!points || points.length < 2) {
    return `<svg viewBox="0 0 ${width} ${height}" class="spark-svg" aria-hidden="true"><line x1="0" y1="${height / 2}" x2="${width}" y2="${height / 2}" stroke="currentColor" stroke-opacity="0.18" stroke-dasharray="3 3"/></svg>`;
  }

  const maxPts = 36;
  let sampled = points;
  if (points.length > maxPts) {
    sampled = [];
    const step = (points.length - 1) / (maxPts - 1);
    for (let i = 0; i < maxPts; i++) {
      sampled.push(points[Math.round(i * step)]);
    }
  }

  let minV = Infinity, maxV = -Infinity;
  for (const p of sampled) {
    if (p.retPct < minV) minV = p.retPct;
    if (p.retPct > maxV) maxV = p.retPct;
  }
  const span = Math.max(1e-6, maxV - minV);
  const padY = 4;
  const coords = sampled.map((p, i) => {
    const x = (i / (sampled.length - 1)) * width;
    const y = height - padY - ((p.retPct - minV) / span) * (height - padY * 2);
    return [x.toFixed(1), y.toFixed(1)];
  });

  const linePts = coords.map((c) => `${c[0]},${c[1]}`).join(" ");
  const areaPath = `M 0,${height} L ${coords.map((c) => `${c[0]},${c[1]}`).join(" L ")} L ${width},${height} Z`;
  const isPos = sampled[sampled.length - 1].retPct >= 0;
  const stroke = isPos ? "var(--pos)" : "var(--neg)";
  const gradId = `sg_${uid}`;

  return `
    <svg viewBox="0 0 ${width} ${height}" class="spark-svg" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${stroke}" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="${stroke}" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      <path d="${areaPath}" fill="url(#${gradId})" />
      <polyline fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${linePts}" />
    </svg>
  `;
}
