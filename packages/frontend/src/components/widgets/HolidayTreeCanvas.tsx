/**
 * HolidayTreeCanvas — 100% procedurally generated, live-animated 16-bit pixel-art
 * winter tree rendered onto a crisp 160x210 integer pixel buffer (zero external/AI images).
 *
 * Features authentic 4x4 Bayer ordered dithering, layered drooping pine bough whorls,
 * snow pillows, twinkling sky stars, live rippling pixel aurora (midnight skin),
 * blinking fairy lights, pixel planters & wrapped gifts, and gentle falling pixel snow.
 */

import { useEffect, useRef } from 'react';
import type { HolidayTreeStyle } from '../../types';

const W = 168;
const H = 192;

// Classic 4x4 Bayer ordered dithering threshold matrix (0..15)
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

type RGB = readonly [number, number, number];

interface TreePalette {
  skyStops: readonly RGB[];
  pine: readonly [RGB, RGB, RGB, RGB, RGB]; // outline, dark, mid, light, highlight
  snow: readonly [RGB, RGB, RGB, RGB]; // deep shadow, mid shadow, light, bright white
  trunk: readonly [RGB, RGB, RGB];
  lights: readonly RGB[];
  star: readonly [RGB, RGB, RGB, RGB]; // outline, gold, bright, white core
  snowHeavy: number; // 0..1 snow coverage on boughs
  hasAurora?: boolean;
  potStyle: 'red' | 'basket' | 'cream' | 'barrel';
  gifts: readonly { box: [RGB, RGB, RGB]; ribbon: RGB }[];
}

const PALETTES: Record<HolidayTreeStyle, TreePalette> = {
  classic: {
    skyStops: [
      [8, 16, 36],
      [14, 28, 60],
      [22, 48, 88],
      [30, 68, 112],
    ],
    pine: [
      [6, 24, 16],
      [13, 52, 33],
      [22, 86, 52],
      [37, 124, 72],
      [74, 168, 104],
    ],
    snow: [
      [112, 148, 186],
      [164, 198, 228],
      [216, 236, 250],
      [248, 252, 255],
    ],
    trunk: [
      [48, 24, 14],
      [86, 48, 26],
      [120, 70, 38],
    ],
    lights: [
      [255, 68, 84],
      [255, 224, 64],
      [64, 224, 255],
      [255, 248, 196],
    ],
    star: [
      [112, 62, 0],
      [224, 152, 16],
      [255, 224, 64],
      [255, 252, 224],
    ],
    snowHeavy: 0.48,
    potStyle: 'red',
    gifts: [
      { box: [[18, 52, 122], [36, 98, 204], [82, 148, 240]], ribbon: [255, 218, 56] },
      { box: [[16, 84, 42], [28, 138, 66], [62, 184, 102]], ribbon: [236, 44, 62] },
      { box: [[154, 102, 12], [224, 164, 28], [255, 214, 82]], ribbon: [224, 34, 52] },
    ],
  },
  snowy: {
    skyStops: [
      [70, 106, 142],
      [92, 134, 170],
      [118, 164, 196],
      [152, 190, 216],
    ],
    pine: [
      [16, 46, 58],
      [28, 76, 92],
      [46, 112, 128],
      [74, 148, 160],
      [120, 186, 196],
    ],
    snow: [
      [130, 166, 202],
      [178, 210, 236],
      [224, 242, 252],
      [252, 254, 255],
    ],
    trunk: [
      [58, 36, 24],
      [96, 62, 40],
      [132, 88, 58],
    ],
    lights: [
      [255, 255, 255],
      [132, 244, 255],
      [255, 236, 132],
      [186, 230, 255],
    ],
    star: [
      [118, 92, 34],
      [230, 194, 88],
      [255, 240, 160],
      [255, 255, 245],
    ],
    snowHeavy: 0.88,
    potStyle: 'basket',
    gifts: [
      { box: [[48, 104, 152], [86, 156, 208], [142, 202, 240]], ribbon: [248, 252, 255] },
      { box: [[108, 124, 144], [156, 174, 194], [206, 220, 234]], ribbon: [58, 128, 186] },
      { box: [[164, 176, 190], [218, 228, 238], [248, 252, 255]], ribbon: [120, 188, 230] },
    ],
  },
  pink: {
    skyStops: [
      [64, 34, 72],
      [92, 52, 100],
      [124, 72, 126],
      [158, 102, 148],
    ],
    pine: [
      [94, 38, 66],
      [150, 68, 104],
      [204, 114, 150],
      [240, 164, 192],
      [255, 212, 228],
    ],
    snow: [
      [186, 154, 176],
      [224, 196, 214],
      [248, 230, 240],
      [255, 248, 252],
    ],
    trunk: [
      [78, 42, 36],
      [118, 70, 56],
      [150, 98, 80],
    ],
    lights: [
      [255, 242, 148],
      [255, 255, 255],
      [255, 168, 224],
      [255, 214, 78],
    ],
    star: [
      [136, 76, 18],
      [238, 174, 42],
      [255, 232, 104],
      [255, 254, 232],
    ],
    snowHeavy: 0.56,
    potStyle: 'cream',
    gifts: [
      { box: [[180, 102, 86], [238, 154, 136], [255, 200, 184]], ribbon: [255, 226, 98] },
      { box: [[164, 46, 104], [228, 84, 154], [255, 142, 196]], ribbon: [255, 244, 214] },
      { box: [[182, 158, 132], [236, 218, 192], [255, 248, 234]], ribbon: [228, 92, 148] },
    ],
  },
  midnight: {
    skyStops: [
      [4, 8, 20],
      [8, 16, 36],
      [12, 24, 52],
      [16, 34, 68],
    ],
    pine: [
      [5, 24, 26],
      [12, 54, 56],
      [22, 88, 86],
      [40, 130, 118],
      [84, 182, 158],
    ],
    snow: [
      [78, 112, 152],
      [128, 168, 204],
      [188, 222, 242],
      [234, 248, 255],
    ],
    trunk: [
      [38, 20, 12],
      [70, 40, 22],
      [102, 60, 34],
    ],
    lights: [
      [0, 255, 112],
      [64, 242, 255],
      [255, 218, 72],
      [212, 255, 236],
    ],
    star: [
      [98, 78, 12],
      [226, 192, 48],
      [255, 244, 136],
      [255, 255, 244],
    ],
    snowHeavy: 0.55,
    hasAurora: true,
    potStyle: 'barrel',
    gifts: [
      { box: [[18, 34, 96], [38, 68, 164], [82, 118, 218]], ribbon: [255, 216, 74] },
      { box: [[10, 74, 54], [22, 128, 92], [58, 178, 134]], ribbon: [255, 236, 132] },
      { box: [[138, 92, 14], [208, 152, 34], [250, 206, 86]], ribbon: [28, 186, 128] },
    ],
  },
};

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface LightBulb {
  x: number;
  y: number;
  colorIdx: number;
  phase: number;
}

