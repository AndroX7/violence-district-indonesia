/**
 * Full-page ambient WebGL background: drifting volumetric fog (fbm shader)
 * with a cursor-following light and rising embers. Tinted per page.
 */
import { createEmbers, createRenderer, destroyRenderer, disposeScene, GLSL_NOISE, pointer, renderLoop, smoothPointer, THREE } from '../lib/gl';

export interface Ambient {
  /** Smoothly re-tint the fog and embers. */
  setColors(a: string, b: string): void;
  dispose(): void;
}

export function createAmbient(canvas: HTMLCanvasElement, colorA = '#3fe3d2', colorB = '#3b6dff'): Ambient | null {
  // Fog is soft; render it at reduced resolution for performance.
  const renderer = createRenderer(canvas, { antialias: false, dpr: 1 });
  if (!renderer) return null;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1) * 0.75);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 50);
  camera.position.z = 8;

  const uniforms = {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2() },
    uScroll: { value: 0 },
    uA: { value: new THREE.Color(colorA) },
    uB: { value: new THREE.Color(colorB) },
  };
  const fog = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uScroll; uniform vec2 uRes, uMouse; uniform vec3 uA, uB;
        varying vec2 vUv;
        ${GLSL_NOISE}
        void main(){
          float aspect = uRes.x / uRes.y;
          vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);
          float t = uTime * 0.035;
          vec2 q = p * 1.5 + vec2(t, -t * 0.6 + uScroll * 0.25);
          float n1 = fbm(q);
          float n2 = fbm(q * 1.9 + n1 * 1.6 - vec2(t * 1.3, t * 0.4));
          vec3 col = vec3(0.010, 0.016, 0.032);
          col += uA * pow(n2, 2.6) * 0.42 * smoothstep(-0.6, 0.6, p.y + 0.2);
          col += uB * pow(n1, 2.2) * 0.38 * smoothstep(0.7, -0.5, p.y);
          vec2 m = uMouse * 0.5 * vec2(aspect, 1.0);
          float glow = exp(-6.0 * dot(p - m, p - m));
          col += mix(uA, uB, 0.5) * glow * 0.10 * (0.6 + n2);
          col *= smoothstep(1.35, 0.15, length(p * vec2(0.85, 1.0)));
          col += (hash12(vUv * uRes + fract(uTime) * 100.0) - 0.5) * 0.018;
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  fog.frustumCulled = false;
  fog.renderOrder = -1;
  scene.add(fog);

  const particles = createEmbers({ count: innerWidth < 700 ? 140 : 320, size: 26, color: colorA, color2: colorB, box: [18, 12, 6] });
  scene.add(particles);

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    uniforms.uRes.value.set(innerWidth, innerHeight);
  };
  addEventListener('resize', resize);
  resize();

  let scrollTarget = 0;
  let scroll = 0;
  const onScroll = () => (scrollTarget = scrollY / innerHeight);
  addEventListener('scroll', onScroll, { passive: true });

  const targetA = new THREE.Color(colorA);
  const targetB = new THREE.Color(colorB);

  const loop = renderLoop(canvas, (time, dt) => {
    smoothPointer(dt, 3);
    const k = Math.min(1, dt * 2.5 || 1);
    uniforms.uA.value.lerp(targetA, k);
    uniforms.uB.value.lerp(targetB, k);
    scroll += (scrollTarget - scroll) * Math.min(1, dt * 4);
    uniforms.uTime.value = time;
    uniforms.uMouse.value.set(pointer.sx, pointer.sy);
    uniforms.uScroll.value = scroll;
    const pu = particles.material.uniforms;
    pu.uTime.value = time;
    pu.uColor.value.copy(uniforms.uA.value);
    pu.uColor2.value.copy(uniforms.uB.value);
    pu.uOffset.value = scroll * 2.2;
    camera.position.set(pointer.sx * 0.6, pointer.sy * 0.4, 8);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
  });

  return {
    setColors(a, b) {
      targetA.set(a);
      targetB.set(b);
    },
    dispose() {
      loop.dispose();
      removeEventListener('resize', resize);
      removeEventListener('scroll', onScroll);
      disposeScene(scene);
      destroyRenderer(renderer);
    },
  };
}
