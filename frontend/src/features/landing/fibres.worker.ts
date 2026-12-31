import { buildFibres } from "./fibres";

self.onmessage = ({ data: [bright, bed, seed] }) => {
  const pixels = buildFibres(bright, bed, seed);
  self.postMessage(pixels, { transfer: [pixels.bright.buffer, pixels.bed.buffer] });
};
