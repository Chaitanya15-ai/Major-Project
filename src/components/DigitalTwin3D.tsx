import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Machine } from '../types.ts';

interface DigitalTwin3DProps {
  machines: Machine[];
  selectedCode: string | null;
  onSelectMachine: (code: string) => void;
}

type CameraPresetKey = 'isometric' | 'furnaces' | 'finishing' | 'top';

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  isometric: { label: 'Plant Overview', pos: [16, 12, 16], target: [0, 1.2, 0] },
  furnaces: { label: 'Furnace Bay 1', pos: [0, 6.5, 9], target: [0, 1.4, -4] },
  finishing: { label: 'Tempering & Blast', pos: [11, 6, 13], target: [0.5, 1.2, 5] },
  top: { label: 'Overhead Plan', pos: [0, 22, 0.1], target: [0, 0, 0] },
};

function statusHex(status: string): number {
  if (status === 'critical') return 0xdc2626;
  if (status === 'warning') return 0xd97706;
  if (status === 'maintenance') return 0x2563eb;
  return 0x16a34a;
}

function buildFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 6;
  ctx.strokeRect(12, 12, 488, 488);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createMachineGroup(machine: Machine): {
  group: THREE.Group;
  beaconMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshStandardMaterial;
  rotor: THREE.Object3D;
} {
  const group = new THREE.Group();
  group.position.set(machine.posX, 0, machine.posZ);

  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.78,
    roughness: 0.34,
  });
  const steelLight = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.65,
    roughness: 0.42,
  });
  const safetyAmber = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.35,
    roughness: 0.55,
  });
  const beaconColor = statusHex(machine.status);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: beaconColor,
    emissive: beaconColor,
    emissiveIntensity: 0.7,
    roughness: 0.25,
    metalness: 0.1,
  });
  const coreHeatColor = machine.type === 'quench' ? 0x0284c7 : 0xea580c;
  const coreMat = new THREE.MeshStandardMaterial({
    color: coreHeatColor,
    emissive: coreHeatColor,
    emissiveIntensity: machine.status === 'critical' ? 1.2 : 0.55,
    roughness: 0.35,
    metalness: 0.2,
  });

  // 1. Heavy anchored base plinth (y=0 flush on ground)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.28, 3.2), steelDark);
  plinth.position.y = 0.14;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const rotor = new THREE.Group();

  if (machine.type === 'furnace' || machine.type === 'tempering') {
    // 2. Insulated main chamber
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.3, 2.5), steelLight);
    body.position.y = 1.43;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 3. Refractory inspection door & thermal viewport
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, 0.22), steelDark);
    doorFrame.position.set(0, 1.3, 1.3);
    group.add(doorFrame);

    const hearthGlow = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 0.08), coreMat);
    hearthGlow.position.set(0, 1.45, 1.4);
    group.add(hearthGlow);

    // 4. Exhaust flue stack
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 1.4, 16), steelDark);
    chimney.position.set(-0.85, 3.25, -0.5);
    chimney.castShadow = true;
    group.add(chimney);

    // 5. Top recirculation blower fan housing & rotating impeller cap
    const blowerHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.38, 18), safetyAmber);
    blowerHousing.position.set(0.75, 2.75, 0);
    group.add(blowerHousing);

    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.14), steelDark);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.7), steelDark);
    rotor.add(blade1, blade2);
    rotor.position.set(0.75, 2.98, 0);
    group.add(rotor);
  } else if (machine.type === 'quench') {
    // Quench tank vessel + fluid + hoist gantry
    const tankWall = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.6, 2.6), steelLight);
    tankWall.position.y = 1.08;
    tankWall.castShadow = true;
    tankWall.receiveShadow = true;
    group.add(tankWall);

    const oilSurface = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 2.1), coreMat);
    oilSurface.position.y = 1.88;
    group.add(oilSurface);

    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 0.18), safetyAmber);
    postL.position.set(-1.5, 2.1, 0);
    const postR = postL.clone();
    postR.position.set(1.5, 2.1, 0);
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.22, 0.24), steelDark);
    crossBeam.position.set(0, 3.4, 0);
    group.add(postL, postR, crossBeam);

    const agitator = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 0.16), steelDark);
    rotor.add(agitator);
    rotor.position.set(0, 1.98, 0);
    group.add(rotor);
  } else {
    // Shot-blaster drum & dust collector
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 2.5, 20), steelLight);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(0, 1.5, 0);
    drum.castShadow = true;
    group.add(drum);

    const hopper = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 1.1), safetyAmber);
    hopper.position.set(1.4, 1.25, -0.7);
    group.add(hopper);

    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 14), steelDark);
    wheel.rotation.x = Math.PI / 2;
    rotor.add(wheel);
    rotor.position.set(-1.35, 1.5, 0);
    group.add(rotor);
  }

  // 6. Control cabinet & status indicator mast
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.4, 0.65), steelDark);
  cabinet.position.set(1.65, 0.98, 0.95);
  group.add(cabinet);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 10), steelLight);
  mast.position.set(1.65, 2.2, 0.95);
  group.add(mast);

  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.34, 16), beaconMat);
  beacon.position.set(1.65, 2.8, 0.95);
  group.add(beacon);

  // Invisible click proxy covering footprint for fast raycasting
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(4.0, 3.6, 3.4),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxy.position.y = 1.8;
  proxy.userData.machineCode = machine.code;
  proxy.layers.set(1);
  group.add(proxy);

  return { group, beaconMat, coreMat, rotor };
}

