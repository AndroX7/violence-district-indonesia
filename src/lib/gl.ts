/**
 * Shared WebGL helpers built on three.js.
 * Every scene goes through these so DPR caps, visibility pausing,
 * resize handling and reduced-motion behave the same across pages.
 */
import * as THREE from 'three';

export { THREE };

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const coarsePointer = matchMedia('(pointer: coarse)').matches;

/** Anything a scene allocates that must be released on unmount. */
export interface SceneHandle {
  dispose(): void;
}

/** Create a renderer, or return null when WebGL is unavailable (callers render a CSS fallback). */
export function createRenderer(
  canvas: HTMLCanvasElement,
  { alpha = true, antialias = true, dpr = 2 }: { alpha?: boolean; antialias?: boolean; dpr?: number } = {},
): THREE.WebGLRenderer | null {
  try {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha, antialias, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarsePointer ? Math.min(dpr, 1.5) : dpr));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    return renderer;
  } catch (err) {
    console.warn('[VDID] WebGL unavailable, using fallback.', err);
    return null;
  }
}

/** Release the GPU context of a renderer. */
export function destroyRenderer(renderer: THREE.WebGLRenderer) {
  renderer.dispose();
  renderer.forceContextLoss();
}

const loader = new THREE.TextureLoader();
const textureCache = new Map<string, Promise<THREE.Texture>>();
/** Load (and cache) an sRGB texture. Cached textures are shared and never disposed. */
export function loadTexture(url: string): Promise<THREE.Texture> {
  let p = textureCache.get(url);
  if (!p) {
    p = new Promise((resolve, reject) =>
      loader.load(
        url,
        (t) => {
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 4;
          resolve(t);
        },
        undefined,
        reject,
      ),
    );
    textureCache.set(url, p);
  }
  return p;
}

/** Keep renderer + camera sized to an element. Returns a disposer. */
export function autoResize(
  renderer: THREE.WebGLRenderer,
  camera: THREE.Camera,
  el: HTMLElement,
  onResize?: (w: number, h: number) => void,
): () => void {
  const apply = () => {
    const w = Math.max(1, el.clientWidth);
    const h = Math.max(1, el.clientHeight);
    renderer.setSize(w, h, false);
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    onResize?.(w, h);
  };
  const ro = new ResizeObserver(apply);
  ro.observe(el);
  apply();
  return () => ro.disconnect();
}

/**
 * requestAnimationFrame loop that only runs while `el` is on screen and the tab
 * is visible. With reduced motion the frame callback still runs, but time is frozen.
 */
export function renderLoop(el: Element, frame: (time: number, dt: number) => void) {
  let raf = 0;
  let visible = true;
  let disposed = false;
  let last = performance.now();
  let time = 0;
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!reducedMotion) time += dt;
    frame(time, reducedMotion ? 0 : dt);
  };
  const start = () => {
    if (disposed || raf || !visible || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) start();
    else stop();
  });
  io.observe(el);
  const onVis = () => (document.hidden ? stop() : start());
  document.addEventListener('visibilitychange', onVis);
  start();
  return {
    dispose() {
      disposed = true;
      stop();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}

/** Window-level pointer in NDC (-1..1), shared by all scenes. */
export const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
addEventListener(
  'pointermove',
  (e) => {
    pointer.x = (e.clientX / innerWidth) * 2 - 1;
    pointer.y = -((e.clientY / innerHeight) * 2 - 1);
  },
  { passive: true },
);
/** Advance the smoothed pointer (called once per frame by the ambient background). */
export function smoothPointer(dt: number, k = 4) {
  const a = 1 - Math.exp(-k * dt);
  pointer.sx += (pointer.x - pointer.sx) * a;
  pointer.sy += (pointer.y - pointer.sy) * a;
}

export const damp = (current: number, target: number, lambda: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-lambda * dt));

interface DragOptions {
  onDrag?: (dx: number, e: PointerEvent) => void;
  onRelease?: (velocity: number) => void;
  onTap?: (e: PointerEvent) => void;
}
/**
 * Horizontal drag helper with inertia. Reports pixel deltas and release velocity
 * (px/ms). Vertical gestures are left to the page so mobile scrolling still works.
 * Taps (no movement) are reported separately so click handling keeps working.
 */
export function dragControl(el: HTMLElement, { onDrag, onRelease, onTap }: DragOptions = {}): () => void {
  let active = false;
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastT = 0;
  let velocity = 0;
  let moved = false;
  let locked: 'x' | 'y' | null = null;
  const down = (e: PointerEvent) => {
    active = true;
    moved = false;
    locked = null;
    startX = lastX = e.clientX;
    startY = e.clientY;
    lastT = performance.now();
    velocity = 0;
  };
  const move = (e: PointerEvent) => {
    if (!active) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!locked && Math.hypot(dx, dy) > 6) {
      locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (locked === 'x') {
        el.setPointerCapture?.(e.pointerId);
        el.classList.add('is-grabbing');
      }
    }
    if (locked !== 'x') return;
    moved = true;
    const now = performance.now();
    const d = e.clientX - lastX;
    velocity = d / Math.max(1, now - lastT);
    lastX = e.clientX;
    lastT = now;
    onDrag?.(d, e);
  };
  const end = (e: PointerEvent) => {
    if (!active) return;
    active = false;
    el.classList.remove('is-grabbing');
    if (moved) onRelease?.(velocity);
    else if (e.type === 'pointerup') onTap?.(e);
  };
  el.addEventListener('pointerdown', down);
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
  return () => {
    el.removeEventListener('pointerdown', down);
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', end);
    removeEventListener('pointercancel', end);
  };
}

