// "Puppy in a Teacup" — a tiny cream-and-tan puppy curled up inside an
// oversized pastel-blue teacup, drawn entirely with code.
// Pure TypeScript, Node stdlib only. Own rasterizer: ellipses, polygons,
// sampled quadratic-bezier paths, per-pixel alpha blending, 3x supersampling,
// box downsample to 1024x1024, hand-rolled PNG encoder (node:zlib).
import { writeFileSync, mkdirSync, chmodSync } from "node:fs";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const SS = 3;
const SW = W * SS;
const SH = H * SS;

const outDir = process.env.MAKEFUN_OUTPUT_DIR;
if (!outDir) throw new Error("MAKEFUN_OUTPUT_DIR is not set");
mkdirSync(outDir, { recursive: true });

type RGB = [number, number, number];
const buf = new Uint8ClampedArray(SW * SH * 4);

function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function mix(c1: RGB, c2: RGB, t: number): RGB {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}

// Blend one supersampled pixel over what is already there.
function setPx(x: number, y: number, r: number, g: number, b: number, a: number): void {
  if (x < 0 || y < 0 || x >= SW || y >= SH) return;
  const i = (y * SW + x) * 4;
  const ia = 1 - a;
  buf[i] = Math.round(r * a + buf[i] * ia);
  buf[i + 1] = Math.round(g * a + buf[i + 1] * ia);
  buf[i + 2] = Math.round(b * a + buf[i + 2] * ia);
  buf[i + 3] = 255;
}

// Fast opaque rectangle fill, coordinates in 1024-space.
function fillRectOpaque(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const xa = Math.max(0, Math.floor(x0 * SS));
  const xb = Math.min(SW - 1, Math.ceil(x1 * SS));
  const ya = Math.max(0, Math.floor(y0 * SS));
  const yb = Math.min(SH - 1, Math.ceil(y1 * SS));
  const r = Math.round(c[0]);
  const g = Math.round(c[1]);
  const b = Math.round(c[2]);
  for (let y = ya; y <= yb; y++) {
    let i = (y * SW + xa) * 4;
    for (let x = xa; x <= xb; x++) {
      buf[i] = r;
      buf[i + 1] = g;
      buf[i + 2] = b;
      buf[i + 3] = 255;
      i += 4;
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor((cx - rx) * SS));
  const x1 = Math.min(SW - 1, Math.ceil((cx + rx) * SS));
  const y0 = Math.max(0, Math.floor((cy - ry) * SS));
  const y1 = Math.min(SH - 1, Math.ceil((cy + ry) * SS));
  for (let y = y0; y <= y1; y++) {
    const ny = (y / SS - cy) / ry;
    for (let x = x0; x <= x1; x++) {
      const nx = (x / SS - cx) / rx;
      if (nx * nx + ny * ny <= 1) setPx(x, y, c[0], c[1], c[2], a);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  ellipse(cx, cy, r, r, c, a);
}

function ellipseRot(
  cx: number, cy: number, rx: number, ry: number, angDeg: number, c: RGB, a = 1,
): void {
  const ang = (angDeg * Math.PI) / 180;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const rad = Math.max(rx, ry);
  const x0 = Math.max(0, Math.floor((cx - rad) * SS));
  const x1 = Math.min(SW - 1, Math.ceil((cx + rad) * SS));
  const y0 = Math.max(0, Math.floor((cy - rad) * SS));
  const y1 = Math.min(SH - 1, Math.ceil((cy + rad) * SS));
  for (let y = y0; y <= y1; y++) {
    const dy = y / SS - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x / SS - cx;
      const nx = dx * cos + dy * sin;
      const ny = -dx * sin + dy * cos;
      const tx = nx / rx;
      const ty = ny / ry;
      if (tx * tx + ty * ty <= 1) setPx(x, y, c[0], c[1], c[2], a);
    }
  }
}

// Scanline polygon fill, points in 1024-space.
function poly(pts: [number, number][], c: RGB, a = 1): void {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minY = Math.min(minY, p[1]);
    maxY = Math.max(maxY, p[1]);
  }
  const y0 = Math.max(0, Math.floor(minY * SS));
  const y1 = Math.min(SH - 1, Math.ceil(maxY * SS));
  for (let y = y0; y <= y1; y++) {
    const yy = y / SS;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      if ((p1[1] <= yy && p2[1] > yy) || (p2[1] <= yy && p1[1] > yy)) {
        const t = (yy - p1[1]) / (p2[1] - p1[1]);
        xs.push(p1[0] + t * (p2[0] - p1[0]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] * SS));
      const xb = Math.min(SW - 1, Math.floor(xs[k + 1] * SS));
      for (let x = xa; x <= xb; x++) setPx(x, y, c[0], c[1], c[2], a);
    }
  }
}

