// Icons for sensors (CO2, power, humidity, time left, any other as a dial, a battery's charge), the one battery the
// app draws (a sensor's charge and the low-battery alert), the leak alert and the plug. Flat drawings in the app's
// materials, lit from the top right, that go through art.mjs front() like every other icon; art.mjs stills() and
// loops() include them under these names.
import { blank, mix } from "./art.mjs";

// ---------- Helpers (as in art.mjs, which does not export them) ----------
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const range = (n, f) => Array.from({ length: n }, (_, t) => f(t));
const ramp = (stops, t) => {
  const s = clamp(t) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(s));
  return mix(stops[i], stops[i + 1], s - i);
};
const lightK = (x, y, cx, cy, r) => clamp((x - cx - (y - cy)) / (2 * r), -1, 1);
const breath = (t, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / n);
const alphaHex = (a) => Math.round(clamp(a) * 255).toString(16).padStart(2, "0").toUpperCase();

// ---------- Materials (the app's, plus three new ones) ----------
const WATER = ["#0C2E7A", "#1A62B8", "#2A9CF0", "#5CD4FF", "#C8F4FF"];
const GLASS = ["#5A6888", "#8A9AB8", "#C0CEE0", "#E8F0F8"];
const STEEL = ["#5A6478", "#9AA4B8", "#D8E0EC"];
const STEEL5 = ["#3E4658", "#5A6478", "#9AA4B8", "#C4CCDA", "#EEF2F8"];
const CHALK = ["#5E5850", "#8E877C", "#B8B0A4", "#E0DAD0", "#FAF8F2"];
const CLOUDS = ["#5A6890", "#8A9CC4", "#C4D2EC", "#EEF4FC", "#FFFFFF"]; // the garden's clouds
const STALE = ["#4A4A58", "#6E6E7C", "#9A98A0", "#C4C0BC", "#E4DED4"]; // the same cloud gone stale (CO2 loop)
const ARC = ["#B04A10", "#E88A18", "#FFC830", "#FFF0A0", "#FFFFF4"]; // electric gold, white-hot core
const CELL = { // a battery's charge: [shadow, base, light, glow on the glass]
  red: ["#7A0C1C", "#E8283A", "#FF9A9A", "#FF6070"],
  amber: ["#8A4A00", "#F0A018", "#FFE08A", "#FFC040"],
  green: ["#0E5A2A", "#30B850", "#A8F0B0", "#60E080"],
};
const INK = "#222A40"; // print on a light object (the CO2 letters, the dial's needle)

// ---------- CO2: the garden's cloud, carrying CO2 in letters 5 rows tall ----------
// A bare cloud is the weather (the garden scenes are full of them): the formula is what says "air". The cloud is the
// garden's own (same ramp, blue belly, lit top right), the letters ink-dark 3x5 with a 3x4 subscript.
// Three puffs on a flat base, x 1..14 / rows 2..13; the letters x 3..13 / rows 6..12 (row 13 stays cloud) sit on its light part.
const inCloud = (x, y) =>
  [[4.3, 7.8, 3.0], [8.2, 5.8, 3.5], [11.8, 7.4, 2.9]].some(([cx, cy, r]) => Math.hypot(x - cx, y - cy) <= r) ||
  (y >= 8 && y <= 13 && x >= 1 && x <= 14 && !((x === 1 || x === 14) && (y === 8 || y === 13)));
const CO2_TEXT = [
  [3, 6, ".CC"], [3, 7, "C.."], [3, 8, "C.."], [3, 9, "C.."], [3, 10, ".CC"],
  [7, 6, ".C."], [7, 7, "C.C"], [7, 8, "C.C"], [7, 9, "C.C"], [7, 10, ".C."],
  [11, 8, "CC."], [11, 9, "..C"], [11, 10, ".C."], [11, 11, "C.."], [11, 12, "CCC"], // 3x5: a 3x4 "2" reads as "z"
];
function co2(stale = 0) {
  const g = blank();
  for (let y = 1; y <= 14; y++)
    for (let x = 1; x <= 14; x++) {
      if (!inCloud(x, y)) continue;
      const rim = !inCloud(x, y - 1) || !inCloud(x + 1, y) ? 0.18 : 0;
      const t = 1.02 - (y - 2) / 22 + 0.22 * lightK(x, y, 8, 7.5, 6.5) + rim; // the belly stays light: the ink must read
      g[y][x] = mix(ramp(CLOUDS, t), ramp(STALE, t), stale);
    }
  for (const [x0, y, s] of CO2_TEXT) [...s].forEach((c, i) => { if (c === "C") g[y][x0 + i] = INK; });
  return g;
}