interface SkyStar {
  x: number;
  y: number;
  cross: boolean;
  phase: number;
}

interface SnowFlake {
  x: number;
  y: number;
  speed: number;
  drift: number;
  big: boolean;
}

interface StaticTreeScene {
  basePixels: Uint8ClampedArray;
  lights: LightBulb[];
  stars: SkyStar[];
  flakes: SnowFlake[];
  starCenter: { x: number; y: number };
}

function setPx(buf: Uint8ClampedArray, x: number, y: number, rgb: RGB): void {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
  const i = (iy * W + ix) * 4;
  buf[i] = rgb[0];
  buf[i + 1] = rgb[1];
  buf[i + 2] = rgb[2];
  buf[i + 3] = 255;
}

function blendPx(buf: Uint8ClampedArray, x: number, y: number, rgb: RGB, alpha: number): void {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
  const i = (iy * W + ix) * 4;
  const inv = 1 - alpha;
  buf[i] = (buf[i] * inv + rgb[0] * alpha) | 0;
  buf[i + 1] = (buf[i + 1] * inv + rgb[1] * alpha) | 0;
  buf[i + 2] = (buf[i + 2] * inv + rgb[2] * alpha) | 0;
  buf[i + 3] = 255;
}

function drawRect(buf: Uint8ClampedArray, x: number, y: number, w: number, h: number, rgb: RGB): void {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      setPx(buf, px, py, rgb);
    }
  }
}

function hillHeightAt(x: number): number {
  const nx = (x - W / 2) / (W / 2);
  return Math.round(156 - Math.cos(nx * 2.4) * 3.5 + Math.sin(nx * 4.5 + 0.8) * 1.4);
}

