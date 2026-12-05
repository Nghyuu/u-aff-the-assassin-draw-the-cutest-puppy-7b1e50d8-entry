// Draw the Cutest Puppy — a tiny software rasterizer that paints one cartoon
// puppy, pixel by pixel, entirely in code. Node stdlib only, no network, no
// assets: every shape below is computed and filled by the helpers in this file.
//
// The picture is rendered at 3x (3072x3072) into an RGBA buffer and then
// box-downsampled to 1024x1024, which gives smooth anti-aliased edges. The
// PNG is encoded by hand: zlib deflate plus manual IHDR / IDAT / IEND chunks.

import { mkdirSync, writeFileSync, chmodSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const SS = 3; // supersample factor
const SW = W * SS;
const SH = H * SS;

// ---------------------------------------------------------------------------
// Colour helpers. A colour is [r, g, b, a] with 0..255 channels.
// ---------------------------------------------------------------------------
type RGBA = [number, number, number, number];

function rgb(r: number, g: number, b: number): RGBA {
  return [r, g, b, 255];
}

function rgba(r: number, g: number, b: number, a: number): RGBA {
  return [r, g, b, a];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function mix(c1: RGBA, c2: RGBA, t: number): RGBA {
  return [
    Math.round(lerp(c1[0], c2[0], t)),
    Math.round(lerp(c1[1], c2[1], t)),
    Math.round(lerp(c1[2], c2[2], t)),
    Math.round(lerp(c1[3], c2[3], t)),
  ];
}

// ---------------------------------------------------------------------------
// The canvas: one big RGBA buffer at supersampled resolution.
// ---------------------------------------------------------------------------
const buf = new Uint8Array(SW * SH * 4);

function blend(px: number, c: RGBA): void {
  const a = c[3] / 255;
  if (a <= 0) return;
  const i = px * 4;
  if (a >= 1) {
    buf[i] = c[0];
    buf[i + 1] = c[1];
    buf[i + 2] = c[2];
    buf[i + 3] = 255;
    return;
  }
  const inv = 1 - a;
  buf[i] = Math.round(c[0] * a + buf[i] * inv);
  buf[i + 1] = Math.round(c[1] * a + buf[i + 1] * inv);
  buf[i + 2] = Math.round(c[2] * a + buf[i + 2] * inv);
  buf[i + 3] = 255;
}

function setPx(x: number, y: number, c: RGBA): void {
  if (x < 0 || y < 0 || x >= SW || y >= SH) return;
  blend(y * SW + x, c);
}

// ---------------------------------------------------------------------------
// Filled shapes. All coordinates are in final 1024-space and get scaled by SS.
// ---------------------------------------------------------------------------
function fillRect(x0: number, y0: number, x1: number, y1: number, c: RGBA): void {
  const X0 = Math.max(0, Math.floor(x0 * SS));
  const Y0 = Math.max(0, Math.floor(y0 * SS));
  const X1 = Math.min(SW, Math.ceil(x1 * SS));
  const Y1 = Math.min(SH, Math.ceil(y1 * SS));
  for (let y = Y0; y < Y1; y++) {
    for (let x = X0; x < X1; x++) blend(y * SW + x, c);
  }
}

function fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGBA): void {
  const X0 = Math.max(0, Math.floor((cx - rx) * SS));
  const X1 = Math.min(SW - 1, Math.ceil((cx + rx) * SS));
  const Y0 = Math.max(0, Math.floor((cy - ry) * SS));
  const Y1 = Math.min(SH - 1, Math.ceil((cy + ry) * SS));
  const scx = cx * SS;
  const scy = cy * SS;
  const srx = rx * SS;
  const sry = ry * SS;
  for (let y = Y0; y <= Y1; y++) {
    const dy = (y + 0.5 - scy) / sry;
    const dy2 = dy * dy;
    if (dy2 > 1) continue;
    const half = srx * Math.sqrt(1 - dy2);
    const xa = Math.max(0, Math.ceil(scx - half));
    const xb = Math.min(SW - 1, Math.floor(scx + half));
    for (let x = xa; x <= xb; x++) blend(y * SW + x, c);
  }
}

function fillCircle(cx: number, cy: number, r: number, c: RGBA): void {
  fillEllipse(cx, cy, r, r, c);
}

// Rotated ellipse: test each pixel of the bounding box against the rotated
// ellipse equation. Used for floppy ears, paws and the tail.
function fillEllipseRot(
  cx: number, cy: number, rx: number, ry: number, angleDeg: number, c: RGBA,
): void {
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const R = Math.max(rx, ry);
  const X0 = Math.max(0, Math.floor((cx - R) * SS));
  const X1 = Math.min(SW - 1, Math.ceil((cx + R) * SS));
  const Y0 = Math.max(0, Math.floor((cy - R) * SS));
  const Y1 = Math.min(SH - 1, Math.ceil((cy + R) * SS));
  const scx = cx * SS;
  const scy = cy * SS;
  const srx = rx * SS;
  const sry = ry * SS;
  for (let y = Y0; y <= Y1; y++) {
    for (let x = X0; x <= X1; x++) {
      const dx = x + 0.5 - scx;
      const dy = y + 0.5 - scy;
      const u = (dx * cos + dy * sin) / srx;
      const v = (-dx * sin + dy * cos) / sry;
      if (u * u + v * v <= 1) blend(y * SW + x, c);
    }
  }
}

// Scanline polygon fill (even-odd), for the nose, tongue, tail and hearts.
function fillPoly(points: Array<[number, number]>, c: RGBA): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of points) {
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const Y0 = Math.max(0, Math.floor(minY * SS));
  const Y1 = Math.min(SH - 1, Math.ceil(maxY * SS));
  const n = points.length;
  for (let y = Y0; y <= Y1; y++) {
    const yc = (y + 0.5) / SS;
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[(i + 1) % n];
      if ((y1 <= yc && y2 > yc) || (y2 <= yc && y1 > yc)) {
        xs.push(x1 + ((yc - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] * SS));
      const xb = Math.min(SW - 1, Math.floor(xs[k + 1] * SS));
      for (let x = xa; x <= xb; x++) blend(y * SW + x, c);
    }
  }
}