// ---------- Power: a bolt of energy, white-hot along its core, gold to amber at its edges ----------
const BOLT = [
  [1, 8, 12], [2, 7, 11], [3, 6, 10], [4, 5, 9], [5, 4, 8], [6, 3, 12], [7, 4, 11],
  [8, 7, 10], [9, 6, 9], [10, 5, 8], [11, 4, 7], [12, 4, 6], [13, 3, 5], [14, 3, 4],
];
function bolt() {
  const g = blank();
  const inB = (x, y) => BOLT.some(([r, a, b]) => r === y && x >= a && x <= b);
  for (const [y, a, b] of BOLT)
    for (let x = a; x <= b; x++) {
      const shadowEdge = !inB(x - 1, y) || !inB(x, y + 1); // faces bottom-left
      const lightEdge = !inB(x + 1, y) || !inB(x, y - 1); // faces top-right
      const core = !shadowEdge && !lightEdge;
      g[y][x] = core ? ramp(ARC, 0.9 + 0.1 * (x - a) / (b - a + 1)) : shadowEdge && !lightEdge ? ARC[1] : lightEdge && !shadowEdge ? ARC[3] : ARC[2];
    }
  g[14][3] = ARC[1]; g[14][4] = ARC[2]; // the tip stays hot (a dark tip reads as a burnt match)
  return g;
}

// ---------- Humidity: a drop of water as glass, its light at the top right, a caustic at the bottom left ----------
const inDrop = (x, y) => {
  const cx = 7.5, cy = 9.3, r = 5, top = 1;
  if (y >= cy) return Math.hypot(x - cx, y - cy) <= r;
  return y >= top && Math.abs(x - cx) <= r * ((y - top + 0.6) / (cy - top + 0.6)) ** 1.15 + 0.15;
};
function drop() {
  const g = blank();
  for (let y = 1; y <= 14; y++)
    for (let x = 1; x <= 14; x++) {
      if (!inDrop(x, y)) continue;
      const edge = !inDrop(x - 1, y) || !inDrop(x + 1, y) || !inDrop(x, y + 1);
      g[y][x] = ramp(WATER, 0.62 + 0.38 * lightK(x, y, 7.5, 9.3, 5) - (edge ? 0.1 : 0));
      // Glass reads by two lights: the light passing through gathers inside the shadow side (a caustic crescent).
      const d = Math.hypot(x - 7.5, y - 9.3), ang = Math.atan2(y - 9.3, x - 7.5) * 180 / Math.PI; // y down: 90 = bottom
      if (d > 2.6 && d <= 3.7 && ang > 100 && ang < 160) g[y][x] = WATER[3];
    }
  // ...and the window's reflection at the top right.
  for (const [x, y] of [[10, 7], [10, 8], [9, 6]]) g[y][x] = WATER[4];
  return g;
}

// ---------- Any other sensor: a real dial (steel bezel, chalk face, a scale green to red, an ink needle) ----------
const SCALE = (t) => (t < 0.5 ? mix("#30B850", "#FFC020", t * 2) : mix("#FFC020", "#F03030", (t - 0.5) * 2));
function gauge() {
  const g = blank(), cx = 7.5, cy = 7.5;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > 7.2) continue;
      if (d > 5.9) g[y][x] = ramp(STEEL5, 0.5 + 0.5 * lightK(x, y, cx, cy, 7));
      else g[y][x] = ramp(CHALK, 0.78 + 0.2 * lightK(x, y, cx, cy, 6));
    }
  // The scale: a 270 degree arc from bottom left to bottom right, through the top, just inside the bezel.
  for (let a = 0; a <= 270; a += 2) {
    const t = a / 270, th = ((225 - a) * Math.PI) / 180;
    const x = Math.round(cx + 4.9 * Math.cos(th)), y = Math.round(cy - 4.9 * Math.sin(th));
    g[y][x] = SCALE(t);
  }
  // Needle at 45 degrees (two-thirds up the scale): clean diagonal pixels, the hub in steel.
  for (const [x, y] of [[9, 6], [10, 5], [11, 4]]) g[y][x] = INK; // the tip reaches the scale
  g[7][7] = g[8][8] = g[7][8] = g[8][7] = STEEL5[1];
  g[7][8] = STEEL5[3];
  return g;
}

