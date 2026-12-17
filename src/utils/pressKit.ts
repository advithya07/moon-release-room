import JSZip from "jszip";
import type { ReleaseItem } from "../types/release";
import { buildEmbedSnippet, formatAttributionText } from "./shareState";

export type PressCardLayout = "bleed" | "plate";
export type PressCardStamp = "OUT NOW" | "PREMIERE" | "STUDIO CUT" | "OST";

export interface PressKitOptions {
  layout: PressCardLayout;
  stamp: PressCardStamp;
  showFrame: boolean;
}

export const DEFAULT_PRESS_KIT_OPTIONS: PressKitOptions = {
  layout: "bleed",
  stamp: "OUT NOW",
  showFrame: true,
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
  const existing = cachedImages.get(src);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return Promise.resolve(existing);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      cachedImages.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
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
  // Overscan by 12% so blur edges never vignette inward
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

  if (options.layout === "bleed") {
    ctx.fillStyle = "#060606";
    ctx.fillRect(0, 0, w, h);
    if (img) {
      drawImageCover(ctx, img, 0, 0, w, h, 0.64, 0.48);
    }

    // Directional editorial scrim: keeps right side luminous while anchoring left typography
    const hScrim = ctx.createLinearGradient(0, 0, w, 0);
    hScrim.addColorStop(0, "rgba(0, 0, 0, 0.90)");
    hScrim.addColorStop(0.38, "rgba(0, 0, 0, 0.72)");
    hScrim.addColorStop(0.64, "rgba(0, 0, 0, 0.24)");
    hScrim.addColorStop(1, "rgba(0, 0, 0, 0.34)");
    ctx.fillStyle = hScrim;
    ctx.fillRect(0, 0, w, h);

    const vScrim = ctx.createLinearGradient(0, 0, 0, h);
    vScrim.addColorStop(0, "rgba(0, 0, 0, 0.46)");
    vScrim.addColorStop(0.3, "rgba(0, 0, 0, 0)");
    vScrim.addColorStop(0.66, "rgba(0, 0, 0, 0.14)");
    vScrim.addColorStop(1, "rgba(0, 0, 0, 0.84)");
    ctx.fillStyle = vScrim;
    ctx.fillRect(0, 0, w, h);

    applyFilmGrain(ctx, w, h);
    if (options.showFrame) {
      applyEditorialFrame(ctx, w, h, 26, 22);
    }

    // Header row
    drawMoonDevsMark(ctx, 64, 56, 26, "#FFFFFF");
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.font = "600 16px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    drawTrackedText(ctx, `THE MOON DEVS  ·  ${release.catalogNo}`, 102, 70, 1.5);

    drawGlassBadge(ctx, options.stamp, w - 64, 53, 14, 18, 34, 1.6);

    // Lower-left typographic anchor
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.font = "500 15px system-ui, -apple-system, sans-serif";
    drawTrackedText(ctx, release.kind.toUpperCase(), 64, 304, 1.8);

    ctx.fillStyle = "#FFFFFF";
    const { fontSize, lines } = fitSerifTitle(ctx, release.title, 620, 2, 108, 66);
    const titleLH = Math.round(fontSize * 0.98);
    drawSerifTitleLines(ctx, lines, release.italicWord, 64, 396, titleLH, fontSize);

    const subY = 396 + (lines.length - 1) * titleLH + 46;
    ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
    ctx.font = "400 24px system-ui, -apple-system, sans-serif";
    const subLines = wrapLines(ctx, release.subtitle, 580, 2);
    subLines.forEach((line, i) => {
      ctx.fillText(line, 64, subY + i * 33);
    });

    // Bottom telemetry rule + waveform signature
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, 594);
    ctx.lineTo(w - 64, 594);
    ctx.stroke();

    drawWaveformSignature(ctx, release, 64, 622, 136, 26, 22);
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    ctx.font = "500 17px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    drawTrackedText(
      ctx,
      `${release.runtimeLabel}  ·  ${release.audio.bpm} BPM  ·  ${release.audio.musicalKey.toUpperCase()}`,
      220,
      636,
      1.1
    );

    const leadCredit = release.credits[1] ?? release.credits[0];
    if (leadCredit) {
      const creditText = `${leadCredit.role.toUpperCase()} · ${leadCredit.name.toUpperCase()}`;
      ctx.font = "500 14px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
      const cw = measureTrackedText(ctx, creditText, 1.2);
      drawTrackedText(ctx, creditText, w - 64 - cw, 636, 1.2);
    }
  } else {
    // Archival Plate layout: atmospheric cover wash + framed square sleeve plate
    drawBlurredBackdrop(ctx, img, w, h);
    applyFilmGrain(ctx, w, h);
    if (options.showFrame) {
      applyEditorialFrame(ctx, w, h, 26, 22);
    }

    // Artwork plate on right with ambient elevation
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
    drawTrackedText(ctx, `THE MOON DEVS  ·  ${release.catalogNo}`, 98, 87, 1.4);

    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
    ctx.font = "500 14px system-ui, -apple-system, sans-serif";
    drawTrackedText(ctx, `${options.stamp}  ·  ${release.kind.toUpperCase()}`, 64, 212, 1.6);

    ctx.fillStyle = "#FFFFFF";
    const { fontSize, lines } = fitSerifTitle(ctx, release.title, 560, 3, 94, 62);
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

    drawWaveformSignature(ctx, release, 64, 600, 128, 24, 20);
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    ctx.font = "500 16px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    drawTrackedText(
      ctx,
      `${release.runtimeLabel}  ·  ${release.audio.bpm} BPM  ·  ${release.audio.musicalKey.toUpperCase()}`,
      212,
      613,
      1.0
    );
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

  if (options.layout === "bleed") {
    ctx.fillStyle = "#060606";
    ctx.fillRect(0, 0, w, h);
    if (img) {
      drawImageCover(ctx, img, 0, 0, w, h, 0.5, 0.42);
    }

    // Calibrated cinema vertical scrim: open window in upper-middle, deep editorial floor below
    const vScrim = ctx.createLinearGradient(0, 0, 0, h);
    vScrim.addColorStop(0, "rgba(0, 0, 0, 0.72)");
    vScrim.addColorStop(0.22, "rgba(0, 0, 0, 0.08)");
    vScrim.addColorStop(0.46, "rgba(0, 0, 0, 0.10)");
    vScrim.addColorStop(0.68, "rgba(0, 0, 0, 0.78)");
    vScrim.addColorStop(1, "rgba(0, 0, 0, 0.95)");
    ctx.fillStyle = vScrim;
    ctx.fillRect(0, 0, w, h);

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

    drawGlassBadge(ctx, `${release.catalogNo}  ·  ${options.stamp}`, w - 88, 90, 20, 24, 48, 1.8);

    // Bottom editorial poster stack
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.font = "500 22px system-ui, -apple-system, sans-serif";
    drawTrackedText(
      ctx,
      `${release.kind.toUpperCase()}  ·  ${release.releaseDate}`,
      88,
      1182,
      2.2
    );

    ctx.fillStyle = "#FFFFFF";
    const { fontSize, lines } = fitSerifTitle(ctx, release.title, 904, 2, 134, 82);
    const titleLH = Math.round(fontSize * 0.98);
    drawSerifTitleLines(ctx, lines, release.italicWord, 88, 1306, titleLH, fontSize);

    const subY = 1306 + (lines.length - 1) * titleLH + 58;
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

    // Hairline + Telemetry row
    ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(88, 1692);
    ctx.lineTo(w - 88, 1692);
    ctx.stroke();

    drawWaveformSignature(ctx, release, 88, 1734, 180, 34, 24);
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.font = "500 23px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    drawTrackedText(
      ctx,
      `${release.runtimeLabel}  ·  ${release.audio.bpm} BPM  ·  ${release.audio.musicalKey.toUpperCase()}`,
      292,
      1752,
      1.4
    );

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

    const footerLabel = `STREAM FILM & INTERACTIVE STEMS  ·  ${release.aspectLabel}`;
    ctx.font = "500 20px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
    const fw = measureTrackedText(ctx, footerLabel, 1.5);
    drawTrackedText(ctx, footerLabel, 88 + (pillW - fw) / 2, pillY + pillH / 2 + 1, 1.5);
  } else {
    // Archival Plate Story: blurred cover wash + crisp sleeve plate + balanced typography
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
    drawGlassBadge(ctx, `${release.catalogNo}  ·  ${options.stamp}`, w - 88, 90, 20, 24, 48, 1.8);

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
    const { fontSize, lines } = fitSerifTitle(ctx, release.title, 864, 2, 118, 76);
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

    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(108, 1692);
    ctx.lineTo(w - 108, 1692);
    ctx.stroke();

    drawWaveformSignature(ctx, release, 108, 1734, 170, 32, 22);
    ctx.fillStyle = "rgba(255, 255, 255, 0.90)";
    ctx.font = "500 22px system-ui, -apple-system, sans-serif";
    ctx.textBaseline = "middle";
    drawTrackedText(
      ctx,
      `${release.runtimeLabel}  ·  ${release.audio.bpm} BPM  ·  ${release.audio.musicalKey.toUpperCase()}`,
      302,
      1751,
      1.3
    );

    const footerLabel = `STREAM FILM & INTERACTIVE STEMS  ·  ${release.aspectLabel}`;
    ctx.font = "500 19px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.66)";
    drawTrackedText(ctx, footerLabel, 108, 1824, 1.4);
  }

  return canvas.toDataURL("image/png");
}

export function buildPressSheetText(release: ReleaseItem): string {
  const linksBlock = Object.entries(release.links)
    .filter(([, url]) => Boolean(url))
    .map(([platform, url]) => `${platform}: ${url}`)
    .join("\n");

  return [
    formatAttributionText(release),
    "",
    "LOGLINE",
    release.logline,
    "",
    "LINKS",
    linksBlock || "Official Studio Premiere",
  ].join("\n");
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

  // 1. Clean 1080x1080 DSP cover artwork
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
