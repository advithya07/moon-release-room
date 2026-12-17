import JSZip from "jszip";
import type { ReleaseItem } from "../types/release";
import { buildEmbedSnippet, formatAttributionText } from "./shareState";

export interface GeneratedPressCards {
  squareDataUrl: string;
  youtubeDataUrl: string;
  storyDataUrl: string;
}

function loadCoverImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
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
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number
) {
  const ir = img.width / img.height;
  const dr = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;

  if (ir > dr) {
    sw = img.height * dr;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / dr;
    sy = (img.height - sh) / 2;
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
}

export async function renderPressCards(release: ReleaseItem): Promise<GeneratedPressCards> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const img = await loadCoverImage(release.coverUrl);

  // 1. Square 1080x1080 cover
  const sqCanvas = document.createElement("canvas");
  sqCanvas.width = 1080;
  sqCanvas.height = 1080;
  const sqCtx = sqCanvas.getContext("2d")!;
  sqCtx.fillStyle = "#000000";
  sqCtx.fillRect(0, 0, 1080, 1080);
  if (img) {
    drawImageCover(sqCtx, img, 0, 0, 1080, 1080);
  }

  // 2. YouTube 16:9 thumbnail (1280x720)
  const ytCanvas = document.createElement("canvas");
  ytCanvas.width = 1280;
  ytCanvas.height = 720;
  const yt = ytCanvas.getContext("2d")!;
  yt.fillStyle = "#000000";
  yt.fillRect(0, 0, 1280, 720);

  // Artwork card on right
  yt.save();
  drawRoundedRect(yt, 668, 68, 548, 584, 28);
  yt.clip();
  if (img) {
    drawImageCover(yt, img, 668, 68, 548, 584);
  } else {
    yt.fillStyle = "#141414";
    yt.fillRect(668, 68, 548, 584);
  }
  yt.restore();
  yt.strokeStyle = "rgba(255, 255, 255, 0.28)";
  yt.lineWidth = 2;
  drawRoundedRect(yt, 668, 68, 548, 584, 28);
  yt.stroke();

  // Left monochrome editorial column
  yt.fillStyle = "rgba(255, 255, 255, 0.65)";
  yt.font = "500 18px system-ui, -apple-system, sans-serif";
  yt.fillText(`${release.catalogNo}  ·  ${release.kind.toUpperCase()}`, 68, 120);

  yt.fillStyle = "#FFFFFF";
  yt.font = '400 84px "Instrument Serif", Georgia, serif';
  const ytTitleLines = wrapLines(yt, release.title, 550, 3);
  drawSerifTitleLines(yt, ytTitleLines, release.italicWord, 68, 224, 86, 84);

  yt.fillStyle = "rgba(255, 255, 255, 0.72)";
  yt.font = "400 24px system-ui, -apple-system, sans-serif";
  const ytSubLines = wrapLines(yt, release.subtitle, 530, 3);
  const ytSubStartY = 224 + ytTitleLines.length * 86 + 12;
  ytSubLines.forEach((line, i) => {
    yt.fillText(line, 68, ytSubStartY + i * 34);
  });

  yt.strokeStyle = "rgba(255, 255, 255, 0.16)";
  yt.lineWidth = 1.5;
  yt.beginPath();
  yt.moveTo(68, 594);
  yt.lineTo(610, 594);
  yt.stroke();

  yt.fillStyle = "rgba(255, 255, 255, 0.9)";
  yt.font = "500 18px system-ui, -apple-system, sans-serif";
  yt.fillText(`THE MOON DEVS  ·  ${release.runtimeLabel}  ·  ${release.audio.bpm} BPM`, 68, 634);

  // 3. Story 9:16 card (1080x1920)
  const stCanvas = document.createElement("canvas");
  stCanvas.width = 1080;
  stCanvas.height = 1920;
  const st = stCanvas.getContext("2d")!;
  st.fillStyle = "#000000";
  st.fillRect(0, 0, 1080, 1920);

  st.fillStyle = "rgba(255, 255, 255, 0.65)";
  st.font = "500 24px system-ui, -apple-system, sans-serif";
  st.fillText(`${release.catalogNo}  ·  ${release.kind.toUpperCase()}`, 88, 132);

  st.save();
  drawRoundedRect(st, 88, 184, 904, 904, 34);
  st.clip();
  if (img) {
    drawImageCover(st, img, 88, 184, 904, 904);
  } else {
    st.fillStyle = "#141414";
    st.fillRect(88, 184, 904, 904);
  }
  st.restore();
  st.strokeStyle = "rgba(255, 255, 255, 0.28)";
  st.lineWidth = 3;
  drawRoundedRect(st, 88, 184, 904, 904, 34);
  st.stroke();

  st.fillStyle = "#FFFFFF";
  st.font = '400 104px "Instrument Serif", Georgia, serif';
  const stTitleLines = wrapLines(st, release.title, 904, 2);
  drawSerifTitleLines(st, stTitleLines, release.italicWord, 88, 1218, 106, 104);

  st.fillStyle = "rgba(255, 255, 255, 0.76)";
  st.font = "400 32px system-ui, -apple-system, sans-serif";
  const stSubLines = wrapLines(st, release.subtitle, 904, 2);
  const stSubStartY = 1218 + stTitleLines.length * 106 + 18;
  stSubLines.forEach((line, i) => {
    st.fillText(line, 88, stSubStartY + i * 44);
  });

  st.fillStyle = "rgba(255, 255, 255, 0.6)";
  st.font = "400 26px system-ui, -apple-system, sans-serif";
  const stLogLines = wrapLines(st, release.logline, 904, 3);
  const stLogStartY = stSubStartY + stSubLines.length * 44 + 34;
  stLogLines.forEach((line, i) => {
    st.fillText(line, 88, stLogStartY + i * 38);
  });

  // Solid white pill footer
  st.fillStyle = "#FFFFFF";
  drawRoundedRect(st, 88, 1712, 904, 94, 47);
  st.fill();
  st.fillStyle = "#000000";
  st.font = "500 24px system-ui, -apple-system, sans-serif";
  st.fillText(`OUT NOW  ·  THE MOON DEVS  ·  ${release.aspectLabel}`, 140, 1767);

  return {
    squareDataUrl: sqCanvas.toDataURL("image/png"),
    youtubeDataUrl: ytCanvas.toDataURL("image/png"),
    storyDataUrl: stCanvas.toDataURL("image/png"),
  };
}

function dataUrlToBase64(dataUrl: string): string {
  const idx = dataUrl.indexOf(",");
  return idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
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

  const linksBlock = Object.entries(release.links)
    .filter(([, url]) => Boolean(url))
    .map(([platform, url]) => `${platform}: ${url}`)
    .join("\n");

  const pressText = [
    formatAttributionText(release),
    "",
    "LOGLINE",
    release.logline,
    "",
    "LINKS",
    linksBlock || "Official Studio Premiere",
  ].join("\n");

  folder.file("press-sheet.txt", pressText);
  folder.file("embed-card.html", buildEmbedSnippet(release, pageUrl));
  folder.file("release-config.json", JSON.stringify(release, null, 2));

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