function quad(
  p0: [number, number], p1: [number, number], p2: [number, number], n = 28,
): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

// Soft radial glow: concentric circles fading out. Kept deliberately faint so
// the warm wall gradient stays visible underneath.
function glow(cx: number, cy: number, r: number, c: RGB, aMax: number, steps = 7): void {
  for (let i = steps; i >= 1; i--) {
    const t = i / steps;
    circle(cx, cy, r * t, c, aMax * (1 - t) * 0.18);
  }
}

// ---------- palette ----------
const WALL_TOP: RGB = [250, 238, 216];
const WALL_BOT: RGB = [243, 219, 186];
const TABLE_TOP: RGB = [222, 178, 116];
const TABLE_BOT: RGB = [188, 138, 78];
const CUP: RGB = [152, 190, 224];
const CUP_DARK: RGB = [122, 160, 200];
const CUP_LIGHT: RGB = [186, 212, 238];
const CUP_IN: RGB = [253, 251, 247];
const SAUCER: RGB = [168, 204, 232];
const SAUCER_DARK: RGB = [128, 166, 206];
const CREAM: RGB = [246, 227, 194];
const CREAM_DARK: RGB = [232, 205, 160];
const TAN: RGB = [216, 168, 107];
const TAN_DARK: RGB = [192, 138, 78];
const DARK: RGB = [43, 33, 24];
const BLUSH: RGB = [244, 170, 160];
const WHITE: RGB = [255, 255, 255];
const GOLD: RGB = [240, 200, 110];

function wallColorAt(y: number): RGB {
  return mix(WALL_TOP, WALL_BOT, clamp(y / H, 0, 1));
}

// ---------- background: warm cream wall, soft window light, bokeh ----------
for (let y = 0; y < SH; y++) {
  const t = y / SH;
  const c = mix(WALL_TOP, WALL_BOT, t);
  fillRectOpaque(0, y / SS, W, y / SS + 1 / SS, c);
}
glow(180, 140, 360, WHITE, 0.4);
glow(880, 90, 240, [255, 244, 210], 0.3);
// Blurred bokeh dots in the background.
const bokeh: [number, number, number, number][] = [
  [120, 300, 26, 0.14], [210, 180, 16, 0.12], [900, 260, 30, 0.13],
  [830, 150, 14, 0.12], [60, 520, 18, 0.1], [960, 470, 20, 0.11],
  [300, 90, 12, 0.12], [700, 60, 18, 0.1], [950, 620, 14, 0.09],
];
for (const [bx, by, br, ba] of bokeh) glow(bx, by, br, GOLD, ba, 6);

// ---------- table ----------
for (let y = Math.floor(770 * SS); y < SH; y++) {
  const t = (y / SS - 770) / (H - 770);
  const c = mix(TABLE_TOP, TABLE_BOT, clamp(t, 0, 1));
  fillRectOpaque(0, y / SS, W, y / SS + 1 / SS, c);
}
fillRectOpaque(0, 770, W, 776, [238, 200, 140]);

// ---------- shadow under the saucer ----------
ellipse(512, 892, 360, 42, [90, 60, 30], 0.16);

// ---------- saucer ----------
ellipse(512, 838, 342, 82, SAUCER_DARK, 1);
ellipse(512, 832, 328, 74, SAUCER, 1);
ellipse(512, 830, 252, 52, CUP_LIGHT, 1);
ellipse(512, 830, 236, 44, [214, 231, 244], 1);

