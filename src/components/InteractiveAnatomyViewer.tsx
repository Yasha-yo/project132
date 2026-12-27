import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ANATOMY_STRUCTURES,
  jointAnchor,
} from 'open-anatomy-3d';
import {
  BODY_CONCERN_AREAS,
  TARGETED_SKELETON_KEYS,
} from '../data/eliContent';
import {
  classifyClonedAnatomy,
  loadCachedAnatomyModel,
} from '../utils/anatomyModelCache';

interface InteractiveAnatomyViewerProps {
  selectedAreaIds: string[];
  activeFocusAreaId: string | null;
  onToggleArea: (areaId: string) => void;
}

function inferAreaFromHitPoint(point: THREE.Vector3): string {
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

export const InteractiveAnatomyViewer: React.FC<
  InteractiveAnatomyViewerProps
> = ({ selectedAreaIds, activeFocusAreaId, onToggleArea }) => {
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hoveredAreaId, setHoveredAreaId] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef({
    selectedAreaIds,
    activeFocusAreaId,
    hoveredAreaId,
    onToggleArea,
  });
  stateRef.current = {
    selectedAreaIds,
    activeFocusAreaId,
    hoveredAreaId,
    onToggleArea,
  };

  const cameraActionRef = useRef<{
    frameSelection: (areaIds: string[], focusId: string | null) => void;
  } | null>(null);

  useEffect(() => {
    cameraActionRef.current?.frameSelection(selectedAreaIds, activeFocusAreaId);
  }, [selectedAreaIds, activeFocusAreaId]);

  useEffect(() => {
    const container = canvasWrapRef.current;
    if (!container) return;

    let disposed = false;
    const disposables: { dispose: () => void }[] = [];

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const unmasked = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
      : '';
    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(unmasked);

    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored
    );

    const scene = new THREE.Scene();

    let pmrem: THREE.PMREMGenerator | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    if (!isSoftwareGl) {
      pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.52;
      roomEnv.dispose();
    }

    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(container.clientWidth / Math.max(container.clientHeight, 1), 0.5),
      0.1,
      20
    );
    camera.position.set(0.52, 1.0, 2.38);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 1.05;
    controls.maxDistance = 3.1;
    controls.minPolarAngle = 0.42;
    controls.maxPolarAngle = Math.PI - 0.42;
    controls.target.set(0, 0.9, 0);

    let cameraGlideActive = false;
    let glideTargetY = 0.9;
    const glideCamPos = new THREE.Vector3(0.52, 1.0, 2.38);

    const stopGlide = () => {
      cameraGlideActive = false;
    };
    controls.addEventListener('start', stopGlide);

    cameraActionRef.current = {
      frameSelection: (areaIds: string[], focusId: string | null) => {
        const selectedAreas = BODY_CONCERN_AREAS.filter((a) =>
          areaIds.includes(a.id)
        );
        if (selectedAreas.length === 0) {
          glideTargetY = 0.9;
          glideCamPos.set(0.52, 1.0, 2.38);
          cameraGlideActive = true;
          return;
        }
        if (selectedAreas.length === 1) {
          const area = selectedAreas[0];
          glideTargetY = area.focusY;
          const dist = Math.max(area.focusDistance, 1.55);
          glideCamPos.set(
            Math.sin(area.focusAzimuth) * dist,
            area.focusY + 0.06,
            Math.cos(area.focusAzimuth) * dist
          );
          cameraGlideActive = true;
          return;
        }
        // Multiple selected areas: frame vertical span so all marked spots remain visible
        const ys = selectedAreas.map((a) => a.focusY);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const midY = (minY + maxY) * 0.5;
        const span = maxY - minY;
        const focusObj =
          BODY_CONCERN_AREAS.find((a) => a.id === focusId) ||
          selectedAreas[selectedAreas.length - 1];
        const az = span > 0.65 ? 0.36 : focusObj.focusAzimuth;
        const dist = THREE.MathUtils.clamp(1.62 + span * 0.85, 1.65, 2.45);
        glideTargetY = midY;
        glideCamPos.set(
          Math.sin(az) * dist,
          midY + 0.06,
          Math.cos(az) * dist
        );
        cameraGlideActive = true;
      },
    };

    // Three-point studio anatomical lighting
    const hemiLight = new THREE.HemisphereLight(0xfcecf1, 0x260c20, 1.28);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff5f7, 2.15);
    keyLight.position.set(2.2, 2.8, 2.5);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xe83b53, 1.7);
    rimLight.position.set(-2.4, 1.7, -2.1);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xd188a6, 0.85);
    fillLight.position.set(-1.5, 0.6, 2.0);
    scene.add(fillLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Subtle vertical postural axis line
    const plumbMat = new THREE.LineBasicMaterial({
      color: 0xe83b53,
      transparent: true,
      opacity: 0.45,
    });
    const plumbGeom = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, -0.02, -0.024),
      new THREE.Vector3(0, 1.8, -0.024),
    ]);
    disposables.push(plumbMat, plumbGeom);
    rootGroup.add(new THREE.Line(plumbGeom, plumbMat));

    // 23 Sculpted 3D Intervertebral Discs
    const discMatNormal = new THREE.MeshStandardMaterial({
      color: 0xd9738f,
      roughness: 0.3,
      metalness: 0.05,
      emissive: new THREE.Color(0x5c152b),
      emissiveIntensity: 0.35,
    });
    const discMatSelected = new THREE.MeshStandardMaterial({
      color: 0xff455e,
      roughness: 0.22,
      metalness: 0.08,
      emissive: new THREE.Color(0xd61c38),
      emissiveIntensity: 0.88,
    });
    disposables.push(discMatNormal, discMatSelected);

    const discMarkers: { mesh: THREE.Mesh; areaId: string }[] = [];
    for (let i = 0; i < 23; i++) {
      const u = i / 22;
      const y = THREE.MathUtils.lerp(0.955, 1.535, u);
      const zCurve =
        -0.032 +
        Math.exp(-Math.pow((u - 0.14) / 0.19, 2)) * 0.024 -
        Math.exp(-Math.pow((u - 0.56) / 0.24, 2)) * 0.031 +
        Math.exp(-Math.pow((u - 0.92) / 0.15, 2)) * 0.018;

      const radiusX = THREE.MathUtils.lerp(0.024, 0.013, u);
      const radiusZ = THREE.MathUtils.lerp(0.018, 0.01, u);
      const discH = THREE.MathUtils.lerp(0.0085, 0.0042, u);

      const dg = new THREE.CylinderGeometry(radiusX, radiusX, discH, 18);
      disposables.push(dg);
      const dm = new THREE.Mesh(dg, discMatNormal);
      dm.position.set(0, y, zCurve);
      dm.scale.set(1, 1, radiusZ / radiusX);
      dm.rotation.x = u < 0.32 ? -0.18 : u < 0.74 ? 0.16 : -0.12;

      const areaId =
        u > 0.78 ? 'neck-jaw' : u > 0.34 ? 'upper-back' : 'lower-back';
      rootGroup.add(dm);
      discMarkers.push({ mesh: dm, areaId });
    }

    // 3D Joint Articulation Markers
    const jointRingGeom = new THREE.TorusGeometry(0.033, 0.003, 12, 28);
    const jointSphereGeom = new THREE.SphereGeometry(0.012, 12, 12);
    const jointMatNormal = new THREE.MeshStandardMaterial({
      color: 0xf0b1c2,
      roughness: 0.32,
      emissive: new THREE.Color(0x5d1830),
      emissiveIntensity: 0.3,
    });
    disposables.push(jointRingGeom, jointSphereGeom, jointMatNormal);

    const jointOverlays: {
      ring: THREE.Mesh;
      core: THREE.Mesh;
      areaId: string;
    }[] = [];

    const TARGET_JOINTS: Record<string, { areaId: string; scale: number }> = {
      shoulder_l: { areaId: 'uneven-shoulders', scale: 0.95 },
      shoulder_r: { areaId: 'uneven-shoulders', scale: 0.95 },
      hip_l: { areaId: 'hips-pelvis', scale: 1.12 },
      hip_r: { areaId: 'hips-pelvis', scale: 1.12 },
      knee_l: { areaId: 'knees-thighs', scale: 1.02 },
      knee_r: { areaId: 'knees-thighs', scale: 1.02 },
      ankle_l: { areaId: 'ankles-gait', scale: 0.8 },
      ankle_r: { areaId: 'ankles-gait', scale: 0.8 },
    };

    ANATOMY_STRUCTURES.forEach((st) => {
      const cfg = TARGET_JOINTS[st.key];
      if (!cfg) return;
      const anchor = jointAnchor(st, 'male');
      if (!anchor) return;

      const ring = new THREE.Mesh(jointRingGeom, jointMatNormal);
      ring.position.set(anchor[0], anchor[1], anchor[2]);
      ring.scale.setScalar(cfg.scale);
      ring.rotation.x = Math.PI / 2.4;

      const core = new THREE.Mesh(jointSphereGeom, jointMatNormal);
      core.position.set(anchor[0], anchor[1], anchor[2]);
      core.scale.setScalar(cfg.scale);

      rootGroup.add(ring, core);
      jointOverlays.push({ ring, core, areaId: cfg.areaId });
    });

    // Unified Skeleton + Muscles Materials (always combined cleanly!)
    const matSkinGhost = new THREE.MeshStandardMaterial({
      color: 0xe8cdd8,
      roughness: 0.45,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });

    const matBoneBase = new THREE.MeshStandardMaterial({
      color: 0xf5e9ec,
      roughness: 0.4,
      metalness: 0.05,
    });

    const matBoneSelected = new THREE.MeshStandardMaterial({
      color: 0xff546d,
      roughness: 0.28,
      metalness: 0.08,
      emissive: new THREE.Color(0xc41d3a),
      emissiveIntensity: 0.72,
    });

    const matBoneHovered = new THREE.MeshStandardMaterial({
      color: 0xff94a6,
      roughness: 0.34,
      emissive: new THREE.Color(0x851b32),
      emissiveIntensity: 0.45,
    });

    // Semi-translucent muscles layered over the skeleton so BOTH skeleton & muscles are always visible!
    const matMuscleBase = new THREE.MeshStandardMaterial({
      color: 0x9c3750,
      roughness: 0.46,
      metalness: 0.04,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    });

    const matMuscleSelected = new THREE.MeshStandardMaterial({
      color: 0xff3b58,
      roughness: 0.28,
      metalness: 0.07,
      transparent: true,
      opacity: 0.86,
      emissive: new THREE.Color(0xd11b39),
      emissiveIntensity: 0.75,
    });

    const matMuscleHovered = new THREE.MeshStandardMaterial({
      color: 0xf47189,
      roughness: 0.36,
      transparent: true,
      opacity: 0.62,
      emissive: new THREE.Color(0x8a1b33),
      emissiveIntensity: 0.45,
    });

    const matNerve = new THREE.MeshStandardMaterial({
      color: 0xf7cf78,
      roughness: 0.34,
      emissive: new THREE.Color(0xb8761d),
      emissiveIntensity: 0.45,
    });

    disposables.push(
      matSkinGhost,
      matBoneBase,
      matBoneSelected,
      matBoneHovered,
      matMuscleBase,
      matMuscleSelected,
      matMuscleHovered,
      matNerve
    );

    interface LoadedMeshEntry {
      mesh: THREE.Mesh;
      key: string;
      system: string;
      areaId: string | undefined;
    }
    const meshEntries: LoadedMeshEntry[] = [];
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

        rootGroup.add(clonedScene);
        setIsLoaded(true);
        cameraActionRef.current?.frameSelection(
          stateRef.current.selectedAreaIds,
          stateRef.current.activeFocusAreaId
        );
      })
      .catch(() => {
        if (!disposed) setContextLost(true);
      });

    // Direct 3D Raycaster picking
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const pickAreaAtEvent = (clientX: number, clientY: number): string | null => {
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
        if (sys !== 'skin' && aId) {
          return aId;
        }
      }
      return inferAreaFromHitPoint(hits[0].point);
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const areaId = pickAreaAtEvent(e.clientX, e.clientY);
      if (areaId !== stateRef.current.hoveredAreaId) {
        setHoveredAreaId(areaId);
      }
      renderer.domElement.style.cursor = areaId ? 'pointer' : 'grab';
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const areaId = pickAreaAtEvent(e.clientX, e.clientY);
      if (areaId) {
        stateRef.current.onToggleArea(areaId);
      }
    };

    const onPointerLeave = () => {
      setHoveredAreaId(null);
      renderer.domElement.style.cursor = 'grab';
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointerleave', onPointerLeave);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let lastTime = performance.now();
    let rafId = 0;
    let timerId = 0;

    const gl2 =
      typeof WebGL2RenderingContext !== 'undefined' &&
      gl instanceof WebGL2RenderingContext
        ? gl
        : null;

    const afterDraw = (next: () => void) => {
      if (!isSoftwareGl || !gl2) {
        rafId = requestAnimationFrame(next);
        return;
      }
      const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl2.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl2.deleteSync(sync);
          return;
        }
        if (!sync) {
          timerId = window.setTimeout(next, 16);
          return;
        }
        const status = gl2.clientWaitSync(sync, 0, 0);
        if (status === gl2.TIMEOUT_EXPIRED) {
          timerId = window.setTimeout(poll, 8);
          return;
        }
        gl2.deleteSync(sync);
        timerId = window.setTimeout(next, 0);
      };
      timerId = window.setTimeout(poll, 8);
    };

    let inViewport = true;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          inViewport = entries[0].isIntersecting;
        }
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const renderTick = () => {
      if (disposed) return;
      if (document.hidden || !inViewport) {
        timerId = window.setTimeout(renderTick, 220);
        return;
      }

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const { selectedAreaIds: selIds, hoveredAreaId: hovId } = stateRef.current;
      const selSet = new Set(selIds);

      // Gentle breathing glow on selected muscles & bones
      const pulse = 0.72 + Math.sin(now * 0.004) * 0.14;
      matMuscleSelected.emissiveIntensity = pulse;
      matBoneSelected.emissiveIntensity = pulse * 0.92;

      for (let i = 0; i < meshEntries.length; i++) {
        const entry = meshEntries[i];
        const isSelected = entry.areaId ? selSet.has(entry.areaId) : false;
        const isHovered = entry.areaId ? entry.areaId === hovId : false;

        if (entry.system === 'skin') {
          entry.mesh.visible = true;
          entry.mesh.material = matSkinGhost;
          entry.mesh.renderOrder = 6;
        } else if (entry.system === 'skeleton') {
          const isTargetBone = TARGETED_SKELETON_KEYS.has(entry.key);
          entry.mesh.visible = isTargetBone;
          if (isTargetBone) {
            entry.mesh.material = isSelected
              ? matBoneSelected
              : isHovered
              ? matBoneHovered
              : matBoneBase;
            entry.mesh.renderOrder = 1;
          }
        } else if (entry.system === 'nerves') {
          entry.mesh.visible = true;
          entry.mesh.material = isSelected ? matBoneSelected : matNerve;
          entry.mesh.renderOrder = 2;
        } else if (entry.system === 'muscles') {
          entry.mesh.visible = true;
          entry.mesh.material = isSelected
            ? matMuscleSelected
            : isHovered
            ? matMuscleHovered
            : matMuscleBase;
          entry.mesh.renderOrder = isSelected || isHovered ? 5 : 4;
        } else {
          entry.mesh.visible = false;
        }
      }

      for (let d = 0; d < discMarkers.length; d++) {
        const dm = discMarkers[d];
        const active = selSet.has(dm.areaId) || dm.areaId === hovId;
        dm.mesh.material = active ? discMatSelected : discMatNormal;
      }

      for (let j = 0; j < jointOverlays.length; j++) {
        const jo = jointOverlays[j];
        const active = selSet.has(jo.areaId) || jo.areaId === hovId;
        jo.ring.material = active ? discMatSelected : jointMatNormal;
        jo.core.material = active ? discMatSelected : jointMatNormal;
        jo.ring.rotation.z = now * 0.0004 * (j % 2 === 0 ? 1 : -1);
      }

      if (cameraGlideActive) {
        controls.target.y = THREE.MathUtils.damp(
          controls.target.y,
          glideTargetY,
          5.0,
          dt
        );
        camera.position.x = THREE.MathUtils.damp(
          camera.position.x,
          glideCamPos.x,
          4.5,
          dt
        );
        camera.position.y = THREE.MathUtils.damp(
          camera.position.y,
          glideCamPos.y,
          4.5,
          dt
        );
        camera.position.z = THREE.MathUtils.damp(
          camera.position.z,
          glideCamPos.z,
          4.5,
          dt
        );
        if (
          camera.position.distanceTo(glideCamPos) < 0.015 &&
          Math.abs(controls.target.y - glideTargetY) < 0.01
        ) {
          cameraGlideActive = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
      afterDraw(renderTick);
    };

    renderTick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      io.disconnect();
      domEl.removeEventListener('pointerdown', onPointerDown);
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointerleave', onPointerLeave);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);
      controls.removeEventListener('start', stopGlide);
      controls.dispose();
      ro.disconnect();

      disposables.forEach((d) => d.dispose());
      envRT?.dispose();
      pmrem?.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  return (
    <div className="eli-card-elevated relative h-[290px] w-full overflow-hidden rounded-2xl border border-[#F7ECEF]/16 bg-[#210A1C]/92 sm:h-[380px] lg:h-full lg:min-h-[430px]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(112,37,93,0.52)_0%,rgba(42,14,36,0.88)_60%,rgba(27,8,23,1)_100%)]" />
      <div ref={canvasWrapRef} className="relative z-10 h-full w-full" />

      {!isLoaded && !contextLost && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#210A1C]/80">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#F2798F] border-t-transparent" />
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#210A1C] p-4 text-center text-xs text-[#D4BAC6]">
          3D preview paused by browser graphics driver.
        </div>
      )}
    </div>
  );
};
