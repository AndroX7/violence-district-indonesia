/**
 * Carousel3D — a WebGL ring of cards that spins like a revolving slider.
 *  - auto-rotates, drag / swipe with inertia, snaps to the nearest card
 *  - click a side card to bring it to the front, click the front card to open it
 *  - floor reflections, focus dimming, rounded cards with a light backing so
 *    transparent member renders (and their black name labels) stay readable
 */
import {
  autoResize,
  BASIC_VERT,
  createRenderer,
  damp,
  destroyRenderer,
  disposeScene,
  dragControl,
  loadTexture,
  reducedMotion,
  renderLoop,
  THREE,
  toNdc,
} from '../lib/gl';

const CARD_W = 2.2;
const CARD_H = 2.75;
const GAP = 0.06;

const fragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHasMap, uImgAspect, uCardAspect, uFocus, uReflect, uTime, uIntro, uHover;
  uniform vec3 uAccent;
  varying vec2 vUv;
  float sdRound(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main(){
    vec2 p = vUv - 0.5;
    vec3 bg = mix(vec3(0.74, 0.80, 0.90), vec3(0.97, 0.98, 1.0), vUv.y);
    bg += vec3(0.25, 0.9, 0.85) * 0.06 * (1.0 - length(p) * 1.6);

    vec2 fit = uImgAspect > uCardAspect ? vec2(1.0, uCardAspect / uImgAspect) : vec2(uImgAspect / uCardAspect, 1.0);
    vec2 tuv = p / (fit * 0.9) + 0.5;
    float inside = step(0.0, tuv.x) * step(tuv.x, 1.0) * step(0.0, tuv.y) * step(tuv.y, 1.0);
    vec4 img = texture2D(uMap, clamp(tuv, 0.0, 1.0));
    vec3 col = mix(bg, img.rgb, img.a * inside * uHasMap);

    float sh = smoothstep(0.15, 0.0, abs(fract(uTime * 0.6) * 2.0 - 0.5 - vUv.x - vUv.y * 0.3));
    col += (1.0 - uHasMap) * sh * 0.25;

    vec2 q = p * vec2(uCardAspect, 1.0);
    float sd = sdRound(q, vec2(0.5 * uCardAspect, 0.5), 0.07);
    float alpha = smoothstep(0.004, -0.004, sd);
    float rim = smoothstep(-0.03, 0.0, sd);

    if (!gl_FrontFacing) {
      col = mix(vec3(0.04, 0.07, 0.13), vec3(0.08, 0.16, 0.28), vUv.y);
      col += uAccent * smoothstep(0.35, 0.0, length(p)) * 0.12;
    }
    col = mix(col, uAccent, rim * (0.35 + 0.65 * max(uFocus, uHover)));
    col *= mix(0.32, 1.0, uFocus);

    if (uReflect > 0.5) alpha *= (1.0 - vUv.y) * 0.22 * uFocus;
    gl_FragColor = vec4(col, alpha * uIntro);
  }`;

export interface Carousel {
  setItems(urls: string[], start?: number): void;
  next(): void;
  prev(): void;
  goTo(i: number): void;
  setAuto(on: boolean): void;
  readonly auto: boolean;
  dispose(): void;
}

interface CarouselOptions {
  onChange?: (index: number, count: number) => void;
  onOpen?: (index: number, url: string) => void;
  accent?: string;
}

type CardUniforms = {
  uMap: { value: THREE.Texture | null };
  uHasMap: { value: number };
  uImgAspect: { value: number };
  uCardAspect: { value: number };
  uFocus: { value: number };
  uReflect: { value: number };
  uTime: { value: number };
  uIntro: { value: number };
  uHover: { value: number };
  uAccent: { value: THREE.Color };
};
interface Card {
  group: THREE.Group;
  mesh: THREE.Mesh;
  uniforms: CardUniforms;
  url: string;
  delay: number;
  hover: number;
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

export function createCarousel(container: HTMLElement, canvas: HTMLCanvasElement, { onChange, onOpen, accent = '#3fe3d2' }: CarouselOptions = {}): Carousel | null {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  const ring = new THREE.Group();
  scene.add(ring);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(6, 64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uColor: { value: new THREE.Color(accent) } },
      vertexShader: BASIC_VERT,
      fragmentShader: `uniform vec3 uColor; varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(uColor, smoothstep(1.0, 0.0, d) * 0.12); }`,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -CARD_H / 2 - 0.02;
  scene.add(floor);

  const geo = new THREE.PlaneGeometry(CARD_W, CARD_H);
  let cards: Card[] = [];
  let count = 0;
  let radius = 3;
  let pos = 0; // continuous position, in cards
  let target = 0;
  let current = -1;
  let auto = !reducedMotion;
  let lastInteract = 0;
  let hovered: number | null = null;
  let time = 0;

  const step = () => (Math.PI * 2) / Math.max(1, count);

  function frameCamera() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const distH = (CARD_H * 1.75) / (2 * tan);
    const distW = (CARD_W * (w < 600 ? 1.45 : 2.6)) / (2 * tan * (w / h));
    camera.position.set(0, 0.55, radius + Math.max(distH, distW));
    camera.lookAt(0, -0.25, radius - 1.2);
  }

  function makeCard(url: string, i: number): Card {
    const uniforms: CardUniforms = {
      uMap: { value: null },
      uHasMap: { value: 0 },
      uImgAspect: { value: 1 },
      uCardAspect: { value: CARD_W / CARD_H },
      uFocus: { value: 0 },
      uReflect: { value: 0 },
      uTime: { value: 0 },
      uIntro: { value: 0 },
      uHover: { value: 0 },
      uAccent: { value: new THREE.Color(accent) },
    };
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: BASIC_VERT, fragmentShader: fragment, transparent: true, side: THREE.DoubleSide }));
    mesh.userData.index = i;
    // The reflection shares every uniform except uReflect.
    const refl = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({ uniforms: { ...uniforms, uReflect: { value: 1 } }, vertexShader: BASIC_VERT, fragmentShader: fragment, transparent: true, side: THREE.DoubleSide, depthWrite: false }),
    );
    refl.scale.y = -1;
    refl.position.y = -CARD_H - GAP;
    group.add(mesh, refl);
    const a = i * step();
    group.position.set(Math.sin(a) * radius, 0, Math.cos(a) * radius);
    group.rotation.y = a;
    ring.add(group);
    loadTexture(url).then((t) => {
      const img = t.image as { width: number; height: number };
      uniforms.uMap.value = t;
      uniforms.uHasMap.value = 1;
      uniforms.uImgAspect.value = img.width / img.height;
    });
    return { group, mesh, uniforms, url, delay: i * 0.07, hover: 0 };
  }

  function emitChange() {
    if (!count) return;
    const idx = mod(Math.round(target), count);
    if (idx !== current) {
      current = idx;
      onChange?.(current, count);
    }
  }

  function setItems(urls: string[], start = 0) {
    cards.forEach((c) => {
      ring.remove(c.group);
      c.group.children.forEach((m) => ((m as THREE.Mesh).material as THREE.Material).dispose());
    });
    count = urls.length;
    radius = Math.max(2.6, (count * CARD_W * 1.28) / (Math.PI * 2));
    cards = urls.map(makeCard);
    pos = start - 1.5; // spin in from the side
    target = start;
    current = -1;
    time = 0;
    frameCamera();
    emitChange();
  }

  function goTo(i: number) {
    if (!count) return;
    const cur = mod(Math.round(target), count);
    let d = i - cur;
    if (d > count / 2) d -= count;
    if (d < -count / 2) d += count;
    target = Math.round(target) + d;
    lastInteract = performance.now();
    emitChange();
  }
  const next = () => goTo(mod(Math.round(target) + 1, count));
  const prev = () => goTo(mod(Math.round(target) - 1, count));

  /* interaction */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);
  const pick = (e: PointerEvent): number | null => {
    raycaster.setFromCamera(toNdc(e, canvas, ndc), camera);
    const hit = raycaster.intersectObjects(cards.map((c) => c.mesh), false)[0];
    return hit ? (hit.object.userData.index as number) : null;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    hovered = pick(e);
    canvas.style.cursor = hovered == null ? '' : hovered === current ? 'zoom-in' : 'pointer';
  };
  const onLeave = () => (hovered = null);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerleave', onLeave);
  const stopDrag = dragControl(canvas, {
    onDrag: (dx) => {
      target -= dx / Math.max(160, canvas.clientWidth * 0.32);
      lastInteract = performance.now();
    },
    onRelease: (v) => {
      target = Math.round(target - v * 1.6);
      emitChange();
    },
    onTap: (e) => {
      const i = pick(e);
      if (i == null) return;
      if (i === current) onOpen?.(i, cards[i].url);
      else goTo(i);
    },
  });
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') (next(), e.preventDefault());
    if (e.key === 'ArrowLeft') (prev(), e.preventDefault());
    if (e.key === 'Enter' && count) onOpen?.(current, cards[current].url);
  };
  container.addEventListener('keydown', onKey);

  const stopResize = autoResize(renderer, camera, container, frameCamera);

  let autoTimer = 0;
  const loop = renderLoop(container, (t, dt) => {
    time += dt;
    if (auto && count > 1 && performance.now() - lastInteract > 2500) {
      autoTimer += dt;
      if (autoTimer > 2.8) {
        autoTimer = 0;
        target = Math.round(target) + 1;
        emitChange();
      }
    } else autoTimer = 0;

    pos = reducedMotion ? target : damp(pos, target, 5, dt);
    ring.rotation.y = -pos * step();

    cards.forEach((c, i) => {
      const intro = reducedMotion ? 1 : Math.min(1, Math.max(0, (time - c.delay) / 0.6));
      const facing = (Math.cos(i * step() - pos * step()) + 1) / 2;
      const focus = Math.pow(facing, 2.2);
      c.hover = damp(c.hover, hovered === i ? 1 : 0, 10, dt || 1);
      c.uniforms.uFocus.value = focus;
      c.uniforms.uIntro.value = 1 - Math.pow(1 - intro, 3);
      c.uniforms.uTime.value = t;
      c.uniforms.uHover.value = c.hover;
      c.group.scale.setScalar((0.85 + focus * 0.15 + c.hover * 0.04) * (0.6 + 0.4 * intro));
    });

    renderer.render(scene, camera);
  });

  return {
    setItems,
    next,
    prev,
    goTo,
    setAuto(on) {
      auto = on;
      lastInteract = 0;
    },
    get auto() {
      return auto;
    },
    dispose() {
      loop.dispose();
      stopResize();
      stopDrag();
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerleave', onLeave);
      container.removeEventListener('keydown', onKey);
      disposeScene(scene);
      destroyRenderer(renderer);
    },
  };
}
