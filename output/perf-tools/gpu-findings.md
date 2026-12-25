# GPU raster investigation

Production rendering is restored. The rejected candidate patch is saved in tiles-candidate.patch. No browser flags were changed in either comparison group. Each group ran perf.mjs with five new Chrome processes per profile and path, 20 sessions per build. The passes group ran first and recheck second. Both runs showed substantial variance. On the same original code the older final group recorded 45.7 / 47.8 median FPS on mobile / desktop, versus 23.2 / 31.2 in recheck. Differences between batches cannot be attributed solely to code.

## Trace ownership

Use node gpu-report.cjs measurements/trace-final/1-390-scroll.trace.json measurements/trace-passes/1-390-scroll.trace.json. It counts the innermost raster flush once and identifies the enclosing GPU command client. Overlap does not establish causation or identify a specific DOM element. The traces are separate from FPS measurements.

- Original mobile trace. The renderer stops a LayerTreeHost at 1085 ms. The compositor spends 2346 ms in FinishGLOnImplThread waiting for its raster command buffer. The flow worker handles its first message at 3457 ms. The 290 ms GPU task at 5620 ms contains a 289.3 ms raster end flush on the RendererMainThread client. A 277 ms Dawn worker task runs concurrently. All three main-client flushes above 50 ms overlap long scroll gaps. Four of 14 long raster-worker flushes overlap scroll gaps. The largest worker flush was 783.9 ms.
- Candidate mobile trace. CPU backing hints on the small step and infrastructure light canvases, reuse of a gradient and a kernel, and pre-scaling the step mask. No main-client raster flush over 50 ms was recorded. Of 13 long raster-worker flushes, six overlap long scroll gaps. The largest was 597.6 ms. Compositor wait was still 1825.3 ms. One trace per build cannot establish a repeatable reduction.
- Static control probes on 390x844. Empty and text-only documents each reached 60.1 FPS with zero gaps. Blocking external scripts on the full page still left a 2968.5 ms startup-inclusive maximum. In that diagnostic, disabling backgrounds, shadows, masks, filters and blends together reduced this to 698.8 ms. These one-off probes alter appearance and were never used in the comparison. They implicate page raster workloads but do not isolate a single CSS declaration or prove a driver fault.
- The pixels.mjs comparison sampled five phases for each of seven effects. Small raster differences remained. Median first-interval desktop FPS regressed. Two original mobile runs had no second sample inside the first 1900 ms and are undefined. No missing intervals were replaced.

See measurements/passes-comparison.md for median and worst. The restored build passed all 19 Vitest tests. No 60 FPS claim is supported.
