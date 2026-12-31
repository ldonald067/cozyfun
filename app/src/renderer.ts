import type { SandboxEngine } from "./engine";
import { CELL_STRIDE, MATERIAL } from "./materials";
import { castLight, layLight, type LightField } from "./rendering/castLight";
import { readU16 } from "./rendering/cells";
import type { Rgb } from "./rendering/color";
import { colorForCell, glowColorFor, glowIntensity, hasGlow } from "./rendering/materialColor";
import { paintNightWash } from "./rendering/nightWash";
import { crustHeat } from "./rendering/freshCrust";
import { drawDust, noteLandings } from "./rendering/landingDust";
import { drawPlumes, isVapor } from "./rendering/plume";
import { airColor } from "./rendering/shapeLanguage";
import { drawWake, leavesWake } from "./rendering/wakes";

type RenderTargets = {
  base: HTMLCanvasElement;
  glow: HTMLCanvasElement;
  motes: HTMLCanvasElement;
  /** Shown instead of `base` under the "smooth" board fit (rendering/pixelFit.ts); hidden otherwise. */
  display?: HTMLCanvasElement | null;
};

// New rock hazes the water round it while it is hot, in the red of lava seen through steam.
const CRUST_HAZE = [255, 96, 32];

// Dust hangs in the light of the fire that threw it up. Unlit it is a little dim, so the light shows.
const litDust = (value: number, light: number) => Math.min(255, value * (0.86 + light * 0.5) + light * 26);

export function renderSandbox(engine: SandboxEngine, targets: RenderTargets, time: number) {
  const width = engine.width();
  const height = engine.height();
  ensureCanvasSize(targets.base, width, height);
  ensureCanvasSize(targets.glow, width, height);
  ensureCanvasSize(targets.motes, targets.motes.clientWidth || 800, targets.motes.clientHeight || 500);

  // Open air is left clear, so the night wash behind the board shows through it.
  const baseCtx = targets.base.getContext("2d", { alpha: true });
  const glowCtx = targets.glow.getContext("2d", { alpha: true });
  if (!baseCtx || !glowCtx) return;

  const cells = engine.getCellBytes();
  const base = baseCtx.createImageData(width, height);
  const glow = glowCtx.createImageData(width, height);
  const lights: number[] = [];
  const vapors: number[] = [];

  for (let i = 0; i < width * height; i++) {
    const x = i % width;
    const y = Math.floor(i / width);
    const cellOffset = i * CELL_STRIDE;
    const kind = cells[cellOffset];
    const variant = cells[cellOffset + 1];
    const age = readU16(cells, cellOffset + 2);
    const energy = readU16(cells, cellOffset + 4);
    const flags = readU16(cells, cellOffset + 6);
    const pixelOffset = i * 4;
    if (kind === MATERIAL.Empty) {
      const air = airColor(cells, width, height, x, y, time);
      base.data[pixelOffset] = air[0];
      base.data[pixelOffset + 1] = air[1];
      base.data[pixelOffset + 2] = air[2];
      base.data[pixelOffset + 3] = air[3];
      continue;
    }
    if (isVapor(kind)) {
      vapors.push(i);
      continue;
    }
    if (leavesWake(kind, energy, age, flags)) lights.push(i);
    const color = colorForCell({ kind, variant, age, energy, flags, time, cells, width, height, x, y });

    base.data[pixelOffset] = color[0];
    base.data[pixelOffset + 1] = color[1];
    base.data[pixelOffset + 2] = color[2];
    base.data[pixelOffset + 3] = 255;

    if (hasGlow(kind, flags, energy, age)) {
      const intensity = glowIntensity(kind, energy, age, time);
      const glowColor = glowColorFor(kind, flags, energy, age);
      glow.data[pixelOffset] = glowColor[0];
      glow.data[pixelOffset + 1] = glowColor[1];
      glow.data[pixelOffset + 2] = glowColor[2];
      glow.data[pixelOffset + 3] = intensity;
    }
    const heat = kind === MATERIAL.Stone ? crustHeat(cells, width, height, x, y, variant, age, flags) : 0;
    if (heat > 0) {
      glow.data[pixelOffset] = CRUST_HAZE[0];
      glow.data[pixelOffset + 1] = CRUST_HAZE[1];
      glow.data[pixelOffset + 2] = CRUST_HAZE[2];
      glow.data[pixelOffset + 3] = 130 * heat * heat;
    }
  }

  const field = castLight(cells, width, height);
  layLight(field, cells, width, time, base.data);
  drawInAir(engine, cells, width, height, lights, field, time, base.data);
  drawPlumes(cells, width, height, vapors, engine.tickCount(), field, base.data);

  baseCtx.putImageData(base, 0, 0);
  glowCtx.clearRect(0, 0, width, height);
  glowCtx.putImageData(glow, 0, 0);
  // The base stays 220x140 for every reader (exports, QA, audits). Under the smooth fit it is
  // blown up nearest-neighbour to a whole multiple here, and the browser scales that down.
  const display = targets.display;
  if (display && !display.hidden) {
    const displayCtx = display.getContext("2d", { alpha: true });
    if (displayCtx) {
      displayCtx.imageSmoothingEnabled = false;
      displayCtx.clearRect(0, 0, display.width, display.height);
      displayCtx.drawImage(targets.base, 0, 0, display.width, display.height);
    }
  }
  drawMotes(targets.motes, time);
}

