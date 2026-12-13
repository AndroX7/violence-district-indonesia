/**
 * Script checker walkthrough: the app screenshots as curved holographic monitors
 * on a slowly turning arc. The front screen "boots" with a scan-line reveal each
 * time it becomes active; side screens dim and tilt away. Floor reflections, a
 * neon grid floor and drifting data particles complete the room.
 *  - drag / swipe with inertia, snaps to the nearest screen
 *  - click a side screen to bring it forward, click the front one to open it
 */
import {
  autoResize,
  BASIC_VERT,
  createEmbers,
  createRenderer,
  damp,
  destroyRenderer,
  disposeScene,
  dragControl,
  loadTexture,
  pointer,
  reducedMotion,
  renderLoop,
  THREE,
  toNdc,
  type SceneHandle,
} from '../lib/gl';

export interface CheckerDeck extends SceneHandle {
  goTo(i: number): void;
}

interface DeckOptions {
  onChange?: (index: number) => void;
  onOpen?: (index: number) => void;
}

const SCREEN_W = 5.2;
const STEP = 0.62; // radians between screens on the arc
const RADIUS = 7.2;

const screenFrag = /* glsl */ `
  uniform sampler2D uMap; uniform float uHasMap, uAspect, uFocus, uReveal, uTime, uReflect, uHover;
  uniform vec3 uAccent;
  varying vec2 vUv;
  float sdRound(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  void main(){
    vec2 p = vUv - 0.5;
    vec2 q = p * vec2(uAspect, 1.0);
    float sd = sdRound(q, vec2(0.5 * uAspect, 0.5), 0.035);
    float alpha = smoothstep(0.004, -0.004, sd);
    float rim = smoothstep(-0.012, 0.0, sd);

    // Inset the image inside a thin bezel.
    vec2 iuv = (vUv - 0.5) * 1.025 + 0.5;
    vec3 img = texture2D(uMap, clamp(iuv, 0.0, 1.0)).rgb * uHasMap;

    // Boot reveal: image appears below a bright scan line moving top → bottom.
    float line = 1.0 - uReveal * 1.08;
    float shown = smoothstep(line - 0.002, line + 0.002, vUv.y);
    vec2 g = fract(vUv * vec2(48.0 * uAspect, 48.0));
    float grid = (step(0.96, g.x) + step(0.96, g.y)) * 0.25;
    vec3 off = vec3(0.02, 0.05, 0.08) + uAccent * grid * 0.35;
    vec3 col = mix(off, img, shown);
    col += uAccent * smoothstep(0.03, 0.0, abs(vUv.y - line)) * 1.6 * step(uReveal, 0.999);

    // Idle: faint CRT lines and a slow scan band.
    col *= 0.94 + 0.06 * sin(vUv.y * 900.0);
    float band = smoothstep(0.06, 0.0, abs(vUv.y - (1.0 - fract(uTime * 0.12))));
    col += uAccent * band * 0.08 * uFocus;

    if (!gl_FrontFacing && uReflect < 0.5) col = mix(vec3(0.03, 0.06, 0.11), uAccent * 0.25, 0.3);
    col = mix(col, uAccent, rim * (0.4 + 0.6 * max(uFocus, uHover)));
    col *= mix(0.28, 1.0, max(uFocus, uHover * 0.6));

    if (uReflect > 0.5) alpha *= (1.0 - vUv.y) * (1.0 - vUv.y) * 0.3 * (0.35 + 0.65 * uFocus);
    gl_FragColor = vec4(col, alpha);
  }`;

type ScreenUniforms = {
  uMap: { value: THREE.Texture | null };
  uHasMap: { value: number };
  uAspect: { value: number };
  uFocus: { value: number };
  uReveal: { value: number };
  uTime: { value: number };
  uReflect: { value: number };
  uHover: { value: number };
  uAccent: { value: THREE.Color };
};

