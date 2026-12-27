/**
 * Turns a MetroMap into a standalone SVG string for export.
 * Kept free of DOM calls so it can run in Node.
 */
import { anchorBaseline, anchorOffset, chainPointsWithMeta, computeParallelOffsets, displayName, estimateTextWidth, labelBox, lineChains, offsetPolyline, roundedPolyline, roundedSvgPath, stationLabelLines, stationSymbolExtent, stationSymbolSVG, type MetroMap, type Vec2 } from "@nodal/core";

export interface RenderOptions {
  width?: number;
  height?: number;
  showGrid?: boolean;
  /** Show stacked bilingual station labels like the canvas. Defaults to true. */
  bilingualLabels?: boolean;
  /** CSS color for selected station (editor export keeps neutral). */
  selectedId?: string | null;
  /** Add draw-in and pop-in motion that respects reduced-motion settings. */
  animate?: boolean;
}

const ANIMATED_STYLE = [
  ".nd-line{animation:nd-draw .9s cubic-bezier(.2,0,0,1) backwards}",
  ".nd-station{transform-box:fill-box;transform-origin:center;animation:nd-pop .5s cubic-bezier(.2,0,0,1) backwards}",
  ".nd-fade{animation:nd-fade .45s ease-out backwards}",
  "@keyframes nd-draw{from{stroke-dasharray:1;stroke-dashoffset:1}to{stroke-dasharray:1;stroke-dashoffset:0}}",
  "@keyframes nd-pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:scale(1)}}",
  "@keyframes nd-fade{from{opacity:0}to{opacity:1}}",
  "@media (prefers-reduced-motion:reduce){.nd-line,.nd-station,.nd-fade{animation:none}}",
].join("");

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function linePathPoints(
  map: MetroMap,
  lineId: string,
  segIdx: number,
  offsets?: Map<string, Map<number, number>>,
): Vec2[] {
  const line = map.lines[lineId];
  if (!line) return [];
  const seg = line.segments[segIdx];
  if (!seg) return [];
  const a = map.stations[seg.from];
  const b = map.stations[seg.to];
  if (!a || !b) return [];
  let pts = [a.position, ...(seg.waypoints ?? []), b.position];
  let offset = offsets?.get(lineId)?.get(segIdx) ?? 0;
  // Match chainPoints: normalize against canonical track direction.
  if (offset && seg.from > seg.to) offset = -offset;
  if (offset) pts = offsetPolyline(pts, offset);
  return roundedPolyline(pts, map.style.cornerRadius);
}

export function stationLabelPos(map: MetroMap, stationId: string): Vec2 {
  const s = map.stations[stationId];
  if (!s) return { x: 0, y: 0 };
  const off = anchorOffset(s.labelAnchor, stationSymbolExtent(map, s) + 8);
  return { x: s.position.x + off.x + (s.labelOffset?.x ?? 0), y: s.position.y + off.y + (s.labelOffset?.y ?? 0) };
}

