import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import type { LightingPreset, MeshShape, ViewerBackground } from '../types/depthify';

export interface ThreeCanvasHandle {
  exportGlb: () => Promise<Blob | null>;
  exportStl: () => Blob | null;
}

interface ThreeCanvasProps {
  modelUrl: string;
  sourcePreviewUrl?: string;
  wireframe: boolean;
  autoRotate: boolean;
  background: ViewerBackground;
  lightingPreset: LightingPreset;
  meshShape: MeshShape;
  depthIntensity: number;
  resetSignal: number;
  onModelMetrics?: (metrics: { vertices: number; triangles: number }) => void;
  onFirstInteract?: () => void;
  onError?: (message: string) => void;
}

interface DepthFieldData {
  width: number;
  height: number;
  values: Float32Array;
}

interface ProjectedShapeCache {
  basePositions: Float32Array;
  baseNormals: Float32Array;
  vertexDepths: Float32Array;
  baseDisplacement: number;
}

const DEFAULT_CAMERA_DIR = new THREE.Vector3(0.42, 0.28, 1).normalize();

export const ThreeCanvas = forwardRef<ThreeCanvasHandle, ThreeCanvasProps>(function ThreeCanvas(
  {
    modelUrl,
    sourcePreviewUrl,
    wireframe,
    autoRotate,
    background,
    lightingPreset,
    meshShape,
    depthIntensity,
    resetSignal,
    onModelMetrics,
    onFirstInteract,
    onError,
  },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Refs holding live Three.js objects for fast reactive prop updates without rebuilding scene
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelRootRef = useRef<THREE.Group | null>(null);
  const shapeRootRef = useRef<THREE.Group | null>(null);
  const shapeCacheRef = useRef<ProjectedShapeCache | null>(null);
  const sourceTextureRef = useRef<THREE.Texture | null>(null);
  const sourceDepthRef = useRef<DepthFieldData | null>(null);
  const modelMetricsRef = useRef<{ vertices: number; triangles: number }>({
    vertices: 0,
    triangles: 0,
  });
  const meshShapeRef = useRef<MeshShape>(meshShape);
  meshShapeRef.current = meshShape;
  const wireframeRef = useRef(wireframe);
  wireframeRef.current = wireframe;
  const gridRef = useRef<THREE.Group | null>(null);
  const shadowMatRef = useRef<THREE.ShadowMaterial | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const defaultCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3(1.5, 1.0, 3.6));
  const depthIntensityRef = useRef(depthIntensity);
  depthIntensityRef.current = depthIntensity;
  const resetAnimRef = useRef<{
    active: boolean;
    startTime: number;
    fromPos: THREE.Vector3;
    fromTarget: THREE.Vector3;
  }>({
    active: false,
    startTime: 0,
    fromPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
  });
  const onFirstInteractRef = useRef(onFirstInteract);
  onFirstInteractRef.current = onFirstInteract;
  const onModelMetricsRef = useRef(onModelMetrics);
  onModelMetricsRef.current = onModelMetrics;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  // Store original wireframe state per material so toggling restores accurately
  const originalWireframeMapRef = useRef<WeakMap<THREE.Material, boolean>>(new WeakMap());
  // Store original vertex positions per mesh geometry for smooth real-time depth displacement
  const originalPositionsMapRef = useRef<WeakMap<THREE.BufferGeometry, Float32Array>>(new WeakMap());
  // Watertight back-edge anchor Z for Depthify relief meshes (null for non-relief GLBs)
  const reliefAnchorZRef = useRef<number | null>(null);

  // Expose live mesh exporters (.GLB and .STL) so downloads include active shape & depth displacement
  useImperativeHandle(ref, () => ({
    async exportGlb() {
      const root = meshShapeRef.current === 'plane' ? modelRootRef.current : shapeRootRef.current;
      if (!root) return null;

      // Temporarily restore solid shading if wireframe preview is active
      if (wireframeRef.current) {
        applyWireframe(root, false, originalWireframeMapRef.current);
      }

      try {
        const exporter = new GLTFExporter();
        const arrayBuffer = await exporter.parseAsync(root, { binary: true });
        return new Blob([arrayBuffer as ArrayBuffer], { type: 'model/gltf-binary' });
      } finally {
        if (wireframeRef.current) {
          applyWireframe(root, true, originalWireframeMapRef.current);
        }
      }
    },
    exportStl() {
      const root = meshShapeRef.current === 'plane' ? modelRootRef.current : shapeRootRef.current;
      if (!root) return null;

      const exporter = new STLExporter();
      const stlData = exporter.parse(root, { binary: true });
      const buffer =
        stlData instanceof DataView
          ? stlData.buffer.slice(stlData.byteOffset, stlData.byteOffset + stlData.byteLength)
          : stlData;
      return new Blob([buffer as ArrayBuffer], { type: 'model/stl' });
    },
  }));

  // Initialize scene, camera, renderer, lights, and OrbitControls once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 120);
    camera.position.copy(defaultCamPosRef.current);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      onErrorRef.current?.('WebGL is not available on this device or browser.');
      setIsLoading(false);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.userSelect = 'none';
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    // Subtle studio HDR reflections via PMREM + RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;
    roomEnv.dispose();

    // Balanced 3-point studio lighting
    const hemi = new THREE.HemisphereLight('#f8fafc', '#18181b', 0.9);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const keyLight = new THREE.DirectionalLight('#ffffff', 2.0);
    keyLight.position.set(3.5, 5.5, 4.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const rimLight = new THREE.DirectionalLight('#67e8f9', 0.95);
    rimLight.position.set(-4.2, 2.5, -3.5);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    const fillLight = new THREE.DirectionalLight('#a5b4fc', 0.45);
    fillLight.position.set(-2.5, -1.5, 3.0);
    scene.add(fillLight);
    fillLightRef.current = fillLight;

    // Soft shadow-receiving floor plane
    const shadowGeo = new THREE.CircleGeometry(6, 64);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.36 });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.16;
    shadowPlane.receiveShadow = true;
    shadowPlane.name = 'StudioShadowFloor';
    scene.add(shadowPlane);
    shadowMatRef.current = shadowMat;

    // Spatial dual-scale CAD grid (shown when background === 'grid')
    const gridGroup = new THREE.Group();
    const majorGrid = new THREE.GridHelper(24, 24, '#38bdf8', '#263144');
    majorGrid.position.y = -1.16;
    if (Array.isArray(majorGrid.material)) {
      majorGrid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.48;
      });
    } else {
      majorGrid.material.transparent = true;
      majorGrid.material.opacity = 0.48;
    }
    const minorGrid = new THREE.GridHelper(24, 96, '#1e293b', '#172030');
    minorGrid.position.y = -1.162;
    if (Array.isArray(minorGrid.material)) {
      minorGrid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.32;
      });
    } else {
      minorGrid.material.transparent = true;
      minorGrid.material.opacity = 0.32;
    }
    gridGroup.add(minorGrid);
    gridGroup.add(majorGrid);
    gridGroup.visible = false;
    scene.add(gridGroup);
    gridRef.current = gridGroup;

    // OrbitControls for smooth 360° drag/touch rotate, pinch zoom, and pan
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.screenSpacePanning = true;
    controls.rotateSpeed = 0.78;
    controls.zoomSpeed = 0.92;
    controls.panSpeed = 0.75;
    controls.minDistance = 1.1;
    controls.maxDistance = 12;
    controls.autoRotateSpeed = 1.65;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controlsRef.current = controls;

    let interacted = false;
    const handleStart = () => {
      // Cancel any smooth camera reset animation the moment the user touches/drags
      resetAnimRef.current.active = false;
      if (!interacted) {
        interacted = true;
        onFirstInteractRef.current?.();
      }
    };
    controls.addEventListener('start', handleStart);

    // Resize observer keeps viewport razor crisp on mobile rotation & desktop resize
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, entry.contentRect.width);
      const h = Math.max(1, entry.contentRect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Animation loop
    let rafId = 0;
    const renderLoop = (now: number) => {
      rafId = window.requestAnimationFrame(renderLoop);

      // Smooth eased camera reset animation
      const anim = resetAnimRef.current;
      if (anim.active) {
        const elapsed = now - anim.startTime;
        const duration = 460;
        const t = Math.min(1, elapsed / duration);
        const ease = 1 - Math.pow(1 - t, 3);
        camera.position.lerpVectors(anim.fromPos, defaultCamPosRef.current, ease);
        controls.target.lerpVectors(anim.fromTarget, new THREE.Vector3(0, 0, 0), ease);
        if (t >= 1) anim.active = false;
      }

      controls.update();
      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', handleStart);
      controls.dispose();

      // Dispose loaded model & projected shape if still attached
      if (modelRootRef.current) {
        disposeObjectTree(modelRootRef.current);
        scene.remove(modelRootRef.current);
        modelRootRef.current = null;
      }
      if (shapeRootRef.current) {
        disposeShapeRoot(shapeRootRef.current);
        scene.remove(shapeRootRef.current);
        shapeRootRef.current = null;
        shapeCacheRef.current = null;
      }
      if (sourceTextureRef.current) {
        sourceTextureRef.current.dispose();
        sourceTextureRef.current = null;
      }
      sourceDepthRef.current = null;

      shadowGeo.dispose();
      shadowMat.dispose();
      gridGroup.traverse((obj) => {
        if (obj instanceof THREE.LineSegments || obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
      rendererRef.current = null;
      keyLightRef.current = null;
      fillLightRef.current = null;
    };
  }, []);

  // Load GLB model whenever `modelUrl` changes
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!scene || !camera || !controls || !modelUrl) return;

    let cancelled = false;
    setIsLoading(true);

    // Remove previous model
    if (modelRootRef.current) {
      disposeObjectTree(modelRootRef.current);
      scene.remove(modelRootRef.current);
      modelRootRef.current = null;
    }

    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        if (cancelled) {
          disposeObjectTree(gltf.scene);
          return;
        }

        const root = gltf.scene;
        root.updateMatrixWorld(true);

        // Compute bounding box & normalize model cleanly at origin
        const rawBox = new THREE.Box3().setFromObject(root);
        const size = rawBox.getSize(new THREE.Vector3());
        const center = rawBox.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const targetSize = 2.25;
        const scale = targetSize / maxDim;

        root.scale.setScalar(scale);
        root.position.sub(center.multiplyScalar(scale));

        // Gather metrics, enable soft shadows, cache original positions & wireframe flags
        let vertices = 0;
        let triangles = 0;
        let detectedSkirtMinZ: number | null = null;
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const posAttr = obj.geometry.getAttribute('position');
            if (posAttr) {
              vertices += posAttr.count;
              if (!originalPositionsMapRef.current.has(obj.geometry)) {
                originalPositionsMapRef.current.set(
                  obj.geometry,
                  new Float32Array(posAttr.array as Float32Array),
                );
              }
              if (obj.name === 'ReliefEdgeSkirt') {
                let minZ = Infinity;
                for (let i = 0; i < posAttr.count; i++) {
                  const z = posAttr.getZ(i);
                  if (z < minZ) minZ = z;
                }
                if (Number.isFinite(minZ)) {
                  detectedSkirtMinZ = minZ;
                }
              }
            }
            if (obj.geometry.index) {
              triangles += obj.geometry.index.count / 3;
            } else if (posAttr) {
              triangles += posAttr.count / 3;
            }

            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((mat) => {
              if (!originalWireframeMapRef.current.has(mat)) {
                const isWire =
                  'wireframe' in mat && typeof mat.wireframe === 'boolean' ? mat.wireframe : false;
                originalWireframeMapRef.current.set(mat, isWire);
              }
            });
          }
        });

        reliefAnchorZRef.current = detectedSkirtMinZ;

        // Apply active wireframe & depth intensity preferences right away
        applyWireframe(root, wireframe, originalWireframeMapRef.current);
        applyDepthIntensity(
          root,
          depthIntensityRef.current,
          originalPositionsMapRef.current,
          reliefAnchorZRef.current,
        );

        // Toggle visibility based on active shape mode
        root.visible = meshShapeRef.current === 'plane';
        if (shapeRootRef.current) {
          shapeRootRef.current.visible = meshShapeRef.current !== 'plane';
        }

        // Place shadow floor & grid cleanly just beneath the model
        const normalizedBox = new THREE.Box3().setFromObject(root);
        positionFloorAndGrid(scene, gridRef.current, normalizedBox.min.y - 0.14);

        scene.add(root);
        modelRootRef.current = root;

        // If no uploaded source image URL is provided, extract a texture & depth fallback from the GLB
        if (!sourcePreviewUrl) {
          let fallbackTex: THREE.Texture | null = null;
          root.traverse((obj) => {
            if (!fallbackTex && obj instanceof THREE.Mesh) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if ('map' in m && m.map instanceof THREE.Texture) {
                  fallbackTex = m.map;
                  break;
                }
              }
            }
          });
          if (fallbackTex && !sourceTextureRef.current) {
            sourceTextureRef.current = (fallbackTex as THREE.Texture).clone();
            sourceTextureRef.current.needsUpdate = true;
          }
          if (!sourceDepthRef.current) {
            sourceDepthRef.current = createProceduralDepthField(128, 128);
          }
        }

        // Frame camera generously based on normalized bounding sphere & viewport aspect
        const sphere = normalizedBox.getBoundingSphere(new THREE.Sphere());
        const fovRad = THREE.MathUtils.degToRad(camera.fov);
        const aspect = Math.max(0.45, camera.aspect);
        const fitFactor = aspect < 0.85 ? 1.55 : 1.32;
        const dist = (sphere.radius / Math.sin(fovRad / 2)) * fitFactor;

        defaultCamPosRef.current.copy(DEFAULT_CAMERA_DIR).multiplyScalar(dist);
        camera.position.copy(defaultCamPosRef.current);
        controls.target.set(0, 0, 0);
        controls.minDistance = Math.max(0.85, sphere.radius * 0.85);
        controls.maxDistance = Math.max(9, sphere.radius * 6.5);
        controls.update();

        modelMetricsRef.current = {
          vertices: Math.round(vertices),
          triangles: Math.round(triangles),
        };
        if (meshShapeRef.current === 'plane') {
          onModelMetricsRef.current?.(modelMetricsRef.current);
        }
        setIsLoading(false);
      },
      undefined,
      () => {
        if (cancelled) return;
        setIsLoading(false);
        onErrorRef.current?.('Failed to parse the 3D model (.GLB). Please try another image.');
      },
    );

    return () => {
      cancelled = true;
    };
    // Intentionally only re-load GLB when `modelUrl` changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelUrl]);

  // Decode uploaded image once into a reusable GPU texture + smoothed depth lookup grid
  useEffect(() => {
    if (!sourcePreviewUrl) return;
    let cancelled = false;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;

      // High-res color texture
      const texCanvas = document.createElement('canvas');
      const maxSide = 1024;
      const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      texCanvas.width = aspect >= 1 ? maxSide : Math.max(256, Math.round(maxSide * aspect));
      texCanvas.height = aspect >= 1 ? Math.max(256, Math.round(maxSide / aspect)) : maxSide;
      const texCtx = texCanvas.getContext('2d');
      if (texCtx) {
        texCtx.drawImage(img, 0, 0, texCanvas.width, texCanvas.height);
        const tex = new THREE.CanvasTexture(texCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        if (sourceTextureRef.current) sourceTextureRef.current.dispose();
        sourceTextureRef.current = tex;
      }

      // Smoothed depth field for normal-direction displacement
      sourceDepthRef.current = buildDepthFieldFromImage(img);

      // If user already switched to a non-plane shape before decoding finished, rebuild it now
      if (meshShapeRef.current !== 'plane' && sceneRef.current) {
        rebuildProjectedShape(
          sceneRef.current,
          meshShapeRef.current,
          sourceTextureRef.current,
          sourceDepthRef.current,
          depthIntensityRef.current,
          wireframeRef.current,
          shapeRootRef,
          shapeCacheRef,
          modelRootRef,
          gridRef.current,
          originalWireframeMapRef.current,
          onModelMetricsRef.current,
        );
      }
    };
    img.src = sourcePreviewUrl;

    return () => {
      cancelled = true;
    };
  }, [sourcePreviewUrl]);

  // Switch active 3D projection geometry mode whenever `meshShape` changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (meshShape === 'plane') {
      if (shapeRootRef.current) {
        shapeRootRef.current.visible = false;
      }
      if (modelRootRef.current) {
        modelRootRef.current.visible = true;
        const box = new THREE.Box3().setFromObject(modelRootRef.current);
        positionFloorAndGrid(scene, gridRef.current, box.min.y - 0.14);
        onModelMetricsRef.current?.(modelMetricsRef.current);
      }
      return;
    }

    rebuildProjectedShape(
      scene,
      meshShape,
      sourceTextureRef.current,
      sourceDepthRef.current ?? createProceduralDepthField(128, 128),
      depthIntensityRef.current,
      wireframeRef.current,
      shapeRootRef,
      shapeCacheRef,
      modelRootRef,
      gridRef.current,
      originalWireframeMapRef.current,
      onModelMetricsRef.current,
    );
  }, [meshShape]);

  // Toggle wireframe reactively
  useEffect(() => {
    if (modelRootRef.current) {
      applyWireframe(modelRootRef.current, wireframe, originalWireframeMapRef.current);
    }
    if (shapeRootRef.current) {
      applyWireframe(shapeRootRef.current, wireframe, originalWireframeMapRef.current);
    }
  }, [wireframe]);

  // Update mesh depth displacement smoothly in real time without reloading the image
  useEffect(() => {
    if (modelRootRef.current) {
      applyDepthIntensity(
        modelRootRef.current,
        depthIntensity,
        originalPositionsMapRef.current,
        reliefAnchorZRef.current,
      );
    }
    if (shapeRootRef.current && shapeCacheRef.current) {
      applyNormalDisplacement(shapeRootRef.current, shapeCacheRef.current, depthIntensity);
      if (sceneRef.current && meshShapeRef.current !== 'plane') {
        const box = new THREE.Box3().setFromObject(shapeRootRef.current);
        positionFloorAndGrid(sceneRef.current, gridRef.current, box.min.y - 0.14);
      }
    }
  }, [depthIntensity]);

  // Toggle auto-rotate reactively
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Switch scene backdrop & lighting preset reactively
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const grid = gridRef.current;
    const shadowMat = shadowMatRef.current;
    const hemi = hemiLightRef.current;
    const key = keyLightRef.current;
    const rim = rimLightRef.current;
    const fill = fillLightRef.current;
    if (!scene || !grid || !shadowMat || !hemi || !key || !rim || !fill) return;

    // Backdrop geometry visibility & shadow floor opacity
    if (background === 'studio') {
      grid.visible = false;
      scene.fog = null;
      shadowMat.opacity = 0.16;
    } else if (background === 'grid') {
      grid.visible = true;
      scene.fog = new THREE.FogExp2('#0b101b', 0.075);
      shadowMat.opacity = 0.35;
    } else {
      grid.visible = false;
      scene.fog = null;
      shadowMat.opacity = 0.42;
    }

    // Lighting preset mood
    if (lightingPreset === 'neon') {
      hemi.color.set('#38bdf8');
      hemi.groundColor.set('#2e1065');
      hemi.intensity = 0.72;
      key.color.set('#f472b6');
      key.intensity = 2.45;
      key.position.set(3.8, 4.2, 4.0);
      rim.color.set('#22d3ee');
      rim.intensity = 2.15;
      rim.position.set(-4.2, 2.2, -3.2);
      fill.color.set('#818cf8');
      fill.intensity = 0.95;
      scene.environmentIntensity = 0.48;
      if (renderer) renderer.toneMappingExposure = 1.16;
    } else if (lightingPreset === 'sunset') {
      hemi.color.set('#fed7aa');
      hemi.groundColor.set('#3b0764');
      hemi.intensity = 0.95;
      key.color.set('#fb923c');
      key.intensity = 2.55;
      key.position.set(5.2, 2.4, 3.6);
      rim.color.set('#fb7185');
      rim.intensity = 1.45;
      rim.position.set(-4.4, 1.8, -3.0);
      fill.color.set('#c084fc');
      fill.intensity = 0.58;
      scene.environmentIntensity = 0.62;
      if (renderer) renderer.toneMappingExposure = 1.12;
    } else {
      // Studio (default balanced 3-point lighting)
      key.color.set('#ffffff');
      key.intensity = 2.0;
      key.position.set(3.5, 5.5, 4.2);
      fill.color.set('#a5b4fc');
      fill.intensity = 0.45;
      if (background === 'studio') {
        hemi.intensity = 1.25;
        hemi.color.set('#ffffff');
        hemi.groundColor.set('#cbd5e1');
        rim.color.set('#e0f2fe');
        rim.intensity = 0.65;
        scene.environmentIntensity = 0.85;
      } else if (background === 'grid') {
        hemi.intensity = 0.92;
        hemi.color.set('#e2e8f0');
        hemi.groundColor.set('#0f172a');
        rim.color.set('#38bdf8');
        rim.intensity = 1.15;
        scene.environmentIntensity = 0.72;
      } else {
        hemi.intensity = 0.88;
        hemi.color.set('#f8fafc');
        hemi.groundColor.set('#18181b');
        rim.color.set('#67e8f9');
        rim.intensity = 0.95;
        scene.environmentIntensity = 0.72;
      }
      rim.position.set(-4.2, 2.5, -3.5);
      if (renderer) renderer.toneMappingExposure = 1.08;
    }
  }, [background, lightingPreset]);

  // Trigger smooth eased camera reset when `resetSignal` increments
  useEffect(() => {
    if (resetSignal === 0) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    resetAnimRef.current = {
      active: true,
      startTime: performance.now(),
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
    };
  }, [resetSignal]);

  // Crisp CSS studio backdrops layered behind the transparent WebGL canvas
  const backdropClass =
    background === 'studio'
      ? 'bg-[radial-gradient(circle_at_50%_38%,#f4f5f7_0%,#dde1e7_52%,#c4cbd6_100%)]'
      : background === 'grid'
        ? 'bg-[radial-gradient(circle_at_50%_35%,#132036_0%,#0b101b_62%,#070a12_100%)]'
        : 'bg-[radial-gradient(circle_at_50%_38%,#181b26_0%,#0d0e13_54%,#07070a_100%)]';

  return (
    <div className={`relative h-full w-full overflow-hidden transition-colors duration-500 ${backdropClass}`}>
      <div
        ref={containerRef}
        className="h-full w-full touch-none select-none cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D model viewport"
      />

      {isLoading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="glass-chip flex items-center gap-2.5 rounded-full px-4 py-2 text-xs font-medium text-zinc-200">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-cyan-300/25 border-t-cyan-300" />
            <span>Loading 3D viewport...</span>
          </div>
        </div>
      )}
    </div>
  );
});