/**
 * Dust and streaks, once every cell is down. The stronger shows where two cross, and a cell is always
 * the stronger, so they are drawn into open air alone.
 */
function drawInAir(engine: SandboxEngine, cells: Uint8Array, width: number, height: number, lights: readonly number[], field: LightField | null, time: number, pixels: Uint8ClampedArray) {
  const paint = (x: number, y: number, color: Rgb, opacity: number) => {
    const at = (y * width + x) * 4;
    const alpha = Math.round(opacity * 255);
    if (alpha <= pixels[at + 3]) return;
    pixels[at] = color[0];
    pixels[at + 1] = color[1];
    pixels[at + 2] = color[2];
    pixels[at + 3] = alpha;
  };
  noteLandings(engine, engine.tickCount(), cells, width, height, lights, time);
  drawDust(cells, width, height, (x, y, color, opacity) => {
    const lit = (channel: number) => (field ? field.light[channel][(y + 1) * field.stride + x + 1] : 0);
    paint(x, y, [litDust(color[0], lit(0)), litDust(color[1], lit(1)), litDust(color[2], lit(2))], opacity);
  });
  for (const i of lights) drawWake(cells, width, height, i % width, Math.floor(i / width), time, paint);
}

/** The canvases a capture composites: the wash behind, the board's pixels, the glow over them. */
export type BoardLayers = { base: HTMLCanvasElement; glow: HTMLCanvasElement; wash: HTMLCanvasElement };

export type PostcardOptions = {
  sceneTitle: string;
  moodTitle: string;
  soundSource: string;
};

/**
 * Paint the night wash into the canvas behind the board, with `margin` cells of sky round it. It
 * is still, so this runs only when the frame needs more sky; `data-board` records where the board
 * sits in it, for captures that draw the two together.
 */
export function paintWashCanvas(canvas: HTMLCanvasElement, cols: number, rows: number, margin: number) {
  const wash = paintNightWash(cols, rows, margin);
  canvas.width = wash.width;
  canvas.height = wash.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;
  ctx.putImageData(new ImageData(wash.data, wash.width, wash.height), 0, 0);
  const { x, y, width, height } = wash.board;
  canvas.dataset.board = `${x},${y},${width},${height}`;
  canvas.dataset.margin = String(margin);
}

/** The board's part of the wash, into a capture's scene rectangle, under the base. */
function drawWash(ctx: CanvasRenderingContext2D, wash: HTMLCanvasElement, dx: number, dy: number, dw: number, dh: number) {
  const [x, y, width, height] = (wash.dataset.board ?? "").split(",").map(Number);
  if (!(width > 0 && height > 0)) return;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(wash, x, y, width, height, dx, dy, dw, dh);
  ctx.restore();
}

export async function exportPostcard(engine: SandboxEngine, layers: BoardLayers, options: PostcardOptions) {
  const { base, glow, wash } = layers;
  const scale = 3;
  const width = base.width * scale;
  const height = base.height * scale;
  const card = document.createElement("canvas");
  const margin = 80;
  const footerHeight = 190;
  card.width = width + margin * 2;
  card.height = height + margin + footerHeight;
  const ctx = card.getContext("2d");
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;

  const gradient = ctx.createLinearGradient(0, 0, card.width, card.height);
  gradient.addColorStop(0, "#0d121b");
  gradient.addColorStop(0.45, "#18202a");
  gradient.addColorStop(1, "#1f2830");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, card.width, card.height);

  ctx.fillStyle = "rgba(255, 224, 170, 0.08)";
  roundRect(ctx, margin - 22, margin - 22, width + 44, height + 44, 18);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 224, 170, 0.18)";
  ctx.stroke();
  drawWash(ctx, wash, margin, margin, width, height);
  ctx.drawImage(base, margin, margin, width, height);
  // Glow blooms additively over the base, matching the live .glow-canvas layer.
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.9;
  ctx.filter = "blur(6px)";
  ctx.drawImage(glow, margin, margin, width, height);
  ctx.restore();

  const footerY = margin + height + 48;
  ctx.fillStyle = "#f4dfb8";
  ctx.font = "600 30px Georgia, serif";
  drawFittedText(ctx, options.sceneTitle, margin, footerY, width);
  ctx.fillStyle = "#99b8c8";
  ctx.font = "18px system-ui, sans-serif";
  drawFittedText(ctx, `${options.moodTitle} / ${options.soundSource}`, margin, footerY + 32, width);
  ctx.fillStyle = "rgba(153, 184, 200, 0.82)";
  ctx.font = "15px system-ui, sans-serif";
  drawFittedText(ctx, `${engine.source.toUpperCase()} sim  |  tick ${engine.tickCount()}  |  ${dateStamp()}`, margin, footerY + 60, width);
  ctx.fillStyle = "rgba(255, 226, 177, 0.5)";
  ctx.font = "14px system-ui, sans-serif";
  ctx.fillText("cozy pixel sandbox", margin, footerY + 92);

  await downloadCanvas(card, `${exportSlug(options.sceneTitle)}-${dateStamp()}.png`, "image/png");
}