// ---------- Duration (time left: a washer, a dishwasher): an hourglass ----------
// Oak caps and posts (the door's oak), glass bulbs (the thermometer's glass), gold sand (the sparkle's gold family)
// running from the top bulb to the pile below; still (a reading), symmetric silhouette lit from the top right.
const SAND = ["#8A4E18", "#C8862C", "#F0B848", "#FFDC88", "#FFF4D0"];
const OAK = ["#4A2416", "#7A4A28", "#A86A38", "#D09858", "#F0C890"];
const BULB_W = { 3: 3.5, 4: 3.5, 5: 2.5, 6: 1.5, 7: 0.5, 8: 0.5, 9: 1.5, 10: 2.5, 11: 3.5, 12: 3.5 }; // half-widths
function duration() {
  const g = blank();
  const inGlass = (x, y) => BULB_W[y] !== undefined && Math.abs(x - 7.5) <= BULB_W[y];
  for (let y = 3; y <= 12; y++)
    for (let x = 4; x <= 11; x++) if (inGlass(x, y)) g[y][x] = ramp(GLASS, 0.45 + 0.55 * lightK(x, y, 7.5, 7.5, 4));
  // Sand: the top bulb a third full (its surface dipping at the neck), a 1 px stream, a mound in the bottom bulb.
  const sandAt = (x, y) =>
    (y === 5 && Math.abs(x - 7.5) <= 1.5) || (y === 6) || (y >= 7 && y <= 9 && (x === 7 || x === 8) && y <= 8) || (y === 9 && x === 8) ||
    (y === 10 && Math.abs(x - 7.5) <= 1.5) || y >= 11;
  for (let y = 5; y <= 12; y++)
    for (let x = 4; x <= 11; x++) if (inGlass(x, y) && sandAt(x, y)) g[y][x] = ramp(SAND, 0.5 + 0.45 * lightK(x, y, 7.5, 8.5, 3.5) - (y === 12 ? 0.15 : 0));
  g[9][7] = ramp(GLASS, 0.4); // the stream is 1 px: the other neck pixel stays glass
  g[4][10] = g[3][10] = GLASS[3]; g[10][10] = GLASS[3]; // reflections on the right of each bulb
  // Oak caps (rows 1-2 and 13-14) and two turned posts (x 3 and 12, the right one lit).
  for (const [y0, y1] of [[1, 2], [13, 14]])
    for (let y = y0; y <= y1; y++) for (let x = 2; x <= 13; x++) g[y][x] = ramp(OAK, 0.3 + (x - 2) / 16 + (y === y0 ? 0.3 : -0.05));
  for (let y = 3; y <= 12; y++) { g[y][3] = ramp(OAK, y === 7 || y === 8 ? 0.2 : 0.38); g[y][12] = ramp(OAK, y === 7 || y === 8 ? 0.6 : 0.82); }
  return g;
}

// ---------- Battery: one glass cell for the fact and the alert, filled like a lit liquid ----------
// The geometry the app's fact has now (the whole inside, 10 columns): it reads at a glance and was seen on the bar.
// New: the fill is a lit cylinder (highlight row, body, shadow row), its level edge catches the light, and the charge
// glows into the empty column just ahead of it.
function cell(fill, tone, pulse = 1) {
  const g = blank(), EMPTY = "#1A1E2C";
  for (let y = 4; y <= 11; y++)
    for (let x = 1; x <= 12; x++) {
      const edge = y === 4 || y === 11 || x === 1 || x === 12;
      g[y][x] = edge ? ramp(GLASS, 0.5 + 0.5 * lightK(x, y, 6.5, 7.5, 6) - (y === 11 || x === 1 ? 0.3 : 0)) : EMPTY;
    }
  for (let y = 6; y <= 9; y++) { g[y][13] = STEEL[1]; g[y][14] = y === 6 ? STEEL[2] : STEEL[0]; }
  const body = (y) => ramp([tone[0], tone[1], tone[2]], [0.92, 0.62, 0.55, 0.5, 0.42, 0.12][y - 5]);
  for (let x = 2; x < 2 + fill; x++)
    for (let y = 5; y <= 10; y++) {
      let c = body(y);
      if (x === 1 + fill && fill < 10) c = mix(c, "#FFFFFF", y === 10 ? 0.08 : 0.2); // the level's edge
      if (x === fill && y === 6) c = mix(c, "#FFFFFF", 0.55); // a glint near the level, top right of the fill
      g[y][x] = mix(EMPTY, c, pulse);
    }
  const x = 2 + fill; // the glow ahead of the level: one column (two read as a second bar)
  if (x <= 11) for (let y = 5; y <= 10; y++) g[y][x] = mix(EMPTY, tone[3], 0.2 * pulse * (y === 5 || y === 10 ? 0.6 : 1));
  return g;
}
const charge = (i, pulse = 1) => cell([2, 3, 5, 8, 10][i], CELL[i === 0 ? "red" : i === 1 ? "amber" : "green"], pulse);