function buildStaticScene(style: HolidayTreeStyle, seedStr: string): StaticTreeScene {
  const pal = PALETTES[style];
  const rand = mulberry32(hashSeed(`${style}:${seedStr}`));
  const buf = new Uint8ClampedArray(W * H * 4);

  // 1. Ordered Bayer 4x4 dithered winter sky
  const stops = pal.skyStops;
  const segCount = stops.length - 1;
  for (let y = 0; y < H; y++) {
    const tGlobal = Math.min(0.9999, (y / 158) * segCount);
    const seg = Math.min(segCount - 1, Math.floor(tGlobal));
    const frac = tGlobal - seg;
    const cA = stops[seg];
    const cB = stops[seg + 1];
    for (let x = 0; x < W; x++) {
      const thresh = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
      setPx(buf, x, y, frac > thresh ? cB : cA);
    }
  }

  // 2. Rolling Bayer-dithered snow hills across the bottom edge-to-edge
  for (let x = 0; x < W; x++) {
    const topY = hillHeightAt(x);
    for (let y = topY; y < H; y++) {
      const depth = y - topY;
      // Subtle snowbank shading curves
      const wave = Math.sin(x * 0.08 + y * 0.14) * 0.12;
      const shade = Math.max(0, Math.min(0.99, (depth / 36) * 0.72 + wave));
      const thresh = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
      let col: RGB;
      if (depth <= 1) {
        col = pal.snow[3];
      } else if (shade < 0.35) {
        col = shade / 0.35 > thresh ? pal.snow[2] : pal.snow[3];
      } else if (shade < 0.72) {
        col = (shade - 0.35) / 0.37 > thresh ? pal.snow[1] : pal.snow[2];
      } else {
        col = (shade - 0.72) / 0.28 > thresh ? pal.snow[0] : pal.snow[1];
      }
      setPx(buf, x, y, col);
    }
  }

  // Cast shadow on snow under tree + pot + gifts
  const cx = Math.floor(W / 2);
  for (let y = 160; y <= 179; y++) {
    for (let x = cx - 40; x <= cx + 42; x++) {
      const dx = (x - (cx + 1)) / 38;
      const dy = (y - 170) / 8;
      const d = dx * dx + dy * dy;
      if (d < 1) {
        const thresh = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
        if (d < 0.55 || (1 - d) / 0.45 > thresh) {
          setPx(buf, x, y, d < 0.45 ? pal.snow[0] : pal.snow[1]);
        }
      }
    }
  }

  // 3. Tree Trunk & Theme-Matched Pixel Planter
  for (let y = 146; y <= 162; y++) {
    for (let x = cx - 5; x <= cx + 4; x++) {
      const rel = x - (cx - 5);
      const col = rel <= 1 || rel >= 8 ? pal.trunk[0] : rel <= 4 ? pal.trunk[1] : pal.trunk[2];
      setPx(buf, x, y, col);
    }
  }

  // Planter pot / basket / barrel (y = 158..173)
  const potTop = 158;
  const potBot = 173;
  for (let y = potTop; y <= potBot; y++) {
    const t = (y - potTop) / (potBot - potTop);
    const halfW = Math.round(13 - t * 2.5);
    const isRim = y <= potTop + 2;
    const w = isRim ? halfW + 2 : halfW;
    for (let x = cx - w; x <= cx + w; x++) {
      const edge = x === cx - w || x === cx + w || y === potTop || y === potBot;
      const nx = (x - (cx - w)) / Math.max(1, 2 * w);
      let col: RGB;
      if (pal.potStyle === 'red') {
        if (edge) col = [74, 12, 22];
        else if (isRim) col = nx < 0.35 ? [232, 68, 82] : [184, 30, 46];
        else if (y === potTop + 3) col = [110, 16, 28];
        else col = nx < 0.32 ? [216, 48, 62] : nx < 0.72 ? [174, 24, 40] : [126, 16, 30];
      } else if (pal.potStyle === 'basket') {
        const weave = ((x + (y & 1 ? 2 : 0)) & 3) < 2;
        if (edge) col = [64, 40, 22];
        else if (isRim) col = weave ? [196, 152, 102] : [150, 108, 66];
        else col = weave ? [174, 128, 82] : [126, 86, 50];
      } else if (pal.potStyle === 'cream') {
        if (edge) col = [126, 98, 74];
        else if (isRim) col = [255, 248, 226];
        else if (y === potTop + 5 || y === potTop + 6) {
          col = (x & 3) < 2 ? [240, 198, 76] : [234, 214, 182];
        } else {
          col = nx < 0.38 ? [252, 242, 216] : nx < 0.75 ? [228, 210, 178] : [188, 166, 136];
        }
      } else {
        // Wooden barrel with iron bands
        const isBand = y === potTop + 4 || y === potBot - 4;
        const plank = (x - cx) % 4 === 0;
        if (edge) col = [24, 14, 10];
        else if (isBand) col = nx < 0.4 ? [92, 104, 122] : [48, 56, 70];
        else if (plank) col = [42, 24, 14];
        else col = nx < 0.35 ? [126, 80, 46] : nx < 0.72 ? [94, 56, 30] : [64, 36, 18];
      }
      setPx(buf, x, y, col);
    }
  }

  // 4. Sculpted Procedural Pixel Pine Tree (8 layered whorls from bottom up!)
  // Paint bottom-to-top so upper boughs naturally overlap lower boughs with deep under-shadows.
  const treeMask = new Uint8Array(W * H);
  const boughTiers = 8;
  const treeTopY = 27;
  const treeBotY = 154;

  // First build crisp organic silhouette & layered needle texture per tier (bottom -> top)
  for (let tier = boughTiers - 1; tier >= 0; tier--) {
    const tf = tier / (boughTiers - 1); // 0 = top crown, 1 = bottom wide skirt
    const tierTop = Math.round(treeTopY + tf * (treeBotY - treeTopY - 18));
    const tierHeight = Math.round(18 + tf * 14);
    const tierHalfW = Math.round(7 + tf * 48);

    // Number of scalloped drooping pine fronds across this tier
    const fronds = 3 + Math.floor(tf * 4.5);
    const frondCenters: number[] = [];
    for (let f = 0; f < fronds; f++) {
      const ff = fronds === 1 ? 0 : (f / (fronds - 1)) * 2 - 1; // -1..1
      frondCenters.push(cx + ff * (tierHalfW * 0.86));
    }

    // Rasterize this tier's drooping pixel bough shape
    for (let dy = 0; dy <= tierHeight + 4; dy++) {
      const y = tierTop + dy;
      if (y < 0 || y >= H) continue;
      const vFrac = dy / tierHeight; // 0..1+
      const span = Math.round(tierHalfW * Math.min(1.06, 0.18 + vFrac * 0.92));

      for (let x = cx - span - 2; x <= cx + span + 2; x++) {
        if (x < 2 || x >= W - 2) continue;
        const distFromCenter = Math.abs(x - cx) / Math.max(1, tierHalfW);

        // Compute drooping scalloped lower edge across the fronds
        let bestLobe = -999;
        for (let f = 0; f < frondCenters.length; f++) {
          const fc = frondCenters[f];
          const dx = Math.abs(x - fc) / Math.max(3.5, (tierHalfW * 0.95) / fronds + 2.5);
          if (dx < 1.25) {
            // Outer fronds droop lower than inner notches
            const droop = 1 - dx * dx * 0.65;
            if (droop > bestLobe) bestLobe = droop;
          }
        }
        const jitter = ((hashSeed(`${x},${y},${tier}`) % 5) - 2) * 0.04;
        const bottomCutoff = tierHeight * (0.76 + 0.28 * Math.max(0, bestLobe) + jitter);

        if (dy > bottomCutoff) continue;
        // Side tapering near top of each whorl
        if (distFromCenter > 0.16 + vFrac * 0.92 + jitter) continue;

        treeMask[y * W + x] = tier + 1;

        // Determine pixel shade:
        // - Bottom 2px of each frond = deep outline/shadow
        // - Near top of frond = cast shadow from the tier above (unless top tier)
        // - Middle/outer tufts = textured pine needle clusters
        const distFromBottom = bottomCutoff - dy;
        const sideLight = (x - cx) / Math.max(1, tierHalfW); // slight left-to-right light modeling
        const needleNoise = (hashSeed(`n:${x >> 1}:${y}:${tier}`) % 100) / 100;

        let col: RGB;
        if (distFromBottom < 1.5 || distFromCenter > 0.14 + vFrac * 0.9) {
          col = pal.pine[0]; // crisp dark pixel outline
        } else if (dy < 3 && tier > 0) {
          col = pal.pine[0]; // shadow cast by tier above
        } else if (distFromBottom < 4.2) {
          col = needleNoise > 0.55 ? pal.pine[2] : pal.pine[1];
        } else {
          // Organic pine needle shading (brighter on upper-left tips and frond ridges)
          const bright =
            (1 - vFrac * 0.35) * 0.55 +
            (bestLobe > 0.55 ? 0.25 : 0) -
            sideLight * 0.1 +
            (needleNoise - 0.5) * 0.35;
          if (bright > 0.72) col = pal.pine[4];
          else if (bright > 0.48) col = pal.pine[3];
          else if (bright > 0.26) col = pal.pine[2];
          else col = pal.pine[1];
        }
        setPx(buf, x, y, col);
      }
    }

    // Crisp pixel snow pillows sitting atop the bough ledges
    for (let f = 0; f < frondCenters.length; f++) {
      const fc = Math.round(frondCenters[f]);
      const snowRoll = rand();
      if (snowRoll > pal.snowHeavy + (tier === 0 ? 0.25 : 0)) continue;
      const snowW = Math.round(3 + (1 - Math.abs(f - (frondCenters.length - 1) / 2) / Math.max(1, frondCenters.length)) * 3 + tf * 3);
      const snowY = Math.round(tierTop + tierHeight * (0.44 + (f % 2) * 0.14));
      for (let sy = -2; sy <= 3; sy++) {
        for (let sx = -snowW; sx <= snowW; sx++) {
          const px = fc + sx;
          const py = snowY + sy;
          if (px < 1 || px >= W - 1 || py < 1 || py >= H - 1) continue;
          if (treeMask[py * W + px] !== tier + 1) continue;
          const norm = (sx * sx) / Math.max(1, snowW * snowW) + (sy * sy) / 7;
          if (norm > 0.95) continue;
          const col =
            sy <= -1
              ? pal.snow[3]
              : sy <= 0
                ? norm < 0.45
                  ? pal.snow[3]
                  : pal.snow[2]
                : sy === 1
                  ? pal.snow[2]
                  : pal.snow[1];
          setPx(buf, px, py, col);
        }
      }
    }
  }

  // 5. Pixel-art wrapped presents resting in the snow around the pot
  const drawGift = (gx: number, gy: number, gw: number, gh: number, giftIdx: number) => {
    const g = pal.gifts[giftIdx % pal.gifts.length];
    const [dark, mid, light] = g.box;
    const rib = g.ribbon;
    const outline: RGB = [26, 20, 32];
    // Box outline + 3D shaded faces
    drawRect(buf, gx - 1, gy - 1, gw + 2, gh + 2, outline);
    drawRect(buf, gx, gy, gw, gh, mid);
    // Top lid highlight + dark right shading
    drawRect(buf, gx, gy, gw, 2, light);
    drawRect(buf, gx + gw - 3, gy, 3, gh, dark);
    drawRect(buf, gx, gy + 2, gw, 1, dark);
    // Vertical & horizontal pixel ribbon
    const midX = gx + Math.floor(gw / 2);
    drawRect(buf, midX - 1, gy, 2, gh, rib);
    drawRect(buf, gx, gy + Math.floor(gh / 2), gw, 2, rib);
    // Tiny pixel bow on top
    setPx(buf, midX - 2, gy - 2, rib);
    setPx(buf, midX - 1, gy - 2, rib);
    setPx(buf, midX, gy - 1, rib);
    setPx(buf, midX + 1, gy - 2, rib);
    setPx(buf, midX + 2, gy - 2, rib);
    setPx(buf, midX - 2, gy - 3, outline);
    setPx(buf, midX + 2, gy - 3, outline);
  };

  drawGift(cx - 25, 165, 13, 10, 0);
  drawGift(cx + 15, 163, 13, 11, 2);
  drawGift(cx + 3, 168, 12, 10, 1);

  // 6. Subtle Draped Pixel Garland Wires + Fairy Light Bulb Positions
  const lights: LightBulb[] = [];
  const garlands = [
    { y0: 49, y1: 55, hw: 14, count: 4 },
    { y0: 70, y1: 78, hw: 24, count: 5 },
    { y0: 93, y1: 102, hw: 34, count: 6 },
    { y0: 117, y1: 128, hw: 44, count: 7 },
    { y0: 140, y1: 149, hw: 51, count: 7 },
  ];

  garlands.forEach((g, gIdx) => {
    for (let x = cx - g.hw; x <= cx + g.hw; x++) {
      const u = (x - cx) / g.hw; // -1..1
      const y = Math.round(g.y0 + (1 - u * u) * (g.y1 - g.y0));
      if (y >= 0 && y < H && treeMask[y * W + x] > 0) {
        if ((x & 1) === 0) {
          blendPx(buf, x, y, pal.star[1], 0.45);
        }
      }
    }
    for (let i = 0; i < g.count; i++) {
      const u = g.count === 1 ? 0 : (i / (g.count - 1)) * 1.82 - 0.91;
      const lx = Math.round(cx + u * g.hw);
      const ly = Math.round(g.y0 + (1 - u * u) * (g.y1 - g.y0) + (i % 2 === 0 ? 1 : -1));
      if (lx >= 2 && lx < W - 2 && ly >= 2 && ly < H - 2 && treeMask[ly * W + lx] > 0) {
        lights.push({
          x: lx,
          y: ly,
          colorIdx: (gIdx * 2 + i) % pal.lights.length,
          phase: (gIdx * 3 + i * 2) % 8,
        });
      }
    }
  });

  // 7. Handcrafted Crisp Pixel Star Topper centered at (cx, 19) with generous sky headroom
  const starRows = [
    '......K......',
    '.....KYK.....',
    '.....KWK.....',
    '....KWWYK....',
    'KKKKWWYYKKKK.',
    '.KWWYYYYGGK..',
    '..KYYYYYGK...',
    '..KYYYYGGK...',
    '.KYYGKKGYYK..',
    '.KGGK..KGGK..',
    '..KK....KK...',
  ];
  const sx0 = cx - 6;
  const sy0 = 13;
  starRows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx];
      if (ch === 'K') setPx(buf, sx0 + rx, sy0 + ry, pal.star[0]);
      else if (ch === 'G') setPx(buf, sx0 + rx, sy0 + ry, pal.star[1]);
      else if (ch === 'Y') setPx(buf, sx0 + rx, sy0 + ry, pal.star[2]);
      else if (ch === 'W') setPx(buf, sx0 + rx, sy0 + ry, pal.star[3]);
    }
  });

  // 8. Sky stars (only in sky outside the tree)
  const stars: SkyStar[] = [];
  for (let i = 0; i < 34; i++) {
    const sx = Math.floor(4 + rand() * (W - 8));
    const sy = Math.floor(4 + rand() * 136);
    if (treeMask[sy * W + sx] > 0) continue;
    if (Math.abs(sx - cx) < 14 && Math.abs(sy - 19) < 14) continue;
    stars.push({
      x: sx,
      y: sy,
      cross: i % 5 === 0,
      phase: Math.floor(rand() * 16),
    });
  }

  // 9. Falling pixel snowflakes
  const flakes: SnowFlake[] = [];
  for (let i = 0; i < 30; i++) {
    flakes.push({
      x: rand() * W,
      y: rand() * H,
      speed: 0.45 + rand() * 0.65,
      drift: -0.18 + rand() * 0.25,
      big: i % 6 === 0,
    });
  }

  return {
    basePixels: buf,
    lights,
    stars,
    flakes,
    starCenter: { x: cx, y: 19 },
  };
}