// ---------- teacup handle (right side, drawn before the body) ----------
// Thick arc of circles, then cut the inner hole with the wall colour.
const handleCx = 838;
const handleCy = 648;
for (let deg = -78; deg <= 78; deg += 3) {
  const rad = (deg * Math.PI) / 180;
  const hx = handleCx + Math.cos(rad) * 88;
  const hy = handleCy + Math.sin(rad) * 88;
  circle(hx, hy, 30, CUP, 1);
}
for (let deg = -78; deg <= 78; deg += 3) {
  const rad = (deg * Math.PI) / 180;
  const hx = handleCx + Math.cos(rad) * 88;
  const hy = handleCy + Math.sin(rad) * 88;
  const wc = wallColorAt(hy);
  circle(hx, hy, 15, wc, 1);
}

// ---------- teacup body ----------
const cupPts: [number, number][] = [];
cupPts.push([228, 522]);
cupPts.push(...quad([228, 522], [212, 660], [282, 782], 24).slice(1));
cupPts.push(...quad([282, 782], [512, 832], [742, 782], 24).slice(1));
cupPts.push(...quad([742, 782], [812, 660], [796, 522], 24).slice(1));
poly(cupPts, CUP, 1);
// Cup shading: soft left highlight, soft bottom shade.
ellipse(300, 660, 34, 120, WHITE, 0.16);
ellipse(512, 792, 210, 34, CUP_DARK, 0.18);
// Cup rim: outer ring then the pale interior.
ellipse(512, 522, 286, 46, CUP_DARK, 1);
ellipse(512, 522, 270, 38, CUP_IN, 1);

// ---------- steam curls rising from the cup ----------
// Drawn BEFORE the puppy, so the curls rise behind the head and never
// wash out the face (an earlier pass drew them last and greyed one eye).
function steam(x0: number, top: number, phase: number): void {
  for (let i = 0; i <= 60; i++) {
    const t = i / 60;
    const y = 470 - t * (470 - top);
    const x = x0 + Math.sin(t * 5.2 + phase) * (10 + t * 22);
    const r = 15 - t * 10;
    circle(x, y, Math.max(3, r), WHITE, 0.2 * (1 - t * 0.6));
  }
}
steam(440, 170, 0.4);
steam(592, 200, 2.1);
steam(516, 150, 4.0);

// ---------- puppy body mound inside the cup ----------
ellipse(512, 545, 196, 74, CREAM, 1);
ellipse(512, 560, 150, 46, CREAM_DARK, 0.35);

// ---------- puppy head (slightly bigger, so the face is the hero) ----------
circle(512, 452, 158, CREAM, 1);
// Cheek fluff.
circle(392, 518, 58, CREAM, 1);
circle(632, 518, 58, CREAM, 1);
// Forehead tuft: three little tan spikes.
poly([[472, 312], [492, 282], [506, 312]], TAN, 1);
poly([[500, 306], [520, 274], [534, 306]], TAN, 1);
poly([[528, 310], [548, 284], [558, 316]], TAN, 1);

// ---------- floppy ears draped over the rim ----------
ellipseRot(348, 522, 60, 122, 28, TAN, 1);
ellipseRot(676, 522, 60, 122, -28, TAN, 1);
ellipseRot(348, 530, 35, 94, 28, TAN_DARK, 0.55);
ellipseRot(676, 530, 35, 94, -28, TAN_DARK, 0.55);