// ---------- Redrawn existing loops (art.mjs) ----------
const OFF = ["#343A48", "#4A5264", "#6A7488"];
const soft = (g, x, y, c, a) => {
  if (a <= 0.03 || x < 1 || x > 14 || y < 1 || y > 14) return;
  const under = g[y][x];
  g[y][x] = under && under.length === 7 ? mix(under, c.slice(0, 7), clamp(a)) : c.slice(0, 7) + alphaHex(a);
};

/** Leak, as art.mjs, with plumbing: the pipe has two joints (2 px collars at x 3-4 and 11-12, one row deeper) and a nut and spout over the
 *  drop (rows 3-4). The drop, its fall, the splash and the ripples are unchanged. */
function leak(t) {
  const g = blank();
  const phase = t % 12;
  if (phase < 7) {
    const cy = 5 + phase * 1.2, r = 1.4 + Math.min(phase, 2) * 0.3;
    for (let y = 2; y <= 14; y++)
      for (let x = 1; x <= 14; x++) {
        const dx = Math.abs(x - 7.5);
        const inside = y >= cy ? Math.hypot(dx, y - cy) <= r : y >= cy - r * 1.9 && dx <= r * ((y - (cy - r * 1.9)) / (r * 1.9)) ** 0.9 + 0.1;
        if (inside) g[y][x] = ramp(WATER, 0.55 + 0.5 * lightK(x, y, 7.5, cy, r + 0.5));
      }
    const sy = Math.round(cy - r * 0.4);
    if (sy <= 14 && g[sy][8]) g[sy][8] = WATER[4];
  }
  for (let x = 1; x <= 14; x++) { g[1][x] = ramp(STEEL5, 0.85 + (x - 2) / 60); g[2][x] = ramp(STEEL5, 0.35 + (x - 2) / 40); }
  for (const x0 of [3, 11]) // the joints: a 2 px collar standing 1 row below the pipe, its right column lit
    for (let y = 1; y <= 3; y++) { g[y][x0] = ramp(STEEL5, (y === 1 ? 0.55 : 0.2) + (y === 3 ? -0.1 : 0)); g[y][x0 + 1] = ramp(STEEL5, y === 1 ? 1 : y === 2 ? 0.62 : 0.45); }
  for (let x = 6; x <= 9; x++) g[3][x] = ramp(STEEL5, 0.4 + (x - 6) / 6); // the nut
  g[4][7] = STEEL5[1]; g[4][8] = STEEL5[3]; // the spout
  for (let x = 3; x <= 12; x++) g[14][x] = ramp(WATER, 0.15 + (x - 3) / 18);
  for (let x = 5; x <= 10; x++) g[13][x] = ramp(WATER, 0.35 + (x - 5) / 14);
  if (phase >= 7) {
    const rr = (phase - 6) * 1.2;
    for (let x = 1; x <= 14; x++) {
      const dx = Math.abs(x - 7.5);
      if (Math.abs(dx - rr) < 0.8 && x >= 3 && x <= 12) g[14][x] = WATER[3];
      if (Math.abs(dx - rr * 0.6) < 0.8 && x >= 5 && x <= 10) g[13][x] = WATER[4];
    }
    if (phase <= 8) for (const x of [5, 10]) soft(g, x, phase === 7 ? 11 : 10, WATER[4], phase === 7 ? 1 : 0.5);
  }
  return g;
}

