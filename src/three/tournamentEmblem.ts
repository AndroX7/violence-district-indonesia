/**
 * Tournament hero: the shield emblem with fake extrusion (stacked layers),
 * a light sweep, gyroscope rings and falling confetti. Drag to rotate.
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
  makeGlowTexture,
  pointer,
  reducedMotion,
  renderLoop,
  THREE,
  type SceneHandle,
} from '../lib/gl';

export function createTournamentEmblem(stage: HTMLElement, canvas: HTMLCanvasElement, logo: string, size: [number, number]): SceneHandle | null {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 9);
  const root = new THREE.Group();
  scene.add(root);

  const H = 4.2;
  const W = (H * size[0]) / size[1];

  // Fake extrusion: stacked copies of the emblem, darker towards the back.
  const LAYERS = 14;
  const layerU = Array.from({ length: LAYERS }, (_, i) => ({
    uMap: { value: null as THREE.Texture | null },
    uShade: { value: i === 0 ? 1 : 0.12 + (1 - i / LAYERS) * 0.25 },
    uTime: { value: 0 },
    uFront: { value: i === 0 ? 1 : 0 },
  }));
  const layerGeo = new THREE.PlaneGeometry(W, H);
  layerU.forEach((u, i) => {
    const m = new THREE.Mesh(
      layerGeo,
      new THREE.ShaderMaterial({
        uniforms: u,
        transparent: true,
        side: THREE.DoubleSide,
        vertexShader: BASIC_VERT,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap; uniform float uShade, uTime, uFront; varying vec2 vUv;
          void main(){
            vec4 c = texture2D(uMap, vUv);
            if (c.a < 0.5) discard;
            vec3 col = c.rgb * uShade;
            if (uFront < 0.5) col = mix(vec3(0.03, 0.12, 0.16), vec3(0.1, 0.5, 0.55), uShade);
            float band = smoothstep(0.08, 0.0, abs(vUv.x + vUv.y * 0.6 - fract(uTime * 0.18) * 2.4 + 0.4));
            col += vec3(0.7, 1.0, 0.95) * band * 0.35 * uFront * c.a;
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    );
    m.position.z = -i * 0.018;
    root.add(m);
  });
  loadTexture(logo).then((tex) => layerU.forEach((u) => (u.uMap.value = tex)));

  const ringMat = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.012, 8, 160), ringMat(0x3fe3d2));
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.008, 8, 160), ringMat(0xf7c65a));
  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.006, 8, 160), ringMat(0x3b7dff));
  scene.add(ring1, ring2, ring3);

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(128), color: 0x2fb8c8, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(5.6, 5.6, 1);
  glow.position.z = -1;
  scene.add(glow);

  // Confetti: instanced spinning quads
  const N = innerWidth < 700 ? 70 : 140;
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.16), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.9 }), N);
  const palette = ['#f7c65a', '#3fe3d2', '#3b7dff', '#ffffff', '#ff2e4d'].map((c) => new THREE.Color(c));
  const seeds = Array.from({ length: N }, (_, i) => {
    confetti.setColorAt(i, palette[i % palette.length]);
    return { x: (Math.random() - 0.5) * 9, y: Math.random() * 8, z: (Math.random() - 0.5) * 4, s: 0.3 + Math.random() * 0.6, r: Math.random() * 6 };
  });
  confetti.visible = !reducedMotion;
  scene.add(confetti);
  const dummy = new THREE.Object3D();

  let spin = 0;
  let extra = 0;
  const stopDrag = dragControl(stage, {
    onDrag: (dx) => (extra += dx * 0.01),
    onRelease: (v) => (spin = v * 3),
  });

  const stopResize = autoResize(renderer, camera, stage, (w, h) => {
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.z = Math.max((H * 1.45) / (2 * tan), (W * 1.7) / (2 * tan * (w / h)));
  });

  let rx = 0;
  let ry = 0;
  const loop = renderLoop(stage, (t, dt) => {
    const d = dt || 1;
    spin = damp(spin, 0, 1.5, d);
    extra += spin * dt;
    ry = damp(ry, pointer.x * 0.5, 3, d);
    rx = damp(rx, -pointer.y * 0.25, 3, d);
    root.rotation.set(rx + Math.sin(t * 0.8) * 0.05, ry + extra + Math.sin(t * 0.5) * 0.25, 0);
    root.position.y = Math.sin(t * 1.2) * 0.08;
    layerU[0].uTime.value = t;

    ring1.rotation.set(1.2 + Math.sin(t * 0.3) * 0.2, t * 0.4, 0);
    ring2.rotation.set(0.4, 1.1 + t * 0.25, t * 0.2);
    ring3.rotation.set(t * 0.35, 0.6, 1.3);

    seeds.forEach((s, i) => {
      dummy.position.set(s.x + Math.sin(t + s.r) * 0.3, 4 - ((s.y + t * s.s) % 8), s.z);
      dummy.rotation.set(t * s.s * 3 + s.r, t * s.s * 2, s.r);
      dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
    });
    confetti.instanceMatrix.needsUpdate = true;

    renderer.render(scene, camera);
  });

  return {
    dispose() {
      loop.dispose();
      stopResize();
      stopDrag();
      disposeScene(scene);
      destroyRenderer(renderer);
    },
  };
}
