import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Camera, CheckCircle2, ChevronDown, ChevronUp, Download, Save } from 'lucide-react';
import { Previz3dState, StoryboardShot } from '../types/clacket';
import { toPersianDigits } from '../utils/jalali';

interface PreViz3DStudioViewProps {
  shot?: StoryboardShot | null;
  canSave?: boolean;
  onSavePrevizState?: (shotId: string, state: Previz3dState) => Promise<void>;
}

type LightingPresetId = 'rain_noir' | 'golden_hour' | 'tungsten_basement' | 'daylight_studio';
type CameraPresetId = 'wide_master' | 'ots_right' | 'low_hero' | 'top_blocking';

const LIGHTING_PRESETS: Record<
  LightingPresetId,
  { label: string; bgHex: number; keyHex: number; keyIntensity: number; skyHex: number; groundHex: number }
> = {
  rain_noir: {
    label: 'شب بارانی نوآر',
    bgHex: 0x070a12,
    keyHex: 0x93c5fd,
    keyIntensity: 2.2,
    skyHex: 0x1e3a8a,
    groundHex: 0x0f172a,
  },
  golden_hour: {
    label: 'ساعت طلایی غروب',
    bgHex: 0x140e0b,
    keyHex: 0xfbbf24,
    keyIntensity: 2.8,
    skyHex: 0xf59e0b,
    groundHex: 0x292524,
  },
  tungsten_basement: {
    label: 'تنگستن زیرزمین',
    bgHex: 0x0b0907,
    keyHex: 0xf97316,
    keyIntensity: 2.5,
    skyHex: 0x7c2d12,
    groundHex: 0x1c1917,
  },
  daylight_studio: {
    label: 'روز استودیویی',
    bgHex: 0x121822,
    keyHex: 0xf8fafc,
    keyIntensity: 2.6,
    skyHex: 0xbae6fd,
    groundHex: 0x334155,
  },
};

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  wide_master: { label: 'مستر واید', pos: [0, 2.3, 6.8], target: [0, 1.1, 0] },
  ots_right: { label: 'OTS روی شانه', pos: [2.1, 1.65, 2.6], target: [-0.8, 1.35, -0.5] },
  low_hero: { label: 'زاویه پایین', pos: [-1.4, 0.75, 4.2], target: [0.3, 1.4, 0] },
  top_blocking: { label: 'پلان بالاسری', pos: [0, 8.2, 0.4], target: [0, 0, 0] },
};

const FOCAL_LENGTHS = [24, 35, 50, 85, 100];

const _targetVec = new THREE.Vector3();
const _camPosVec = new THREE.Vector3();

function buildCompositeActor(shirtHex: number, trouserHex: number, heightScale = 1): THREE.Group {
  const group = new THREE.Group();
  const trouserMat = new THREE.MeshStandardMaterial({ color: trouserHex, roughness: 0.78, metalness: 0.06 });
  const coatMat = new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.62, metalness: 0.12 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a78b, roughness: 0.55, metalness: 0.02 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.25 });

  // Ground-pivoted legs + boots
  [-0.12, 0.12].forEach((x) => {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.24), bootMat);
    boot.position.set(x, 0.05, 0.04);
    boot.castShadow = true;
    group.add(boot);

    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.78, 12), trouserMat);
    leg.position.set(x, 0.49, 0);
    leg.castShadow = true;
    group.add(leg);
  });

  // Torso coat + shoulders + collar
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.64, 14), coatMat);
  torso.position.set(0, 1.2, 0);
  torso.castShadow = true;
  group.add(torso);

  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.24), coatMat);
  shoulders.position.set(0, 1.46, 0);
  shoulders.castShadow = true;
  group.add(shoulders);

  // Head + nose direction marker
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 16), skinMat);
  head.position.set(0, 1.68, 0);
  head.castShadow = true;
  group.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    bootMat
  );
  hair.position.set(0, 1.7, -0.01);
  group.add(hair);

  group.scale.setScalar(heightScale);
  return group;
}

function buildCinemaCameraRig(): THREE.Group {
  const rig = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.85 });
  const matteMat = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.7, metalness: 0.2 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.9 });

  // Tripod legs
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.25, 8), matteMat);
    leg.position.set(Math.sin(ang) * 0.28, 0.58, Math.cos(ang) * 0.28);
    leg.rotation.z = Math.sin(ang) * 0.35;
    leg.rotation.x = -Math.cos(ang) * 0.35;
    rig.add(leg);
  }

  // Camera body + lens barrel + mattebox + handle
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.42), bodyMat);
  body.position.set(0, 1.32, 0);
  body.castShadow = true;
  rig.add(body);

  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.26, 16), matteMat);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 1.31, -0.32);
  rig.add(lens);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.012, 8, 24), brassMat);
  ring.position.set(0, 1.31, -0.28);
  rig.add(ring);

  const matteBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.09), matteMat);
  matteBox.position.set(0, 1.31, -0.47);
  rig.add(matteBox);

  return rig;
}