export function computeBounds(map: MetroMap): { x: number; y: number; w: number; h: number } {
  const pts: Vec2[] = [];
  for (const s of Object.values(map.stations)) {
    pts.push(s.position);
    if (s.symbolId !== undefined && Object.hasOwn(map.stationSymbols ?? {}, s.symbolId)) {
      const extent = stationSymbolExtent(map, s);
      pts.push({ x: s.position.x - extent, y: s.position.y - extent }, { x: s.position.x + extent, y: s.position.y + extent });
    }
    // Include the station label box so edge labels are not cropped.
    const rot = ((s.rotation ?? 0) * Math.PI) / 180;
    const rotatePt = (p: Vec2): Vec2 =>
      rot === 0
        ? p
        : {
            x: s.position.x + (p.x - s.position.x) * Math.cos(rot) - (p.y - s.position.y) * Math.sin(rot),
            y: s.position.y + (p.x - s.position.x) * Math.sin(rot) + (p.y - s.position.y) * Math.cos(rot),
          };
    const box = labelBox(s, map);
    if (box) {
      for (const corner of [
        { x: box.x0, y: box.y0 },
        { x: box.x1, y: box.y0 },
        { x: box.x0, y: box.y1 },
        { x: box.x1, y: box.y1 },
      ]) pts.push(rotatePt(corner));
    }
  }
  for (const lb of Object.values(map.labels ?? {})) {
    const raw = displayName(lb.text, "", map.style.labelLanguage);
    if (!raw.trim()) continue;
    const st = lb.style;
    const fs = st?.fontSize ?? map.style.fontSize;
    const lines = raw.split(/\r?\n/);
    const maxW = Math.max(...lines.map((ln) => estimateTextWidth(ln, fs)));
    const lh = fs * (st?.lineHeight ?? 1.2);
    const padX = st?.backgroundColor ? (st.paddingX ?? 8) : 0;
    const padY = st?.backgroundColor ? (st.paddingY ?? 4) : 0;
    const w = maxW / 2 + padX + 8;
    const h = (lines.length * lh) / 2 + padY + 6;
    pts.push({ x: lb.position.x - w, y: lb.position.y - h }, { x: lb.position.x + w, y: lb.position.y + h });
  }
  for (const l of Object.values(map.lines)) {
    for (const seg of l.segments) {
      for (const wp of seg.waypoints ?? []) pts.push(wp);
    }
  }
  if (pts.length === 0) return { x: 0, y: 0, w: 800, h: 600 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  const pad = 80;
  return { x: minX - pad, y: minY - pad, w: Math.max(maxX - minX + pad * 2, 200), h: Math.max(maxY - minY + pad * 2, 200) };
}

export function toSVGString(map: MetroMap, opts: RenderOptions = {}): string {
  const b = computeBounds(map);
  const width = opts.width ?? Math.round(b.w);
  const height = opts.height ?? Math.round(b.h);
  const animate = opts.animate === true;
  const parts: string[] = [];

  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x.toFixed(1)} ${b.y.toFixed(1)} ${b.w.toFixed(1)} ${b.h.toFixed(1)}" width="${width}" height="${height}" role="img" aria-label="${esc(map.meta.title)}">`);
  parts.push(`<title>${esc(map.meta.title)}</title>`);
  if (animate) parts.push(`<style>${ANIMATED_STYLE}</style>`);
  parts.push(`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${esc(map.style.background)}"/>`);

  if (opts.showGrid) {
    const step = map.style.gridStep;
    const cols = Math.ceil(b.w / step) + 1;
    const rows = Math.ceil(b.h / step) + 1;
    let grid = `<g stroke="#000" stroke-opacity="0.06" stroke-width="1">`;
    for (let i = 0; i < cols; i++) {
      const x = b.x + i * step;
      grid += `<line x1="${x}" y1="${b.y}" x2="${x}" y2="${b.y + b.h}"/>`;
    }
    for (let i = 0; i < rows; i++) {
      const y = b.y + i * step;
      grid += `<line x1="${b.x}" y1="${y}" x2="${b.x + b.w}" y2="${y}"/>`;
    }
    grid += `</g>`;
    parts.push(grid);
  }

  // Parallel offsets: shared tracks are nudged apart (PROJECT.md §5).
  const offsets = computeParallelOffsets(map).bySegment;

  // Lines ??one rounded path per continuous chain so bends between
  // segments curve instead of meeting at a sharp point.
  for (const [lineIdx, line] of Object.values(map.lines).entries()) {
    const w = line.width ?? 10;
    for (const [chainIdx, chain] of lineChains(map, line.id).entries()) {
      const { points, stationIndices } = chainPointsWithMeta(map, chain, line.id, offsets, { octilinear: true });
      if (points.length < 2) continue;
      const d = roundedSvgPath(points, map.style.cornerRadius, stationIndices);
      const delay = 120 + lineIdx * 170 + chainIdx * 120;
      if (line.style === "double") {
        const a = `<path d="${d}" fill="none" stroke="${esc(line.color)}" stroke-width="${w + 6}" stroke-linecap="round" stroke-linejoin="round"/>`;
        const b = `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
        const c = `<path d="${d}" fill="none" stroke="${esc(line.color)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
        if (animate) parts.push(`<g class="nd-fade" style="animation-delay:${delay}ms">${a}${b}${c}</g>`);
        else parts.push(a, b, c);
      } else {
        const dash = line.style === "dashed" ? ` stroke-dasharray="12 8"` : "";
        const anim =
          animate && line.style !== "dashed"
            ? ` class="nd-line" pathLength="1" style="animation-delay:${delay}ms"`
            : animate
              ? ` class="nd-fade" style="animation-delay:${delay}ms"`
              : "";
        // No white casing: parallel lines abut edge-to-edge.
        parts.push(`<path d="${d}" fill="none" stroke="${esc(line.color)}" stroke-width="${w}" stroke-linecap="butt" stroke-linejoin="round"${dash}${anim}/>`);
      }
    }
  }

  // Transfers: dashed footpaths between stations (AARC pointLinks).
  for (const [transferIdx, tr] of Object.values(map.transfers ?? {}).entries()) {
    const a = map.stations[tr.from];
    const b = map.stations[tr.to];
    if (!a || !b) continue;
    const trAnim = animate ? ` class="nd-fade" style="animation-delay:${380 + transferIdx * 70}ms"` : "";
    parts.push(`<line x1="${a.position.x}" y1="${a.position.y}" x2="${b.position.x}" y2="${b.position.y}" stroke="#333" stroke-width="3" stroke-dasharray="8 6" stroke-linecap="round"${trAnim}/>`);
    if (tr.label) {
      const mid = { x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 };
      const txt = displayName(tr.label, "", map.style.labelLanguage);
      if (txt) {
        const fs = Math.round(map.style.fontSize * 0.8);
        const bw = estimateTextWidth(txt, fs) + 16;
        parts.push(`<rect x="${mid.x - bw / 2}" y="${mid.y - 14}" width="${bw}" height="28" rx="4" fill="#fff" opacity="0.85"${trAnim}/>`);
        parts.push(`<text x="${mid.x}" y="${mid.y}" text-anchor="middle" dominant-baseline="middle" font-family="${esc(map.style.fontFamily ?? "Noto Sans, sans-serif")}" font-size="${fs}" fill="${esc(map.style.labelColor ?? "#000000")}"${trAnim}>${esc(txt)}</text>`);
      }
    }
  }

  // Lines labels (same placement/style as the canvas)
  for (const [lineLabelIdx, line] of Object.values(map.lines).entries()) {
    const lineName = displayName(line.name, "", map.style.labelLanguage);
    if (!lineName.trim()) continue;
    const seg = line.segments[0];
    if (!seg) continue;
    const a = map.stations[seg.from]; const b = map.stations[seg.to];
    if (!a || !b) continue;
    const mid = { x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 - 10 };
    const labelAnim = animate ? ` class="nd-fade" style="animation-delay:${500 + lineLabelIdx * 60}ms"` : "";
    parts.push(`<text x="${mid.x}" y="${mid.y}" text-anchor="middle" font-family="${esc(map.style.fontFamily ?? "Noto Sans, sans-serif")}" font-size="${map.style.fontSize - 1}" font-weight="600" fill="${esc(map.style.labelColor ?? "#000000")}" stroke="${esc(map.style.background)}" stroke-width="3" paint-order="stroke"${labelAnim}>${esc(lineName)}</text>`);
  }

  // Stations
  for (const [stationIdx, s] of Object.values(map.stations).entries()) {
    const r = map.style.stationRadius;
    const isSel = opts.selectedId === s.id;
    const lineColor = Object.values(map.lines).find((l) =>
      l.segments.some((seg) => seg.from === s.id || seg.to === s.id),
    )?.color;
    const stroke = isSel ? "#0B5FFF" : (lineColor ?? "#111");
    const rot = s.rotation ? ` transform="rotate(${s.rotation} ${s.position.x} ${s.position.y})"` : "";
    const symbol = s.symbolId !== undefined && Object.hasOwn(map.stationSymbols ?? {}, s.symbolId)
      ? map.stationSymbols![s.symbolId] : undefined;
    const stationDelay = 560 + stationIdx * 45;
    let marker = "";
    if (symbol) {
      marker = `<g data-station="${esc(s.id)}"${rot}><g transform="translate(${s.position.x} ${s.position.y}) scale(${r / 12})" color="${esc(lineColor ?? "#111")}">${stationSymbolSVG(symbol)}</g></g>`;
    } else {
      // White halo hides line casings notching into the station disc.
      const haloAnim = animate ? ` class="nd-fade" style="animation-delay:${stationDelay + 120}ms"` : "";
      parts.push(`<circle cx="${s.position.x}" cy="${s.position.y}" r="${r + 5}" fill="#fff"${haloAnim}/>`);
      if (s.kind === "interchange") {
        marker = `<g data-station="${esc(s.id)}"${rot}><circle cx="${s.position.x}" cy="${s.position.y}" r="${r}" fill="#fff" stroke="${stroke}" stroke-width="2.5"/><circle cx="${s.position.x}" cy="${s.position.y}" r="${r + 6}" fill="none" stroke="${stroke}" stroke-width="2"/></g>`;
      } else if (s.kind === "terminus") {
        marker = `<g data-station="${esc(s.id)}"${rot}><rect x="${s.position.x - r}" y="${s.position.y - r}" width="${r * 2}" height="${r * 2}" rx="2" fill="#fff" stroke="${stroke}" stroke-width="2.5"/></g>`;
      } else {
        marker = `<g data-station="${esc(s.id)}"${rot}><circle cx="${s.position.x}" cy="${s.position.y}" r="${r}" fill="#fff" stroke="${stroke}" stroke-width="2.5"/></g>`;
      }
    }
    parts.push(animate ? `<g class="nd-station" style="animation-delay:${stationDelay}ms">${marker}</g>` : marker);
    // Labels via the shared layout helper (same lines as the canvas,
    // including stacked bilingual names). The label point rotates around
    // the station with station.rotation, like the canvas group does.
    const rad = ((s.rotation ?? 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const labelLines = stationLabelLines(s, map, s.labelAnchor, opts.bilingualLabels ?? true);
    for (const [li, lineText] of labelLines.entries()) {
      let name = lineText.text;
      if (map.style.textTransform === "uppercase") name = name.toUpperCase();
      else if (map.style.textTransform === "lowercase") name = name.toLowerCase();
      const dx = lineText.x - s.position.x;
      const dy = lineText.y - s.position.y;
      const rp = rad === 0
        ? { x: lineText.x, y: lineText.y }
        : { x: s.position.x + dx * cos - dy * sin, y: s.position.y + dx * sin + dy * cos };
      const labelRot = s.rotation ? ` transform="rotate(${s.rotation} ${rp.x} ${rp.y})"` : "";
      const ls = map.style.letterSpacing ? ` letter-spacing="${map.style.letterSpacing}"` : "";
      const fs = map.style.fontStyle && map.style.fontStyle !== "normal" ? ` font-style="${esc(map.style.fontStyle)}"` : "";
      const fw = ` font-weight="${li === 0 ? (map.style.fontWeight ?? 500) : 400}"`;
      const opacity = li > 0 ? ` opacity="0.75"` : "";
      const labelAnim = animate ? ` class="nd-fade" style="animation-delay:${stationDelay + 180 + li * 40}ms"` : "";
      parts.push(`<text${labelRot} x="${rp.x}" y="${rp.y}" text-anchor="${lineText.textAnchor}" dominant-baseline="${anchorBaseline(s.labelAnchor)}" font-family="${esc(map.style.fontFamily ?? "Noto Sans, sans-serif")}" font-size="${lineText.fontSize}" fill="${esc(map.style.labelColor ?? "#000000")}"${fs}${fw}${ls}${opacity}${labelAnim}>${esc(name)}</text>`);
    }
  }

  // Standalone labels (Label tool, imported text tags) with rich styling
  for (const [labelIdx, lb] of Object.values(map.labels ?? {}).entries()) {
    const raw = displayName(lb.text, "", map.style.labelLanguage);
    if (!raw.trim()) continue;
    const st = lb.style ?? {};
    const fontSize = st.fontSize ?? map.style.fontSize;
    const fontFamily = st.fontFamily ?? map.style.fontFamily ?? "Noto Sans, sans-serif";
    const fontWeight = st.fontWeight ?? map.style.fontWeight ?? 500;
    const fontStyle = st.fontStyle ?? "normal";
    const textDecoration = st.textDecoration && st.textDecoration !== "none" ? ` text-decoration="${st.textDecoration}"` : "";
    const textTransform = st.textTransform ?? "none";
    const transformed =
      textTransform === "uppercase" ? raw.toUpperCase() : textTransform === "lowercase" ? raw.toLowerCase() : raw;
    const lines = transformed.split(/\r?\n/);
    const lineHeight = fontSize * (st.lineHeight ?? 1.2);
    const totalH = lines.length * lineHeight;
    const textAlign = st.textAlign ?? "middle";
    const fill = st.color ?? map.style.labelColor ?? "#000000";
    const opacity = st.opacity ?? 1;
    const letterSpacing = st.letterSpacing ?? 0;
    const lsAttr = letterSpacing ? ` letter-spacing="${letterSpacing}"` : "";
    const rot = st.rotation ? ` transform="rotate(${st.rotation} ${lb.position.x} ${lb.position.y})"` : "";
    const opacityAttr = opacity < 1 ? ` opacity="${opacity}"` : "";
    const maxW = Math.max(...lines.map((ln) => estimateTextWidth(ln, fontSize) + Math.max(0, ln.length - 1) * letterSpacing));
    const padX = st.paddingX ?? 8;
    const padY = st.paddingY ?? 4;

    const groupParts: string[] = [];
    if (st.backgroundColor) {
      const boxW = maxW + padX * 2;
      const boxH = totalH + padY * 2;
      const bx =
        textAlign === "start" ? lb.position.x - padX : textAlign === "end" ? lb.position.x - maxW - padX : lb.position.x - boxW / 2;
      const by = lb.position.y - boxH / 2;
      const bgOp = st.backgroundOpacity !== undefined && st.backgroundOpacity < 1 ? ` fill-opacity="${st.backgroundOpacity}"` : "";
      const br = st.borderRadius ?? 6;
      const borderAttr =
        st.borderColor && (st.borderWidth ?? 0) > 0
          ? ` stroke="${esc(st.borderColor)}" stroke-width="${st.borderWidth}"`
          : "";
      groupParts.push(`<rect x="${bx}" y="${by}" width="${boxW}" height="${boxH}" rx="${br}" fill="${esc(st.backgroundColor)}"${bgOp}${borderAttr}/>`);
    }

    const strokeAttr =
      st.strokeColor && (st.strokeWidth ?? 0) > 0
        ? ` stroke="${esc(st.strokeColor)}" stroke-width="${st.strokeWidth}" stroke-linejoin="round" paint-order="stroke fill"`
        : "";
    const firstY = lb.position.y - totalH / 2 + lineHeight / 2;
    const tspans = lines
      .map((ln, i) => `<tspan x="${lb.position.x}" y="${firstY + i * lineHeight}">${esc(ln)}</tspan>`)
      .join("");
    groupParts.push(
      `<text text-anchor="${textAlign}" dominant-baseline="central" font-family="${esc(fontFamily)}" font-size="${fontSize}" font-weight="${fontWeight}" font-style="${fontStyle}" fill="${esc(fill)}"${textDecoration}${lsAttr}${strokeAttr}>${tspans}</text>`,
    );
    const labelAnim = animate ? ` class="nd-fade" style="animation-delay:${760 + labelIdx * 60}ms"` : "";
    parts.push(`<g${rot}${opacityAttr}${labelAnim}>${groupParts.join("")}</g>`);
  }

  parts.push(`</svg>`);
  return parts.join("\n");
}

/** Download helper ??browser only, kept out of pure string API. */
export function downloadSVG(svg: string, filename: string): void {
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".svg") ? filename : `${filename}.svg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Rasterize an SVG string to PNG at the given scale (browser only). */
export function svgToPNG(svg: string, scale = 2): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    img.onload = () => {
      const w = Math.round((img.naturalWidth || img.width) * scale) || 800;
      const h = Math.round((img.naturalHeight || img.height) * scale) || 600;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      URL.revokeObjectURL(url);
      if (!ctx) {
        reject(new Error("Canvas is not available in this browser"));
        return;
      }
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Unable to encode PNG. Try exporting SVG instead."));
      }, "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Unable to read SVG. Try exporting SVG instead."));
    };
    img.src = url;
  });
}

export async function downloadPNG(map: MetroMap, filename: string, opts?: RenderOptions): Promise<void> {
  const svg = toSVGString(map, { showGrid: false, ...opts });
  const blob = await svgToPNG(svg, 2);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".png") ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * PDF via the browser print path: open a clean page with the SVG and invoke
 * print (the user picks ?�Save as PDF??. No Rust/print-js dependency (MIT-safe).
 */
export function printPDF(map: MetroMap, opts?: RenderOptions): void {
  const svg = toSVGString(map, { showGrid: false, ...opts });
  const title = map.meta.title || "Map";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{margin:24px}svg{max-width:100%;height:auto}</style></head><body>${svg}</body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: "text/html" }));
  const w = window.open(url, "_blank", "noopener");
  if (!w) {
    URL.revokeObjectURL(url);
    throw new Error("Unable to open print view. Allow popups for Nodal, then export PDF again.");
  }
  w.addEventListener("load", () => {
    w.focus();
    w.print();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
}
