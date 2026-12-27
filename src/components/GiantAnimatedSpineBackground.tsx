import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  classifyClonedAnatomy,
  detectSoftwareWebGL,
  loadCachedAnatomyModel,
} from '../utils/anatomyModelCache';

const SPINE_BG_KEYS = new Set([
  'spine_cervical',
  'spine_thoracic',
  'spine_lumbar',
  'pelvis',
  'spinal_cord',
]);

export const GiantAnimatedSpineBackground: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    const isSoftwareGl = detectSoftwareWebGL();
    const disposables: { dispose: () => void }[] = [];

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75)
    );
    renderer.setSize(
      container.clientWidth,
      Math.max(container.clientHeight, 1)
    );
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x230b1e, 0.32);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.5;
    roomEnv.dispose();
    pmrem.dispose();
    disposables.push(envRT);

    // Close telephoto framing so the 3D library spine towers vertically across the background
    const camera = new THREE.PerspectiveCamera(
      29,
      Math.max(container.clientWidth / Math.max(container.clientHeight, 1), 0.5),
      0.1,
      15
    );
    camera.position.set(0, 0.02, 1.24);
    camera.lookAt(0, 0, 0);

    // Dramatic sculptural lighting tailored to deep plum atmosphere
    const hemiLight = new THREE.HemisphereLight(0xf3cbd9, 0x180514, 1.05);
    scene.add(hemiLight);

    const keyRimLight = new THREE.DirectionalLight(0xff546e, 2.65);
    keyRimLight.position.set(-1.9, 1.4, -1.2);
    scene.add(keyRimLight);

    const warmSideLight = new THREE.DirectionalLight(0xfce4ec, 1.75);
    warmSideLight.position.set(2.1, 1.8, 1.6);
    scene.add(warmSideLight);

    const softUnderLight = new THREE.DirectionalLight(0xb84a79, 1.15);
    softUnderLight.position.set(0.4, -1.6, 1.4);
    scene.add(softUnderLight);

    // Pivot centered on the isolated spinal column
    const spinePivot = new THREE.Group();
    scene.add(spinePivot);

    const modelOffsetGroup = new THREE.Group();
    spinePivot.add(modelOffsetGroup);

    // High-detail PBR Bone, Intervertebral Disc & Spinal Cord Materials
    const matSpineBone = new THREE.MeshPhysicalMaterial({
      color: 0xf1dce5,
      roughness: 0.3,
      metalness: 0.08,
      clearcoat: 0.38,
      clearcoatRoughness: 0.24,
      transparent: true,
      opacity: 0.76,
    });

    const matPelvisBone = new THREE.MeshPhysicalMaterial({
      color: 0xdab8c9,
      roughness: 0.38,
      metalness: 0.06,
      clearcoat: 0.24,
      transparent: true,
      opacity: 0.5,
    });

    const matCord = new THREE.MeshStandardMaterial({
      color: 0xfac887,
      roughness: 0.3,
      emissive: new THREE.Color(0xb34327),
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.72,
    });

    const matDisc = new THREE.MeshStandardMaterial({
      color: 0xff6b88,
      roughness: 0.24,
      metalness: 0.08,
      emissive: new THREE.Color(0xc91e40),
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.84,
    });

    disposables.push(matSpineBone, matPelvisBone, matCord, matDisc);

    // 23 Sculpted 3D Intervertebral Discs nested along the library vertebral column
    const discMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 23; i++) {
      const u = i / 22;
      const y = THREE.MathUtils.lerp(0.955, 1.535, u);
      const zCurve =
        -0.032 +
        Math.exp(-Math.pow((u - 0.14) / 0.19, 2)) * 0.024 -
        Math.exp(-Math.pow((u - 0.56) / 0.24, 2)) * 0.031 +
        Math.exp(-Math.pow((u - 0.92) / 0.15, 2)) * 0.018;
      const rx = THREE.MathUtils.lerp(0.0245, 0.0135, u);
      const rz = THREE.MathUtils.lerp(0.0185, 0.0105, u);
      const dh = THREE.MathUtils.lerp(0.0088, 0.0044, u);

      const dg = new THREE.CylinderGeometry(rx, rx, dh, 20);
      disposables.push(dg);
      const dm = new THREE.Mesh(dg, matDisc);
      dm.position.set(0, y, zCurve);
      dm.scale.set(1, 1, rz / rx);
      dm.rotation.x = u < 0.32 ? -0.18 : u < 0.74 ? 0.16 : -0.12;
      modelOffsetGroup.add(dm);
      discMeshes.push(dm);
    }

    // Centering offset targeting the cervical-to-pelvis vertical midpoint (y = 1.19m)
    modelOffsetGroup.position.set(0, -1.19, 0.02);

    loadCachedAnatomyModel()
      .then((clonedScene) => {
        if (disposed) return;
        const classified = classifyClonedAnatomy(clonedScene);
        for (const entry of classified) {
          if (SPINE_BG_KEYS.has(entry.key)) {
            entry.mesh.visible = true;
            if (entry.key === 'spinal_cord') {
              entry.mesh.material = matCord;
              entry.mesh.renderOrder = 2;
            } else if (entry.key === 'pelvis') {
              entry.mesh.material = matPelvisBone;
              entry.mesh.renderOrder = 1;
            } else {
              entry.mesh.material = matSpineBone;
              entry.mesh.renderOrder = 3;
            }
          } else {
            entry.mesh.visible = false;
          }
        }
        modelOffsetGroup.add(clonedScene);
        if (!isSoftwareGl) {
          renderer.compile(scene, camera);
        }
      })
      .catch(() => {
        // Silent graceful fallback if WebGL model loading is blocked
      });

    let targetScrollRatio = 0;
    let smoothedScrollRatio = 0;
    const onScroll = () => {
      const maxScroll = Math.max(
        document.documentElement.scrollHeight - window.innerHeight,
        1
      );
      targetScrollRatio = THREE.MathUtils.clamp(
        window.scrollY / maxScroll,
        0,
        1
      );
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    const updateLayoutOffset = () => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      // Scale giant spine prominently across the viewport
      const scaleVal = w >= 1024 ? 1.72 : 1.44;
      spinePivot.scale.setScalar(scaleVal);
      spinePivot.position.x = w >= 1024 ? 0.04 : 0;
    };
    updateLayoutOffset();

    const ro = new ResizeObserver(updateLayoutOffset);
    ro.observe(container);

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let frameId = 0;
    let lastTime = performance.now();
    const gl2 = renderer.getContext() as WebGL2RenderingContext | null;

    function afterDraw(cb: () => void) {
      if (!gl2 || typeof gl2.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl2.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl2.deleteSync(sync);
          return;
        }
        const state = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
        if (state === gl2.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl2.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const tick = () => {
      if (disposed) return;
      if (document.hidden) {
        frameId = window.setTimeout(tick, 260);
        return;
      }

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const elapsed = now * 0.001;

      smoothedScrollRatio = THREE.MathUtils.damp(
        smoothedScrollRatio,
        targetScrollRatio,
        4.2,
        dt
      );

      if (!prefersReducedMotion) {
        // Continuous sculptural 3D rotation + scroll-linked parallax turn & breathing wave
        spinePivot.rotation.y =
          elapsed * 0.28 +
          Math.sin(elapsed * 0.5) * 0.22 +
          smoothedScrollRatio * 1.65;
        spinePivot.rotation.z = Math.sin(elapsed * 0.42) * 0.038;
        spinePivot.rotation.x =
          -0.06 + Math.cos(elapsed * 0.36) * 0.04 + smoothedScrollRatio * 0.14;
        spinePivot.position.y =
          Math.sin(elapsed * 0.55) * 0.025 + (smoothedScrollRatio - 0.5) * 0.16;

        // Gentle disc luminescence wave traveling up the vertebral column
        for (let i = 0; i < discMeshes.length; i++) {
          const wave = 0.5 + 0.5 * Math.sin(elapsed * 1.8 - i * 0.26);
          const scalePulse = 1 + wave * 0.06;
          discMeshes[i].scale.x = scalePulse;
        }
        matDisc.emissiveIntensity = 0.58 + Math.sin(elapsed * 1.5) * 0.2;
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('scroll', onScroll);
      ro.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Rich deep plum ambient radial glow framing the giant 3D spine */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_55%_45%,rgba(104,31,85,0.48)_0%,rgba(45,16,39,0.86)_58%,rgba(28,8,24,0.98)_100%)]" />
      <div ref={mountRef} className="relative h-full w-full" />
    </div>
  );
};
