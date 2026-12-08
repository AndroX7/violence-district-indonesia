/**
 * Killer showcase: the selected killer render with a noise burn-dissolve
 * transition, silhouette rim light, pulsing aura, ground fog, a flickering
 * spotlight and rising ash. Swipe sideways to switch killers.
 */
import type { Killer } from '../data/types';
import {
  autoResize,
  BASIC_VERT,
  createEmbers,
  createRenderer,
  damp,
  destroyRenderer,
  disposeScene,
  dragControl,
  GLSL_NOISE,
  loadTexture,
  pointer,
  reducedMotion,
  renderLoop,
  THREE,
  type SceneHandle,
} from '../lib/gl';

export interface KillerStage extends SceneHandle {
  show(killer: Killer, color: string): void;
}

interface StageOptions {
  sizes: Record<string, [number, number]>;
  onSwipe(direction: 1 | -1): void;
}

const H = 5.4;

const killerVert = /* glsl */ `
  uniform float uTime, uSway;
  varying vec2 vUv;
  void main(){
    vUv = uv;
    vec3 p = position;
    p.x += sin(uTime * 0.9) * 0.05 * uv.y * uSway;
    p.y *= 1.0 + sin(uTime * 1.6) * 0.004;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const killerFrag = /* glsl */ `
  uniform sampler2D uMap; uniform float uReveal, uTime, uFlicker; uniform vec3 uEdge;
  varying vec2 vUv;
  ${GLSL_NOISE}
  void main(){
    vec4 tex = texture2D(uMap, vUv);
    float n = fbm(vUv * 4.5 + vec2(0.0, uTime * 0.04)) * 0.85 + vUv.y * 0.15;
    float th = uReveal * 1.3 - 0.12;
    float vis = step(n, th);
    float edge = smoothstep(th - 0.08, th, n) * vis;
    float rim = clamp(tex.a - texture2D(uMap, vUv + vec2(0.008, -0.006)).a, 0.0, 1.0);
    vec3 col = tex.rgb * (0.92 + 0.08 * uFlicker);
    col += uEdge * rim * 1.8;
    col = mix(col, uEdge * 2.4 + 0.2, edge);
    float a = tex.a * vis;
    if (a < 0.03) discard;
    gl_FragColor = vec4(col, a);
  }`;
const auraFrag = /* glsl */ `
  uniform sampler2D uMap; uniform float uReveal, uTime, uFlicker; uniform vec3 uEdge;
  varying vec2 vUv;
  void main(){
    vec2 uv = (vUv - 0.5) * 1.18 + 0.5;
    float a = 0.0;
    for (int i = 0; i < 12; i++) {
      float ang = float(i) * 0.5236;
      vec2 o = vec2(cos(ang), sin(ang));
      a += texture2D(uMap, uv + o * 0.018).a + texture2D(uMap, uv + o * 0.045).a * 0.6;
    }
    a /= 19.2;
    float pulse = 0.75 + 0.25 * sin(uTime * 2.0);
    gl_FragColor = vec4(uEdge, a * 0.75 * uReveal * pulse * (0.7 + 0.3 * uFlicker));
  }`;

interface Slot {
  g: THREE.Group;
  u: {
    uMap: { value: THREE.Texture | null };
    uReveal: { value: number };
    uTime: { value: number };
    uFlicker: { value: number };
    uSway: { value: number };
    uEdge: { value: THREE.Color };
  };
  target: number;
  delay: number;
  token: number;
}

export function createKillerStage(host: HTMLElement, canvas: HTMLCanvasElement, { sizes, onSwipe }: StageOptions): KillerStage | null {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0.2, 12);
  const root = new THREE.Group();
  scene.add(root);
  const accent = new THREE.Color('#ff2e4d');
  const targetColor = accent.clone();

  const slotGeo = new THREE.PlaneGeometry(1, 1, 1, 12);
  const makeSlot = (): Slot => {
    const u: Slot['u'] = {
      uMap: { value: null },
      uReveal: { value: 0 },
      uTime: { value: 0 },
      uFlicker: { value: 1 },
      uSway: { value: 1 },
      uEdge: { value: accent.clone() },
    };
    const body = new THREE.Mesh(slotGeo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: killerVert, fragmentShader: killerFrag, transparent: true }));
    const aura = new THREE.Mesh(
      slotGeo,
      new THREE.ShaderMaterial({ uniforms: u, vertexShader: killerVert, fragmentShader: auraFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    aura.position.z = -0.3;
    aura.scale.setScalar(1.12);
    const g = new THREE.Group();
    g.add(aura, body);
    g.visible = false;
    root.add(g);
    return { g, u, target: 0, delay: 0, token: 0 };
  };
  const slots = [makeSlot(), makeSlot()];
  let active = 0;

  const groundU = { uTime: { value: 0 }, uColor: { value: accent.clone() } };
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 7),
    new THREE.ShaderMaterial({
      uniforms: groundU,
      transparent: true,
      depthWrite: false,
      vertexShader: BASIC_VERT,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
        ${GLSL_NOISE}
        void main(){
          vec2 p = (vUv - 0.5) * 2.0;
          float d = length(p * vec2(0.8, 1.6));
          float n = fbm(vUv * vec2(6.0, 3.0) + vec2(uTime * 0.05, -uTime * 0.03));
          float a = smoothstep(1.0, 0.0, d) * (0.35 + 0.65 * n);
          gl_FragColor = vec4(mix(vec3(0.02), uColor, 0.6) * (0.6 + n), a * 0.55);
        }`,
    }),
  );
  ground.rotation.x = -Math.PI / 2.2;
  ground.position.set(0, -H / 2 + 0.05, 0.4);
  scene.add(ground);

  const beamU = { uColor: { value: accent.clone() }, uFlicker: { value: 1 } };
  const beam = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 9),
    new THREE.ShaderMaterial({
      uniforms: beamU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: BASIC_VERT,
      fragmentShader: `uniform vec3 uColor; uniform float uFlicker; varying vec2 vUv;
        void main(){ float w = mix(0.08, 0.5, 1.0 - vUv.y); float x = abs(vUv.x - 0.5);
          float a = smoothstep(w, w * 0.2, x) * smoothstep(0.0, 0.5, vUv.y) * (1.0 - vUv.y * 0.6);
          gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.3), a * 0.18 * uFlicker); }`,
    }),
  );
  beam.position.set(0, 1.2, -1.2);
  scene.add(beam);

  const ash = createEmbers({ count: innerWidth < 700 ? 120 : 260, size: 22, color: '#ff2e4d', color2: '#ffffff', box: [9, 8, 5], speed: 0.25 });
  scene.add(ash);

  const stopResize = autoResize(renderer, camera, host, (w, h) => {
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.z = Math.max((H * 1.18) / (2 * tan), (H * 0.9) / (2 * tan * (w / h)));
  });

  let dragX = 0;
  let dragTotal = 0;
  const stopDrag = dragControl(host, {
    onDrag: (dx) => {
      dragTotal += dx;
      dragX = THREE.MathUtils.clamp(dragTotal / 300, -0.9, 0.9);
    },
    onRelease: (v) => {
      if (Math.abs(dragTotal) > 70 || Math.abs(v) > 0.6) onSwipe(dragTotal < 0 ? 1 : -1);
      dragTotal = 0;
      dragX = 0;
    },
  });

  let showT = 0;
  function show(k: Killer, color: string) {
    const prev = slots[active];
    active = 1 - active;
    const next = slots[active];
    prev.target = 0;
    prev.delay = 0;
    next.target = 1;
    next.delay = reducedMotion ? 0 : 0.25;
    next.u.uReveal.value = 0;
    next.g.visible = false;
    showT = 0;
    targetColor.set(color);
    next.u.uEdge.value.set(color);
    if (!k.icon) return;
    const [w, h] = sizes[k.icon] ?? [1, 1];
    next.g.scale.set((H * w) / h, H, 1);
    // Guard against a slow load finishing after the user already switched again.
    const token = ++next.token;
    loadTexture(k.icon).then((t) => {
      if (token !== next.token) return;
      next.u.uMap.value = t;
      next.g.visible = true;
    });
  }

  let ry = 0;
  let rx = 0;
  let flicker = 1;
  let flickerT = 0;
  const loop = renderLoop(host, (t, dt) => {
    const d = dt || 1;
    showT += dt;
    slots.forEach((s) => {
      if (showT < s.delay) return;
      const speed = s.target ? 1.6 : 2.4;
      s.u.uReveal.value = reducedMotion ? s.target : THREE.MathUtils.clamp(s.u.uReveal.value + (s.target ? 1 : -1) * dt * speed, 0, 1);
      s.u.uTime.value = t;
      s.g.position.z = s.target ? 0 : -0.6 * (1 - s.u.uReveal.value);
      if (!s.target && s.u.uReveal.value <= 0) s.g.visible = false;
    });

    // occasional horror flicker
    flickerT -= dt;
    if (flickerT <= 0) {
      flicker = Math.random() < 0.12 ? 0.25 + Math.random() * 0.4 : 1;
      flickerT = flicker < 1 ? 0.05 + Math.random() * 0.08 : 0.3 + Math.random() * 2.5;
    }
    const f = reducedMotion ? 1 : flicker;
    slots.forEach((s) => (s.u.uFlicker.value = f));
    beamU.uFlicker.value = f;

    accent.lerp(targetColor, Math.min(1, dt * 3 || 1));
    groundU.uColor.value.copy(accent);
    beamU.uColor.value.copy(accent);
    ash.material.uniforms.uColor.value.copy(accent);
    groundU.uTime.value = t;
    ash.material.uniforms.uTime.value = t;

    ry = damp(ry, pointer.x * 0.28 + dragX, 4, d);
    rx = damp(rx, -pointer.y * 0.06, 4, d);
    root.rotation.set(rx, ry, 0);
    camera.position.x = damp(camera.position.x, pointer.x * 0.3, 2, d);
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
  });

  return {
    show,
    dispose() {
      loop.dispose();
      stopResize();
      stopDrag();
      disposeScene(scene);
      destroyRenderer(renderer);
    },
  };
}
