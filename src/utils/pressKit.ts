import JSZip from "jszip";
import type { ReleaseItem } from "../types/release";
import { buildEmbedSnippet } from "./shareState";

export type PressCardLayout = "bleed" | "plate";
export type PressCardStamp =
  | "PREMIERE"
  | "OUT NOW"
  | "DIRECTOR'S CUT"
  | "FESTIVAL"
  | "STUDIO CUT"
  | "OST";

export interface PressKitOptions {
  layout: PressCardLayout;
  stamp: PressCardStamp;
  showFrame: boolean;
  cinemaMatte: boolean;
}

export function getDefaultPressKitOptions(release: ReleaseItem): PressKitOptions {
  const isFilm = release.kind !== "Music Single";
  return {
    layout: "bleed",
    stamp: isFilm ? "PREMIERE" : "OUT NOW",
    showFrame: true,
    cinemaMatte: isFilm && release.aspectLabel.includes("2.39"),
  };
}

export const DEFAULT_PRESS_KIT_OPTIONS: PressKitOptions = {
  layout: "bleed",
  stamp: "PREMIERE",
  showFrame: true,
  cinemaMatte: false,
};

export interface GeneratedPressCards {
  squareDataUrl: string;
  youtubeDataUrl: string;
  storyDataUrl: string;
  pressSheetText: string;
  embedHtml: string;
  configJson: string;
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;
const cachedImages = new Map<string, HTMLImageElement>();

function isFilmRelease(release: ReleaseItem): boolean {
  return release.kind !== "Music Single";
}

function getLeadCredit(release: ReleaseItem) {
  if (isFilmRelease(release)) {
    return (
      release.credits.find((c) => /direct|creat|cinema|film/i.test(c.role)) ??
      release.credits[0]
    );
  }
  return (
    release.credits.find((c) => /compos|score|produc|mix|music/i.test(c.role)) ??
    release.credits[0]
  );
}

function getSecondaryCredit(release: ReleaseItem) {
  const lead = getLeadCredit(release);
  return release.credits.find((c) => c !== lead) ?? null;
}

function formatTelemetryLine(release: ReleaseItem): string {
  const runtime = release.runtimeLabel.trim();
  const aspect = release.aspectLabel.trim();
  const bpm = release.audio.bpm > 0 ? `${release.audio.bpm} BPM` : "";
  const key = release.audio.musicalKey.trim().toUpperCase();
  if (release.kind === "Episodic Teaser") {
    return [runtime, aspect].filter(Boolean).join("  ·  ") || release.kind.toUpperCase();
  }
  if (release.kind === "Short Film + OST") {
    return [runtime, aspect, bpm].filter(Boolean).join("  ·  ") || release.kind.toUpperCase();
  }
  return [runtime, bpm, key].filter(Boolean).join("  ·  ") || release.kind.toUpperCase();
}

function getStoryFooterLabel(release: ReleaseItem): string {
  const aspect = release.aspectLabel.trim();
  const bpm = release.audio.bpm > 0 ? `${release.audio.bpm} BPM` : "";
  const key = release.audio.musicalKey.trim().toUpperCase();
  if (release.kind === "Short Film + OST") {
    return ["WATCH SHORT FILM & SCORE STEMS", aspect].filter(Boolean).join("  ·  ");
  }
  if (release.kind === "Episodic Teaser") {
    return ["WATCH TEASER & STEMS", aspect].filter(Boolean).join("  ·  ");
  }
  const musicMeta = [bpm, key].filter(Boolean).join(" · ");
  return ["LISTEN & SOLO STEMS", musicMeta].filter(Boolean).join("  ·  ");
}

function getGrainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (!cachedGrainCanvas) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 128;
    const g = c.getContext("2d");
    if (!g) return null;
    const imgData = g.createImageData(128, 128);
    const data = imgData.data;
    // Deterministic LCG so grain is crisp and repeatable without Math.random flicker
    let seed = 0x5f3759df;
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const v = (seed >>> 24) & 0xff;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 14;
    }
    g.putImageData(imgData, 0, 0);
    cachedGrainCanvas = c;
  }
  return ctx.createPattern(cachedGrainCanvas, "repeat");
}

