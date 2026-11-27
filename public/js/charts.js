// Lightweight SVG charts (no external library).
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const short = (v) => {
  const a = Math.abs(v);
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M';
  if (a >= 1e3) return (v / 1e3).toFixed(0) + 'K';
  return Math.round(v).toString();
};
function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

// bars: [{name,color,values[]}], line: optional {name,color,values[]}
export function barChart({ labels, bars, line, height = 260, width = 640 }) {
  const pad = { l: 56, r: 12, t: 16, b: 44 };
  const W = width, H = height, iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
  const all = [...bars.flatMap((b) => b.values), ...(line ? line.values : [])].filter((v) => v != null && isFinite(v));
  const max = niceMax(Math.max(1, ...all));
  const y = (v) => pad.t + ih - (v / max) * ih;
  const gw = iw / Math.max(1, labels.length);
  const bw = Math.min(34, (gw * 0.72) / Math.max(1, bars.length));
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, yy = y(v);
    g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}" class="grid"/><text x="${pad.l - 8}" y="${yy + 4}" class="ax" text-anchor="end">${short(v)}</text>`;
  }
  labels.forEach((lb, i) => {
    const cx = pad.l + gw * i + gw / 2;
    const start = cx - (bw * bars.length) / 2;
    bars.forEach((b, j) => {
      const v = b.values[i];
      if (v == null || !isFinite(v)) return;
      const yy = y(Math.max(0, v));
      g += `<rect x="${start + j * bw + 1}" y="${yy}" width="${bw - 2}" height="${pad.t + ih - yy}" rx="3" fill="${b.color}"><title>${esc(b.name)} · ${esc(lb)}: ₱${Math.round(v).toLocaleString()}</title></rect>`;
    });
    const t = String(lb).length > 16 ? String(lb).slice(0, 15) + '…' : lb;
    g += `<text x="${cx}" y="${H - pad.b + 18}" class="ax" text-anchor="middle">${esc(t)}</text>`;
  });
  if (line) {
    const pts = line.values.map((v, i) => (v == null ? null : [pad.l + gw * i + gw / 2, y(v)])).filter(Boolean);
    if (pts.length) {
      g += `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${line.color}" stroke-width="2.5" stroke-dasharray="6 4"/>`;
      pts.forEach((p, i) => (g += `<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="${line.color}" stroke="#fff" stroke-width="2"><title>${esc(line.name)}: ₱${Math.round(line.values[i] || 0).toLocaleString()}</title></circle>`));
    }
  }
  const legend = [...bars, ...(line ? [{ ...line, isLine: true }] : [])]
    .map((b) => `<span class="lg"><i style="background:${b.color}${b.isLine ? ';height:3px;border-radius:2px' : ''}"></i>${esc(b.name)}</span>`).join('');
  return `<div class="chart"><div class="legend">${legend}</div><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img">${g}</svg></div>`;
}

export function donut(parts, { size = 180, center = '' } = {}) {
  const total = parts.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  const r = size / 2 - 14, c = size / 2, C = 2 * Math.PI * r;
  let off = 0, arcs = '';
  for (const p of parts) {
    const len = (Math.max(0, p.value) / total) * C;
    arcs += `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${p.color}" stroke-width="22" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 ${c} ${c})"><title>${esc(p.label)}: ${((p.value / total) * 100).toFixed(1)}%</title></circle>`;
    off += len;
  }
  const legend = parts.map((p) => `<div class="dl"><i style="background:${p.color}"></i><span>${esc(p.label)}</span><b>${((p.value / total) * 100).toFixed(1)}%</b></div>`).join('');
  return `<div class="donut"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${arcs}<text x="${c}" y="${c + 5}" text-anchor="middle" class="dc">${esc(center)}</text></svg><div class="dlegend">${legend}</div></div>`;
}

export function ring(pct, size = 64) {
  const r = size / 2 - 6, c = size / 2, C = 2 * Math.PI * r, len = (Math.max(0, Math.min(100, pct)) / 100) * C;
  const col = pct >= 100 ? 'var(--ok)' : pct >= 70 ? 'var(--gold)' : 'var(--bad)';
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="var(--silver-2)" stroke-width="7"/><circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${col}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${len} ${C}" transform="rotate(-90 ${c} ${c})"/><text x="${c}" y="${c + 5}" text-anchor="middle">${pct}%</text></svg>`;
}
