import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  ANATOMY_BY_KEY,
  modelUrl,
  type AnatomyStructure,
} from 'open-anatomy-3d';
import { MESH_KEY_TO_AREA_ID } from '../data/eliContent';

let cachedTemplatePromise: Promise<THREE.Group> | null = null;

/**
 * Loads /models/anatomy-male.glb (with open-anatomy-3d CDN fallback) exactly once
 * per browser session, then returns deep clones sharing the underlying BufferGeometries.
 */
export function loadCachedAnatomyModel(): Promise<THREE.Group> {
  if (!cachedTemplatePromise) {
    cachedTemplatePromise = new Promise<THREE.Group>((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.setMeshoptDecoder(MeshoptDecoder);

      const prepareTemplate = (scene: THREE.Group) => {
        scene.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            if (Array.isArray(mesh.material)) {
              mesh.material.forEach((m) => m.dispose());
            } else if (mesh.material) {
              mesh.material.dispose();
            }
          }
        });
        resolve(scene);
      };

      loader.load(
        '/models/anatomy-male.glb',
        (gltf) => prepareTemplate(gltf.scene),
        undefined,
        () => {
          loader.load(
            modelUrl('male'),
            (gltf) => prepareTemplate(gltf.scene),
            undefined,
            (err) => {
              cachedTemplatePromise = null;
              reject(err);
            }
          );
        }
      );
    });
  }

  return cachedTemplatePromise.then((template) => template.clone(true));
}

export interface ClassifiedAnatomyMesh {
  mesh: THREE.Mesh;
  key: string;
  system: string;
  areaId: string | undefined;
}

export function inferAnatomySystem(
  obj: THREE.Object3D,
  st?: AnatomyStructure
): string {
  if (st?.system) return st.system;
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    const n = (cur.name || '').toLowerCase();
    if (
      ['skin', 'skeleton', 'muscles', 'nerves', 'organs', 'vessels'].includes(n)
    ) {
      return n;
    }
    cur = cur.parent;
  }
  return 'skeleton';
}

export function classifyClonedAnatomy(
  clonedRoot: THREE.Group
): ClassifiedAnatomyMesh[] {
  const entries: ClassifiedAnatomyMesh[] = [];
  clonedRoot.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      const key = mesh.name || mesh.parent?.name || '';
      const st = ANATOMY_BY_KEY[key];
      const system = inferAnatomySystem(mesh, st);
      const areaId = MESH_KEY_TO_AREA_ID[key];

      mesh.userData.meshKey = key;
      mesh.userData.system = system;
      mesh.userData.areaId = areaId;

      entries.push({ mesh, key, system, areaId });
    }
  });
  return entries;
}

export function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  const probeCanvas = document.createElement('canvas');
  const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param) || '');
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}