/** Canvas NDC coordinates of a pointer event. */
export function toNdc(e: PointerEvent, el: Element, out: THREE.Vector2) {
  const r = el.getBoundingClientRect();
  return out.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}

/** Visible height (world units) at distance `dist` for a perspective camera. */
export const visibleHeight = (camera: THREE.PerspectiveCamera, dist: number) =>
  2 * Math.tan((camera.fov * Math.PI) / 360) * dist;

/* ---------- GLSL snippets ---------- */
export const GLSL_NOISE = /* glsl */ `
  float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float vnoise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash12(i), hash12(i+vec2(1,0)), u.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
    for (int i = 0; i < 5; i++){ v += a * vnoise(p); p = r * p * 2.03 + 11.7; a *= 0.5; }
    return v;
  }
`;

export const BASIC_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/** Soft round sprite for particle systems. */
export function makeGlowTexture(size = 64) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.6)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

/** Rounded-square outline used by the extruded medallion / item token. */
export function roundedSquare(size: number, radius: number) {
  const hs = size / 2;
  const R = radius;
  const shape = new THREE.Shape();
  shape.moveTo(-hs + R, -hs);
  shape.lineTo(hs - R, -hs);
  shape.quadraticCurveTo(hs, -hs, hs, -hs + R);
  shape.lineTo(hs, hs - R);
  shape.quadraticCurveTo(hs, hs, hs - R, hs);
  shape.lineTo(-hs + R, hs);
  shape.quadraticCurveTo(-hs, hs, -hs, hs - R);
  shape.lineTo(-hs, -hs + R);
  shape.quadraticCurveTo(-hs, -hs, -hs + R, -hs);
  return shape;
}

export interface EmberOptions {
  count?: number;
  size?: number;
  color?: THREE.ColorRepresentation;
  color2?: THREE.ColorRepresentation;
  box?: [number, number, number];
  speed?: number;
}
export type Embers = THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

/** Rising ember / ash particles, animated fully on the GPU. Update `material.uniforms.uTime`. */
export function createEmbers({
  count = 400,
  size = 14,
  color = '#3fe3d2',
  color2 = '#3b7dff',
  box = [14, 10, 8],
  speed = 0.35,
}: EmberOptions = {}): Embers {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * box[0];
    pos[i * 3 + 1] = (Math.random() - 0.5) * box[1];
    pos[i * 3 + 2] = (Math.random() - 0.5) * box[2];
    seed[i * 2] = Math.random();
    seed[i * 2 + 1] = Math.random();
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 2));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: size },
      uHeight: { value: box[1] },
      uSpeed: { value: speed },
      uPixelRatio: { value: Math.min(devicePixelRatio, 2) },
      uColor: { value: new THREE.Color(color) },
      uColor2: { value: new THREE.Color(color2) },
      uMap: { value: makeGlowTexture() },
      uOpacity: { value: 1 },
      uOffset: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 seed;
      uniform float uTime, uSize, uHeight, uSpeed, uPixelRatio, uOffset;
      varying float vAlpha; varying float vMix;
      void main(){
        vec3 p = position;
        float t = uTime * uSpeed * (0.4 + seed.x);
        p.y = mod(p.y + t + uOffset + uHeight * 0.5, uHeight) - uHeight * 0.5;
        p.x += sin(uTime * 0.6 + seed.y * 6.28) * 0.35;
        p.z += cos(uTime * 0.4 + seed.x * 6.28) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float edge = 1.0 - smoothstep(0.3, 0.5, abs(p.y / uHeight));
        vAlpha = edge * (0.35 + 0.65 * fract(seed.y * 7.13 + uTime * 0.15 * seed.x));
        vMix = seed.x;
        gl_PointSize = uSize * (0.35 + seed.y) * uPixelRatio / -mv.z;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uColor, uColor2; uniform float uOpacity;
      varying float vAlpha; varying float vMix;
      void main(){
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(mix(uColor, uColor2, vMix), a * vAlpha * uOpacity);
      }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return points;
}

/** Dispose every geometry / material / non-cached texture in a scene graph. */
export function disposeScene(scene: THREE.Object3D) {
  scene.traverse((obj) => {
    const o = obj as THREE.Mesh;
    o.geometry?.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => m.dispose());
  });
}
