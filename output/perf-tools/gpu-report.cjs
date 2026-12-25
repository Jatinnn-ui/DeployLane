const fs = require('node:fs')
const readline = require('node:readline')

// Consume the newline-separated events in the Chrome trace exported by perf.mjs.
// CommandBuffer, RasterDecoder and the outer GPU task are nested. Count just
// the inner raster flush, and use its parent only to identify the client.
async function inspect(file) {
  const row = JSON.parse(fs.readFileSync(file.replace('.trace.json', '.json')))
  let origin
  const events = []
  for await (const line of readline.createInterface({input: fs.createReadStream(file)})) {
    if (!/navigationStart|RendererMainThread|RendererRasterWorker|DoEndRasterCHROMIUM::Flush|FinishGLOnImplThread|DawnPlatformImpl::RunWorkerTask/.test(line)) continue
    if (!line.startsWith('{')) continue
    const e = JSON.parse(line.replace(/,$/, ''))
    if (e.name === 'navigationStart') origin ??= e.ts
    if (e.dur >= 50000) events.push(e)
  }
  if (origin === undefined || !row.scroll) throw Error('Expected a navigation + scroll recording')
  const round = n => Math.round(n * 10) / 10
  const waits = events.filter(e => e.name === 'ProxyImpl::FinishGLOnImplThread')
  const gaps = []
  let t = row.scroll.start
  for (const ms of row.scroll.gaps) {
    if (ms > 50) gaps.push({start:t,end:t+ms})
    t += ms
  }
  const flushes = events.filter(e => e.name === 'RasterDecoderImpl::DoEndRasterCHROMIUM::Flush')
  const result = flushes.map(f => {
    const client = events.find(e => e.pid === f.pid && e.tid === f.tid &&
      ['RendererMainThread','RendererRasterWorker'].includes(e.name) &&
      e.ts <= f.ts && e.ts + e.dur >= f.ts + f.dur)
    const start = (f.ts - origin)/1000
    const end = start + f.dur/1000
    const overlap = e => e.ts < f.ts+f.dur && e.ts+e.dur > f.ts
    return {
      client: client?.name ?? 'other', start: round(start), duration: round(f.dur/1000),
      overlapsFinish: waits.some(overlap),
      overlapsDawn: events.some(e => e.name === 'DawnPlatformImpl::RunWorkerTask' && overlap(e)),
      overlapsScrollGap: gaps.some(g => start < g.end && end > g.start)
    }
  })
  return {file, scrollStart:row.scroll.start, waits:waits.map(w=>round(w.dur/1000)), result}
}
;(async () => {
  for (const file of process.argv.slice(2)) {
    const report = await inspect(file)
    fs.writeFileSync(file+'.raster.json',JSON.stringify(report,null,2))
    console.log(file, report.waits)
    for(const client of ['RendererMainThread','RendererRasterWorker','other']) {
      const rows = report.result.filter(r=>r.client===client)
      console.log(client, rows.length, 'during gaps', rows.filter(r=>r.overlapsScrollGap).length, 'peak ms',Math.max(0,...rows.map(r=>r.duration)))
    }
  }
})()