/** Plane bent around the vertical axis so a screen reads like a curved monitor. */
function curvedPlane(w: number, h: number, bend: number) {
  const geo = new THREE.PlaneGeometry(w, h, 48, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) / (w / 2);
    pos.setZ(i, -x * x * bend);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createCheckerDeck(
  stage: HTMLElement,
  canvas: HTMLCanvasElement,
  shots: { image: string; aspect: number }[],
  { onChange, onOpen }: DeckOptions = {},
): CheckerDeck | null {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0.6, 12);

  const accent = new THREE.Color('#3fe3d2');
  const deck = new THREE.Group();
  scene.add(deck);

  const screens = shots.map((s, i) => {
    const h = SCREEN_W / s.aspect;
    const make = (reflect: number) => {
      const u: ScreenUniforms = {
        uMap: { value: null },
        uHasMap: { value: 0 },
        uAspect: { value: s.aspect },
        uFocus: { value: 0 },
        uReveal: { value: 1 },
        uTime: { value: 0 },
        uReflect: { value: reflect },
        uHover: { value: 0 },
        uAccent: { value: accent },
      };
      const mesh = new THREE.Mesh(
        curvedPlane(SCREEN_W, h, 0.35),
        new THREE.ShaderMaterial({ uniforms: u, vertexShader: BASIC_VERT, fragmentShader: screenFrag, transparent: true, side: THREE.DoubleSide, depthWrite: !reflect }),
      );
      return { mesh, u };
    };
    const main = make(0);
    const refl = make(1);
    refl.mesh.scale.y = -1;
    refl.mesh.position.y = -h - 0.12;
    const pivot = new THREE.Group();
    const holder = new THREE.Group();
    holder.add(main.mesh, refl.mesh);
    pivot.add(holder);
    deck.add(pivot);
    main.mesh.userData.index = i;
    loadTexture(s.image).then((t) => {
      main.u.uMap.value = refl.u.uMap.value = t;
      main.u.uHasMap.value = refl.u.uHasMap.value = 1;
    });
    return { pivot, holder, main, refl, h, focus: 0, hover: 0 };
  });
  const maxH = Math.max(...screens.map((s) => s.h));

  /* neon grid floor */
  const floorU = { uColor: { value: accent }, uTime: { value: 0 } };
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 40),
    new THREE.ShaderMaterial({
      uniforms: floorU,
      transparent: true,
      depthWrite: false,
      vertexShader: BASIC_VERT,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
        void main(){ vec2 p = (vUv - 0.5) * 40.0; p.y += uTime * 0.6;
          vec2 g = abs(fract(p) - 0.5);
          float line = smoothstep(0.03, 0.0, min(g.x, g.y) - 0.47);
          float fade = smoothstep(18.0, 2.0, length((vUv - 0.5) * 40.0));
          gl_FragColor = vec4(uColor, line * 0.22 * fade); }`,
    }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const embers = createEmbers({ count: innerWidth < 700 ? 160 : 320, size: 22, color: '#3fe3d2', color2: '#3b7dff', box: [22, 10, 12], speed: 0.25 });
  scene.add(embers);

  const layout = () => {
    const base = -maxH / 2 - 0.2;
    floor.position.y = base - 0.08;
    embers.position.y = base + 4;
    screens.forEach((s) => {
      // Bottom-align every screen on the floor; the reflection hangs below it.
      s.holder.position.y = base + s.h / 2 + 0.06;
    });
  };
  layout();

  /* rotation state: `pos` is a fractional screen index (0 = first screen in front) */
  let pos = 0;
  let target = 0;
  let dragging = false;
  let active = -1;
  const count = screens.length;
  const clampPos = (v: number) => THREE.MathUtils.clamp(v, -0.35, count - 0.65);

  function goTo(i: number) {
    target = THREE.MathUtils.clamp(i, 0, count - 1);
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  let hovered = -1;
  const pick = (e: PointerEvent) => {
    raycaster.setFromCamera(toNdc(e, canvas, ndc), camera);
    const hit = raycaster.intersectObjects(screens.map((s) => s.main.mesh), false)[0];
    return hit ? (hit.object.userData.index as number) : -1;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    hovered = pick(e);
    stage.style.cursor = hovered < 0 ? 'grab' : 'pointer';
  };
  const onLeave = () => (hovered = -1);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerleave', onLeave);

  const stopDrag = dragControl(stage, {
    onDrag: (dx) => {
      dragging = true;
      pos = clampPos(pos - dx * 0.006);
      target = pos;
    },
    onRelease: (v) => {
      dragging = false;
      target = THREE.MathUtils.clamp(Math.round(pos - v * 1.4), 0, count - 1);
    },
    onTap: (e) => {
      const i = pick(e);
      if (i < 0) return;
      if (i === active) onOpen?.(i);
      else goTo(i);
    },
  });

  const stopResize = autoResize(renderer, camera, stage, (w, h) => {
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    // Fit the front screen (plus a sliver of its neighbours) and its reflection.
    const dist = Math.max((maxH * 1.9) / (2 * tan), (SCREEN_W * 1.45) / (2 * tan * (w / h)));
    camera.position.z = dist;
    scene.fog = new THREE.Fog(0x04060b, dist + 1, dist + 14);
  });

  let cx = 0;
  let cy = 0;
  const loop = renderLoop(stage, (t, dt) => {
    const d = dt || 1;
    if (!dragging) pos = reducedMotion ? target : damp(pos, target, 5, d);

    const nearest = THREE.MathUtils.clamp(Math.round(pos), 0, count - 1);
    if (nearest !== active) {
      active = nearest;
      screens[active].main.u.uReveal.value = screens[active].refl.u.uReveal.value = reducedMotion ? 1 : 0;
      onChange?.(active);
    }

    screens.forEach((s, i) => {
      const off = i - pos;
      const a = off * STEP;
      // Screens sit on an arc around a point behind them, facing the viewer.
      s.pivot.position.set(Math.sin(a) * RADIUS, 0, Math.cos(a) * RADIUS - RADIUS);
      s.pivot.rotation.y = a * 0.85;
      s.focus = damp(s.focus, i === active ? 1 : 0, 6, d);
      s.hover = damp(s.hover, i === hovered ? 1 : 0, 8, d);
      const scale = 0.84 + 0.16 * s.focus + 0.03 * s.hover;
      s.holder.scale.set(scale, scale, 1);
      s.holder.position.z = s.focus * 0.6;
      s.holder.rotation.x = Math.sin(t * 0.8 + i) * 0.015 * s.focus;
      for (const m of [s.main, s.refl]) {
        m.u.uFocus.value = s.focus;
        m.u.uHover.value = s.hover;
        m.u.uTime.value = t;
        if (i === active && m.u.uReveal.value < 1) m.u.uReveal.value = Math.min(1, m.u.uReveal.value + dt / 1.1);
      }
    });

    cx = damp(cx, pointer.x * 0.6, 2.5, d);
    cy = damp(cy, 0.6 + pointer.y * 0.35, 2.5, d);
    camera.position.x = cx;
    camera.position.y = cy;
    camera.lookAt(0, 0, 0);

    floorU.uTime.value = t;
    embers.material.uniforms.uTime.value = t;
    renderer.render(scene, camera);
  });

  return {
    goTo,
    dispose() {
      loop.dispose();
      stopResize();
      stopDrag();
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerleave', onLeave);
      disposeScene(scene);
      destroyRenderer(renderer);
    },
  };
}