export default function DigitalTwin3D({
  machines,
  selectedCode,
  onSelectMachine,
}: DigitalTwin3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const machinesRef = useRef<Machine[]>(machines);
  const selectedCodeRef = useRef<string | null>(selectedCode);
  const onSelectRef = useRef(onSelectMachine);
  const presetTargetRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.isometric.pos),
    target: new THREE.Vector3(...CAMERA_PRESETS.isometric.target),
  });

  const [activePreset, setActivePreset] = useState<CameraPresetKey>('isometric');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  machinesRef.current = machines;
  selectedCodeRef.current = selectedCode;
  onSelectRef.current = onSelectMachine;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);
    scene.fog = new THREE.Fog(0xf1f5f9, 28, 65);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 150);
    camera.position.set(...CAMERA_PRESETS.isometric.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Lighting rig: warm key + cool sky/ground fill + rim
    const hemi = new THREE.HemisphereLight(0xe0f2fe, 0x94a3b8, 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.45);
    keyLight.position.set(14, 22, 12);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.left = -18;
    keyLight.shadow.camera.right = 18;
    keyLight.shadow.camera.top = 18;
    keyLight.shadow.camera.bottom = -18;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.55);
    rimLight.position.set(-14, 10, -14);
    scene.add(rimLight);

    // Shop floor
    const floorTex = buildFloorTexture(renderer.capabilities.getMaxAnisotropy());
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.85,
      metalness: 0.05,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 24), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    // Selection ring highlight
    const ringGeo = new THREE.RingGeometry(2.5, 2.75, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x1d4ed8,
      side: THREE.DoubleSide,
    });
    const selectionRing = new THREE.Mesh(ringGeo, ringMat);
    selectionRing.rotation.x = -Math.PI / 2;
    selectionRing.position.y = 0.03;
    selectionRing.visible = false;
    scene.add(selectionRing);

    const machineNodes = new Map<
      string,
      {
        group: THREE.Group;
        beaconMat: THREE.MeshStandardMaterial;
        coreMat: THREE.MeshStandardMaterial;
        rotor: THREE.Object3D;
      }
    >();

    for (const m of machinesRef.current) {
      const built = createMachineGroup(m);
      scene.add(built.group);
      machineNodes.set(m.code, built);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minDistance = 7;
    controls.maxDistance = 36;
    controls.target.set(...CAMERA_PRESETS.isometric.target);
    controls.update();

    controls.addEventListener('start', () => {
      presetTargetRef.current.active = false;
    });

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();

    const handlePointerClick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      if (hits.length > 0) {
        const code = hits[0].object.userData.machineCode as string | undefined;
        if (code) {
          onSelectRef.current(code);
        }
      }
    };
    renderer.domElement.addEventListener('click', handlePointerClick);

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 540;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Update machine colors, vibration jitter, and blower rotation from latest state
      for (const m of machinesRef.current) {
        const node = machineNodes.get(m.code);
        if (!node) continue;

        const hex = statusHex(m.status);
        node.beaconMat.color.setHex(hex);
        node.beaconMat.emissive.setHex(hex);
        node.coreMat.emissiveIntensity = m.status === 'critical' ? 1.15 : 0.55;

        if (m.status !== 'maintenance') {
          node.rotor.rotation.y += delta * (m.type === 'quench' ? 2.2 : 5.5);
        }
        // Subtle mechanical vibration for warning/critical blowers
        if (m.vibrationMmS >= 3.5) {
          node.group.position.x = m.posX + Math.sin(elapsed * 42) * 0.03;
          node.group.position.z = m.posZ + Math.cos(elapsed * 38) * 0.03;
        } else {
          node.group.position.x = m.posX;
          node.group.position.z = m.posZ;
        }
      }

      const sel = machinesRef.current.find((m) => m.code === selectedCodeRef.current);
      if (sel) {
        selectionRing.visible = true;
        selectionRing.position.x = sel.posX;
        selectionRing.position.z = sel.posZ;
      } else {
        selectionRing.visible = false;
      }

      if (presetTargetRef.current.active) {
        const alpha = 1 - Math.exp(-6 * delta);
        camera.position.lerp(presetTargetRef.current.pos, alpha);
        controls.target.lerp(presetTargetRef.current.target, alpha);
        if (
          camera.position.distanceTo(presetTargetRef.current.pos) < 0.05 &&
          controls.target.distanceTo(presetTargetRef.current.target) < 0.05
        ) {
          presetTargetRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('click', handlePointerClick);
      controls.dispose();
      floorTex.dispose();
      envTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((mat) => mat.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, []);

  const handleSelectPreset = (key: CameraPresetKey) => {
    setActivePreset(key);
    const p = CAMERA_PRESETS[key];
    presetTargetRef.current.pos.set(...p.pos);
    presetTargetRef.current.target.set(...p.target);
    presetTargetRef.current.active = true;
  };

  return (
    <div className="relative h-[500px] w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      <div className="pointer-events-none absolute top-4 left-4 rounded-md border border-slate-200 bg-white/95 px-3 py-2 shadow-sm">
        <div className="text-xs font-semibold text-slate-900">MIDC Heat-Treatment Shop Floor</div>
        <div className="text-[11px] text-slate-500">Click any 3D machine asset to inspect live telemetry</div>
      </div>

      {/* Collapsible bottom control dock */}
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="mb-1.5 rounded-md border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
        </button>

        {!dockCollapsed && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm">
            {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectPreset(key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activePreset === key
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {CAMERA_PRESETS[key].label}
              </button>
            ))}
            <span className="mx-1 h-4 w-px bg-slate-200" aria-hidden="true" />
            <div className="flex items-center gap-3 text-[11px] text-slate-600 whitespace-nowrap">
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-600" />
                Operational
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-amber-600" />
                Warning
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-600" />
                Critical
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
