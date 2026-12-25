// Same cell equations as the glyph-card shader. On this card all text is
// outside the canvas, so the shader's text exclusion rectangle list is empty.
type Settings = {
  [key: string]: string | number | boolean;
  word: string; symbols: string; fps: number; speed: number; glyphSize: number;
  glyphWeight: number; handTrail: number; handRadius: number; handStrength: number;
  blob: number; warp: number; detail: number; driftX: number; driftY: number;
  holes: number; band: number; depthSpan: number; depthBias: number;
  accentShare: number; midShare: number; dimShare: number; edgeInk: number; colorScale: number;
};
type View = {
  clientWidth: number; clientHeight: number; dpr: number;
  visible: boolean; reduced: boolean; appearance: string;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const fade = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
const smooth = (x: number) => x * x * (3 - 2 * x);

function random(x: number, y: number, z: number, salt: number) {
  x = Math.imul(x + salt, 1664525) + 1013904223;
  y = Math.imul(y + salt * 7, 1664525) + 1013904223;
  z = Math.imul(z + salt * 13, 1664525) + 1013904223;
  x += Math.imul(y, z); y += Math.imul(z, x); z += Math.imul(x, y);
  x ^= x >>> 16; y ^= y >>> 16; z ^= z >>> 16;
  x += Math.imul(y, z); y += Math.imul(z, x); z += Math.imul(x, y);
  return ((x ^ y ^ z) & 0xffffff) / 0xffffff;
}

// Adjacent cells sample the same eight corners. Cache their unit vectors,
// bounding the cache as the field drifts over a long session.
const gradients = new Map<number, number[]>();
function corner(x: number, y: number, z: number, dx: number, dy: number, dz: number) {
  const key = (z * 65536 + y) * 65536 + x;
  let g = gradients.get(key);
  if (!g) {
    const a = random(x,y,z,1) * 2 * Math.PI;
    const h = random(x,y,z,2) * 2 - 1;
    const r = Math.sqrt(Math.max(0, 1 - h*h));
    g = [r*Math.cos(a), r*Math.sin(a), h];
    gradients.set(key,g);
  }
  return g[0]*dx + g[1]*dy + g[2]*dz;
}
function noise(a: number, b: number, c: number) {
  const x = Math.floor(a), y = Math.floor(b), z = Math.floor(c);
  const u = a-x, v = b-y, w = c-z, fx = fade(u), fy = fade(v);
  return mix(
    mix(mix(corner(x,y,z,u,v,w), corner(x+1,y,z,u-1,v,w), fx),
        mix(corner(x,y+1,z,u,v-1,w), corner(x+1,y+1,z,u-1,v-1,w), fx), fy),
    mix(mix(corner(x,y,z+1,u,v,w-1), corner(x+1,y,z+1,u-1,v,w-1), fx),
        mix(corner(x,y+1,z+1,u,v-1,w-1), corner(x+1,y+1,z+1,u-1,v-1,w-1), fx), fy),
    fade(w));
}

export function createGlyphField(canvas: OffscreenCanvas, s: Settings, seed: number[], font: string, loaded: Promise<unknown>) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Canvas 2D unavailable");
  const [sx,sy,sz] = seed;
  const trail: { x: number; y: number; time: number }[] = [];
  let view: View, elapsed = 0, previous = 0, frame = 0, lastStep = -1;
  let loadedFont = false, announced = "";
  const word = Array.from(s.word.toUpperCase()), ramp = Array.from(s.symbols);

  function paint() {
    if (!loadedFont || !ctx || !view.clientWidth || !view.clientHeight) return;
    if (gradients.size > 16384) gradients.clear();
    const scale = Math.min(2,view.dpr);
    const width = Math.round(view.clientWidth * scale), height = Math.round(view.clientHeight * scale);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const density = Math.min(80,Math.max(12,Math.round(view.clientHeight/11)));
    const cell = Math.max(2,Math.round(Math.min(width,height)/density));
    const cols = Math.ceil(width/cell), rows = Math.ceil(height/cell);
    const ox = Math.floor((width-cols*cell)/2), oy = Math.floor((height-rows*cell)/2);
    const color = (name: string) => String(s[name + (view.appearance === "dark" ? "Dark" : "")]);
    const tones = ["accent","dim","mid","ink"].map(color);
    ctx.fillStyle = color("bg");
    ctx.fillRect(0,0,width,height);
    ctx.font = s.glyphWeight + " " + (cell*s.glyphSize*0.86/0.92) + 'px "' + font + '", monospace';
    ctx.textAlign = "center";
    const baseline = ctx.measureText("H").actualBoundingBoxAscent/2;
    const time = elapsed*s.speed, t = time*2.2;
    const touches = trail.map(p => ({
      x: (p.x*width-ox)/cell/density, y: (rows-(p.y*height-oy)/cell)/density,
      gain: smooth(clamp(1-(elapsed-p.time)/s.handTrail))
    })).filter(p=>p.gain>0);
    for (let j=0;j<rows;j++) for (let i=0;i<cols;i++) {
      const x=(i+0.5)/density, y=(j+0.5)/density;
      const qx=x/s.blob-s.driftX*t, qy=y/s.blob+s.driftY*t;
      const a=qx+s.warp*noise(qx*.9+sx,qy*.9+sy,t*.11+sz);
      const b=qy+s.warp*noise(qx*.9+sy+9.1,qy*.9+sx+9.1,t*.11-sz);
      const n=noise(a,b,t*.23+sz*3)+s.detail*noise(a*2.3+4.7,b*2.3+4.7,t*.31);
      let above=n/(1+.6*s.detail)*1.35+.5-s.holes;
      for (const p of touches) {
        const d2=((x-p.x)**2+(y-p.y)**2)/s.handRadius**2;
        above-=s.handStrength*p.gain*Math.exp(-d2*2.2);
      }
      if (above<=0) continue;
      const hue=noise(x/s.colorScale+sx*3.1,y/s.colorScale+sy*3.1,time*.77);
      let tone=clamp((hue*1.4+.5)*.75+random(i,j,0,5)*.25);
      let glyph;
      if (above<s.band) {
        glyph=word[Math.floor(above/s.band*word.length)];
        tone=mix(tone,1,s.edgeInk);
      } else {
        const shade=smooth(clamp((noise(x/(s.blob*.3)+11.3,y/(s.blob*.3)+11.3,t*.5)+.32)/.64));
        const depth=clamp((above-s.band)/s.depthSpan);
        const u=clamp(mix(shade,depth,s.depthBias)+(random(i,j,0,9)-.5)*.3);
        glyph=ramp[Math.min(ramp.length-1,Math.floor(u*ramp.length))];
      }
      if (!glyph || glyph===" ") continue;
      const split=s.accentShare+s.dimShare;
      ctx.fillStyle=tones[tone<s.accentShare?0:tone<split?1:tone<split+s.midShare?2:3];
      ctx.fillText(glyph,ox+(i+.5)*cell,oy+(rows-j-.5)*cell+baseline);
    }
    if (announced !== view.appearance) {
      announced = view.appearance;
      requestAnimationFrame(() => self.postMessage({ ready: announced }));
    }
  }
  function tick(now: number) {
    elapsed+=Math.max(0,Math.min(.1,(now-previous)/1000));
    previous=now;
    const step=Math.floor(elapsed*s.fps);
    if (step!==lastStep) { lastStep=step; paint(); }
    frame=requestAnimationFrame(tick);
  }
  loaded.then(()=>{
    loadedFont=true;
    if (view) paint();
  });
  return {
    pointer(x:number,y:number) {
      if (!s.hand || view.reduced) return;
      const last=trail[trail.length-1];
      if (last && elapsed-last.time<Math.max(.02,s.handTrail/12)) Object.assign(last,{x,y,time:elapsed});
      else trail.push({x,y,time:elapsed});
      if (trail.length>12) trail.shift();
    },
    update(next:View) {
      const repaint=!view || view.appearance!==next.appearance || view.clientWidth!==next.clientWidth ||
        view.clientHeight!==next.clientHeight || view.dpr!==next.dpr;
      view=next;
      if (repaint && loadedFont) paint();
      if (view.visible && !view.reduced) {
        if (!frame) { previous=performance.now(); frame=requestAnimationFrame(tick); }
      } else { cancelAnimationFrame(frame); frame=0; }
    }
  };
}