function positionFloorAndGrid(
  scene: THREE.Scene,
  grid: THREE.Group | null,
  floorY: number,
): void {
  const shadowPlane = scene.getObjectByName('StudioShadowFloor');
  if (shadowPlane) shadowPlane.position.y = floorY;
  if (grid) {
    const [minor, major] = grid.children;
    if (minor) minor.position.y = floorY - 0.002;
    if (major) major.position.y = floorY;
  }
}

function createShapeGeometry(shape: Exclude<MeshShape, 'plane'>): {
  geometry: THREE.BufferGeometry;
  baseDisplacement: number;
} {
  switch (shape) {
    case 'sphere':
      return { geometry: new THREE.SphereGeometry(1.02, 128, 96), baseDisplacement: 0.24 };
    case 'cylinder':
      return {
        geometry: new THREE.CylinderGeometry(0.82, 0.82, 1.95, 128, 80, false),
        baseDisplacement: 0.22,
      };
    case 'box':
      return {
        geometry: new THREE.BoxGeometry(1.48, 1.48, 1.48, 64, 64, 64),
        baseDisplacement: 0.22,
      };
    case 'torus':
      return {
        geometry: new THREE.TorusGeometry(0.84, 0.36, 72, 160),
        baseDisplacement: 0.16,
      };
    case 'cone':
      return {
        geometry: new THREE.ConeGeometry(1.02, 2.08, 128, 80, false),
        baseDisplacement: 0.22,
      };
  }
}

