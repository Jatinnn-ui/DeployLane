export const FIB_W = 2048;
export const FIB_H = 256;
export const FIB_U0 = -0.15;
export const FIB_U1 = 1.15;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildFibres(
  nBright: number,
  nBed: number,
  seed: number,
): { bright: Uint8Array; bed: Uint8Array } {
  const rnd = mulberry32(seed * 9973 + 17);
  const span = FIB_U1 - FIB_U0;
  const lay = (
    acc: Float32Array,
    ch: number,
    stride: number,
    u: number,
    sig: number,
    amp: number,
    gate: number,
  ) => {
    const x = ((u - FIB_U0) / span) * FIB_W;
    const k1 = 1 + Math.floor(rnd() * 3);
    const k2 = 4 + Math.floor(rnd() * 6);
    const k3 = 11 + Math.floor(rnd() * 14);
    const p1 = rnd();
    const p2 = rnd();
    const p3 = rnd();
    const x0 = Math.floor(x - 3 * sig);
    const x1 = Math.ceil(x + 3 * sig);
    const wts: number[] = [];
    for (let xi = x0; xi <= x1; xi++)
      wts.push(Math.exp(-0.5 * ((xi + 0.5 - x) / sig) ** 2) / (sig * 2.5066));
    for (let row = 0; row < FIB_H; row++) {
      const s = row / FIB_H;
      const n =
        0.5 * Math.sin(2 * Math.PI * (k1 * s + p1)) +
        0.32 * Math.sin(2 * Math.PI * (k2 * s + p2)) +
        0.18 * Math.sin(2 * Math.PI * (k3 * s + p3));
      const t = Math.min(1, Math.max(0, (n + gate) / 0.8));
      const a = amp * t * t * (3 - 2 * t);
      if (a <= 0.002) continue;
      for (let xi = x0, k = 0; xi <= x1; xi++, k++) {
        if (xi < 0 || xi >= FIB_W) continue;
        acc[(row * FIB_W + xi) * stride + ch] += a * wts[k];
      }
    }
  };
  const accB = new Float32Array(FIB_W * FIB_H * 4);
  for (let f = 0; f < nBright; f++) {
    const u = -0.05 + 1.1 * ((f + rnd()) / nBright);
    const r = rnd();
    const ch = r < 0.4 ? 0 : r < 0.62 ? 1 : r < 0.82 ? 2 : 3;
    lay(accB, ch, 4, u, 0.8 + 0.7 * rnd(), 0.35 + 0.65 * rnd(), 0.02);
  }
  const accD = new Float32Array(FIB_W * FIB_H);
  for (let f = 0; f < nBed; f++)
    lay(accD, 0, 1, -0.06 + 1.12 * rnd(), 0.6 + 0.5 * rnd(), 0.2 + 0.6 * rnd(), 0.35);
  const enc = (acc: Float32Array) => {
    const out = new Uint8Array(acc.length);
    for (let i = 0; i < acc.length; i++)
      out[i] = Math.min(255, Math.round(Math.sqrt(Math.min(1, acc[i] * 1.6)) * 255));
    return out;
  };
  return { bright: enc(accB), bed: enc(accD) };
}

