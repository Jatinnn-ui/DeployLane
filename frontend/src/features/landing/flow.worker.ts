import { createFlow, type FlowInput, type FlowView } from "./flow-renderer";
import { buildField } from "./graphics";

export type FlowMessage =
  | { type: "init"; view: FlowView; surface: OffscreenCanvas }
  | { type: "input"; index: number; event: FlowInput };

let flow: ReturnType<typeof createFlow>;
let active = 0;
self.onmessage = ({ data }: MessageEvent<FlowMessage>) => {
  if (data.type === "input") {
    active = data.index;
    flow?.input(data.event);
    return;
  }
  if (typeof requestAnimationFrame !== "function") throw new Error("Worker frames unavailable");
  active = data.view.hero ? 0 : 1;
  flow = createFlow(data.surface, buildField(), data.view, palette => {
    const index = active;
    if (!palette) self.postMessage({ index, palette });
    else requestAnimationFrame(() => self.postMessage({ index, palette }));
  });
  if (!flow) throw new Error("Offscreen WebGL unavailable");
};