function buildDepthFieldFromImage(image: HTMLImageElement): DepthFieldData {
  const gridW = 160;
  const gridH = 160;
  const canvas = document.createElement('canvas');
  canvas.width = gridW;
  canvas.height = gridH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return createProceduralDepthField(gridW, gridH);

  ctx.drawImage(image, 0, 0, gridW, gridH);
  const { data } = ctx.getImageData(0, 0, gridW, gridH);
  const total = gridW * gridH;
  let field = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    const a = data[p + 3] / 255;
    const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    field[i] = luminance * a;
  }

  // Smooth twice for organic normal-directed sculpting without noisy spikes
  field = boxBlurDepthField(field, gridW, gridH, 2);
  field = boxBlurDepthField(field, gridW, gridH, 1);

  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < total; i++) {
    if (field[i] < minV) minV = field[i];
    if (field[i] > maxV) maxV = field[i];
  }
  const range = Math.max(0.001, maxV - minV);
  for (let i = 0; i < total; i++) {
    field[i] = Math.pow((field[i] - minV) / range, 0.92);
  }

  return { width: gridW, height: gridH, values: field };
}

function createProceduralDepthField(width: number, height: number): DepthFieldData {
  const values = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / Math.max(1, width - 1);
      const v = y / Math.max(1, height - 1);
      const wave =
        0.5 +
        0.25 * Math.sin(u * Math.PI * 6) * Math.cos(v * Math.PI * 4) +
        0.25 * Math.sin((u + v) * Math.PI * 5);
      values[y * width + x] = Math.max(0, Math.min(1, wave));
    }
  }
  return { width, height, values };
}