export function HolidayTreeCanvas({
  style,
  seed,
  className,
}: {
  style: HolidayTreeStyle;
  seed: string;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pal = PALETTES[style] || PALETTES.classic;
    const scene = buildStaticScene(style, seed);
    const frameBuf = new Uint8ClampedArray(W * H * 4);
    const imgData = new ImageData(frameBuf, W, H);

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let tick = 0;

    const renderFrame = () => {
      frameBuf.set(scene.basePixels);

      // Live Bayer-dithered Northern Lights curtain on Midnight/Aurora skin!
      if (pal.hasAurora) {
        const phase = tick * 0.14;
        for (let x = 0; x < W; x++) {
          const wave1 = 26 + Math.sin(x * 0.055 + phase) * 10 + Math.cos(x * 0.025 - phase * 0.6) * 6;
          const wave2 = 44 + Math.cos(x * 0.045 - phase * 0.8) * 11;
          for (let y = 4; y < 96; y++) {
            // Only paint aurora onto sky pixels (dark navy sky luminance check)
            const idx = (y * W + x) * 4;
            if (frameBuf[idx + 1] > 42 || frameBuf[idx] > 30) continue;
            const d1 = Math.abs(y - wave1);
            const d2 = Math.abs(y - wave2);
            const thresh = (BAYER_4X4[y & 3][x & 3] + 0.5) / 16;
            if (d1 < 15) {
              const str = (1 - d1 / 15) * (0.65 + 0.35 * Math.sin(x * 0.1 + phase));
              if (str > thresh) {
                const col: RGB = d1 < 5 ? [40, 245, 148] : [20, 148, 128];
                setPx(frameBuf, x, y, col);
              }
            } else if (d2 < 12) {
              const str = (1 - d2 / 12) * 0.55;
              if (str > thresh) {
                setPx(frameBuf, x, y, [106, 68, 188]);
              }
            }
          }
        }
      }

      // Twinkling sky stars
      for (const st of scene.stars) {
        const pulse = (tick + st.phase) % 16;
        const bright = pulse < 4;
        const dim = pulse >= 10 && pulse < 13;
        if (dim) continue;
        setPx(frameBuf, st.x, st.y, [255, 255, 240]);
        if (st.cross && bright) {
          blendPx(frameBuf, st.x - 1, st.y, [255, 246, 196], 0.7);
          blendPx(frameBuf, st.x + 1, st.y, [255, 246, 196], 0.7);
          blendPx(frameBuf, st.x, st.y - 1, [255, 246, 196], 0.7);
          blendPx(frameBuf, st.x, st.y + 1, [255, 246, 196], 0.7);
        }
      }

      // Pulsing pixel rays around the star topper
      const rayPulse = (tick >> 1) & 3;
      const rayDist = rayPulse % 2 === 0 ? 9 : 11;
      const scx = scene.starCenter.x;
      const scy = scene.starCenter.y;
      setPx(frameBuf, scx, scy - rayDist, pal.star[3]);
      setPx(frameBuf, scx - rayDist, scy, pal.star[2]);
      setPx(frameBuf, scx + rayDist, scy, pal.star[2]);
      if (rayPulse < 2) {
        setPx(frameBuf, scx - 7, scy - 7, pal.star[2]);
        setPx(frameBuf, scx + 7, scy - 7, pal.star[2]);
      }

      // Blinking pixel fairy lights on the boughs (vivid 2x2 retro bulbs + sparkle halo)
      for (const bulb of scene.lights) {
        const col = pal.lights[bulb.colorIdx];
        const cycle = (tick + bulb.phase) % 12;
        const lit = cycle < 9;
        const sparkle = cycle === 2 || cycle === 3 || cycle === 4;
        if (lit) {
          setPx(frameBuf, bulb.x, bulb.y, col);
          setPx(frameBuf, bulb.x + 1, bulb.y, col);
          setPx(frameBuf, bulb.x, bulb.y + 1, col);
          setPx(frameBuf, bulb.x + 1, bulb.y + 1, col);
          if (sparkle) {
            setPx(frameBuf, bulb.x, bulb.y, [255, 255, 255]);
            blendPx(frameBuf, bulb.x - 1, bulb.y, col, 0.65);
            blendPx(frameBuf, bulb.x + 2, bulb.y, col, 0.65);
            blendPx(frameBuf, bulb.x, bulb.y - 1, col, 0.65);
            blendPx(frameBuf, bulb.x, bulb.y + 2, col, 0.65);
          }
        } else {
          blendPx(frameBuf, bulb.x, bulb.y, col, 0.38);
          blendPx(frameBuf, bulb.x + 1, bulb.y, col, 0.38);
        }
      }

      // Live falling pixel snow on the integer grid
      for (const f of scene.flakes) {
        const fx = ((f.x + tick * f.drift + Math.sin(tick * 0.12 + f.y * 0.1) * 1.4) % W + W) % W;
        const fy = (f.y + tick * f.speed) % H;
        setPx(frameBuf, fx, fy, [255, 255, 255]);
        if (f.big) {
          blendPx(frameBuf, fx + 1, fy, [230, 244, 255], 0.75);
          blendPx(frameBuf, fx, fy + 1, [230, 244, 255], 0.75);
        }
      }

      ctx.putImageData(imgData, 0, 0);
      tick++;
    };

    renderFrame();
    if (reducedMotion) return;

    // Stepped 8fps retro animation timer — authentic 1998 GIF / Winamp feel, minimal CPU
    const interval = window.setInterval(renderFrame, 130);
    return () => window.clearInterval(interval);
  }, [style, seed]);

  return (
    <canvas
      ref={canvasRef}
      width={W}
      height={H}
      className={className}
      aria-label="Procedural pixel-art Holiday Tree"
    />
  );
}
