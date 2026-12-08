/**
 * Landing hero: extruded VDID medallion with a shader face (rounded mask,
 * light sweep, hover ripple), particle halos and the killer roster orbiting
 * around it. Drag to spin the orbit, click a killer to open its guide.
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
  loadTexture,
  makeGlowTexture,
  pointer,
  reducedMotion,
  renderLoop,
  roundedSquare,
  THREE,
  toNdc,
  visibleHeight,
  type SceneHandle,
} from '../lib/gl';

interface HeroOptions {
  logo: string;
  killers: Killer[];
  sizes: Record<string, [number, number]>;
  /** Called with the hovered killer (or null) and its position in stage pixels. */
  onHover(killer: Killer | null, x: number, y: number): void;
  onSelect(killer: Killer): void;
}

export function createHeroScene(stage: HTMLElement, canvas: HTMLCanvasElement, opts: HeroOptions): SceneHandle | null {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 11);
  const root = new THREE.Group();
  const emblem = new THREE.Group();
  root.add(emblem);
  scene.add(root);

  scene.add(new THREE.AmbientLight(0x8fb4ff, 0.6));
  const l1 = new THREE.PointLight(0x3fe3d2, 30, 20);
  const l2 = new THREE.PointLight(0x3b6dff, 30, 20);
  scene.add(l1, l2);

  /* medallion body */
  const S = 2.8;
  const R = S * 0.17;
  const depth = 0.26;
  const bodyGeo = new THREE.ExtrudeGeometry(roundedSquare(S, R), {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 5,
    curveSegments: 28,
  });
  bodyGeo.translate(0, 0, -depth / 2);
  emblem.add(new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: 0x0d1b36, metalness: 0.9, roughness: 0.28, emissive: 0x06122a })));

  /* face */
  const faceU = {
    uMap: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uHover: { value: 0 },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uRadius: { value: R / S },
    uReveal: { value: 0 },
  };
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(S, S),
    new THREE.ShaderMaterial({
      uniforms: faceU,
      transparent: true,
      vertexShader: BASIC_VERT,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uTime, uHover, uRadius, uReveal; uniform vec2 uMouse;
        varying vec2 vUv;
        float sdRound(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - r; }
        void main(){
          vec2 uv = vUv;
          vec2 d = uv - uMouse; float dist = length(d);
          uv += normalize(d + 1e-5) * sin(dist * 38.0 - uTime * 7.0) * 0.006 * uHover * smoothstep(0.35, 0.0, dist);
          vec2 tuv = (uv - 0.5) * 0.94 + 0.5;
          vec3 col = texture2D(uMap, tuv).rgb;
          col.r = mix(col.r, texture2D(uMap, tuv + vec2(0.004, 0.0) * uHover).r, uHover);
          col.b = mix(col.b, texture2D(uMap, tuv - vec2(0.004, 0.0) * uHover).b, uHover);
          float sweep = fract(uTime * 0.12);
          float band = smoothstep(0.12, 0.0, abs((vUv.x + vUv.y) * 0.5 - (sweep * 2.0 - 0.5)));
          col += vec3(0.55, 0.9, 1.0) * band * 0.28;
          float sd = sdRound(vUv - 0.5, vec2(0.5), uRadius);
          col += vec3(0.25, 0.9, 0.85) * smoothstep(-0.03, 0.0, sd) * 0.6;
          float alpha = smoothstep(0.004, -0.004, sd);
          alpha *= smoothstep(uReveal * 1.3 - 0.15, uReveal * 1.3 - 0.3, 1.0 - vUv.y);
          gl_FragColor = vec4(col, alpha);
        }`,
    }),
  );
  face.position.z = depth / 2 + 0.061;
  emblem.add(face);

  /* back glow (alpha carries the intensity so the canvas stays transparent) */
  const glowU = { uTime: { value: 0 } };
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(S * 2.6, S * 2.6),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: glowU,
      vertexShader: BASIC_VERT,
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float r = length(p); float a = atan(p.y, p.x);
          float g = smoothstep(0.5, 0.12, r) * (0.55 + 0.25 * sin(a * 3.0 + uTime * 0.8));
          vec3 c = mix(vec3(0.25, 0.89, 0.82), vec3(0.23, 0.43, 1.0), 0.5 + 0.5 * sin(a + uTime * 0.5));
          gl_FragColor = vec4(c, g * 0.55); }`,
    }),
  );
  glow.position.z = -0.5;
  emblem.add(glow);

  /* particle halos */
  const haloCount = innerWidth < 700 ? 700 : 1400;
  const hp = new Float32Array(haloCount * 3);
  const hc = new Float32Array(haloCount * 3);
  const cA = new THREE.Color('#46f0d6');
  const cB = new THREE.Color('#3b6dff');
  for (let i = 0; i < haloCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 2.45 + (Math.random() - 0.5) * 0.5 * Math.random();
    hp.set([Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 0.25], i * 3);
    const c = cA.clone().lerp(cB, Math.random());
    hc.set([c.r, c.g, c.b], i * 3);
  }
  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(hp, 3));
  haloGeo.setAttribute('color', new THREE.BufferAttribute(hc, 3));
  const haloMat = new THREE.PointsMaterial({ size: 0.06, map: makeGlowTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const halo = new THREE.Points(haloGeo, haloMat);
  halo.rotation.x = 1.15;
  const halo2 = new THREE.Points(haloGeo, haloMat.clone());
  halo2.material.opacity = 0.45;
  halo2.scale.setScalar(1.25);
  halo2.rotation.set(1.3, 0.4, 0);
  root.add(halo, halo2);

  const embers = createEmbers({ count: 160, size: 40, box: [10, 8, 6], speed: 0.4 });
  root.add(embers);

  /* orbiting killers */
  const orbit = new THREE.Group();
  orbit.rotation.x = 0.16;
  root.add(orbit);
  type Orbiter = THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> & { userData: { killer: Killer; base: number; hover: number } };
  const roster = opts.killers.filter((k) => k.icon);
  const orbiters: Orbiter[] = roster.map((k, i) => {
    const [w, h] = opts.sizes[k.icon!] ?? [1, 1];
    const hh = 1.55;
    const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, alphaTest: 0.05 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry((hh * w) / h, hh), mat) as Orbiter;
    mesh.userData = { killer: k, base: (i / roster.length) * Math.PI * 2, hover: 0 };
    orbit.add(mesh);
    loadTexture(k.icon!).then((t) => {
      mat.map = t;
      mat.needsUpdate = true;
    });
    return mesh;
  });

  loadTexture(opts.logo).then((t) => (faceU.uMap.value = t));

  /* layout */
  let orbitR = 4.2;
  const stopResize = autoResize(renderer, camera, stage, (w, h) => {
    const wide = w / h > 1.05 && w > 900;
    const visH = visibleHeight(camera, camera.position.z);
    const visW = visH * camera.aspect;
    if (wide) {
      root.position.set(visW * 0.2, 0.1, 0);
      root.scale.setScalar(1);
      orbitR = Math.min(4.3, visW * 0.24);
    } else {
      root.position.set(0, visH * 0.22, 0);
      root.scale.setScalar(Math.max(0.55, Math.min(1, visW / 9.5)));
      orbitR = 4.0;
    }
  });

  /* interaction */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);
  let hovered: Orbiter | null = null;
  const onMove = (e: PointerEvent) => toNdc(e, stage, ndc);
  const onLeave = () => ndc.set(9, 9);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerleave', onLeave);

  let spin = 0;
  let orbitAngle = 0;
  const stopDrag = dragControl(stage, {
    onDrag: (dx) => {
      orbitAngle += dx * 0.006;
      spin = 0;
    },
    onRelease: (v) => (spin = THREE.MathUtils.clamp(v * 4, -6, 6)),
    onTap: () => hovered && opts.onSelect(hovered.userData.killer),
  });

  let scrollP = 0;
  const onScroll = () => (scrollP = Math.min(1, scrollY / innerHeight));
  addEventListener('scroll', onScroll, { passive: true });

  const v3 = new THREE.Vector3();
  let rx = 0;
  let ry = 0;
  let intro = 0;
  let faceHover = 0;

  const loop = renderLoop(stage, (t, dt) => {
    const d = dt || 1;
    intro = Math.min(1, intro + (reducedMotion ? 1 : dt / 2.2));
    const ease = 1 - Math.pow(1 - intro, 4);

    ry = damp(ry, pointer.x * 0.4, 3, d);
    rx = damp(rx, -pointer.y * 0.22, 3, d);
    emblem.rotation.set(rx + Math.sin(t * 0.7) * 0.04, ry + (1 - ease) * Math.PI * 1.5 + scrollP * 1.4, Math.sin(t * 0.5) * 0.03);
    emblem.position.set(0, Math.sin(t * 1.1) * 0.08, -scrollP * 3);
    emblem.scale.setScalar(0.4 + ease * 0.6);
    faceU.uReveal.value = ease;
    faceU.uTime.value = t;
    glowU.uTime.value = t;

    halo.rotation.z = t * 0.12;
    halo2.rotation.z = -t * 0.07;
    haloMat.opacity = ease;
    embers.material.uniforms.uTime.value = t;
    l1.position.set(Math.cos(t * 0.6) * 4, 2 + Math.sin(t) * 0.5, 4);
    l2.position.set(Math.cos(t * 0.6 + Math.PI) * 4, -2, 4);

    spin = damp(spin, 0, 1.4, d);
    orbitAngle += (0.12 + spin) * dt;

    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(orbiters, false).find((h) => (h.object as Orbiter).material.map);
    const faceHit = raycaster.intersectObject(face, false)[0];
    const newHover = hit && (!faceHit || hit.distance < faceHit.distance) ? (hit.object as Orbiter) : null;
    if (newHover !== hovered) {
      hovered = newHover;
      stage.style.cursor = hovered ? 'pointer' : '';
      if (!hovered) opts.onHover(null, 0, 0);
    }
    faceHover = damp(faceHover, faceHit && !hovered ? 1 : 0, 6, d);
    faceU.uHover.value = faceHover;
    if (faceHit?.uv) faceU.uMouse.value.copy(faceHit.uv);

    orbiters.forEach((m) => {
      const a = m.userData.base + orbitAngle;
      const r = orbitR * (0.75 + ease * 0.25);
      m.position.set(Math.cos(a) * r, Math.sin(a * 2 + t * 0.6) * 0.18 - 0.1, Math.sin(a) * r * 0.75);
      m.quaternion.copy(camera.quaternion);
      m.userData.hover = damp(m.userData.hover, m === hovered ? 1 : 0, 8, d);
      m.scale.setScalar(1 + m.userData.hover * 0.25);
      const front = (Math.sin(a) + 1) / 2;
      m.material.opacity = ease * (0.28 + front * 0.72);
      m.material.color.setScalar(0.45 + front * 0.55 + m.userData.hover * 0.4);
      m.renderOrder = Math.round(front * 10);
    });

    if (hovered) {
      hovered.getWorldPosition(v3).project(camera);
      opts.onHover(hovered.userData.killer, ((v3.x + 1) / 2) * stage.clientWidth, ((1 - v3.y) / 2) * stage.clientHeight);
    }

    renderer.render(scene, camera);
  });

  return {
    dispose() {
      loop.dispose();
      stopResize();
      stopDrag();
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerleave', onLeave);
      removeEventListener('scroll', onScroll);
      disposeScene(scene);
      destroyRenderer(renderer);
    },
  };
}