// A thick line drawn as a chain of small circles — used for the smile, the
// tail curve and the ball's seam.
function strokeLine(
  x0: number, y0: number, x1: number, y1: number, width: number, c: RGBA,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist * 2));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fillCircle(x0 + dx * t, y0 + dy * t, width / 2, c);
  }
}

// Quadratic bezier stroke, built on the same circle-chain trick.
function strokeCurve(
  x0: number, y0: number, cx: number, cy: number, x1: number, y1: number,
  width: number, c: RGBA,
): void {
  const steps = 60;
  let px = x0;
  let py = y0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    strokeLine(px, py, x, y, width, c);
    px = x;
    py = y;
  }
}

// A heart built from two circles and a triangle, in one fill colour.
function fillHeart(cx: number, cy: number, s: number, c: RGBA): void {
  fillCircle(cx - s * 0.32, cy - s * 0.18, s * 0.36, c);
  fillCircle(cx + s * 0.32, cy - s * 0.18, s * 0.36, c);
  fillPoly(
    [
      [cx - s * 0.62, cy - s * 0.05],
      [cx + s * 0.62, cy - s * 0.05],
      [cx, cy + s * 0.72],
    ],
    c,
  );
}

// ---------------------------------------------------------------------------
// Downsample the 3x buffer to 1024x1024 and encode a PNG by hand.
// ---------------------------------------------------------------------------
function downsample(): Uint8Array {
  const out = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const i = ((y * SS + sy) * SW + (x * SS + sx)) * 4;
          r += buf[i];
          g += buf[i + 1];
          b += buf[i + 2];
        }
      }
      const o = (y * W + x) * 3;
      const n = SS * SS;
      out[o] = Math.round(r / n);
      out[o + 1] = Math.round(g / n);
      out[o + 2] = Math.round(b / n);
    }
  }
  return out;
}

function crc32(data: Uint8Array): number {
  let table = (crc32 as unknown as { t?: Int32Array }).t;
  if (!table) {
    table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
    (crc32 as unknown as { t?: Int32Array }).t = table;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcData = new Uint8Array(4 + data.length);
  crcData.set(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc32(crcData));
  return out;
}

function encodePNG(rgbData: Uint8Array): Uint8Array {
  // One filter byte (0 = none) per scanline, then zlib-deflate the lot.
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(rgbData.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });

  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, W);
  v.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2 = truecolour RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((s, p) => s + p.length, 0);
  const png = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    png.set(p, off);
    off += p.length;
  }
  return png;
}

// ---------------------------------------------------------------------------
// The palette: warm cream, honey gold and soft brown, on a peachy sky.
// ---------------------------------------------------------------------------
const SKY_TOP = rgb(255, 214, 178);
const SKY_MID = rgb(255, 233, 205);
const SKY_BOT = rgb(255, 246, 228);
const GRASS = rgb(178, 214, 158);
const GRASS_DARK = rgb(148, 196, 128);
const CLOUD = rgba(255, 255, 255, 235);
const SUN = rgb(255, 196, 92);
const SUN_GLOW = rgba(255, 205, 110, 90);