function loadCoverImage(src: string): Promise<HTMLImageElement | null> {
  const trimmed = src.trim();
  if (!trimmed) {
    return Promise.resolve(null);
  }
  const existing = cachedImages.get(trimmed);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(trimmed)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => {
      cachedImages.set(trimmed, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = trimmed;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  biasX = 0.5,
  biasY = 0.5
) {
  const ir = img.width / img.height;
  const dr = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (ir > dr) {
    sw = img.height * dr;
    sx = (img.width - sw) * biasX;
  } else {
    sh = img.width / dr;
    sy = (img.height - sh) * biasY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      if (lines.length === maxLines) {
        current = "";
        break;
      }
      current = word;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function fitSerifTitle(
  ctx: CanvasRenderingContext2D,
  title: string,
  maxWidth: number,
  maxLines: number,
  startSize: number,
  minSize: number
): { fontSize: number; lines: string[] } {
  let size = startSize;
  while (size >= minSize) {
    ctx.font = `400 ${size}px "Instrument Serif", Georgia, serif`;
    const lines = wrapLines(ctx, title, maxWidth, maxLines);
    const fitsAllWords = lines.join(" ").length >= title.trim().length * 0.92;
    const withinWidth = lines.every((l) => ctx.measureText(l).width <= maxWidth);
    if (fitsAllWords && withinWidth) {
      return { fontSize: size, lines };
    }
    size -= 4;
  }
  ctx.font = `400 ${minSize}px "Instrument Serif", Georgia, serif`;
  return { fontSize: minSize, lines: wrapLines(ctx, title, maxWidth, maxLines) };
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number
): number {
  let cursor = x;
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + tracking;
  }
  return cursor - x;
}

function measureTrackedText(ctx: CanvasRenderingContext2D, text: string, tracking: number): number {
  if (!text) return 0;
  let total = 0;
  for (const ch of text) {
    total += ctx.measureText(ch).width + tracking;
  }
  return total - tracking;
}

function drawMoonDevsMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  const scale = size / 24;
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "round";

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(12, 12, 9, (150 * Math.PI) / 180, (300 * Math.PI) / 180);
  ctx.stroke();

  ctx.setLineDash([2.4, 2.3]);
  ctx.beginPath();
  ctx.arc(12, 12, 9, (300 * Math.PI) / 180, (30 * Math.PI) / 180);
  ctx.stroke();

  ctx.lineWidth = 2.4;
  ctx.setLineDash([0.01, 4.7]);
  ctx.beginPath();
  ctx.arc(12, 12, 9, (30 * Math.PI) / 180, (150 * Math.PI) / 180);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(12, 12, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGlassBadge(
  ctx: CanvasRenderingContext2D,
  label: string,
  rightX: number,
  topY: number,
  fontSize: number,
  padX: number,
  height: number,
  tracking = 1.6
) {
  ctx.save();
  ctx.font = `600 ${fontSize}px system-ui, -apple-system, sans-serif`;
  const textW = measureTrackedText(ctx, label, tracking);
  const w = textW + padX * 2;
  const x = rightX - w;

  drawRoundedRect(ctx, x, topY, w, height, height / 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.56)";
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
  ctx.textBaseline = "middle";
  drawTrackedText(ctx, label, x + padX, topY + height / 2 + 0.5, tracking);
  ctx.restore();
}

function drawCinemaGateMark(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  wideMatte: boolean
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 3);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
  ctx.stroke();

  if (wideMatte) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
    ctx.fillRect(x + 2, y + 2, w - 4, 3);
    ctx.fillRect(x + 2, y + h - 5, w - 4, 3);
  } else {
    // Crisp play triangle centered inside the cinema gate
    const cx = x + w / 2;
    const cy = y + h / 2;
    const r = Math.max(3, Math.round(h * 0.22));
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.65, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx - r * 0.65, cy + r);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawWaveformSignature(
  ctx: CanvasRenderingContext2D,
  release: ReleaseItem,
  x: number,
  y: number,
  width: number,
  height: number,
  barCount = 24
) {
  const flatNotes = [...release.audio.melody, ...release.audio.chords.flat()];
  const gap = Math.max(2, Math.round(width / (barCount * 3.1)));
  const barW = Math.max(2, (width - gap * (barCount - 1)) / barCount);

  ctx.save();
  for (let i = 0; i < barCount; i++) {
    const note = flatNotes[i % Math.max(1, flatNotes.length)] || 220;
    const harmonic = Math.abs(Math.sin(i * 0.65 + (note % 97) * 0.08));
    const envelope = Math.sin(((i + 0.5) / barCount) * Math.PI);
    const ratio = 0.24 + 0.76 * (harmonic * 0.65 + envelope * 0.35);
    const barH = Math.max(4, ratio * height);
    const bx = x + i * (barW + gap);
    const by = y + (height - barH) / 2;

    ctx.fillStyle =
      i < Math.round(barCount * 0.58)
        ? "rgba(255, 255, 255, 0.9)"
        : "rgba(255, 255, 255, 0.34)";
    drawRoundedRect(ctx, bx, by, barW, barH, barW / 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTelemetryCluster(
  ctx: CanvasRenderingContext2D,
  release: ReleaseItem,
  x: number,
  centerY: number,
  fontSize: number,
  tracking: number,
  scale = 1
) {
  const isFilm = isFilmRelease(release);
  let cursorX = x;

  if (isFilm) {
    const gateW = Math.round(32 * scale);
    const gateH = Math.round(20 * scale);
    drawCinemaGateMark(
      ctx,
      cursorX,
      centerY - gateH / 2,
      gateW,
      gateH,
      release.aspectLabel.includes("2.39")
    );
    cursorX += gateW + Math.round(14 * scale);
  }

  if (release.kind === "Short Film + OST" || !isFilm) {
    const barCount = isFilm ? 14 : 22;
    const waveW = Math.round((isFilm ? 78 : 132) * scale);
    const waveH = Math.round(24 * scale);
    drawWaveformSignature(ctx, release, cursorX, centerY - waveH / 2, waveW, waveH, barCount);
    cursorX += waveW + Math.round(18 * scale);
  }

  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.font = `500 ${fontSize}px system-ui, -apple-system, sans-serif`;
  ctx.textBaseline = "middle";
  drawTrackedText(ctx, formatTelemetryLine(release), cursorX, centerY + 1, tracking);
  ctx.restore();
}

function drawSerifTitleLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  italicWord: string | undefined,
  x: number,
  startY: number,
  lineHeight: number,
  fontSize: number
) {
  const regularFont = `400 ${fontSize}px "Instrument Serif", Georgia, serif`;
  const italicFont = `italic 400 ${fontSize}px "Instrument Serif", Georgia, serif`;
  const target = italicWord?.trim();

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.65)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 4;

  lines.forEach((line, i) => {
    const y = startY + i * lineHeight;
    if (!target || !line.includes(target)) {
      ctx.font = regularFont;
      ctx.fillText(line, x, y);
      return;
    }
    const idx = line.indexOf(target);
    const before = line.slice(0, idx);
    const after = line.slice(idx + target.length);
    let cursorX = x;

    if (before) {
      ctx.font = regularFont;
      ctx.fillText(before, cursorX, y);
      cursorX += ctx.measureText(before).width;
    }
    ctx.font = italicFont;
    ctx.fillText(target, cursorX, y);
    cursorX += ctx.measureText(target).width;
    if (after) {
      ctx.font = regularFont;
      ctx.fillText(after, cursorX, y);
    }
  });
  ctx.restore();
}

function applyEditorialFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  inset: number,
  radius: number
) {
  ctx.save();
  drawRoundedRect(ctx, inset, inset, w - inset * 2, h - inset * 2, radius);
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.stroke();
  ctx.restore();
}

function applyFilmGrain(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const pattern = getGrainPattern(ctx);
  if (!pattern) return;
  ctx.save();
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawBlurredBackdrop(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  w: number,
  h: number
) {
  ctx.fillStyle = "#060606";
  ctx.fillRect(0, 0, w, h);
  if (!img) return;
  ctx.save();
  ctx.filter = "blur(48px) saturate(1.15) brightness(0.34)";
  const pad = Math.round(Math.max(w, h) * 0.08);
  drawImageCover(ctx, img, -pad, -pad, w + pad * 2, h + pad * 2);
  ctx.restore();

  const wash = ctx.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, "rgba(0, 0, 0, 0.42)");
  wash.addColorStop(0.5, "rgba(0, 0, 0, 0.28)");
  wash.addColorStop(1, "rgba(0, 0, 0, 0.68)");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
}

function renderYouTubeCard(
  release: ReleaseItem,
  img: HTMLImageElement | null,
  options: PressKitOptions
): string {
  const w = 1280;
  const h = 720;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const leadCredit = getLeadCredit(release);

  if (options.layout === "bleed") {
    const matteH = options.cinemaMatte ? 92 : 0;
    const frameTop = matteH;
    const frameH = h - matteH * 2;

    ctx.fillStyle = "#040404";
    ctx.fillRect(0, 0, w, h);
    if (img) {
      drawImageCover(ctx, img, 0, frameTop, w, frameH, 0.64, 0.48);
    }

    // Directional editorial scrim inside picture gate
    const hScrim = ctx.createLinearGradient(0, frameTop, w, frameTop);
    hScrim.addColorStop(0, "rgba(0, 0, 0, 0.88)");
    hScrim.addColorStop(0.38, "rgba(0, 0, 0, 0.66)");
    hScrim.addColorStop(0.66, "rgba(0, 0, 0, 0.20)");
    hScrim.addColorStop(1, "rgba(0, 0, 0, 0.30)");
    ctx.fillStyle = hScrim;
    ctx.fillRect(0, frameTop, w, frameH);

    const vScrim = ctx.createLinearGradient(0, frameTop, 0, frameTop + frameH);
    vScrim.addColorStop(0, options.cinemaMatte ? "rgba(0, 0, 0, 0.12)" : "rgba(0, 0, 0, 0.46)");
    vScrim.addColorStop(0.3, "rgba(0, 0, 0, 0)");
    vScrim.addColorStop(0.68, "rgba(0, 0, 0, 0.18)");
    vScrim.addColorStop(1, options.cinemaMatte ? "rgba(0, 0, 0, 0.72)" : "rgba(0, 0, 0, 0.84)");
    ctx.fillStyle = vScrim;
    ctx.fillRect(0, frameTop, w, frameH);

    if (options.cinemaMatte) {
      // Crisp 2.39:1 matte hairline edges
      ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, matteH);
      ctx.lineTo(w, matteH);
      ctx.moveTo(0, h - matteH);
      ctx.lineTo(w, h - matteH);
      ctx.stroke();
    }

    applyFilmGrain(ctx, w, h);
    if (options.showFrame && !options.cinemaMatte) {
      applyEditorialFrame(ctx, w, h, 26, 22);
    }

    // Header row (sits inside top matte when cinemaMatte is active)
    const headerY = options.cinemaMatte ? 46 : 70;
    drawMoonDevsMark(ctx, 64, headerY - 13, 26, "#FFFFFF");
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.font = "600 16px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    drawTrackedText(
      ctx,
      release.catalogNo.trim() ? `THE MOON DEVS  ·  ${release.catalogNo.trim()}` : "THE MOON DEVS",
      102,
      headerY,
      1.5
    );

    drawGlassBadge(ctx, options.stamp, w - 64, headerY - 17, 14, 18, 34, 1.6);

    // Lower-left typographic anchor
    ctx.textBaseline = "alphabetic";
    const kindY = options.cinemaMatte ? 298 : 304;
    const titleY = options.cinemaMatte ? 386 : 396;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.font = "500 15px system-ui, -apple-system, sans-serif";
    drawTrackedText(ctx, release.kind.toUpperCase(), 64, kindY, 1.8);

    ctx.fillStyle = "#FFFFFF";
    const displayTitle = release.title.trim() || "Unnamed";
    const { fontSize, lines } = fitSerifTitle(
      ctx,
      displayTitle,
      620,
      2,
      options.cinemaMatte ? 98 : 108,
      64
    );
    const titleLH = Math.round(fontSize * 0.98);
    drawSerifTitleLines(ctx, lines, release.italicWord, 64, titleY, titleLH, fontSize);

    const subY = titleY + (lines.length - 1) * titleLH + 44;
    ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
    ctx.font = "400 24px system-ui, -apple-system, sans-serif";
    const subLines = wrapLines(ctx, release.subtitle, 580, 2);
    subLines.forEach((line, i) => {
      ctx.fillText(line, 64, subY + i * 33);
    });

    if (!options.cinemaMatte) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(64, 594);
      ctx.lineTo(w - 64, 594);
      ctx.stroke();
    }

    const telemetryCenterY = options.cinemaMatte ? h - matteH / 2 : 636;
    drawTelemetryCluster(ctx, release, 64, telemetryCenterY, 17, 1.1, 1);

    if (leadCredit) {
      const creditText = `${leadCredit.role.toUpperCase()} · ${leadCredit.name.toUpperCase()}`;
      ctx.font = "500 14px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
      ctx.textBaseline = "middle";
      const cw = measureTrackedText(ctx, creditText, 1.2);
      drawTrackedText(ctx, creditText, w - 64 - cw, telemetryCenterY + 1, 1.2);
    }
  } else {
    // Archival Plate layout: atmospheric cover wash + framed square sleeve / key-art plate
    drawBlurredBackdrop(ctx, img, w, h);
    applyFilmGrain(ctx, w, h);
    if (options.showFrame) {
      applyEditorialFrame(ctx, w, h, 26, 22);
    }

    const plateX = 682;
    const plateY = 74;
    const plateSize = 532;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.68)";
    ctx.shadowBlur = 44;
    ctx.shadowOffsetY = 18;
    drawRoundedRect(ctx, plateX, plateY, plateSize, plateSize, 22);
    ctx.fillStyle = "#0b0b0b";
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, plateX, plateY, plateSize, plateSize, 22);
    ctx.clip();
    if (img) {
      drawImageCover(ctx, img, plateX, plateY, plateSize, plateSize);
    }
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, plateX, plateY, plateSize, plateSize, 22);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.stroke();
    ctx.restore();

    // Left column
    drawMoonDevsMark(ctx, 64, 74, 24, "#FFFFFF");
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.font = "600 15px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    drawTrackedText(
      ctx,
      release.catalogNo.trim() ? `THE MOON DEVS  ·  ${release.catalogNo.trim()}` : "THE MOON DEVS",
      98,
      87,
      1.4
    );

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
    ctx.font = "500 14px system-ui, -apple-system, sans-serif";
    drawTrackedText(ctx, `${options.stamp}  ·  ${release.kind.toUpperCase()}`, 64, 212, 1.6);

    ctx.fillStyle = "#FFFFFF";
    const displayTitle = release.title.trim() || "Unnamed";
    const { fontSize, lines } = fitSerifTitle(ctx, displayTitle, 560, 3, 94, 62);
    const titleLH = Math.round(fontSize * 0.98);
    drawSerifTitleLines(ctx, lines, release.italicWord, 64, 304, titleLH, fontSize);

    const subY = 304 + (lines.length - 1) * titleLH + 42;
    ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
    ctx.font = "400 23px system-ui, -apple-system, sans-serif";
    const subLines = wrapLines(ctx, release.subtitle, 540, 2);
    subLines.forEach((line, i) => {
      ctx.fillText(line, 64, subY + i * 32);
    });

    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, 574);
    ctx.lineTo(618, 574);
    ctx.stroke();

    drawTelemetryCluster(ctx, release, 64, 613, 16, 1.0, 0.95);
  }

  return canvas.toDataURL("image/png");
}

