import * as THREE from "three";

/** Stand in one spot and turn all the way round. Two pictures of the same room, by day and by night, fade into each other. */
export function createLook(canvas: HTMLCanvasElement, o: { still: boolean; onMove?: () => void }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "low-power" }); renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.1, 10), blank = new THREE.DataTexture(new Uint8Array([10, 33, 26, 255]), 1, 1); blank.needsUpdate = true;
  const uniforms = { a: { value: blank as THREE.Texture }, b: { value: blank as THREE.Texture }, k: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms, vertexShader: "varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "varying vec3 d; uniform sampler2D a,b; uniform float k; void main(){ vec3 n=normalize(d); vec2 uv=vec2(atan(n.x,-n.z)/6.2831853+.5, asin(clamp(n.y,-1.,1.))/3.14159265+.5); gl_FragColor=vec4(mix(texture2D(a,uv).rgb,texture2D(b,uv).rgb,k),1.); }" });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(5, 64, 40), mat); scene.add(ball);
  const cache = new Map<string, Promise<THREE.Texture>>(), load = (url: string) => { let p = cache.get(url); if (!p) { p = new THREE.TextureLoader().loadAsync(url).then((t) => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; return t; }); p.catch(() => cache.delete(url)); cache.set(url, p); } return p; };
  let yaw = 0, pitch = -0.06, vy = 0, vp = 0, raf = 0, last = 0, seen = true, dead = false, touched = o.still, fade = 1, turn = 0;
  const draw = () => { camera.rotation.set(pitch, -yaw, 0, "YXZ"); renderer.render(scene, camera); };
  const wake = () => { if (!raf && !dead && seen) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const tick = (now: number) => {
    raf = 0; if (dead || !seen) return; const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!touched) yaw += dt * 0.07;
    yaw += vy * dt; pitch = Math.max(-0.75, Math.min(0.6, pitch + vp * dt)); const f = Math.exp(-dt * 4.5); if (!held) { vy *= f; vp *= f; }
    if (fade < 1) { fade = o.still ? 1 : Math.min(1, fade + dt / 0.9); uniforms.k.value = fade * fade * (3 - 2 * fade); }
    draw(); if (!touched || fade < 1 || Math.abs(vy) + Math.abs(vp) > 0.002) raf = requestAnimationFrame(tick);
  };
  let held: { x: number; y: number; t: number } | null = null; const off: (() => void)[] = [];
  const on = (k: string, f: (e: any) => void) => { canvas.addEventListener(k, f); off.push(() => canvas.removeEventListener(k, f)); };
  const touch = () => { if (!touched) { touched = true; } o.onMove?.(); };
  canvas.style.touchAction = "pan-y"; // a finger moving up or down still scrolls the page
  on("pointerdown", (e) => { held = { x: e.clientX, y: e.clientY, t: performance.now() }; vy = vp = 0; canvas.setPointerCapture(e.pointerId); touch(); });
  on("pointermove", (e) => { if (!held) return; const s = (camera.fov * Math.PI) / 180 / canvas.clientHeight, dx = e.clientX - held.x, dy = e.clientY - held.y, dt = Math.max(0.008, (performance.now() - held.t) / 1000); yaw -= dx * s; vy = -(dx * s) / dt * 0.6; if (e.pointerType === "mouse") { pitch = Math.max(-0.75, Math.min(0.6, pitch + dy * s)); vp = (dy * s) / dt * 0.6; } held = { x: e.clientX, y: e.clientY, t: performance.now() }; draw(); });
  for (const k of ["pointerup", "pointercancel"]) on(k, () => { held = null; wake(); });
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w / h < 0.9 ? 78 : w / h > 1.9 ? 58 : 68; camera.updateProjectionMatrix(); draw(); };
  const ro = new ResizeObserver(size); ro.observe(canvas); const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; wake(); }); io.observe(canvas); size();
  return {
    async show(url: string, reset = false) { const me = ++turn, t = await load(url); if (dead || me !== turn) return false; uniforms.a.value = uniforms.b.value === blank ? t : uniforms.b.value; uniforms.b.value = t; fade = 0; uniforms.k.value = 0; if (reset) { yaw = 0; pitch = -0.06; vy = vp = 0; } wake(); return true; },
    nudge(x: number, y = 0) { touch(); if (o.still) { yaw += x * 0.35; pitch = Math.max(-0.75, Math.min(0.6, pitch + y * 0.2)); draw(); } else { vy = x * 1.6; vp = y * 0.9; wake(); } },
    dispose() { dead = true; cancelAnimationFrame(raf); off.forEach((f) => f()); ro.disconnect(); io.disconnect(); cache.forEach((p) => p.then((t) => t.dispose(), () => {})); blank.dispose(); mat.dispose(); ball.geometry.dispose(); renderer.dispose(); },
  };
}