/** Plug seen from the side, prongs up, as art.mjs, its casing now a continuous ramp (CHALK on, OFF5 off) lit from the
 *  top right like the dial's face; the green LED at level a lights the casing around it. `halo` (the loop only): the
 *  LED's light spills around the casing as a 1 px partial-alpha ring, strongest near the LED, breathing with it. */
const OFF5 = ["#262C3A", "#343A4A", "#465062", "#5C667A", "#7C869A"]; // art.mjs: cool, desaturated, never black
const inCase = (x, y) => (y >= 5 && y <= 10 && x >= 3 && x <= 12 && !((x === 3 || x === 12) && (y === 5 || y === 10))) || (y >= 11 && y <= 12 && x >= 6 && x <= 9);
function plug(a, halo = false, off = false) {
  const g = blank(), S = off ? OFF5 : CHALK;
  for (const x of [5, 10]) for (let y = 1; y <= 4; y++) g[y][x] = y === 1 ? STEEL[2] : STEEL[1];
  for (let y = 5; y <= 12; y++)
    for (let x = 3; x <= 12; x++) {
      if (!inCase(x, y)) continue;
      const rim = !inCase(x, y - 1) || !inCase(x + 1, y) ? 0.14 : 0, dark = !inCase(x - 1, y) || !inCase(x, y + 1) ? 0.12 : 0;
      g[y][x] = ramp(S, 0.55 + 0.42 * lightK(x, y, 7.5, 7.5, 5.5) + rim - dark);
    }
  for (let y = 13; y <= 14; y++) for (const x of [7, 8]) g[y][x] = OFF[0];
  if (off) { g[7][7] = "#1E2A26"; g[7][8] = "#2A3A34"; return g; }
  g[7][7] = mix("#1E7A3C", "#40E070", a); g[7][8] = mix("#2E9A50", "#C0FFD0", a);
  for (const [x, y] of [[6, 7], [9, 7], [7, 6], [8, 6], [7, 8], [8, 8]]) g[y][x] = mix(g[y][x], "#A0E8B0", 0.45 * a);
  if (halo)
    for (let y = 3; y <= 12; y++)
      for (let x = 1; x <= 14; x++) {
        if (g[y][x]) continue;
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy]?.[x + dx]?.length === 7 && y + dy >= 5 && y + dy <= 10);
        if (near) g[y][x] = "#70F090" + alphaHex(a * 0.5 * clamp(1.15 - Math.hypot(x - 7.5, (y - 7) * 1.4) / 8));
      }
  return g;
}

// ---------- Loops ----------
// New, only past a threshold (rest is still):
//   charge0 (15 % and under, red background): the red charge breathes, 12 frames at 4 fps. Same name as the still: the front plays the loop.
//   co2High (1000 ppm and over): the cloud slowly goes stale and clears, 16 frames at 4 fps (a 4 s breath). Shown by src/view.ts from 1000 ppm.
// Devices and alerts:
//   battery: the fact's cell, its red charge draining 3 -> 2 -> 1 columns and pulsing each second (12 frames, 4 fps).
//   leak: with joints and a spout (12 frames, 8 fps). switchOn: the LED's halo breathing (12 frames, 6 fps).
const sweep = (n) => range(n, (t) => breath(t, n));
export const iconLoops = () => ({
  charge0: [range(12, (t) => charge(0, 0.55 + 0.45 * breath(t, 12))), 4],
  co2High: [range(16, (t) => co2(0.55 * breath(t, 16))), 4],
  battery: [range(12, (t) => cell(t < 4 ? 3 : t < 8 ? 2 : 1, CELL.red, 0.55 + 0.45 * Math.cos((2 * Math.PI * t) / 4))), 4],
  leak: [range(12, leak), 8],
  switchOn: [sweep(12).map((a) => plug(0.25 + 0.75 * a, true)), 6],
});

export const iconStills = () => {
  const out = { co2: co2(), power: bolt(), humidity: drop(), gauge: gauge(), duration: duration(), switchOn: plug(1), switchOff: plug(0, false, true) };
  for (let i = 0; i <= 4; i++) out[`charge${i}`] = charge(i);
  return out;
};
