import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ANATOMY_STRUCTURES, jointAnchor } from 'open-anatomy-3d';
import gsap from 'gsap';
import { TARGETED_SKELETON_KEYS } from '../data/eliContent';
import {
  classifyClonedAnatomy,
  detectSoftwareWebGL,
  loadCachedAnatomyModel,
  type ClassifiedAnatomyMesh,
} from '../utils/anatomyModelCache';

interface UnifiedPosturalJourney3DProps {
  selectedAreaIds: string[];
  relatedAreaIds: string[];
  activeStep: 1 | 2 | 3;
  onToggleArea: (areaId: string) => void;
}

function inferAreaFromPoint(point: THREE.Vector3): string {
  const { x, y, z } = point;
  if (y > 1.44) return 'neck-jaw';
  if (y > 1.29) {
    if (Math.abs(x) > 0.08 || z > -0.01) return 'uneven-shoulders';
    return 'upper-back';
  }
  if (y > 1.12) {
    return z >= -0.015 ? 'breath-ribcage' : 'upper-back';
  }
  if (y > 0.96) {
    return z < 0.01 ? 'lower-back' : 'breath-ribcage';
  }
  if (y > 0.74) return 'hips-pelvis';
  if (y > 0.36) return 'knees-thighs';
  return 'ankles-gait';
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(9, 2, 8, 0.75)');
    grad.addColorStop(0.55, 'rgba(15, 4, 13, 0.34)');
    grad.addColorStop(1, 'rgba(15, 4, 13, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const UnifiedPosturalJourney3D: React.FC<
  UnifiedPosturalJourney3DProps
> = ({ selectedAreaIds, relatedAreaIds, activeStep, onToggleArea }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const propsRef = useRef({
    selectedAreaIds,
    relatedAreaIds,
    activeStep,
    onToggleArea,
  });
  propsRef.current = {
    selectedAreaIds,
    relatedAreaIds,
    activeStep,
    onToggleArea,
  };

  const stepBlendRef = useRef({
    skinBase: 0.24,
    boneOpacity: 0.92,
    muscleOpacity: 0.42,
    plumbOpacity: 0.75,
  });

  // Smooth GSAP material emphasis when switching between Step 01, 02, and 03
  useEffect(() => {
    const target =
      activeStep === 1
        ? {
            skinBase: 0.28,
            boneOpacity: 0.85,
            muscleOpacity: 0.32,
            plumbOpacity: 0.55,
          }
        : activeStep === 2
        ? {
            skinBase: 0.08,
            boneOpacity: 1.0,
            muscleOpacity: 0.56,
            plumbOpacity: 0.95,
          }
        : {
            skinBase: 0.14,
            boneOpacity: 0.95,
            muscleOpacity: 0.44,
            plumbOpacity: 0.85,
          };

    gsap.to(stepBlendRef.current, {
      ...target,
      duration: 0.75,
      ease: 'power2.inOut',
    });
  }, [activeStep]);

  useEffect(() => {
    const container = containerRef.current;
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
    renderer.toneMappingExposure = 1.14;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(
      container.clientWidth,
      Math.max(container.clientHeight, 1)
    );
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => setContextLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored
    );

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x180514, 0.08);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;
    roomEnv.dispose();
    pmrem.dispose();
    disposables.push(envRT);

    const camera = new THREE.PerspectiveCamera(
      31,
      Math.max(container.clientWidth / Math.max(container.clientHeight, 1), 0.5),
      0.1,
      20
    );
    camera.position.set(0.72, 0.94, 2.72);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.85;
    controls.maxDistance = 3.8;
    controls.minPolarAngle = 0.45;
    controls.maxPolarAngle = Math.PI - 0.42;
    controls.target.set(0, 0.9, 0);

    let userInteracting = false;
    let resumeTimer = 0;
    controls.addEventListener('start', () => {
      userInteracting = true;
      window.clearTimeout(resumeTimer);
    });
    controls.addEventListener('end', () => {
      window.clearTimeout(resumeTimer);
      resumeTimer = window.setTimeout(() => {
        userInteracting = false;
      }, 2200);
    });

    // Studio 3-point lighting
    const hemiLight = new THREE.HemisphereLight(0xfdeef3, 0x22081d, 1.32);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5f7, 2.2);
    keyLight.position.set(2.3, 2.9, 2.6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe63b51, 1.65);
    rimLight.position.set(-2.3, 1.8, -2.2);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xd992b2, 0.9);
    fillLight.position.set(-1.7, 0.7, 2.1);
    scene.add(fillLight);

    const figureGroup = new THREE.Group();
    scene.add(figureGroup);

    // Contact shadow + subtle stance ring
    const shadowTex = createContactShadowTexture();
    shadowTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const shadowGeom = new THREE.PlaneGeometry(0.92, 0.92);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeom, shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.002;
    figureGroup.add(shadowMesh);

    const ringGeom = new THREE.RingGeometry(0.35, 0.362, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe63b51,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ringMesh = new THREE.Mesh(ringGeom, ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.006;
    figureGroup.add(ringMesh);

    // Vertical gravity balance axis
    const plumbGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0.008),
      new THREE.Vector3(0, 1.81, 0.008),
    ]);
    const plumbMat = new THREE.LineBasicMaterial({
      color: 0xe63b51,
      transparent: true,
      opacity: 0.78,
    });
    figureGroup.add(new THREE.Line(plumbGeom, plumbMat));

    disposables.push(
      shadowTex,
      shadowGeom,
      shadowMat,
      ringGeom,
      ringMat,
      plumbGeom,
      plumbMat
    );

    // 23 Sculpted Intervertebral Discs
    const discMatNormal = new THREE.MeshStandardMaterial({
      color: 0xd9738f,
      roughness: 0.3,
      metalness: 0.05,
      transparent: true,
      opacity: 0.9,
      emissive: new THREE.Color(0x5c152b),
      emissiveIntensity: 0.35,
    });
    const discMatActive = new THREE.MeshStandardMaterial({
      color: 0xff4963,
      roughness: 0.24,
      metalness: 0.08,
      transparent: true,
      opacity: 0.98,
      emissive: new THREE.Color(0xd61c38),
      emissiveIntensity: 0.85,
    });
    disposables.push(discMatNormal, discMatActive);

    const discMeshes: { mesh: THREE.Mesh; areaId: string }[] = [];
    for (let i = 0; i < 23; i++) {
      const u = i / 22;
      const y = THREE.MathUtils.lerp(0.955, 1.535, u);
      const zCurve =
        -0.032 +
        Math.exp(-Math.pow((u - 0.14) / 0.19, 2)) * 0.024 -
        Math.exp(-Math.pow((u - 0.56) / 0.24, 2)) * 0.031 +
        Math.exp(-Math.pow((u - 0.92) / 0.15, 2)) * 0.018;
      const rx = THREE.MathUtils.lerp(0.024, 0.013, u);
      const rz = THREE.MathUtils.lerp(0.018, 0.01, u);
      const dh = THREE.MathUtils.lerp(0.0085, 0.0042, u);

      const dg = new THREE.CylinderGeometry(rx, rx, dh, 16);
      disposables.push(dg);
      const dm = new THREE.Mesh(dg, discMatNormal);
      dm.position.set(0, y, zCurve);
      dm.scale.set(1, 1, rz / rx);
      dm.rotation.x = u < 0.32 ? -0.18 : u < 0.74 ? 0.16 : -0.12;
      const areaId =
        u > 0.78 ? 'neck-jaw' : u > 0.34 ? 'upper-back' : 'lower-back';
      figureGroup.add(dm);
      discMeshes.push({ mesh: dm, areaId });
    }

    // Joint alignment rings
    const jointRingGeom = new THREE.TorusGeometry(0.032, 0.003, 10, 26);
    const jointMat = new THREE.MeshStandardMaterial({
      color: 0xf4b6c6,
      roughness: 0.32,
      transparent: true,
      opacity: 0.78,
      emissive: new THREE.Color(0x6e1a36),
      emissiveIntensity: 0.35,
    });
    disposables.push(jointRingGeom, jointMat);

    const JOINT_KEYS = [
      'shoulder_l',
      'shoulder_r',
      'hip_l',
      'hip_r',
      'knee_l',
      'knee_r',
      'ankle_l',
      'ankle_r',
    ];
    const jointRings: THREE.Mesh[] = [];
    ANATOMY_STRUCTURES.forEach((st) => {
      if (!JOINT_KEYS.includes(st.key)) return;
      const anchor = jointAnchor(st, 'male');
      if (!anchor) return;
      const ring = new THREE.Mesh(jointRingGeom, jointMat);
      ring.position.set(anchor[0], anchor[1], anchor[2]);
      ring.rotation.x = Math.PI / 2.3;
      figureGroup.add(ring);
      jointRings.push(ring);
    });

    // Smoothly breathing anatomical layer materials
    const matSkin = new THREE.MeshStandardMaterial({
      color: 0xebd3dd,
      roughness: 0.46,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });

    const matBoneBase = new THREE.MeshStandardMaterial({
      color: 0xf5e9ec,
      roughness: 0.4,
      metalness: 0.05,
      transparent: true,
      opacity: 0.92,
    });

    const matBoneActive = new THREE.MeshStandardMaterial({
      color: 0xff546d,
      roughness: 0.28,
      metalness: 0.08,
      transparent: true,
      opacity: 0.98,
      emissive: new THREE.Color(0xc91d3a),
      emissiveIntensity: 0.72,
    });

    const matMuscleBase = new THREE.MeshStandardMaterial({
      color: 0x953650,
      roughness: 0.48,
      metalness: 0.04,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });

    const matMuscleSelected = new THREE.MeshStandardMaterial({
      color: 0xff3b58,
      roughness: 0.28,
      metalness: 0.06,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
      emissive: new THREE.Color(0xd61c39),
      emissiveIntensity: 0.76,
    });

    const matMuscleRelated = new THREE.MeshStandardMaterial({
      color: 0xf29f58,
      roughness: 0.34,
      metalness: 0.05,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      emissive: new THREE.Color(0xa65218),
      emissiveIntensity: 0.5,
    });

    disposables.push(
      matSkin,
      matBoneBase,
      matBoneActive,
      matMuscleBase,
      matMuscleSelected,
      matMuscleRelated
    );

    const meshEntries: ClassifiedAnatomyMesh[] = [];
    const pickableMeshes: THREE.Object3D[] = [];

    loadCachedAnatomyModel()
      .then((clonedScene) => {
        if (disposed) return;
        const classified = classifyClonedAnatomy(clonedScene);
        for (const item of classified) {
          meshEntries.push(item);
          if (
            item.system === 'skin' ||
            item.system === 'muscles' ||
            (item.system === 'skeleton' && TARGETED_SKELETON_KEYS.has(item.key))
          ) {
            pickableMeshes.push(item.mesh);
          }
        }
        figureGroup.add(clonedScene);
        if (!isSoftwareGl) {
          renderer.compile(scene, camera);
        }
        setIsLoaded(true);
      })
      .catch(() => {
        if (!disposed) setContextLost(true);
      });

    // Direct 3D body click selection
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const pickArea = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const visibleTargets = pickableMeshes.filter((m) => m.visible);
      const hits = raycaster.intersectObjects(visibleTargets, false);
      if (hits.length === 0) return null;
      for (const hit of hits) {
        const sys = hit.object.userData.system;
        const aId = hit.object.userData.areaId as string | undefined;
        if (sys !== 'skin' && aId) return aId;
      }
      return inferAreaFromPoint(hits[0].point);
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const areaId = pickArea(e.clientX, e.clientY);
      if (areaId) {
        propsRef.current.onToggleArea(areaId);
      }
    };

    const domEl = renderer.domElement;
    domEl.style.cursor = 'grab';
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let inViewport = true;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]) inViewport = entries[0].isIntersecting;
      },
      { threshold: 0.04 }
    );
    io.observe(container);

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
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl2.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    // Continuous default-enabled 3D animation (smooth 4-angle turn + live layer breathing reveal)
    const tick = () => {
      if (disposed) return;
      if (document.hidden || !inViewport) {
        frameId = window.setTimeout(tick, 220);
        return;
      }

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const t = now * 0.001;

      const selSet = new Set(propsRef.current.selectedAreaIds);
      const relSet = new Set(propsRef.current.relatedAreaIds);
      const blend = stepBlendRef.current;

      if (!prefersReducedMotion && !userInteracting) {
        figureGroup.rotation.y += dt * 0.42;
      }

      // Smooth continuous anatomical reveal breathing wave (always active by default)
      const revealWave = prefersReducedMotion
        ? 0.5
        : 0.5 + 0.5 * Math.sin(t * 0.95);

      matSkin.opacity = THREE.MathUtils.clamp(
        blend.skinBase * (0.55 + (1 - revealWave) * 0.75),
        0.05,
        0.38
      );
      matBoneBase.opacity = blend.boneOpacity;
      matMuscleBase.opacity = THREE.MathUtils.clamp(
        blend.muscleOpacity * (0.48 + revealWave * 0.65),
        0.1,
        0.52
      );
      matMuscleSelected.opacity = 0.76 + revealWave * 0.18;
      matMuscleRelated.opacity = 0.34 + revealWave * 0.34;
      plumbMat.opacity = blend.plumbOpacity;

      const glowPulse = 0.68 + Math.sin(t * 2.4) * 0.14;
      matMuscleSelected.emissiveIntensity = glowPulse;
      matBoneActive.emissiveIntensity = glowPulse * 0.9;

      for (let i = 0; i < meshEntries.length; i++) {
        const entry = meshEntries[i];
        const isSel = entry.areaId ? selSet.has(entry.areaId) : false;
        const isRel =
          !isSel && entry.areaId ? relSet.has(entry.areaId) : false;

        if (entry.system === 'skin') {
          entry.mesh.visible = true;
          entry.mesh.material = matSkin;
          entry.mesh.renderOrder = 7;
        } else if (entry.system === 'skeleton') {
          const keep = TARGETED_SKELETON_KEYS.has(entry.key);
          entry.mesh.visible = keep;
          if (keep) {
            entry.mesh.material = isSel ? matBoneActive : matBoneBase;
            entry.mesh.renderOrder = 1;
          }
        } else if (entry.system === 'muscles') {
          entry.mesh.visible = true;
          entry.mesh.material = isSel
            ? matMuscleSelected
            : isRel
            ? matMuscleRelated
            : matMuscleBase;
          entry.mesh.renderOrder = isSel ? 5 : isRel ? 4 : 3;
        } else {
          entry.mesh.visible = false;
        }
      }

      for (let d = 0; d < discMeshes.length; d++) {
        const dm = discMeshes[d];
        dm.mesh.material = selSet.has(dm.areaId) ? discMatActive : discMatNormal;
      }

      for (let j = 0; j < jointRings.length; j++) {
        jointRings[j].rotation.z = t * 0.4 * (j % 2 === 0 ? 1 : -1);
      }

      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.clearTimeout(resumeTimer);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      io.disconnect();
      ro.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  return (
    <div className="eli-inner-elevated relative h-[340px] w-full overflow-hidden rounded-2xl border border-[#F7ECEF]/15 bg-[#180514] sm:h-[380px]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(114,36,92,0.52)_0%,rgba(34,10,29,0.88)_62%,rgba(22,6,18,1)_100%)]" />
      <div ref={containerRef} className="relative z-10 h-full w-full" />

      {/* Single quiet non-technical disclosure in corner */}
      <span className="pointer-events-none absolute right-3.5 top-3 z-20 text-[11px] text-[#D4BAC6]/80">
        Illustrative example
      </span>

      {!isLoaded && !contextLost && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#180514]/85">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#F2798F] border-t-transparent" />
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#180514] p-4 text-center text-xs text-[#D4BAC6]">
          3D preview paused by browser graphics driver.
        </div>
      )}
    </div>
  );
};
