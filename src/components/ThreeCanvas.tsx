import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { ViewerBackground } from '../types/depthify';

interface ThreeCanvasProps {
  modelUrl: string;
  wireframe: boolean;
  autoRotate: boolean;
  background: ViewerBackground;
  resetSignal: number;
  onModelMetrics?: (metrics: { vertices: number; triangles: number }) => void;
  onFirstInteract?: () => void;
  onError?: (message: string) => void;
}

const DEFAULT_CAMERA_DIR = new THREE.Vector3(0.42, 0.28, 1).normalize();

export function ThreeCanvas({
  modelUrl,
  wireframe,
  autoRotate,
  background,
  resetSignal,
  onModelMetrics,
  onFirstInteract,
  onError,
}: ThreeCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Refs holding live Three.js objects for fast reactive prop updates without rebuilding scene
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelRootRef = useRef<THREE.Group | null>(null);
  const gridRef = useRef<THREE.Group | null>(null);
  const shadowMatRef = useRef<THREE.ShadowMaterial | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
  const defaultCamPosRef = useRef<THREE.Vector3>(new THREE.Vector3(1.5, 1.0, 3.6));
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

    const rimLight = new THREE.DirectionalLight('#67e8f9', 0.95);
    rimLight.position.set(-4.2, 2.5, -3.5);
    scene.add(rimLight);
    rimLightRef.current = rimLight;

    const fillLight = new THREE.DirectionalLight('#a5b4fc', 0.45);
    fillLight.position.set(-2.5, -1.5, 3.0);
    scene.add(fillLight);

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

      // Dispose loaded model if still attached
      if (modelRootRef.current) {
        disposeObjectTree(modelRootRef.current);
        scene.remove(modelRootRef.current);
        modelRootRef.current = null;
      }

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

        // Gather metrics, enable soft shadows, and cache original wireframe flags
        let vertices = 0;
        let triangles = 0;
        root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const posAttr = obj.geometry.getAttribute('position');
            if (posAttr) vertices += posAttr.count;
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

        // Apply active wireframe preference right away
        applyWireframe(root, wireframe, originalWireframeMapRef.current);

        // Place shadow floor & grid cleanly just beneath the model
        const normalizedBox = new THREE.Box3().setFromObject(root);
        const floorY = normalizedBox.min.y - 0.14;
        const shadowPlane = scene.getObjectByName('StudioShadowFloor');
        if (shadowPlane) shadowPlane.position.y = floorY;
        if (gridRef.current) {
          const [minor, major] = gridRef.current.children;
          if (minor) minor.position.y = floorY - 0.002;
          if (major) major.position.y = floorY;
        }

        scene.add(root);
        modelRootRef.current = root;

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

        onModelMetricsRef.current?.({
          vertices: Math.round(vertices),
          triangles: Math.round(triangles),
        });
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

  // Toggle wireframe reactively
  useEffect(() => {
    if (modelRootRef.current) {
      applyWireframe(modelRootRef.current, wireframe, originalWireframeMapRef.current);
    }
  }, [wireframe]);

  // Toggle auto-rotate reactively
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Switch scene backdrop & lighting mood reactively
  useEffect(() => {
    const scene = sceneRef.current;
    const grid = gridRef.current;
    const shadowMat = shadowMatRef.current;
    const hemi = hemiLightRef.current;
    const rim = rimLightRef.current;
    if (!scene || !grid || !shadowMat || !hemi || !rim) return;

    if (background === 'studio') {
      grid.visible = false;
      scene.fog = null;
      shadowMat.opacity = 0.16;
      hemi.intensity = 1.25;
      hemi.color.set('#ffffff');
      hemi.groundColor.set('#cbd5e1');
      rim.color.set('#e0f2fe');
      rim.intensity = 0.65;
      scene.environmentIntensity = 0.85;
    } else if (background === 'grid') {
      grid.visible = true;
      scene.fog = new THREE.FogExp2('#0b101b', 0.075);
      shadowMat.opacity = 0.35;
      hemi.intensity = 0.92;
      hemi.color.set('#e2e8f0');
      hemi.groundColor.set('#0f172a');
      rim.color.set('#38bdf8');
      rim.intensity = 1.15;
      scene.environmentIntensity = 0.72;
    } else {
      grid.visible = false;
      scene.fog = null;
      shadowMat.opacity = 0.42;
      hemi.intensity = 0.88;
      hemi.color.set('#f8fafc');
      hemi.groundColor.set('#18181b');
      rim.color.set('#67e8f9');
      rim.intensity = 0.95;
      scene.environmentIntensity = 0.72;
    }
  }, [background]);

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
        className="h-full w-full cursor-grab active:cursor-grabbing"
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
