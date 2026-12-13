/**
 * Script checker hero: the VDID shield inside a wireframe scan shell, with a
 * laser plane sweeping through it, a radar floor and a progress ring that
 * fills up, flashes "clean" green, then starts the next scan. Orbiting data
 * shards stream around it. Drag to spin; tap to restart the scan with a burst.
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

export type ScanPhase = 'scanning' | 'clean';

export interface CheckerCore extends SceneHandle {
  rescan(): void;
}

const CYAN = new THREE.Color('#3fe3d2');
const BLUE = new THREE.Color('#3b7dff');
const GREEN = new THREE.Color('#4dff9a');
const SCAN_TIME = 6.5;
const CLEAN_TIME = 2.4;

export function createCheckerCore(
  stage: HTMLElement,
  canvas: HTMLCanvasElement,
  logo: string,
  size: [number, number],
  onTick?: (progress: number, phase: ScanPhase) => void,
): CheckerCore | null {
  const renderer = createRenderer(canvas);
  if (!renderer) return null;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  camera.position.set(0, 0.5, 10);
  camera.lookAt(0, 0, 0);

  const root = new THREE.Group();
  scene.add(root);
  const tint = CYAN.clone();

  /* shield: logo with a scan-line highlight where the laser plane passes */
  const H = 3.3;
  const W = (H * size[0]) / size[1];
  const shieldU = { uMap: { value: null as THREE.Texture | null }, uLaser: { value: 0 }, uTime: { value: 0 }, uTint: { value: tint }, uFlash: { value: 0 } };
  const shield = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.ShaderMaterial({
      uniforms: shieldU,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `varying vec2 vUv; varying float vY;
        void main(){ vUv = uv; vY = (modelMatrix * vec4(position, 1.0)).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uLaser, uTime, uFlash; uniform vec3 uTint; varying vec2 vUv; varying float vY;
        void main(){
          vec4 c = texture2D(uMap, vUv);
          if (c.a < 0.02) discard;
          vec3 col = c.rgb;
          if (!gl_FrontFacing) col = mix(vec3(0.02, 0.08, 0.12), uTint * 0.4, 0.4);
          float d = vY - uLaser;
          float line = smoothstep(0.08, 0.0, abs(d));
          float above = smoothstep(0.0, 0.9, d) * (1.0 - step(1.6, d));
          col = mix(col, uTint, line * 0.8);
          col += uTint * above * 0.08 * (0.5 + 0.5 * sin(vY * 60.0 - uTime * 6.0));
          col += uTint * uFlash * 0.35;
          gl_FragColor = vec4(col, c.a);
        }`,
    }),
  );
  root.add(shield);
  loadTexture(logo).then((t) => (shieldU.uMap.value = t));

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: makeGlowTexture(128), color: tint, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(6, 6, 1);
  glow.position.z = -0.8;
  scene.add(glow);

  /* wireframe scan shell + vertex nodes */
  const shellGeo = new THREE.IcosahedronGeometry(2.55, 1);
  const shellMat = new THREE.LineBasicMaterial({ color: tint, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false });
  const shell = new THREE.LineSegments(new THREE.EdgesGeometry(shellGeo), shellMat);
  const nodeMat = new THREE.PointsMaterial({ size: 0.13, map: makeGlowTexture(), color: tint, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const nodes = new THREE.Points(shellGeo, nodeMat);
  const shellGroup = new THREE.Group();
  shellGroup.add(shell, nodes);
  scene.add(shellGroup);

  /* laser plane: a horizontal disc of light that sweeps up and down */
  const laserU = { uColor: { value: tint }, uTime: { value: 0 } };
  const laser = new THREE.Mesh(
    new THREE.CircleGeometry(3.1, 96),
    new THREE.ShaderMaterial({
      uniforms: laserU,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: BASIC_VERT,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
        void main(){ float r = length(vUv - 0.5) * 2.0;
          float edge = smoothstep(0.04, 0.0, abs(r - 0.96));
          float fill = smoothstep(1.0, 0.2, r) * 0.12;
          float grid = step(0.94, fract(r * 14.0 - uTime * 0.8)) * 0.18 * (1.0 - r);
          gl_FragColor = vec4(uColor, edge * 0.9 + fill + grid); }`,
    }),
  );
  laser.rotation.x = -Math.PI / 2;
  scene.add(laser);

  /* radar floor with rotating sweep */
  const radarU = { uColor: { value: tint }, uTime: { value: 0 } };
  const radar = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.ShaderMaterial({
      uniforms: radarU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: BASIC_VERT,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uTime; varying vec2 vUv;
        #define PI 3.14159265
        void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
          float rings = smoothstep(0.012, 0.0, abs(fract(r * 4.0) - 0.5) - 0.48) * 0.35;
          float spokes = smoothstep(0.01, 0.0, abs(sin(a * 6.0)) * r) * 0.15;
          float sweep = pow(fract((a + uTime * 1.4) / (2.0 * PI)), 6.0) * 0.9;
          float fade = smoothstep(1.0, 0.25, r);
          gl_FragColor = vec4(uColor, (rings + spokes + sweep * smoothstep(1.0, 0.0, r)) * fade); }`,
    }),
  );
  radar.rotation.x = -Math.PI / 2;
  radar.position.y = -2.4;
  scene.add(radar);

  /* progress ring around the shield */
  const ringU = { uProgress: { value: 0 }, uColor: { value: tint }, uTime: { value: 0 } };
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(2.05, 2.2, 160, 1),
    new THREE.ShaderMaterial({
      uniforms: ringU,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: BASIC_VERT,
      fragmentShader: /* glsl */ `uniform float uProgress, uTime; uniform vec3 uColor; varying vec2 vUv;
        #define PI 3.14159265
        void main(){ vec2 p = vUv - 0.5; float a = fract(0.25 - atan(p.y, p.x) / (2.0 * PI));
          float on = step(a, uProgress);
          float ticks = step(0.5, fract(a * 72.0));
          float head = smoothstep(0.03, 0.0, abs(a - uProgress)) * step(uProgress, 0.999);
          float alpha = on * 0.85 + (1.0 - on) * ticks * 0.14 + head;
          gl_FragColor = vec4(uColor + head * 0.6, alpha); }`,
    }),
  );
  ring.position.z = 0.25;
  root.add(ring);

  /* orbiting data shards */
  const N = innerWidth < 700 ? 40 : 80;
  const shards = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.07, 0.07, 0.22),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    N,
  );
  const shardSeeds = Array.from({ length: N }, (_, i) => {
    shards.setColorAt(i, i % 3 ? CYAN : BLUE);
    return { r: 3 + Math.random() * 1.2, tilt: (Math.random() - 0.5) * 1.2, phase: Math.random() * Math.PI * 2, speed: 0.25 + Math.random() * 0.5, y: (Math.random() - 0.5) * 0.6 };
  });
  scene.add(shards);
  const dummy = new THREE.Object3D();

  /* burst particles fired on scan complete / tap */
  const B = 160;
  const burstPos = new Float32Array(B * 3);
  const burstVel = Array.from({ length: B }, () => new THREE.Vector3().randomDirection().multiplyScalar(2 + Math.random() * 3));
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  const burstMat = new THREE.PointsMaterial({ size: 0.12, map: makeGlowTexture(), color: tint, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const burst = new THREE.Points(burstGeo, burstMat);
  burst.frustumCulled = false;
  scene.add(burst);
  let burstT = 99;
  const fireBurst = () => {
    if (reducedMotion) return;
    burstT = 0;
    burstPos.fill(0);
  };

  /* scan state */
  let phase: ScanPhase = 'scanning';
  let phaseT = 0;
  let flash = 0;
  const rescan = () => {
    phase = 'scanning';
    phaseT = 0;
    flash = 1;
    fireBurst();
  };

  /* drag to spin, tap to rescan */
  let spin = 0;
  let extra = 0;
  const stopDrag = dragControl(stage, {
    onDrag: (dx) => (extra += dx * 0.01),
    onRelease: (v) => (spin = v * 3),
    onTap: rescan,
  });

  const stopResize = autoResize(renderer, camera, stage, (w, h) => {
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.z = Math.max(6.6 / (2 * tan), 7 / (2 * tan * (w / h)));
  });

  let rx = 0;
  let ry = 0;
  const loop = renderLoop(stage, (t, dt) => {
    const d = dt || 1;

    // Reduced motion: show a finished, clean scan instead of animating.
    if (reducedMotion) {
      phase = 'clean';
      phaseT = 0;
    } else {
      phaseT += dt;
      if (phase === 'scanning' && phaseT >= SCAN_TIME) {
        phase = 'clean';
        phaseT = 0;
        flash = 1;
        fireBurst();
      } else if (phase === 'clean' && phaseT >= CLEAN_TIME) {
        phase = 'scanning';
        phaseT = 0;
      }
    }
    const progress = phase === 'scanning' ? 1 - Math.pow(1 - phaseT / SCAN_TIME, 1.6) : 1;
    onTick?.(progress, phase);

    tint.lerp(phase === 'clean' ? GREEN : CYAN, Math.min(1, dt * 5 || 1));
    flash = damp(flash, 0, 3, d);

    spin = damp(spin, 0, 1.5, d);
    extra += spin * dt;
    ry = damp(ry, pointer.x * 0.45, 3, d);
    rx = damp(rx, -pointer.y * 0.2, 3, d);
    root.rotation.set(rx + Math.sin(t * 0.7) * 0.05, ry + extra + Math.sin(t * 0.45) * 0.3, 0);
    root.position.y = Math.sin(t * 1.1) * 0.08;

    shellGroup.rotation.set(t * 0.12 + rx, t * 0.18 + extra * 0.5, 0);
    shellGroup.scale.setScalar(1 + flash * 0.12);
    shellMat.opacity = 0.22 + flash * 0.5;

    // laser: sweeps bottom→top→bottom while scanning, parks low once clean
    const sweep = phase === 'scanning' ? Math.sin(phaseT * 1.6 - Math.PI / 2) : -1.15;
    laser.position.y = damp(laser.position.y, sweep * 1.9, 8, d);
    laser.scale.setScalar(Math.sqrt(Math.max(0.05, 1 - (laser.position.y / 2.55) ** 2)));
    shieldU.uLaser.value = laser.position.y;
    shieldU.uTime.value = laserU.uTime.value = radarU.uTime.value = ringU.uTime.value = t;
    shieldU.uFlash.value = flash;
    ringU.uProgress.value = progress;
    // Materials copy colours on construction, so keep them following the tint.
    glow.material.color.copy(tint);
    shellMat.color.copy(tint);
    nodeMat.color.copy(tint);
    burstMat.color.copy(tint);

    shardSeeds.forEach((s, i) => {
      const a = s.phase + t * s.speed;
      dummy.position.set(Math.cos(a) * s.r, s.y + Math.sin(a) * s.tilt, Math.sin(a) * s.r);
      dummy.lookAt(Math.cos(a + 0.1) * s.r, s.y + Math.sin(a + 0.1) * s.tilt, Math.sin(a + 0.1) * s.r);
      dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix);
    });
    shards.instanceMatrix.needsUpdate = true;

    if (burstT < 1.6) {
      burstT += dt;
      for (let i = 0; i < B; i++) {
        const v = burstVel[i];
        const k = 1 - Math.exp(-burstT * 2.2);
        burstPos.set([v.x * k, v.y * k, v.z * k], i * 3);
      }
      burstGeo.attributes.position.needsUpdate = true;
      burstMat.opacity = Math.max(0, 1 - burstT / 1.6);
    }

    renderer.render(scene, camera);
  });

  return {
    rescan,
    dispose() {
      loop.dispose();
      stopResize();
      stopDrag();
      disposeScene(scene);
      destroyRenderer(renderer);
    },
  };
}
