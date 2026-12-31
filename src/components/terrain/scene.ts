import * as THREE from "three";

/** The real land around Jinka: 36.0E to 37.2E, 4.6N to 6.1N. Elevation arrives as a 66 KB image, two metres per step. */
export interface View { at: [number, number]; dist: number; tilt: number; turn: number; lift?: number }
export interface Options { view: View; dpr?: number; drift?: boolean; detail?: number; interactive?: boolean; clear?: boolean; warmth?: number; onFrame?: (project: (u: number, v: number) => { x: number; y: number; visible: boolean }) => void; reliefUrl?: string; placesUrl?: string }
export const VIEWS: Record<string, View> = {
  hero: { at: [0.6, 0.31], dist: 3.5, tilt: 14, turn: -46, lift: 0.34 },
  region: { at: [0.44, 0.5], dist: 10.2, tilt: 48, turn: 0 },
  jinka: { at: [0.54, 0.24], dist: 3.2, tilt: 27, turn: -12 },
  "lower-omo-valley": { at: [0.34, 0.72], dist: 5.2, tilt: 24, turn: 20 },
  "mago-national-park": { at: [0.3, 0.3], dist: 3.4, tilt: 22, turn: 62 },
  "omo-river": { at: [0.12, 0.5], dist: 3.6, tilt: 38, turn: 12 },
  "south-omo-museum": { at: [0.52, 0.22], dist: 2.4, tilt: 20, turn: -70 },
  "local-markets": { at: [0.63, 0.36], dist: 3.0, tilt: 28, turn: -52 },
  landscapes: { at: [0.7, 0.47], dist: 3.4, tilt: 15, turn: -20 },
};
const W = 10, EXAG = 0.98 / 3000; // horizontal units across the map, height units per metre (about 4.5 to 1)

type Data = { w: number; h: number; elev: Float32Array; omo: [number, number][][] };
let cached: Promise<Data> | undefined;
function load(relief: string, places: string): Promise<Data> {
  return (cached ??= (async () => {
    const [img, p] = await Promise.all([fetch(relief).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" })), fetch(places).then((r) => r.json())]);
    const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
    const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, c.width, c.height).data, elev = new Float32Array(c.width * c.height);
    for (let i = 0; i < elev.length; i++) elev[i] = (px[i * 4] * 256 + px[i * 4 + 1]) * 2;
    return { w: c.width, h: c.height, elev, omo: p.omo };
  })().catch((e) => { cached = undefined; throw e; }));
}

/** Sun shadow, sky openness and slope, worked out once so the shader stays cheap on phones. */
function bake(d: Data) {
  const { w, h, elev } = d, out = new Float32Array(w * h * 4), cell = W / w, z = (x: number, y: number) => elev[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))] * EXAG;
  const sx = 0.94, sy = -0.34, slope = 0.14; // low sun, east and a little north
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, z0 = z(x, y), dx = (z(x - 1, y) - z(x + 1, y)) / (2 * cell), dy = (z(x, y - 1) - z(x, y + 1)) / (2 * cell), n = Math.hypot(dx, dy, 1);
    let sh = 0; for (let s = 1.5; s < 34; s += 1.5) sh = Math.max(sh, (z(Math.round(x + sx * s), Math.round(y + sy * s)) - z0 - slope * s * cell) / (0.05 + s * cell * 0.12));
    let oc = 0; for (let a = 0; a < 8; a++) { const cx = Math.cos(a * 0.785), cy = Math.sin(a * 0.785); let m = 0; for (const s of [2, 5, 10]) m = Math.max(m, (z(Math.round(x + cx * s), Math.round(y + cy * s)) - z0) / (s * cell)); oc += Math.min(1, m); }
    const diff = Math.max(0, (dx * sx + dy * sy + slope * 1.3) / (n * Math.hypot(1, slope * 1.3)));
    out[i * 4] = elev[i]; out[i * 4 + 1] = diff * (1 - Math.min(1, Math.max(0, sh))); out[i * 4 + 2] = 1 - oc / 8; out[i * 4 + 3] = 1 - 1 / n;
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