// ---------- face ----------
// Blush.
ellipse(400, 510, 32, 18, BLUSH, 0.4);
ellipse(624, 510, 32, 18, BLUSH, 0.4);
// Big glossy eyes.
circle(450, 448, 39, DARK, 1);
circle(574, 448, 39, DARK, 1);
circle(437, 433, 13, WHITE, 1);
circle(561, 433, 13, WHITE, 1);
circle(463, 461, 5, WHITE, 0.85);
circle(587, 461, 5, WHITE, 0.85);
// Little eye shine arcs above the eyes.
poly([[422, 400], [448, 386], [476, 398], [472, 406], [448, 396], [426, 408]], DARK, 0.5);
poly([[548, 398], [576, 386], [602, 400], [598, 408], [576, 396], [552, 406]], DARK, 0.5);
// Nose: soft rounded triangle.
poly([[512, 492], [486, 516], [512, 534], [538, 516]], [214, 110, 110], 1);
ellipse(512, 506, 22, 12, [214, 110, 110], 1);
circle(503, 500, 5, WHITE, 0.5);
// Mouth: two small curves under the nose.
const mouthL = quad([512, 534], [498, 552], [482, 546], 10);
const mouthR = quad([512, 534], [526, 552], [542, 546], 10);
for (const p of [...mouthL, ...mouthR]) circle(p[0], p[1], 3.2, [120, 80, 60], 0.8);
// Tiny tongue peeking out.
ellipse(512, 556, 17, 20, [242, 150, 150], 1);
ellipse(512, 552, 17, 12, [242, 150, 150], 1);

// ---------- tiny paws over the front rim ----------
ellipse(420, 588, 50, 30, CREAM, 1);
ellipse(604, 588, 50, 30, CREAM, 1);
ellipse(420, 596, 50, 18, CREAM_DARK, 0.3);
ellipse(604, 596, 50, 18, CREAM_DARK, 0.3);
// Toe lines on the paws.
for (const px of [420, 604]) {
  for (const dx of [-16, 0, 16]) {
    poly(
      [
        [px + dx - 2, 576],
        [px + dx + 2, 576],
        [px + dx + 2, 606],
        [px + dx - 2, 606],
      ],
      [150, 110, 80],
      0.45,
    );
  }
}

// ---------- sparkles and a heart biscuit on the saucer ----------
// Four-point sparkles.
function sparkle(cx: number, cy: number, s: number): void {
  poly(
    [
      [cx, cy - s],
      [cx + s * 0.28, cy - s * 0.28],
      [cx + s, cy],
      [cx + s * 0.28, cy + s * 0.28],
      [cx, cy + s],
      [cx - s * 0.28, cy + s * 0.28],
      [cx - s, cy],
      [cx - s * 0.28, cy - s * 0.28],
    ],
    GOLD,
    0.9,
  );
}
sparkle(300, 330, 16);
sparkle(730, 300, 12);
sparkle(770, 420, 9);
// Heart-shaped biscuit resting on the saucer.
const biscuit: [number, number][] = [];
biscuit.push(...quad([812, 812], [788, 786], [812, 770], 14).slice(0, -1));
biscuit.push(...quad([812, 770], [836, 786], [812, 812], 14).slice(0, -1));
poly(biscuit, [206, 150, 96], 1);
circle(796, 786, 12, [206, 150, 96], 1);
circle(828, 786, 12, [206, 150, 96], 1);

// ---------- downsample 3x3 box average to 1024x1024 ----------
const img = Buffer.alloc(W * H * 4);
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    for (let dy = 0; dy < SS; dy++) {
      for (let dx = 0; dx < SS; dx++) {
        const i = ((y * SS + dy) * SW + x * SS + dx) * 4;
        r += buf[i];
        g += buf[i + 1];
        b += buf[i + 2];
        a += buf[i + 3];
      }
    }
    const o = (y * W + x) * 4;
    const n = SS * SS;
    img[o] = Math.round(r / n);
    img[o + 1] = Math.round(g / n);
    img[o + 2] = Math.round(b / n);
    img[o + 3] = Math.round(a / n);
  }
}

// ---------- hand-rolled PNG encoder ----------
const CRC_TABLE = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c;
}
function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // colour type RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0; // filter: none
  img.copy(raw, y * (1 + W * 4) + 1, y * W * 4, (y + 1) * W * 4);
}
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  pngChunk("IHDR", ihdr),
  pngChunk("IDAT", deflateSync(raw, { level: 9 })),
  pngChunk("IEND", Buffer.alloc(0)),
]);

const outPath = `${outDir}/entry.png`;
writeFileSync(outPath, png);
try {
  chmodSync(outPath, 0o644);
} catch {
  // The grader owns /output; a chmod failure there must not fail the run.
}