export const PreViz3DStudioView: React.FC<PreViz3DStudioViewProps> = ({
  shot,
  canSave = false,
  onSavePrevizState,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const requestRenderRef = useRef<() => void>(() => undefined);

  const [focalLength, setFocalLength] = useState<number>(
    shot?.previz3dState?.focalLengthMm ?? shot?.focalLengthMm ?? 35
  );
  const [lighting, setLighting] = useState<LightingPresetId>(
    shot?.previz3dState?.lighting ?? 'rain_noir'
  );
  const [camPreset, setCamPreset] = useState<CameraPresetId>(
    shot?.previz3dState?.camPreset ?? 'wide_master'
  );
  const [dockOpen, setDockOpen] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [savingPreviz, setSavingPreviz] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Initialize Three.js once on mount
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 420;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    const initLight = LIGHTING_PRESETS.rain_noir;
    scene.background = new THREE.Color(initLight.bgHex);
    scene.fog = new THREE.FogExp2(initLight.bgHex, 0.045);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 2.3, 6.8);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.target.set(0, 1.1, 0);
    controlsRef.current = controls;

    // Warm/cool studio rig + shadows
    const hemi = new THREE.HemisphereLight(initLight.skyHex, initLight.groundHex, 0.85);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const keyLight = new THREE.DirectionalLight(initLight.keyHex, initLight.keyIntensity);
    keyLight.position.set(4.5, 6.5, 4);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -8;
    keyLight.shadow.camera.right = 8;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);
    keyLightRef.current = keyLight;

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rimLight.position.set(-4, 3.5, -5);
    scene.add(rimLight);

    // Stage floor + subtle grid (polygonOffset prevents z-fighting)
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x151923,
      roughness: 0.72,
      metalness: 0.15,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 32), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(20, 20, 0x334155, 0x1e293b);
    grid.position.y = 0.02;
    scene.add(grid);

    // Architectural set pillars + table prop (composite)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x262d3d, roughness: 0.85, metalness: 0.08 });
    [-3.5, 3.5].forEach((x) => {
      const colGroup = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.25, 0.7), wallMat);
      base.position.y = 0.125;
      const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.4, 0.5), wallMat);
      shaft.position.y = 1.9;
      shaft.castShadow = true;
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.72), wallMat);
      cap.position.y = 3.7;
      colGroup.add(base, shaft, cap);
      colGroup.position.set(x, 0, -2.5);
      scene.add(colGroup);
    });

    // Actors + Cinema Camera Rig
    const actorA = buildCompositeActor(0x334155, 0x1e293b, 1.0);
    actorA.position.set(-1.1, 0, -0.4);
    actorA.rotation.y = Math.PI * 0.28;
    scene.add(actorA);

    const actorB = buildCompositeActor(0x7c2d12, 0x1f2937, 0.96);
    actorB.position.set(1.15, 0, -0.7);
    actorB.rotation.y = -Math.PI * 0.3;
    scene.add(actorB);

    const camRig = buildCinemaCameraRig();
    camRig.position.set(0, 0, 2.8);
    scene.add(camRig);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Coalesced render-on-demand loop
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        controls.update();
        renderer.render(scene, camera);
        const done = () => {
          renderBusy = false;
          if (renderDirty) requestRender();
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    requestRenderRef.current = requestRender;
    controls.addEventListener('change', requestRender);
    requestRender();

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('change', requestRender);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, []);

  // Sync Focal Length -> Camera FOV
  useEffect(() => {
    const cam = cameraRef.current;
    if (!cam) return;
    // Vertical FOV on 24mm sensor height: 2 * atan(24 / (2 * focal))
    const vfov = (2 * Math.atan(24 / (2 * focalLength)) * 180) / Math.PI;
    cam.fov = Math.max(16, Math.min(75, vfov));
    cam.updateProjectionMatrix();
    requestRenderRef.current();
  }, [focalLength]);

  // Sync Lighting Preset
  useEffect(() => {
    const scene = sceneRef.current;
    const key = keyLightRef.current;
    const hemi = hemiLightRef.current;
    if (!scene || !key || !hemi) return;
    const cfg = LIGHTING_PRESETS[lighting];
    scene.background = new THREE.Color(cfg.bgHex);
    scene.fog = new THREE.FogExp2(cfg.bgHex, 0.045);
    key.color.setHex(cfg.keyHex);
    key.intensity = cfg.keyIntensity;
    hemi.color.setHex(cfg.skyHex);
    hemi.groundColor.setHex(cfg.groundHex);
    requestRenderRef.current();
  }, [lighting]);

  // Apply Camera Preset
  const applyCamPreset = (presetId: CameraPresetId) => {
    setCamPreset(presetId);
    const cam = cameraRef.current;
    const controls = controlsRef.current;
    if (!cam || !controls) return;
    const p = CAMERA_PRESETS[presetId];
    _camPosVec.set(...p.pos);
    _targetVec.set(...p.target);
    cam.position.copy(_camPosVec);
    controls.target.copy(_targetVec);
    controls.update();
    requestRenderRef.current();
  };

  // Hydrate saved 3D Pre-Viz state when switching shots
  useEffect(() => {
    const saved = shot?.previz3dState;
    if (!saved) {
      setFocalLength(shot?.focalLengthMm ?? 35);
      return;
    }
    setFocalLength(saved.focalLengthMm ?? shot?.focalLengthMm ?? 35);
    setLighting(saved.lighting ?? 'rain_noir');
    setCamPreset(saved.camPreset ?? 'wide_master');
    const cam = cameraRef.current;
    const controls = controlsRef.current;
    if (cam && controls && saved.camPos && saved.targetPos) {
      cam.position.set(saved.camPos[0], saved.camPos[1], saved.camPos[2]);
      controls.target.set(saved.targetPos[0], saved.targetPos[1], saved.targetPos[2]);
      controls.update();
      requestRenderRef.current();
    }
  }, [shot?.shotId]);

  const handleSavePreviz = async () => {
    if (!shot || !onSavePrevizState || !canSave) return;
    const cam = cameraRef.current;
    const controls = controlsRef.current;
    const state: Previz3dState = {
      focalLengthMm: focalLength,
      lighting,
      camPreset,
      camPos: cam
        ? [
            Number(cam.position.x.toFixed(2)),
            Number(cam.position.y.toFixed(2)),
            Number(cam.position.z.toFixed(2)),
          ]
        : CAMERA_PRESETS[camPreset].pos,
      targetPos: controls
        ? [
            Number(controls.target.x.toFixed(2)),
            Number(controls.target.y.toFixed(2)),
            Number(controls.target.z.toFixed(2)),
          ]
        : CAMERA_PRESETS[camPreset].target,
    };
    setSavingPreviz(true);
    try {
      await onSavePrevizState(shot.shotId, state);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2600);
    } finally {
      setSavingPreviz(false);
    }
  };

  const handleSnapshot = () => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
    const dataUrl = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `Clacket_PreViz_${shot?.shotNumber ?? '3D'}_${focalLength}mm.png`;
    a.click();
  };

  return (
    <div className="relative rounded-2xl overflow-hidden border border-line bg-[#08090C] min-h-[480px]" dir="rtl">
      {/* Unobstructed 3D Viewport */}
      <div ref={mountRef} className="w-full h-[520px] cursor-grab active:cursor-grabbing" />

      {/* Minimal Top-Right Spec Badge */}
      <div className="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-black/80 border border-white/15 text-xs text-white flex items-center gap-2 pointer-events-none">
        <Camera className="w-3.5 h-3.5 text-amber-400" />
        <span>
          Pre-Viz 3D · لنز {toPersianDigits(focalLength)}mm · {LIGHTING_PRESETS[lighting].label}
        </span>
      </div>

      {contextLost && (
        <div className="absolute inset-0 bg-black/85 flex items-center justify-center text-xs text-amber-300 p-6 text-center">
          زمینه گرافیکی WebGL موقتاً آزاد شد؛ لطفاً صفحه را رفرش یا نما را دوباره انتخاب کنید.
        </div>
      )}

      {/* Collapsible Bottom Control Dock (Zero backdrop-blur over WebGL) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[min(94%,880px)] flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockOpen((v) => !v)}
          className="px-3 py-1 rounded-t-xl bg-[#11151F] border border-b-0 border-white/15 text-[11px] text-white/80 hover:text-white inline-flex items-center gap-1 cursor-pointer"
        >
          {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          <span>{dockOpen ? 'مخفی کردن کنترل‌ها' : 'نمایش کنترل‌های سه‌بعدی'}</span>
        </button>

        {dockOpen && (
          <div className="w-full rounded-2xl bg-[#11151F]/95 border border-white/15 p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-white">
            <div className="flex flex-wrap items-center gap-1">
              {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyCamPreset(id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                    camPreset === id ? 'bg-amber-500 text-zinc-950 font-bold' : 'bg-white/5 hover:bg-white/10 text-white/80'
                  }`}
                >
                  {CAMERA_PRESETS[id].label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {FOCAL_LENGTHS.map((mm) => (
                <button
                  key={mm}
                  type="button"
                  onClick={() => setFocalLength(mm)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-mono cursor-pointer ${
                    focalLength === mm ? 'bg-sky-500 text-zinc-950 font-bold' : 'bg-white/5 hover:bg-white/10 text-white/80'
                  }`}
                >
                  {mm}mm
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="حالت نورپردازی سه‌بعدی"
                value={lighting}
                onChange={(e) => setLighting(e.target.value as LightingPresetId)}
                className="h-8 px-2.5 rounded-lg bg-[#0B0E14] border border-white/15 text-xs text-white"
              >
                {(Object.keys(LIGHTING_PRESETS) as LightingPresetId[]).map((id) => (
                  <option key={id} value={id}>
                    {LIGHTING_PRESETS[id].label}
                  </option>
                ))}
              </select>

              {shot && onSavePrevizState && canSave && (
                <button
                  type="button"
                  disabled={savingPreviz}
                  onClick={() => void handleSavePreviz()}
                  className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {savedNotice ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>ذخیره شد</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingPreviz ? 'در حال ذخیره...' : 'ذخیره روی پلان'}</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleSnapshot}
                className="h-8 px-3 rounded-lg bg-emerald-500 text-zinc-950 font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>خروجی PNG</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
