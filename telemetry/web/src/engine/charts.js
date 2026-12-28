/**
 * High-DPI Interactive Equity Curve & Underwater Drawdown Chart Engine
 * Renders crisp 60fps financial visualizations with mouse & touch crosshair scrubbing.
 */

export class EquityDrawdownChart {
  constructor(canvas, tooltipEl) {
    this.canvas = canvas;
    this.tooltipEl = tooltipEl;
    this.ctx = canvas.getContext("2d");
    this.data = [];
    this.oosSplitTs = 0;
    this.hoverIdx = -1;
    this.boundMove = this.onPointerMove.bind(this);
    this.boundLeave = this.onPointerLeave.bind(this);
    this.boundResize = this.render.bind(this);

    canvas.addEventListener("pointermove", this.boundMove);
    canvas.addEventListener("pointerdown", this.boundMove);
    canvas.addEventListener("pointerleave", this.boundLeave);
    window.addEventListener("resize", this.boundResize);
  }

  destroy() {
    this.canvas.removeEventListener("pointermove", this.boundMove);
    this.canvas.removeEventListener("pointerdown", this.boundMove);
    this.canvas.removeEventListener("pointerleave", this.boundLeave);
    window.removeEventListener("resize", this.boundResize);
  }

  setData(equityCurve, oosSplitTs = 0) {
    this.data = equityCurve || [];
    this.oosSplitTs = oosSplitTs || 0;
    this.hoverIdx = -1;
    this.hideTooltip();
    this.render();
  }

  getPalette() {
    const isLight = document.documentElement.getAttribute("data-theme") === "light";
    return isLight
      ? {
          text: "#475569",
          grid: "rgba(15, 23, 42, 0.08)",
          lineEq: "#0d8a62",
          fillEqTop: "rgba(13, 138, 98, 0.22)",
          fillEqBot: "rgba(13, 138, 98, 0.0)",
          lineDd: "#c83737",
          fillDdTop: "rgba(200, 55, 55, 0.22)",
          fillDdBot: "rgba(200, 55, 55, 0.02)",
          accent: "#a87a24",
          crosshair: "rgba(15, 23, 42, 0.28)",
          dotRing: "#ffffff",
        }
      : {
          text: "#8b95a5",
          grid: "rgba(255, 255, 255, 0.065)",
          lineEq: "#2dd4a0",
          fillEqTop: "rgba(45, 212, 160, 0.24)",
          fillEqBot: "rgba(45, 212, 160, 0.0)",
          lineDd: "#f06464",
          fillDdTop: "rgba(240, 100, 100, 0.28)",
          fillDdBot: "rgba(240, 100, 100, 0.03)",
          accent: "#d4a853",
          crosshair: "rgba(255, 255, 255, 0.28)",
          dotRing: "#0c0f14",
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
      this.render();
    }
    this.showTooltip(idx, lay, rect);
  }

  onPointerLeave() {
    this.hoverIdx = -1;
    this.hideTooltip();
    this.render();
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
    this.tooltipEl.style.left = flipLeft ? `${Math.max(8, x - 186)}px` : `${Math.min(lay.w - 186, x + 14)}px`;
    this.tooltipEl.style.top = `14px`;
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
      ctx.font = "500 13px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Chọn tối thiểu 1 bot hoặc nới bộ lọc để hiển thị đường cong vốn", w / 2, h / 2);
      return;
    }

    // Ranges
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

    // Grid lines — Equity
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

    // Grid lines — Drawdown (0%, -5%, floor)
    const ddTicks = [0, -5, Math.floor(ddFloor)];
    for (const t of ddTicks) {
      if (t < ddFloor - 0.1) continue;
      const y = Math.round(yDd(t)) + 0.5;
      ctx.save();
      ctx.strokeStyle = t === -5 ? "rgba(229, 165, 75, 0.32)" : pal.grid;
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

    // IS / OOS Vertical Boundary
    if (this.oosSplitTs > 0) {
      let splitIdx = -1;
      for (let i = 0; i < pts.length; i++) {
        if (pts[i].ts >= this.oosSplitTs) { splitIdx = i; break; }
      }
      if (splitIdx > 0 && splitIdx < pts.length - 1) {
        const sx = Math.round(xOf(splitIdx)) + 0.5;
        ctx.save();
        ctx.strokeStyle = pal.accent;
        ctx.globalAlpha = 0.55;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(sx, padT);
        ctx.lineTo(sx, ddTop + ddH);
        ctx.stroke();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = pal.accent;
        ctx.font = "600 10px 'JetBrains Mono', monospace";
        ctx.textAlign = "left";
        ctx.fillText("OOS 6M →", Math.min(w - padR - 54, sx + 6), padT + 11);
        ctx.restore();
      }
    }

    // Draw Equity Area + Curve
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

    // Draw Underwater Drawdown Area + Curve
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
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // X-axis date ticks
    ctx.fillStyle = pal.text;
    ctx.font = "500 10px 'JetBrains Mono', monospace";
    const xTicks = w < 500 ? 4 : 6;
    for (let k = 0; k < xTicks; k++) {
      const idx = Math.round((k / (xTicks - 1)) * (pts.length - 1));
      const x = xOf(idx);
      ctx.textAlign = k === 0 ? "left" : k === xTicks - 1 ? "right" : "center";
      ctx.fillText(pts[idx].ymd.slice(2, 7), x, h - 7);
    }

    // Hover crosshair & dots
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

export function renderMiniSparkline(points, width = 180, height = 44) {
  if (!points || points.length < 2) {
    return `<svg viewBox="0 0 ${width} ${height}" class="spark-svg"><line x1="0" y1="${height / 2}" x2="${width}" y2="${height / 2}" stroke="currentColor" stroke-opacity="0.2" stroke-dasharray="3 3"/></svg>`;
  }
  let minV = Infinity, maxV = -Infinity;
  for (const p of points) {
    if (p.retPct < minV) minV = p.retPct;
    if (p.retPct > maxV) maxV = p.retPct;
  }
  const span = Math.max(1e-6, maxV - minV);
  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * width;
    const y = height - 4 - ((p.retPct - minV) / span) * (height - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const isPos = points[points.length - 1].retPct >= 0;
  const stroke = isPos ? "var(--pos)" : "var(--neg)";
  return `
    <svg viewBox="0 0 ${width} ${height}" class="spark-svg" preserveAspectRatio="none">
      <polyline fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" points="${coords.join(" ")}" />
    </svg>
  `;
}