function renderStoryCard(
  release: ReleaseItem,
  img: HTMLImageElement | null,
  options: PressKitOptions
): string {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  const isFilm = isFilmRelease(release);
  const leadCredit = getLeadCredit(release);
  const secondCredit = getSecondaryCredit(release);

  if (options.layout === "bleed") {
    if (options.cinemaMatte) {
      // Widescreen cinema still framed cleanly across the upper-middle so wide shots stay intact
      drawBlurredBackdrop(ctx, img, w, h);
      const stillX = 56;
      const stillW = w - stillX * 2;
      const stillH = Math.round(stillW / 1.85);
      const stillY = 264;

      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
      ctx.shadowBlur = 54;
      ctx.shadowOffsetY = 20;
      drawRoundedRect(ctx, stillX, stillY, stillW, stillH, 20);
      ctx.fillStyle = "#080808";
      ctx.fill();
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, stillX, stillY, stillW, stillH, 20);
      ctx.clip();
      if (img) {
        drawImageCover(ctx, img, stillX, stillY, stillW, stillH, 0.5, 0.5);
      }
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, stillX, stillY, stillW, stillH, 20);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.stroke();
      ctx.restore();

      // Small cinema plate caption directly below the still
      ctx.fillStyle = "rgba(255, 255, 255, 0.54)";
      ctx.font = "500 18px system-ui, -apple-system, sans-serif";
      ctx.textBaseline = "alphabetic";
      drawTrackedText(ctx, `STILL FRAME  ·  ${release.aspectLabel}`, stillX, stillY + stillH + 42, 1.8);
    } else {
      ctx.fillStyle = "#060606";
      ctx.fillRect(0, 0, w, h);
      if (img) {
        drawImageCover(ctx, img, 0, 0, w, h, 0.5, 0.42);
      }

      const vScrim = ctx.createLinearGradient(0, 0, 0, h);
      vScrim.addColorStop(0, "rgba(0, 0, 0, 0.72)");
      vScrim.addColorStop(0.22, "rgba(0, 0, 0, 0.08)");
      vScrim.addColorStop(0.46, "rgba(0, 0, 0, 0.10)");
      vScrim.addColorStop(0.68, "rgba(0, 0, 0, 0.78)");
      vScrim.addColorStop(1, "rgba(0, 0, 0, 0.95)");
      ctx.fillStyle = vScrim;
      ctx.fillRect(0, 0, w, h);
    }

    applyFilmGrain(ctx, w, h);
    if (options.showFrame) {
      applyEditorialFrame(ctx, w, h, 42, 32);
    }

    // Top bar
    drawMoonDevsMark(ctx, 88, 96, 36, "#FFFFFF");
    ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    drawTrackedText(ctx, "THE MOON DEVS", 140, 114, 2.0);

    drawGlassBadge(
      ctx,
      [release.catalogNo.trim(), options.stamp].filter(Boolean).join("  ·  "),
      w - 88,
      90,
      20,
      24,
      48,
      1.8
    );

    // Bottom editorial poster stack
    ctx.textBaseline = "alphabetic";
    const metaStartY = options.cinemaMatte ? 1054 : 1144;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.font = "500 22px system-ui, -apple-system, sans-serif";
    drawTrackedText(
      ctx,
      `${release.kind.toUpperCase()}  ·  ${release.releaseDate}`,
      88,
      metaStartY,
      2.2
    );

    ctx.fillStyle = "#FFFFFF";
    const displayTitle = release.title.trim() || "Unnamed";
    const { fontSize, lines } = fitSerifTitle(ctx, displayTitle, 904, 2, 134, 82);
    const titleLH = Math.round(fontSize * 0.98);
    const titleY = metaStartY + 124;
    drawSerifTitleLines(ctx, lines, release.italicWord, 88, titleY, titleLH, fontSize);

    const subY = titleY + (lines.length - 1) * titleLH + 58;
    ctx.fillStyle = "rgba(255, 255, 255, 0.90)";
    ctx.font = "400 34px system-ui, -apple-system, sans-serif";
    const subLines = wrapLines(ctx, release.subtitle, 880, 2);
    subLines.forEach((line, i) => {
      ctx.fillText(line, 88, subY + i * 46);
    });

    const logY = subY + subLines.length * 46 + 24;
    ctx.fillStyle = "rgba(255, 255, 255, 0.64)";
    ctx.font = "400 26px system-ui, -apple-system, sans-serif";
    const logLines = wrapLines(ctx, release.logline, 880, 3);
    logLines.forEach((line, i) => {
      ctx.fillText(line, 88, logY + i * 38);
    });

    // Film / Studio billing line above divider (only append second credit if both fit cleanly without ellipsis)
    if (isFilm && leadCredit) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.56)";
      ctx.font = "500 18px system-ui, -apple-system, sans-serif";
      const leadText = `${leadCredit.role.toUpperCase()}: ${leadCredit.name.toUpperCase()}`;
      const secondText = secondCredit
        ? `${secondCredit.role.toUpperCase()}: ${secondCredit.name.toUpperCase()}`
        : "";
      const combined = secondText ? `${leadText}   ·   ${secondText}` : leadText;
      const maxW = w - 176;
      const billingText =
        secondText && measureTrackedText(ctx, combined, 1.3) <= maxW ? combined : leadText;
      drawTrackedText(ctx, billingText, 88, 1656, 1.3);
    }

    // Hairline + Telemetry row
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(88, 1692);
    ctx.lineTo(w - 88, 1692);
    ctx.stroke();

    drawTelemetryCluster(ctx, release, 88, 1746, 23, 1.4, 1.25);

    // Subtle glass colophon at bottom
    const pillW = 904;
    const pillH = 76;
    const pillY = 1796;
    drawRoundedRect(ctx, 88, pillY, pillW, pillH, 38);
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.stroke();

    const footerLabel = getStoryFooterLabel(release);
    ctx.font = "500 20px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    const fw = measureTrackedText(ctx, footerLabel, 1.5);
    drawTrackedText(ctx, footerLabel, 88 + (pillW - fw) / 2, pillY + pillH / 2 + 1, 1.5);
  } else {
    // Archival Plate Story: blurred cover wash + crisp key-art plate + balanced typography
    drawBlurredBackdrop(ctx, img, w, h);
    applyFilmGrain(ctx, w, h);
    if (options.showFrame) {
      applyEditorialFrame(ctx, w, h, 42, 32);
    }

    drawMoonDevsMark(ctx, 88, 96, 36, "#FFFFFF");
    ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    drawTrackedText(ctx, "THE MOON DEVS", 140, 114, 2.0);
    drawGlassBadge(
      ctx,
      [release.catalogNo.trim(), options.stamp].filter(Boolean).join("  ·  "),
      w - 88,
      90,
      20,
      24,
      48,
      1.8
    );

    const artSize = 864;
    const artX = (w - artSize) / 2;
    const artY = 204;
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
    ctx.shadowBlur = 64;
    ctx.shadowOffsetY = 24;
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 30);
    ctx.fillStyle = "#0b0b0b";
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 30);
    ctx.clip();
    if (img) {
      drawImageCover(ctx, img, artX, artY, artSize, artSize);
    }
    ctx.restore();

    ctx.save();
    drawRoundedRect(ctx, artX, artY, artSize, artSize, 30);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.stroke();
    ctx.restore();

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
    ctx.font = "500 21px system-ui, -apple-system, sans-serif";
    drawTrackedText(ctx, `${release.kind.toUpperCase()}  ·  ${release.releaseDate}`, 108, 1152, 2.0);

    ctx.fillStyle = "#FFFFFF";
    const displayTitle = release.title.trim() || "Unnamed";
    const { fontSize, lines } = fitSerifTitle(ctx, displayTitle, 864, 2, 118, 76);
    const titleLH = Math.round(fontSize * 0.98);
    drawSerifTitleLines(ctx, lines, release.italicWord, 108, 1266, titleLH, fontSize);

    const subY = 1266 + (lines.length - 1) * titleLH + 54;
    ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
    ctx.font = "400 32px system-ui, -apple-system, sans-serif";
    const subLines = wrapLines(ctx, release.subtitle, 864, 2);
    subLines.forEach((line, i) => {
      ctx.fillText(line, 108, subY + i * 44);
    });

    const logY = subY + subLines.length * 44 + 24;
    ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
    ctx.font = "400 25px system-ui, -apple-system, sans-serif";
    const logLines = wrapLines(ctx, release.logline, 864, 3);
    logLines.forEach((line, i) => {
      ctx.fillText(line, 108, logY + i * 36);
    });

    if (isFilm && leadCredit) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.56)";
      ctx.font = "500 18px system-ui, -apple-system, sans-serif";
      drawTrackedText(
        ctx,
        `${leadCredit.role.toUpperCase()}: ${leadCredit.name.toUpperCase()}`,
        108,
        1658,
        1.4
      );
    }

    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(108, 1692);
    ctx.lineTo(w - 108, 1692);
    ctx.stroke();

    drawTelemetryCluster(ctx, release, 108, 1746, 22, 1.3, 1.2);

    const footerLabel = getStoryFooterLabel(release);
    ctx.font = "500 19px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.66)";
    drawTrackedText(ctx, footerLabel, 108, 1824, 1.4);
  }

  return canvas.toDataURL("image/png");
}