export async function exportClip(engine: SandboxEngine, layers: BoardLayers, options: PostcardOptions) {
  if (!("MediaRecorder" in window) || !("captureStream" in HTMLCanvasElement.prototype)) return false;

  const { base } = layers;
  const scale = 3;
  const canvas = document.createElement("canvas");
  canvas.width = base.width * scale;
  canvas.height = base.height * scale + 74;
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;

  const stream = canvas.captureStream(12);
  const mimeType = clipMimeType();
  let recorder: MediaRecorder;
  try {
    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    return false;
  }
  const chunks: BlobPart[] = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });

  const stopped = new Promise<Blob>((resolve) => {
    recorder.addEventListener(
      "stop",
      () => {
        stream.getTracks().forEach((track) => track.stop());
        resolve(new Blob(chunks, { type: "video/webm" }));
      },
      { once: true }
    );
  });

  const started = performance.now();
  const duration = 3200;
  recorder.start();

  await new Promise<void>((resolve) => {
    const draw = (time: number) => {
      drawClipFrame(ctx, canvas, layers, engine, options);
      if (time - started >= duration) {
        resolve();
        return;
      }
      requestAnimationFrame(draw);
    };
    requestAnimationFrame(draw);
  });

  recorder.stop();
  const blob = await stopped;
  if (blob.size === 0) return false;
  downloadBlob(blob, `${exportSlug(options.sceneTitle)}-${dateStamp()}.webm`);
  return true;
}

function clipMimeType() {
  return ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

async function downloadCanvas(canvas: HTMLCanvasElement, filename: string, type: string) {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type));
  if (!blob) return;
  downloadBlob(blob, filename);
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function drawClipFrame(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  { base, glow, wash }: BoardLayers,
  engine: SandboxEngine,
  options: PostcardOptions
) {
  const sceneHeight = canvas.height - 74;
  ctx.fillStyle = "#0d121b";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  drawWash(ctx, wash, 0, 0, canvas.width, sceneHeight);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(base, 0, 0, canvas.width, sceneHeight);
  // Glow blooms additively over the base, matching the live .glow-canvas layer.
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.9;
  ctx.filter = "blur(5px)";
  ctx.drawImage(glow, 0, 0, canvas.width, sceneHeight);
  ctx.restore();
  ctx.fillStyle = "rgba(13, 18, 27, 0.92)";
  ctx.fillRect(0, sceneHeight, canvas.width, 74);
  ctx.fillStyle = "#f4dfb8";
  ctx.font = "600 24px Georgia, serif";
  drawFittedText(ctx, options.sceneTitle, 24, sceneHeight + 31, canvas.width - 48);
  ctx.fillStyle = "#99b8c8";
  ctx.font = "15px system-ui, sans-serif";
  drawFittedText(ctx, `${options.moodTitle} - ${options.soundSource} - ${engine.source.toUpperCase()} sim - tick ${engine.tickCount()}`, 24, sceneHeight + 56, canvas.width - 48);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawFittedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  const suffix = "...";
  let fitted = text;
  while (fitted.length > 0 && ctx.measureText(`${fitted}${suffix}`).width > maxWidth) fitted = fitted.slice(0, -1);
  ctx.fillText(`${fitted}${suffix}`, x, y);
}

function ensureCanvasSize(canvas: HTMLCanvasElement, width: number, height: number) {
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function drawMotes(canvas: HTMLCanvasElement, time: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const width = canvas.clientWidth || 800;
  const height = canvas.clientHeight || 500;
  if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(dpr, dpr);
  for (let i = 0; i < 42; i++) {
    const x = ((i * 83 + time * 0.006 * (i % 5 + 1)) % (width + 80)) - 40;
    const y = (i * 47 + Math.sin(time * 0.001 + i) * 18) % height;
    const alpha = 0.08 + (i % 7) * 0.018;
    ctx.fillStyle = `rgba(246, 221, 168, ${alpha})`;
    ctx.fillRect(x, y, i % 3 === 0 ? 2 : 1, i % 4 === 0 ? 2 : 1);
  }
  ctx.restore();
}

function exportSlug(label: string) {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug ? `night-desk-terrarium-${slug}` : "night-desk-terrarium";
}

function dateStamp() {
  return new Date().toISOString().slice(0, 10);
}