const FUR = rgb(244, 196, 128); // honey gold
const FUR_LIGHT = rgb(252, 222, 168); // cream belly / muzzle
const FUR_DARK = rgb(196, 138, 78); // ear brown
const FUR_DEEP = rgb(150, 100, 52); // outline brown
const EAR_INNER = rgb(224, 164, 104);
const NOSE = rgb(74, 52, 44);
const MOUTH = rgb(120, 74, 58);
const TONGUE = rgb(244, 130, 138);
const TONGUE_DARK = rgb(226, 102, 116);
const BLUSH = rgba(244, 150, 140, 150);
const EYE_WHITE = rgb(255, 255, 255);
const IRIS = rgb(84, 58, 36);
const PUPIL = rgb(28, 18, 12);
const HIGHLIGHT = rgb(255, 255, 255);
const BALL_RED = rgb(232, 84, 84);
const BALL_CREAM = rgb(255, 240, 220);
const HEART_PINK = rgb(244, 130, 158);
const SHADOW = rgba(120, 80, 50, 70);

// A soft outline: draw a shape a touch bigger in the outline colour first.
function outlineCircle(cx: number, cy: number, r: number, c: RGBA, w: number): void {
  fillCircle(cx, cy, r + w, c);
}
function outlineEllipse(cx: number, cy: number, rx: number, ry: number, c: RGBA, w: number): void {
  fillEllipse(cx, cy, rx + w, ry + w, c);
}

// One big glossy eye: white, brown iris, dark pupil, two sparkle dots.
function drawEye(cx: number, cy: number, r: number): void {
  fillCircle(cx, cy, r + 4, FUR_DEEP);
  fillCircle(cx, cy, r, EYE_WHITE);
  fillCircle(cx, cy + 2, r * 0.62, IRIS);
  fillCircle(cx, cy + 3, r * 0.36, PUPIL);
  fillCircle(cx - r * 0.28, cy - r * 0.32, r * 0.22, HIGHLIGHT);
  fillCircle(cx + r * 0.3, cy + r * 0.34, r * 0.1, HIGHLIGHT);
}

// A soft cloud: a few overlapping circles, slightly transparent.
function drawCloud(cx: number, cy: number, s: number): void {
  fillEllipse(cx, cy, s * 1.4, s * 0.55, CLOUD);
  fillCircle(cx - s * 0.7, cy - s * 0.1, s * 0.5, CLOUD);
  fillCircle(cx + s * 0.1, cy - s * 0.35, s * 0.62, CLOUD);
  fillCircle(cx + s * 0.8, cy - s * 0.05, s * 0.45, CLOUD);
}