function boxBlurDepthField(
  data: Float32Array,
  width: number,
  height: number,
  radius: number,
): Float32Array<ArrayBuffer> {
  const temp = new Float32Array(data.length);
  const out = new Float32Array(data.length);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      const start = Math.max(0, x - radius);
      const end = Math.min(width - 1, x + radius);
      for (let ix = start; ix <= end; ix++) {
        sum += data[row + ix];
        count++;
      }
      temp[row + x] = sum / count;
    }
  }

  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let sum = 0;
      let count = 0;
      const start = Math.max(0, y - radius);
      const end = Math.min(height - 1, y + radius);
      for (let iy = start; iy <= end; iy++) {
        sum += temp[iy * width + x];
        count++;
      }
      out[y * width + x] = sum / count;
    }
  }

  return out;
}

function sampleDepthBilinear(
  field: DepthFieldData,
  uRaw: number,
  vRaw: number,
  wrapV = false,
): number {
  const u = ((uRaw % 1) + 1) % 1;
  // Flip V because canvas image rows are top-down while Three.js UVs are bottom-up
  const vNormalized = wrapV ? ((vRaw % 1) + 1) % 1 : Math.max(0, Math.min(1, vRaw));
  const v = 1 - vNormalized;

  const fx = u * field.width;
  const x0 = Math.floor(fx) % field.width;
  const x1 = (x0 + 1) % field.width;
  const tx = fx - Math.floor(fx);

  let y0: number;
  let y1: number;
  let ty: number;
  if (wrapV) {
    const fy = v * field.height;
    y0 = Math.floor(fy) % field.height;
    y1 = (y0 + 1) % field.height;
    ty = fy - Math.floor(fy);
  } else {
    const fy = Math.max(0, Math.min(1, v)) * (field.height - 1);
    y0 = Math.floor(fy);
    y1 = Math.min(field.height - 1, y0 + 1);
    ty = fy - y0;
  }

  const d00 = field.values[y0 * field.width + x0];
  const d10 = field.values[y0 * field.width + x1];
  const d01 = field.values[y1 * field.width + x0];
  const d11 = field.values[y1 * field.width + x1];

  const top = d00 + (d10 - d00) * tx;
  const bot = d01 + (d11 - d01) * tx;
  return top + (bot - top) * ty;
}