const FRAG = /* glsl */ `
precision highp float;
uniform sampler2D map; uniform vec3 eye; uniform float far; uniform float near; uniform float warmth; uniform vec2 texel;
varying vec2 vUv; varying vec3 vPos;
vec3 mix4(float t){ // lowland clay, acacia plain, green shoulder, high forest
  vec3 a=vec3(.60,.36,.22), b=vec3(.62,.50,.29), c=vec3(.27,.38,.22), d=vec3(.08,.22,.165);
  return t<.22?mix(a,b,t/.22):t<.52?mix(b,c,(t-.22)/.30):mix(c,d,clamp((t-.52)/.34,0.,1.)); }
vec4 soft(vec2 uv){ // cubic B-spline lookup: linear sampling leaves visible facets this close to the ground
  vec2 st=uv/texel-.5, i=floor(st), f=st-i, f2=f*f, f3=f2*f;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6., w1=(4.-6.*f2+3.*f3)/6., w2=(1.+3.*f+3.*f2-3.*f3)/6., w3=f3/6., g0=w0+w1, g1=w2+w3;
  vec2 a=(i-.5+w1/g0+0.)*texel, b=(i+1.5+w3/g1)*texel;
  return g0.y*(g0.x*texture2D(map,vec2(a.x,a.y))+g1.x*texture2D(map,vec2(b.x,a.y)))+g1.y*(g0.x*texture2D(map,vec2(a.x,b.y))+g1.x*texture2D(map,vec2(b.x,b.y))); }
void main(){
  vec4 m=soft(vUv); float e=m.r; float t=clamp((e-360.)/2500.,0.,1.);
  vec3 base=mix4(t); base=mix(base,base*vec3(.78,.70,.62),smoothstep(.18,.5,m.a));
  vec3 sun=mix(vec3(1.35,1.18,.92),vec3(1.75,1.12,.66),warmth), sky=vec3(.20,.31,.34);
  vec3 col=base*(sun*m.g*1.45+sky*(.45+.75*m.b)*m.b);
  float w=fwidth(e), major=abs(fract(e/500.-.5)-.5)*500./max(w,.001), minor=abs(fract(e/100.-.5)-.5)*100./max(w,.001);
  float d=distance(vPos,eye);
  float ln=(1.-smoothstep(.4,1.5,major))*.5*(1.-smoothstep(90.,240.,w)); ln=max(ln,(1.-smoothstep(.3,1.2,minor))*.26*(1.-smoothstep(14.,44.,w)));
  col=mix(col,vec3(.93,.76,.45),ln*(.35+.65*m.g));
  float fog=1.-exp(-pow(max(0.,d-near)/far,1.5)); fog*=mix(1.,.55,smoothstep(.5,1.6,vPos.y));
  vec3 haze=mix(vec3(.36,.47,.44),vec3(.92,.70,.45),clamp(.5+.5*normalize(vPos-eye).x,0.,1.)*warmth);
  col=mix(col,haze,fog);
  vec2 q=smoothstep(vec2(0.),vec2(.035),vUv)*smoothstep(vec2(0.),vec2(.035),1.-vUv);
  gl_FragColor=vec4(pow(col/(col*.32+.86),vec3(.90)),q.x*q.y);
}`;
const SKY = /* glsl */ `
varying vec3 vDir; uniform float warmth;
void main(){ vec3 d=normalize(vDir); float h=clamp(d.y*2.6,0.,1.), east=pow(clamp(.5+.5*normalize(d.xz+1e-4).x,0.,1.),1.6);
  vec3 low=mix(vec3(.36,.47,.44),vec3(.92,.70,.45),clamp(.5+.5*d.x,0.,1.)*warmth), mid=mix(vec3(.17,.29,.28),vec3(.55,.45,.35),east*.6*warmth), top=vec3(.035,.10,.085);
  vec3 c=mix(low,mid,smoothstep(0.,.35,h)); c=mix(c,top,smoothstep(.25,1.,h));
  c+=vec3(.5,.36,.2)*pow(max(0.,dot(d,normalize(vec3(.93,.13,-.34)))),18.)*.62*warmth;
  gl_FragColor=vec4(c,1.); 
}`;