// ---------------------------------------------------------------------------
// The scene, painted back to front.
// ---------------------------------------------------------------------------
function drawScene(): void {
  // Sky: a gentle vertical gradient, peach at the top fading to warm cream.
  for (let y = 0; y < 1024; y++) {
    const t = y / 1023;
    const c = t < 0.5 ? mix(SKY_TOP, SKY_MID, t * 2) : mix(SKY_MID, SKY_BOT, (t - 0.5) * 2);
    fillRect(0, y, 1024, y + 1, c);
  }

  // Sun glow and sun, top right; a couple of clouds drifting past.
  fillCircle(872, 128, 120, SUN_GLOW);
  fillCircle(872, 128, 66, SUN_GLOW);
  fillCircle(872, 128, 52, SUN);
  fillCircle(856, 112, 12, rgb(255, 226, 150));
  drawCloud(180, 150, 52);
  drawCloud(300, 96, 36);
  drawCloud(700, 210, 30);

  // Rolling grass hill along the bottom, with a darker strip for depth.
  fillEllipse(512, 1180, 900, 330, GRASS);
  fillEllipse(512, 1150, 900, 300, GRASS_DARK);
  fillEllipse(512, 1170, 900, 300, GRASS);

  // Tiny flowers sprinkled on the grass, well clear of the puppy.
  const flowers: Array<[number, number, RGBA]> = [
    [96, 900, rgb(255, 255, 255)],
    [150, 940, rgb(244, 130, 158)],
    [905, 905, rgb(255, 255, 255)],
    [935, 950, rgb(244, 130, 158)],
    [60, 980, rgb(255, 210, 110)],
    [960, 990, rgb(255, 210, 110)],
  ];
  for (const [fx, fy, fc] of flowers) {
    fillCircle(fx, fy, 7, fc);
    fillCircle(fx, fy, 3, rgb(255, 196, 60));
  }

  // Soft ground shadow under the puppy.
  fillEllipse(512, 918, 300, 42, SHADOW);

  // ---- The puppy ----
  // Tail, wagging up behind the body on the right: a thick curve with a
  // rounded cream tip, drawn before the body so its base tucks behind it.
  strokeCurve(700, 770, 778, 724, 806, 640, 34, FUR_DEEP);
  strokeCurve(700, 770, 778, 724, 806, 640, 26, FUR);
  fillCircle(808, 634, 18, FUR_LIGHT);

  // Body: a plump sitting shape, cream chest in front.
  outlineEllipse(512, 760, 218, 178, FUR_DEEP, 6);
  fillEllipse(512, 760, 218, 178, FUR);
  fillEllipse(512, 790, 150, 130, FUR_LIGHT);

  // Back paws peeking out at the sides of the body.
  fillEllipse(330, 902, 62, 30, FUR);
  fillEllipse(694, 902, 62, 30, FUR);
  strokeLine(330, 878, 330, 902, 4, FUR_DEEP);
  strokeLine(694, 878, 694, 902, 4, FUR_DEEP);

  // Front paws, planted side by side in front of the chest.
  outlineEllipse(448, 896, 58, 40, FUR_DEEP, 5);
  fillEllipse(448, 896, 58, 40, FUR_LIGHT);
  outlineEllipse(576, 896, 58, 40, FUR_DEEP, 5);
  fillEllipse(576, 896, 58, 40, FUR_LIGHT);
  strokeLine(448, 862, 448, 890, 4, FUR_DEEP);
  strokeLine(576, 862, 576, 890, 4, FUR_DEEP);

  // Floppy ears first, so the head overlaps their tops.
  fillEllipseRot(316, 420, 62, 128, 24, FUR_DEEP);
  fillEllipseRot(316, 428, 52, 112, 24, FUR_DARK);
  fillEllipseRot(318, 452, 30, 78, 24, EAR_INNER);
  fillEllipseRot(708, 420, 62, 128, -24, FUR_DEEP);
  fillEllipseRot(708, 428, 52, 112, -24, FUR_DARK);
  fillEllipseRot(706, 452, 30, 78, -24, EAR_INNER);

  // Head: one big round shape, with a lighter patch on the forehead.
  outlineCircle(512, 470, 212, FUR_DEEP, 6);
  fillCircle(512, 470, 212, FUR);
  fillEllipse(512, 330, 92, 62, FUR_LIGHT);

  // Blush cheeks, soft and pink.
  fillEllipse(348, 560, 44, 26, BLUSH);
  fillEllipse(676, 560, 44, 26, BLUSH);

  // Eyes: huge, round and glossy, the heart of the aww.
  drawEye(420, 452, 54);
  drawEye(604, 452, 54);

  // Muzzle: two cream puffs joined in the middle.
  fillEllipse(462, 560, 62, 46, FUR_LIGHT);
  fillEllipse(562, 560, 62, 46, FUR_LIGHT);

  // Nose: a soft rounded triangle, with a little shine.
  fillPoly(
    [
      [478, 528],
      [546, 528],
      [512, 566],
    ],
    NOSE,
  );
  fillEllipse(512, 540, 30, 10, NOSE);
  fillEllipse(496, 536, 9, 5, rgba(255, 255, 255, 200));

  // Mouth: a gentle "w" curve from the nose down, plus a happy open smile
  // with the tongue peeking out below it.
  strokeCurve(512, 566, 486, 596, 462, 588, 6, MOUTH);
  strokeCurve(512, 566, 538, 596, 562, 588, 6, MOUTH);
  fillEllipse(512, 632, 40, 28, MOUTH);
  fillEllipse(512, 628, 30, 20, TONGUE);
  fillEllipse(512, 620, 17, 9, TONGUE_DARK);

  // ---- Props: a little red ball and floating hearts ----
  // Red ball with a cream stripe, resting on the grass to the left.
  fillCircle(196, 872, 62, FUR_DEEP);
  fillCircle(196, 872, 56, BALL_RED);
  fillEllipse(196, 872, 56, 20, BALL_CREAM);
  fillEllipse(178, 850, 16, 9, rgba(255, 255, 255, 220));
  fillEllipse(196, 928, 52, 10, SHADOW);

  // Hearts drifting up around the puppy, small and pink.
  fillHeart(150, 300, 34, HEART_PINK);
  fillHeart(872, 330, 28, HEART_PINK);
  fillHeart(838, 520, 20, rgba(244, 130, 158, 200));
  fillHeart(178, 520, 20, rgba(244, 130, 158, 200));
}

// ---------------------------------------------------------------------------
// Entry point: render, encode, write only entry.png into $MAKEFUN_OUTPUT_DIR.
// ---------------------------------------------------------------------------
function main(): void {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR;
  if (!outDir) {
    throw new Error("MAKEFUN_OUTPUT_DIR is not set");
  }
  drawScene();
  const rgbData = downsample();
  const png = encodePNG(rgbData);
  mkdirSync(outDir, { recursive: true });
  const outPath = `${outDir}/entry.png`;
  writeFileSync(outPath, png);
  try {
    chmodSync(outPath, 0o644);
  } catch {
    // The file is already written; a chmod failure must not fail the run.
  }
}

main();