export function buildPressSheetText(release: ReleaseItem): string {
  const isFilm = isFilmRelease(release);
  const titleText = release.title.trim() || "Unnamed";
  const catalogTag = release.catalogNo.trim() ? ` [${release.catalogNo.trim()}]` : "";
  const creditsBlock = release.credits.map((c) => `${c.role}: ${c.name}`).join("\n");
  const provenanceBlock = release.provenance
    .map((p) => `- ${p.layer}: ${p.models} (${p.humanEdit})`)
    .join("\n");
  const linksBlock = Object.entries(release.links)
    .filter(([, url]) => Boolean(url))
    .map(([platform, url]) => `${platform}: ${url}`)
    .join("\n");

  const sections: string[] = [
    `${titleText}${catalogTag}`,
    ...(release.subtitle.trim() ? [release.subtitle.trim()] : []),
    "",
    isFilm ? "FILM & TECHNICAL SPECS" : "RELEASE SPECS",
    `Format: ${release.kind}`,
    `Release Date: ${release.releaseDate}`,
    `Runtime: ${release.runtimeLabel.trim() || "TBD"}`,
    ...(isFilm
      ? [
          `Picture / Aspect: ${release.aspectLabel.trim() || "TBD"}`,
          `Score Telemetry: ${release.audio.bpm > 0 ? `${release.audio.bpm} BPM` : "TBD"}${release.audio.musicalKey.trim() ? ` · ${release.audio.musicalKey.trim()}` : ""}`,
        ]
      : [
          `Tempo / Key: ${release.audio.bpm > 0 ? `${release.audio.bpm} BPM` : "TBD"}${release.audio.musicalKey.trim() ? ` · ${release.audio.musicalKey.trim()}` : ""}`,
        ]),
    "",
    isFilm ? "SYNOPSIS / LOGLINE" : "NOTES",
    release.logline.trim() || "TBD",
  ];

  if (isFilm && release.cues.length > 0) {
    sections.push(
      "",
      "SCENE & SCORE CUES",
      release.cues.map((c) => `${c.label} — ${c.text}`).join("\n")
    );
  }

  sections.push(
    "",
    "CREDITS",
    creditsBlock || "TBD",
    "",
    "AI PIPELINE & HUMAN CRAFT",
    provenanceBlock || "TBD",
    "",
    isFilm ? "SCREENING & STREAMING LINKS" : "LINKS",
    linksBlock || "Official Studio Premiere"
  );

  return sections.join("\n");
}

