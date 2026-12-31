import { buildFibres } from "./fibres";

export const FIBRES_PER_LANE = 2.4;
export const BED_PER_LANE = 4;
export const field = { density: 120, lanes: 41, seed: 22 };

/**
 * Fibres in lane space: lines down the flow, each brightening and fading along
 * its length on whole cycles of the period so the texture wraps without a seam.
 * The same few dozen bright fibres read as packed hairlines where the waist
 * squeezes them and as separate prismatic streaks where the fans spread them
 * three times wider. `bright` holds four kinds (white, warm, cyan, violet), one
 * per channel; `bed` is a denser, dimmer layer of fine lines, one channel.
 */
export type Fibres = ReturnType<typeof buildFibres>;
function fieldInputs(): [number, number, number] {
  const count = field.lanes * field.density / 100;
  return [Math.round(count * FIBRES_PER_LANE), Math.round(count * BED_PER_LANE), field.seed];
}

export function buildField() {
  return buildFibres(...fieldInputs());
}

let sharedFibres: Promise<Fibres> | undefined;

function firstContentPaint(): Promise<void> {
  if (!globalThis.PerformanceObserver?.supportedEntryTypes.includes('paint') ||
      performance.getEntriesByName('first-contentful-paint').length) return Promise.resolve();
  return new Promise(resolve => {
    const done = () => {
      observer.disconnect();
      clearTimeout(timeout);
      resolve();
    };
    const observer = new PerformanceObserver(list => {
      if (list.getEntriesByName('first-contentful-paint').length) done();
    });
    // Background tabs can suppress paint timing until they are visible.
    const timeout = window.setTimeout(done, 1500);
    observer.observe({type: 'paint', buffered: true});
  });
}

// Only used by browsers without worker WebGL.
export function prepareGraphics() {
  if (sharedFibres) return sharedFibres;
  // Prepare pixels in parallel with the first paint. Only main-thread GPU
  // work has to wait for the browser to present the actual page.
  const painted = firstContentPaint();
  const pixels = new Promise<Fibres>(resolve => {
    let worker: Worker | undefined;
    const fallback = () => {
      worker?.terminate();
      resolve(buildField());
    };
    try {
      worker = new Worker(new URL("./fibres.worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = event => {
        worker?.terminate();
        resolve(event.data);
      };
      worker.onerror = fallback;
      worker.postMessage(fieldInputs());
    } catch {
      fallback();
    }
  });
  sharedFibres = Promise.all([painted, pixels]).then(([, fibres]) => fibres);
  return sharedFibres;
}
