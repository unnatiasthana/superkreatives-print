import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { GARMENTS } from "./garment-url";

const N = 1200;
type Layers = { photo: Buffer; map: Buffer; mid: number };
const cache = new Map<string, Promise<Layers>>();

/** The white product picture, and a map of it: R = fabric shading, G = garment, B = print. */
function layers(category: string) {
  let hit = cache.get(category);
  if (!hit) {
    const raw = async (file: string) => sharp(await readFile(path.join(process.cwd(), file))).toColourspace("srgb").removeAlpha().raw().toBuffer();
    hit = Promise.all([raw(`public/designs/${category}/b.webp`), raw(`seed/garments/${category}.png`)]).then(([photo, map]) => ({ photo, map, mid: middle(map) }));
    hit.catch(() => cache.delete(category));
    cache.set(category, hit);
  }
  return hit;
}

/** The most typical shade of the fabric. It is shown in exactly the chosen colour. */
function middle(map: Buffer) {
  const count = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < map.length; i += 3) if (map[i + 1] > 250) { count[map[i]]++; total++; }
  let seen = 0;
  return count.findIndex((n) => (seen += n) >= total / 2) / 255;
}

/** Dyes the garment in the picture. The background, its shadow and the print keep their own pixels. */
export async function dye(category: string, hex: string, { plain = false, size = N } = {}): Promise<Buffer> {
  if (!(GARMENTS as readonly string[]).includes(category) || !/^[0-9a-f]{6}$/.test(hex)) throw new Error("Unknown garment picture");
  const { photo, map, mid } = await layers(category);
  const n = parseInt(hex, 16);
  const rgb = [n >> 16, (n >> 8) & 255, n & 255];
  const light = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  // Dark cloth shows its folds as highlights, light cloth as shadows. Pure black needs a little lift for either to show.
  const lift = 26 * (1 - light) ** 6;
  // White cloth photographs just below pure white, which leaves room for its highlights.
  const level = 1 - 0.055 * light ** 6;
  const contrast = 0.36 + 0.55 * (1 - light) ** 4;
  const out = Buffer.allocUnsafe(photo.length);
  const curve = Array.from({ length: 256 }, (_, s) => 1 + contrast * (s / 255 - mid));
  for (let i = 0; i < photo.length; i += 3) {
    const cloth = map[i + 1] / 255, ink = plain ? 0 : map[i + 2] / 255, k = curve[map[i]];
    for (let c = 0; c < 3; c++) {
      const dyed = Math.min(255, (lift + rgb[c] * (1 - lift / 255)) * k * level);
      const base = photo[i + c] * (1 - cloth) + dyed * cloth;
      out[i + c] = Math.round(base * (1 - ink) + photo[i + c] * ink);
    }
  }
  return sharp(out, { raw: { width: N, height: N, channels: 3 } }).resize(size, size).webp({ quality: size < 500 ? 78 : 84 }).toBuffer();
}