export async function renderPressCards(
  release: ReleaseItem,
  options: PressKitOptions = DEFAULT_PRESS_KIT_OPTIONS,
  pageUrl = typeof window !== "undefined" ? window.location.href : ""
): Promise<GeneratedPressCards> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const img = await loadCoverImage(release.coverUrl);

  // 1. Clean 1080x1080 key art / DSP cover
  const sqCanvas = document.createElement("canvas");
  sqCanvas.width = 1080;
  sqCanvas.height = 1080;
  const sqCtx = sqCanvas.getContext("2d")!;
  sqCtx.fillStyle = "#080808";
  sqCtx.fillRect(0, 0, 1080, 1080);
  if (img) {
    drawImageCover(sqCtx, img, 0, 0, 1080, 1080);
  }

  const youtubeDataUrl = renderYouTubeCard(release, img, options);
  const storyDataUrl = renderStoryCard(release, img, options);

  return {
    squareDataUrl: sqCanvas.toDataURL("image/png"),
    youtubeDataUrl,
    storyDataUrl,
    pressSheetText: buildPressSheetText(release),
    embedHtml: buildEmbedSnippet(release, pageUrl),
    configJson: JSON.stringify(release, null, 2),
  };
}

function dataUrlToBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(",");
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadPressKitZip(
  release: ReleaseItem,
  cards: GeneratedPressCards,
  pageUrl: string
): Promise<void> {
  const zip = new JSZip();
  const folderName = `the-moon-devs-${release.slug}-press-kit`;
  const folder = zip.folder(folderName);
  if (!folder) return;

  folder.file("cover-square-1080.png", dataUrlToBase64(cards.squareDataUrl), { base64: true });
  folder.file("youtube-thumbnail-16x9.png", dataUrlToBase64(cards.youtubeDataUrl), {
    base64: true,
  });
  folder.file("social-story-9x16.png", dataUrlToBase64(cards.storyDataUrl), { base64: true });
  folder.file("press-sheet.txt", cards.pressSheetText || buildPressSheetText(release));
  folder.file("embed-card.html", cards.embedHtml || buildEmbedSnippet(release, pageUrl));
  folder.file("release-config.json", cards.configJson || JSON.stringify(release, null, 2));

  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${folderName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
