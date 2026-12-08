/**
 * Item relic: the item icon on both faces of an extruded rounded token with
 * glowing metallic edges, on a pedestal with a light beam and orbiting sparks.
 * Drag to spin; on release it settles so a face points at the camera.
 */
import type { Item } from '../data/types';
import {
  autoResize,
  BASIC_VERT,
  createRenderer,
  damp,
  destroyRenderer,
  disposeScene,
  dragControl,
  loadTexture,
  makeGlowTexture,
  pointer,
  reducedMotion,
  renderLoop,
  roundedSquare,
  THREE,
  type SceneHandle,
} from '../lib/gl';

export interface ItemRelic extends SceneHandle {
  show(item: Item): void;
}

export function createItemRelic(host: HTMLElement, canvas: HTMLCanvasElement): ItemRelic | null {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  camera.position.set(0, 0.6, 9);
  camera.lookAt(0, 0, 0);

  const accent = new THREE.Color('#3fe3d2');
  const targetAccent = accent.clone();

  /* token */
  const S = 2.6;
  const hs = S / 2;
  const depth = 0.3;
  const geo = new THREE.ExtrudeGeometry(roundedSquare(S, 0.36), { depth, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 6, curveSegments: 24 });
  geo.translate(0, 0, -depth / 2);
  // Re-map cap UVs to 0..1 (default is raw shape coords); mirror the back so it reads correctly.
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const p = geo.attributes.position as THREE.BufferAttribute;
  const caps = geo.groups[0];
  for (let i = caps.start; i < caps.start + caps.count; i++) {
    const u = (p.getX(i) + hs) / S;
    uv.setXY(i, p.getZ(i) < 0 ? 1 - u : u, (p.getY(i) + hs) / S);
  }
  uv.needsUpdate = true;

  const capMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 0.28 });
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x1a2235, metalness: 0.85, roughness: 0.25, emissive: accent.clone(), emissiveIntensity: 0.35 });
  const token = new THREE.Mesh(geo, [capMat, sideMat]);
  const tokenGroup = new THREE.Group();
  tokenGroup.add(token);
  scene.add(tokenGroup);

  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(2, 3, 5);
  scene.add(key);
  const rimA = new THREE.PointLight(accent.clone(), 40, 15);
  const rimB = new THREE.PointLight(accent.clone(), 30, 15);
  scene.add(rimA, rimB);

  /* pedestal ring + beam */
  const ringU = { uColor: { value: accent.clone() }, uTime: { value: 0 } };
  const ring = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.ShaderMaterial({
      uniforms: ringU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: BASIC_VERT,
      fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
          float ring1 = smoothstep(0.03, 0.0, abs(r - 0.62));
          float ring2 = smoothstep(0.015, 0.0, abs(r - 0.8)) * (0.5 + 0.5 * sin(a * 24.0 + uTime * 2.0));
          float disc = smoothstep(0.75, 0.0, r) * 0.35;
          gl_FragColor = vec4(uColor, (ring1 + ring2 * 0.7 + disc) * 0.8); }`,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = -2.1;
  scene.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.5, 2.1, 4.2, 48, 1, true),
    new THREE.ShaderMaterial({
      uniforms: ringU,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: BASIC_VERT,
      fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
        void main(){ float a = (1.0 - vUv.y) * 0.16 * (0.7 + 0.3 * sin(vUv.x * 40.0 + uTime * 1.5));
          gl_FragColor = vec4(uColor, a * smoothstep(1.0, 0.6, vUv.y)); }`,
    }),
  );
  scene.add(beam);

  /* orbiting sparks */
  const N = 240;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 2.1 + Math.random() * 0.9;
    pos.set([Math.cos(a) * r, (Math.random() - 0.5) * 3.6, Math.sin(a) * r], i * 3);
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparkMat = new THREE.PointsMaterial({ size: 0.09, map: makeGlowTexture(), color: accent.clone(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  scene.add(sparks);

  const stopResize = autoResize(renderer, camera, host, (w, h) => {
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.z = Math.max(5.6 / (2 * tan), 4.6 / (2 * tan * (w / h)));
  });

  /* drag to spin */
  let rotY = 0;
  let vel = 0;
  let dragging = false;
  const stopDrag = dragControl(host, {
    onDrag: (dx) => {
      dragging = true;
      rotY += dx * 0.012;
      vel = 0;
    },
    onRelease: (v) => {
      dragging = false;
      vel = THREE.MathUtils.clamp(v * 10, -14, 14);
    },
  });

  let change = 1;
  let pending: Item | null = null;
  let swapped = true;
  const swap = () => {
    swapped = true;
    const it = pending;
    if (!it?.icon) return;
    loadTexture(it.icon).then((t) => {
      if (pending !== it) return;
      capMat.map = t;
      capMat.emissiveMap = t;
      capMat.needsUpdate = true;
    });
  };
  function show(it: Item) {
    targetAccent.set(it.accent ?? '#3fe3d2');
    pending = it;
    swapped = false;
    change = reducedMotion ? 1 : 0;
    if (reducedMotion) swap();
  }

  let tx = 0;
  let ty = 0;
  const loop = renderLoop(host, (t, dt) => {
    const d = dt || 1;
    // change animation: fast spin + scale dip, texture swaps at the smallest point
    let scale = 1;
    let extra = 0;
    if (change < 1) {
      change = Math.min(1, change + dt / 0.9);
      const e = change < 0.5 ? 4 * change ** 3 : 1 - (-2 * change + 2) ** 3 / 2;
      extra = e * Math.PI * 2;
      scale = 1 - Math.sin(change * Math.PI) * 0.75;
      if (!swapped && change >= 0.5) swap();
    }
    if (!dragging) {
      vel = damp(vel, 0, 1.6, d);
      rotY += vel * dt;
      if (Math.abs(vel) < 0.6) rotY = damp(rotY, Math.round(rotY / Math.PI) * Math.PI, 2.5, d);
    }
    tx = damp(tx, -pointer.y * 0.25, 3, d);
    ty = damp(ty, pointer.x * 0.35, 3, d);
    token.rotation.set(tx + Math.sin(t * 0.9) * 0.08, rotY + extra + ty + Math.sin(t * 0.7) * 0.35, Math.sin(t * 0.6) * 0.05);
    tokenGroup.position.y = Math.sin(t * 1.4) * 0.12 + 0.1;
    tokenGroup.scale.setScalar(scale);

    accent.lerp(targetAccent, Math.min(1, dt * 4 || 1));
    sideMat.emissive.copy(accent);
    rimA.color.copy(accent);
    rimB.color.copy(accent);
    ringU.uColor.value.copy(accent);
    sparkMat.color.copy(accent);
    ringU.uTime.value = t;
    rimA.position.set(Math.cos(t) * 4, 1.5, Math.sin(t) * 4);
    rimB.position.set(Math.cos(t + Math.PI) * 4, -1, Math.sin(t + Math.PI) * 4);
    sparks.rotation.y = t * 0.25;
    ring.rotation.z = t * 0.2;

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