/**
 * Smoothly blends opposite edges of the depth map so wrapped 3D shapes (sphere,
 * cylinder, cone, torus) have identical displacement height at the UV seam with zero gap.
 */
function makeSeamlessDepthField(
  source: DepthFieldData,
  wrapU: boolean,
  wrapV: boolean,
): DepthFieldData {
  const { width, height } = source;
  const values = new Float32Array(source.values);

  if (wrapU) {
    const band = Math.max(4, Math.round(width * 0.1));
    for (let y = 0; y < height; y++) {
      const row = y * width;
      const edgeAvg = 0.5 * (values[row] + values[row + width - 1]);
      for (let k = 0; k < band; k++) {
        // Smoothstep weight: 1.0 right at the seam, easing to 0.0 inward
        const t = 1 - k / band;
        const w = t * t * (3 - 2 * t);
        const leftIdx = row + k;
        const rightIdx = row + (width - 1 - k);
        values[leftIdx] = values[leftIdx] * (1 - w) + edgeAvg * w;
        values[rightIdx] = values[rightIdx] * (1 - w) + edgeAvg * w;
      }
      // Guarantee exact bit-identical seam values
      values[row] = edgeAvg;
      values[row + width - 1] = edgeAvg;
    }
  }

  if (wrapV) {
    const band = Math.max(4, Math.round(height * 0.1));
    for (let x = 0; x < width; x++) {
      const edgeAvg = 0.5 * (values[x] + values[(height - 1) * width + x]);
      for (let k = 0; k < band; k++) {
        const t = 1 - k / band;
        const w = t * t * (3 - 2 * t);
        const topIdx = k * width + x;
        const botIdx = (height - 1 - k) * width + x;
        values[topIdx] = values[topIdx] * (1 - w) + edgeAvg * w;
        values[botIdx] = values[botIdx] * (1 - w) + edgeAvg * w;
      }
      // Guarantee exact bit-identical seam values
      values[x] = edgeAvg;
      values[(height - 1) * width + x] = edgeAvg;
    }
  }

  return { width, height, values };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-6, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function rebuildProjectedShape(
  scene: THREE.Scene,
  shape: Exclude<MeshShape, 'plane'>,
  texture: THREE.Texture | null,
  depthField: DepthFieldData,
  depthIntensity: number,
  wireframe: boolean,
  shapeRootRef: React.MutableRefObject<THREE.Group | null>,
  shapeCacheRef: React.MutableRefObject<ProjectedShapeCache | null>,
  modelRootRef: React.MutableRefObject<THREE.Group | null>,
  grid: THREE.Group | null,
  originalWireframes: WeakMap<THREE.Material, boolean>,
  onModelMetrics?: (metrics: { vertices: number; triangles: number }) => void,
): void {
  if (shapeRootRef.current) {
    disposeShapeRoot(shapeRootRef.current);
    scene.remove(shapeRootRef.current);
    shapeRootRef.current = null;
    shapeCacheRef.current = null;
  }

  const { geometry, baseDisplacement } = createShapeGeometry(shape);
  geometry.computeVertexNormals();

  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normAttr = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const uvAttr = geometry.getAttribute('uv') as THREE.BufferAttribute | undefined;

  const basePositions = new Float32Array(posAttr.array as Float32Array);
  const baseNormals = new Float32Array(normAttr.array as Float32Array);
  const vertexDepths = new Float32Array(posAttr.count);

  const isTorus = shape === 'torus';
  const seamlessField =
    shape === 'box'
      ? depthField
      : makeSeamlessDepthField(depthField, true, isTorus);

  for (let i = 0; i < posAttr.count; i++) {
    const u = uvAttr ? uvAttr.getX(i) : 0.5;
    const v = uvAttr ? uvAttr.getY(i) : 0.5;
    let d = sampleDepthBilinear(seamlessField, u, v, isTorus);

    if (shape === 'box') {
      // Fade displacement smoothly to 0 near each face's UV border so the 6 faces never pull apart
      const edgeDist = Math.min(u, 1 - u, v, 1 - v);
      d *= smoothstep(0.0, 0.1, edgeDist);
    } else if (shape === 'sphere') {
      // Fade gently at both poles so vertices stay cleanly converged with zero pinhole/tear
      const poleDist = Math.min(v, 1 - v);
      d *= smoothstep(0.0, 0.08, poleDist);
    } else if (shape === 'cylinder' || shape === 'cone') {
      // Keep top/bottom caps sealed flush with the side wall (and cone apex tightly closed)
      const capFade = smoothstep(0.0, 0.08, Math.min(v, 1 - v));
      d *= capFade;
      // On circular cap faces, fade out radially at the rim so they match the side wall edge
      const ny = baseNormals[i * 3 + 1];
      if (Math.abs(ny) > 0.99) {
        const px = basePositions[i * 3];
        const pz = basePositions[i * 3 + 2];
        const radius = shape === 'cone' ? 1.02 : 0.82;
        const radialNorm = Math.sqrt(px * px + pz * pz) / radius;
        d *= smoothstep(1.0, 0.84, radialNorm);
      }
    }

    vertexDepths[i] = d;
  }

  const material = new THREE.MeshStandardMaterial({
    map: texture ?? undefined,
    color: texture ? new THREE.Color('#ffffff') : new THREE.Color('#94a3b8'),
    roughness: 0.42,
    metalness: 0.12,
    wireframe,
  });
  originalWireframes.set(material, false);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `DepthifyProjected-${shape}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.name = `DepthifyShape-${shape}`;
  group.add(mesh);

  const cache: ProjectedShapeCache = {
    basePositions,
    baseNormals,
    vertexDepths,
    baseDisplacement,
  };

  applyNormalDisplacement(group, cache, depthIntensity);

  if (modelRootRef.current) modelRootRef.current.visible = false;
  scene.add(group);
  shapeRootRef.current = group;
  shapeCacheRef.current = cache;

  const box = new THREE.Box3().setFromObject(group);
  positionFloorAndGrid(scene, grid, box.min.y - 0.14);

  const triangles = geometry.index ? geometry.index.count / 3 : posAttr.count / 3;
  onModelMetrics?.({
    vertices: Math.round(posAttr.count),
    triangles: Math.round(triangles),
  });
}

function applyNormalDisplacement(
  root: THREE.Group,
  cache: ProjectedShapeCache,
  intensity: number,
): void {
  const clamped = Math.max(0.1, Math.min(2.5, intensity));
  const mesh = root.children[0];
  if (!(mesh instanceof THREE.Mesh)) return;

  const posAttr = mesh.geometry.getAttribute('position');
  if (!(posAttr instanceof THREE.BufferAttribute)) return;

  const arr = posAttr.array as Float32Array;
  const { basePositions, baseNormals, vertexDepths, baseDisplacement } = cache;

  for (let i = 0; i < vertexDepths.length; i++) {
    const offset = vertexDepths[i] * baseDisplacement * clamped;
    const idx = i * 3;
    arr[idx] = basePositions[idx] + baseNormals[idx] * offset;
    arr[idx + 1] = basePositions[idx + 1] + baseNormals[idx + 1] * offset;
    arr[idx + 2] = basePositions[idx + 2] + baseNormals[idx + 2] * offset;
  }

  posAttr.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  mesh.geometry.computeBoundingBox();
  mesh.geometry.computeBoundingSphere();
}

function disposeShapeRoot(root: THREE.Group): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      // Do NOT dispose shared sourceTextureRef.current here; only dispose the material wrapper
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => mat.dispose());
    }
  });
}

function applyDepthIntensity(
  root: THREE.Object3D,
  intensity: number,
  originals: WeakMap<THREE.BufferGeometry, Float32Array>,
  reliefAnchorZ: number | null,
): void {
  const clamped = Math.max(0.1, Math.min(2.5, intensity));

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    // Keep solid domed backplate seated cleanly at the rear edge of the side skirt
    if (reliefAnchorZ !== null && obj.name === 'ReliefBackShell') return;

    const base = originals.get(obj.geometry);
    const posAttr = obj.geometry.getAttribute('position');
    if (!base || !(posAttr instanceof THREE.BufferAttribute)) return;

    const arr = posAttr.array as Float32Array;
    const anchor =
      reliefAnchorZ !== null &&
      (obj.name === 'ReliefFrontSurface' || obj.name === 'ReliefEdgeSkirt')
        ? reliefAnchorZ
        : 0;

    for (let i = 2; i < base.length; i += 3) {
      arr[i] = anchor + (base[i] - anchor) * clamped;
    }

    posAttr.needsUpdate = true;
    obj.geometry.computeVertexNormals();
    obj.geometry.computeBoundingBox();
    obj.geometry.computeBoundingSphere();
  });
}

function applyWireframe(
  root: THREE.Object3D,
  enabled: boolean,
  originals: WeakMap<THREE.Material, boolean>,
): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if ('wireframe' in mat && typeof mat.wireframe === 'boolean') {
        mat.wireframe = enabled ? true : (originals.get(mat) ?? false);
        mat.needsUpdate = true;
      }
    });
  });
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((mat) => {
        if ('map' in mat && mat.map instanceof THREE.Texture) {
          mat.map.dispose();
        }
        mat.dispose();
      });
    }
  });
}