export async function createTerrain(canvas: HTMLCanvasElement, o: Options) {
  const data = await load(o.reliefUrl ?? "/terrain/relief.webp", o.placesUrl ?? "/terrain/places.json");
  const { w, h, elev } = data, H = (W * h) / w, warmth = o.warmth ?? 1;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: !!o.clear, powerPreference: "low-power" });
  renderer.setPixelRatio(o.dpr ?? Math.min(window.devicePixelRatio, 1.75));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.05, 60), tex = bake(data);
  const elevAt = (u: number, v: number) => { const x = Math.min(w - 1.001, Math.max(0, u * w - 0.5)), y = Math.min(h - 1.001, Math.max(0, v * h - 0.5)), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, g = (a: number, b: number) => elev[b * w + a]; return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy; };
  const world = (u: number, v: number, up = 0) => new THREE.Vector3((u - 0.5) * W, elevAt(u, v) * EXAG + up, (v - 0.5) * H);

  const step = 1 / (o.detail ?? 1), nx = Math.round((w - 1) / step), ny = Math.round((h - 1) / step), pos = new Float32Array((nx + 1) * (ny + 1) * 3), uv = new Float32Array((nx + 1) * (ny + 1) * 2), idx = new Uint32Array(nx * ny * 6);
  for (let y = 0, k = 0; y <= ny; y++) for (let x = 0; x <= nx; x++, k++) { const u = (x / nx) * (1 - 1 / w) + 0.5 / w, v = (y / ny) * (1 - 1 / h) + 0.5 / h, p = world(u, v); pos.set([p.x, p.y, p.z], k * 3); uv.set([u, v], k * 2); }
  for (let y = 0, k = 0; y < ny; y++) for (let x = 0; x < nx; x++, k += 6) { const a = y * (nx + 1) + x, b = a + 1, c = a + nx + 1; idx.set([a, c, b, b, c, c + 1], k); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const uniforms = { map: { value: tex }, eye: { value: camera.position }, far: { value: 5 }, near: { value: 2 }, warmth: { value: warmth }, texel: { value: new THREE.Vector2(1 / w, 1 / h) } };
  const mat = new THREE.ShaderMaterial({ uniforms, transparent: true, fragmentShader: FRAG, vertexShader: "varying vec2 vUv; varying vec3 vPos; void main(){ vUv=uv; vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }" });
  scene.add(new THREE.Mesh(geo, mat));

  // The Omo and its reaches, as a flat ribbon laid just above the ground.
  const rv: number[] = [];
  for (const line of data.omo) {
    const pts = new THREE.CatmullRomCurve3(line.filter(([u, v]) => u > 0.004 && u < 0.996 && v > 0.004 && v < 0.996).map(([u, v]) => new THREE.Vector3(u, 0, v))).getPoints(line.length * 5).map((p) => world(p.x, p.z, 0.014)), wd = 0.015;
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], s = new THREE.Vector3(b.z - a.z, 0, a.x - b.x).normalize().multiplyScalar(wd); const q = [a.clone().add(s), a.clone().sub(s), b.clone().add(s), b.clone().sub(s)]; for (const k of [0, 1, 2, 2, 1, 3]) rv.push(q[k].x, q[k].y, q[k].z); }
  }
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.Float32BufferAttribute(rv, 3));
  const river = new THREE.Mesh(rg, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms, vertexShader: "varying vec3 vPos; void main(){ vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "uniform vec3 eye; uniform float far; uniform float near; varying vec3 vPos; void main(){ float d=distance(vPos,eye); float f=exp(-pow(max(0.,d-near)/far,1.5)); gl_FragColor=vec4(vec3(1.,.86,.60),.9*f);}" }));
  scene.add(river);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { warmth: { value: warmth } }, vertexShader: "varying vec3 vDir; void main(){ vDir=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.); }", fragmentShader: SKY }));
  if (!o.clear) scene.add(sky); sky.frustumCulled = false; sky.renderOrder = -1;

  let view = { ...o.view }, goal = { ...o.view }, px = 0, py = 0, mx = 0, my = 0, raf = 0, dead = false, last = 0, time = 0, visible = true;
  const place = () => {
    const tilt = THREE.MathUtils.degToRad(Math.max(6, view.tilt + my * 2)), turn = THREE.MathUtils.degToRad(view.turn + mx * 4 + (o.drift ? Math.sin(time * 0.045) * 9 : 0)), at = world(view.at[0], view.at[1]), asp = canvas.clientWidth / Math.max(1, canvas.clientHeight), dist = view.dist * (asp < 1 ? 1 + (1 - asp) * 0.55 : 1);
    at.y = at.y * 0.6 + (view.lift ?? 0);
    camera.position.set(at.x + Math.sin(turn) * Math.cos(tilt) * dist, at.y + Math.sin(tilt) * dist, at.z + Math.cos(turn) * Math.cos(tilt) * dist);
    const u = camera.position.x / W + 0.5, v = camera.position.z / H + 0.5; // never fly through a hill
    if (u > 0 && u < 1 && v > 0 && v < 1) camera.position.y = Math.max(camera.position.y, elevAt(u, v) * EXAG + 0.22);
    camera.lookAt(at); uniforms.near.value = dist * 0.75; uniforms.far.value = dist * (view.tilt > 40 ? 3.4 : 1.15);
  };
  const resize = () => { const cw = canvas.clientWidth, ch = canvas.clientHeight; if (!cw || !ch) return; renderer.setSize(cw, ch, false); camera.aspect = cw / ch; camera.updateProjectionMatrix(); };
  const v3 = new THREE.Vector3();
  const project = (u: number, v: number) => { v3.copy(world(u, v, 0.05)).project(camera); return { x: (v3.x * 0.5 + 0.5) * canvas.clientWidth, y: (-v3.y * 0.5 + 0.5) * canvas.clientHeight, visible: v3.z < 1 && Math.abs(v3.x) < 1 && Math.abs(v3.y) < 1 }; };
  const draw = () => { place(); renderer.render(scene, camera); o.onFrame?.(project); };
  const tick = (now: number) => {
    raf = 0; if (dead || !visible) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; time += dt;
    const k = 1 - Math.exp(-dt * 3.2), lerp = (a: number, b: number) => a + (b - a) * k;
    mx = lerp(mx, px); my = lerp(my, py);
    view = { at: [lerp(view.at[0], goal.at[0]), lerp(view.at[1], goal.at[1])], dist: lerp(view.dist, goal.dist), tilt: lerp(view.tilt, goal.tilt), turn: lerp(view.turn, goal.turn), lift: lerp(view.lift ?? 0, goal.lift ?? 0) };
    draw();
    const still = Math.abs(view.turn - goal.turn) + Math.abs(view.dist - goal.dist) + Math.abs(view.tilt - goal.tilt) + Math.abs(view.at[0] - goal.at[0]) * 50 + Math.abs(view.at[1] - goal.at[1]) * 50 < 0.02;
    if (o.drift || !still) wake();
  };
  const wake = () => { if (!raf && !dead && visible) raf = requestAnimationFrame(tick); };
  const cleanups: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, k: K | string, f: (e: any) => void, opt?: AddEventListenerOptions) => { el.addEventListener(k as string, f, opt); cleanups.push(() => el.removeEventListener(k as string, f)); };
  if (o.drift && matchMedia("(hover: hover)").matches) on(window, "pointermove", (e) => { px = (e.clientX / innerWidth) * 2 - 1; py = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });
  if (o.interactive) {
    let held: { x: number; y: number } | null = null;
    canvas.style.touchAction = "pan-y"; // the page must still scroll under a finger
    on(canvas, "pointerdown", (e) => { held = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
    on(canvas, "pointermove", (e) => { if (!held) return; goal.turn -= (e.clientX - held.x) * 0.3; if (e.pointerType === "mouse") goal.tilt = Math.min(72, Math.max(16, goal.tilt + (e.clientY - held.y) * 0.2)); held = { x: e.clientX, y: e.clientY }; wake(); });
    for (const k of ["pointerup", "pointercancel"]) on(canvas, k, () => { held = null; });
  }
  const ro = new ResizeObserver(() => { resize(); draw(); }); ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { last = performance.now(); wake(); } }); io.observe(canvas);
  resize(); draw(); wake();
  return {
    go: (v: Partial<View>) => { goal = { ...goal, ...v }; wake(); }, turnBy: (d: number) => { goal.turn += d; wake(); }, zoomBy: (f: number) => { goal.dist = Math.min(14, Math.max(1.8, goal.dist * f)); wake(); },
    dispose: () => { dead = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); cleanups.forEach((f) => f()); geo.dispose(); mat.dispose(); rg.dispose(); (river.material as THREE.Material).dispose(); sky.geometry.dispose(); (sky.material as THREE.Material).dispose(); tex.dispose(); renderer.dispose(); },
  };
}
