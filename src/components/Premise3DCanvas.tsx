import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Maximize2, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { Shop, ShopStatus } from '../types';

export interface PremiseShopItem {
  shop: Shop;
  status: ShopStatus;
  tenantName?: string;
  monthlyTotal: number;
}

export type FloorLayerMode = 'all' | 'exploded' | string;

interface Premise3DCanvasProps {
  buildingName: string;
  declaredFloors: number;
  items: PremiseShopItem[];
  selectedShopId: string | null;
  floorLayer: FloorLayerMode;
  onSelectShop: (shopId: string) => void;
}

export function parseFloorRank(floorLabel: string): number {
  const s = (floorLabel || '').trim().toLowerCase();
  if (!s || s.includes('ground') || s === 'g' || s === 'gf' || s === '0') return 0;
  if (s.includes('basement') || s === 'b1' || s === 'b') return -1;
  if (s.includes('first') || s === '1' || s === '1st' || s === 'ff') return 1;
  if (s.includes('second') || s === '2' || s === '2nd' || s === 'sf') return 2;
  if (s.includes('third') || s === '3' || s === '3rd' || s === 'tf') return 3;
  if (s.includes('fourth') || s === '4' || s === '4th') return 4;
  if (s.includes('fifth') || s === '5' || s === '5th') return 5;
  const numMatch = s.match(/(\d+)/);
  if (numMatch) return parseInt(numMatch[1], 10);
  return 0;
}

export function canonicalFloorLabel(rank: number): string {
  if (rank === -1) return 'Basement';
  if (rank === 0) return 'Ground Floor';
  if (rank === 1) return 'First Floor';
  if (rank === 2) return 'Second Floor';
  if (rank === 3) return 'Third Floor';
  return `Floor ${rank}`;
}

function makeAwningTexture(status: ShopStatus): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const primary =
      status === 'occupied' ? '#059669' : status === 'expiring' ? '#d97706' : '#e11d48';
    const stripeCount = 8;
    const sw = canvas.width / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? primary : '#f8fafc';
      ctx.fillRect(i * sw, 0, sw + 1, canvas.height);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeFloatingTagTexture(
  shopNumber: string,
  tenantName: string,
  status: ShopStatus,
  isSelected: boolean
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const statusHex =
      status === 'occupied' ? '#10b981' : status === 'expiring' ? '#f59e0b' : '#f43f5e';
    const statusLabel =
      status === 'occupied' ? 'OCCUPIED' : status === 'expiring' ? 'EXPIRING' : 'VACANT';

    // Rounded pill card background
    ctx.clearRect(0, 0, 320, 112);
    ctx.fillStyle = isSelected ? '#312e81' : 'rgba(15, 23, 42, 0.92)';
    ctx.beginPath();
    ctx.roundRect(6, 6, 308, 92, 18);
    ctx.fill();

    // Colored status border
    ctx.lineWidth = isSelected ? 5 : 3.5;
    ctx.strokeStyle = isSelected ? '#ffffff' : statusHex;
    ctx.stroke();

    // Bottom pointer notch
    ctx.fillStyle = statusHex;
    ctx.beginPath();
    ctx.moveTo(150, 98);
    ctx.lineTo(170, 98);
    ctx.lineTo(160, 110);
    ctx.closePath();
    ctx.fill();

    // Status dot
    ctx.fillStyle = statusHex;
    ctx.beginPath();
    ctx.arc(28, 34, 9, 0, Math.PI * 2);
    ctx.fill();

    // Shop Number / Name
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(`Shop ${shopNumber}`.slice(0, 12), 46, 43);

    // Status Badge Pill on top-right
    ctx.fillStyle = statusHex;
    ctx.beginPath();
    ctx.roundRect(202, 18, 100, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(statusLabel, 252, 37);

    // Tenant / Availability line
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '19px sans-serif';
    const sub = tenantName ? tenantName : 'Available for Lease';
    ctx.fillText(sub.slice(0, 24), 22, 78);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export const Premise3DCanvas: React.FC<Premise3DCanvasProps> = ({
  buildingName,
  declaredFloors,
  items,
  selectedShopId,
  floorLayer,
  onSelectShop,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const onSelectRef = useRef(onSelectShop);
  onSelectRef.current = onSelectShop;

  const [webglFailed, setWebglFailed] = useState(false);

  const groupedFloors = useMemo(() => {
    // Group by normalized floor rank so "Ground", "GF", "Ground Floor" always share one slab
    const map = new Map<number, { floor: string; rank: number; list: PremiseShopItem[] }>();
    for (const item of items) {
      const rank = parseFloorRank(item.shop.floor || 'Ground Floor');
      const existing = map.get(rank);
      if (existing) {
        existing.list.push(item);
      } else {
        map.set(rank, {
          floor: canonicalFloorLabel(rank),
          rank,
          list: [item],
        });
      }
    }

    // Ensure declared upper floors still render if building has multiple floors
    for (let i = 0; i < Math.min(declaredFloors, 8); i++) {
      if (!map.has(i)) {
        map.set(i, {
          floor: canonicalFloorLabel(i),
          rank: i,
          list: [],
        });
      }
    }

    const entries = Array.from(map.values());
    for (const entry of entries) {
      entry.list.sort((a, b) =>
        a.shop.number.localeCompare(b.shop.number, undefined, { numeric: true, sensitivity: 'base' })
      );
    }
    entries.sort((a, b) => a.rank - b.rank);
    return entries;
  }, [items, declaredFloors]);

  const resetCamera = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const floorsVisible = floorLayer === 'all' || floorLayer === 'exploded' ? groupedFloors.length : 1;
    const spacing = floorLayer === 'exploded' ? 5.6 : 3.8;
    const centerY =
      floorLayer === 'all' || floorLayer === 'exploded'
        ? Math.max(1.3, (floorsVisible - 1) * (spacing / 2) + 1.1)
        : 1.4;
    cam.position.set(14, centerY + 6.8 + floorsVisible * 1.1, 18);
    ctrl.target.set(0, centerY, 0);
    ctrl.update();
  };

  const zoomStep = (factor: number) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const offset = cam.position.clone().sub(ctrl.target);
    const nextLen = THREE.MathUtils.clamp(offset.length() * factor, 7, 56);
    offset.setLength(nextLen);
    cam.position.copy(ctrl.target).add(offset);
    ctrl.update();
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
        alpha: true,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const glRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(glRenderer);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 320);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 180);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 7;
    controls.maxDistance = 56;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.12;
    controlsRef.current = controls;

    // Lighting: warm directional key + cool sky/ground bounce
    const hemi = new THREE.HemisphereLight(0xe0e7ff, 0x312e81, 0.78);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff4e6, 2.2);
    sun.position.set(16, 26, 18);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 75;
      const d = 22;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0008;
    }
    scene.add(sun);

    // Plaza base & architectural grid
    const disposables: Array<{ dispose: () => void }> = [envTex, pmrem];
    const groundGeo = new THREE.CircleGeometry(32, 48);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xeef2ff,
      roughness: 0.92,
      metalness: 0.04,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.05;
    ground.receiveShadow = !isSoftwareGl;
    scene.add(ground);
    disposables.push(groundGeo, groundMat);

    const grid = new THREE.GridHelper(38, 19, 0x818cf8, 0xc7d2fe);
    grid.position.y = -0.02;
    scene.add(grid);

    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);

    // Filter visible floors based on floorLayer mode
    const visibleFloors =
      floorLayer === 'all' || floorLayer === 'exploded'
        ? groupedFloors
        : groupedFloors.filter((f) => f.floor === floorLayer);

    const floorSpacing = floorLayer === 'exploded' ? 5.6 : 3.8;
    const shopGroups: THREE.Group[] = [];

    const maxColsAcrossFloors = Math.max(
      2,
      ...visibleFloors.map((f) =>
        f.list.length <= 3 ? Math.max(1, f.list.length) : Math.ceil(f.list.length / 2)
      )
    );
    const bayW = 3.1;
    const bayGap = 0.7;
    const slabWidth = Math.max(11.2, maxColsAcrossFloors * (bayW + bayGap) + 2.0);
    const slabDepth = 9.6;

    visibleFloors.forEach((flEntry, idx) => {
      const yBase = floorLayer === 'all' || floorLayer === 'exploded' ? idx * floorSpacing : 0.2;
      const floorGroup = new THREE.Group();
      floorGroup.position.set(0, yBase, 0);

      // Floor structural slab (lightly translucent on upper empty decks so lower shops remain visible)
      const isUpperEmpty = idx > 0 && flEntry.list.length === 0 && floorLayer === 'all';
      const slabGeo = new THREE.BoxGeometry(slabWidth, 0.3, slabDepth);
      const slabMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.72,
        metalness: 0.08,
        transparent: isUpperEmpty,
        opacity: isUpperEmpty ? 0.42 : 0.96,
      });
      const slab = new THREE.Mesh(slabGeo, slabMat);
      slab.receiveShadow = !isSoftwareGl && !isUpperEmpty;
      slab.castShadow = !isSoftwareGl && !isUpperEmpty;
      floorGroup.add(slab);
      disposables.push(slabGeo, slabMat);

      // Indigo architectural fascia band around slab edge
      const bandGeo = new THREE.BoxGeometry(slabWidth + 0.14, 0.14, slabDepth + 0.14);
      const bandMat = new THREE.MeshStandardMaterial({
        color: 0x4338ca,
        roughness: 0.4,
        metalness: 0.35,
      });
      const band = new THREE.Mesh(bandGeo, bandMat);
      band.position.y = -0.05;
      floorGroup.add(band);
      disposables.push(bandGeo, bandMat);

      // Corner structural pillars
      const colGeo = new THREE.BoxGeometry(0.28, floorSpacing - 0.35, 0.28);
      const colMat = new THREE.MeshStandardMaterial({
        color: 0x312e81,
        roughness: 0.45,
        metalness: 0.4,
      });
      disposables.push(colGeo, colMat);
      for (const cx of [-slabWidth / 2 + 0.35, slabWidth / 2 - 0.35]) {
        for (const cz of [-slabDepth / 2 + 0.35, slabDepth / 2 - 0.35]) {
          const col = new THREE.Mesh(colGeo, colMat);
          col.position.set(cx, (floorSpacing - 0.35) / 2 + 0.12, cz);
          col.castShadow = !isSoftwareGl;
          floorGroup.add(col);
        }
      }

      // Arrange ALL shops on this floor without ever overlapping:
      // - 1 to 3 shops: single front row facing the camera (+Z)
      // - 4+ shops: two back-to-back commercial rows facing outward (+Z and -Z)
      const count = flEntry.list.length;
      const singleRow = count <= 3;
      const frontRowCount = singleRow ? count : Math.ceil(count / 2);
      const bayD = 3.1;
      const bayH = 2.35;

      flEntry.list.forEach((item, sIdx) => {
        const isFront = singleRow || sIdx < frontRowCount;
        const colIdx = isFront ? sIdx : sIdx - frontRowCount;
        const rowCount = isFront ? frontRowCount : count - frontRowCount;

        const xSpread = (rowCount - 1) * (bayW + bayGap);
        const xPos = -xSpread / 2 + colIdx * (bayW + bayGap);
        const zPos = singleRow ? 1.55 : isFront ? 2.25 : -2.25;
        const facingZ = isFront ? 1 : -1;

        const isSelected = item.shop.id === selectedShopId;
        const statusColor =
          item.status === 'occupied'
            ? 0x10b981
            : item.status === 'expiring'
            ? 0xf59e0b
            : 0xf43f5e;

        const shopGrp = new THREE.Group();
        shopGrp.position.set(xPos, 0.16, zPos);
        shopGrp.userData = { shopId: item.shop.id };

        // Base plinth inside shop
        const baseGeo = new THREE.BoxGeometry(bayW, 0.14, bayD);
        const baseMat = new THREE.MeshStandardMaterial({
          color: isSelected ? 0x6366f1 : 0xe2e8f0,
          roughness: 0.6,
        });
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.position.y = 0.07;
        baseMesh.userData = { shopId: item.shop.id };
        shopGrp.add(baseMesh);
        disposables.push(baseGeo, baseMat);

        // Storefront volume (bright status-coded glass cube)
        const boxGeo = new THREE.BoxGeometry(bayW - 0.12, bayH, bayD - 0.12);
        const boxMat = new THREE.MeshPhysicalMaterial({
          color: statusColor,
          roughness: 0.25,
          metalness: 0.08,
          transmission: 0.22,
          transparent: true,
          opacity: isSelected ? 0.96 : 0.86,
          emissive: new THREE.Color(statusColor),
          emissiveIntensity: isSelected ? 0.42 : 0.18,
        });
        const boxMesh = new THREE.Mesh(boxGeo, boxMat);
        boxMesh.position.y = bayH / 2 + 0.14;
        boxMesh.castShadow = !isSoftwareGl;
        boxMesh.userData = { shopId: item.shop.id };
        shopGrp.add(boxMesh);
        disposables.push(boxGeo, boxMat);

        // Storefront striped pitched awning canopy (no duplicate text banner)
        const awningTex = makeAwningTexture(item.status);
        const awningGeo = new THREE.BoxGeometry(bayW + 0.14, 0.14, 0.56);
        const awningMat = new THREE.MeshStandardMaterial({
          map: awningTex,
          roughness: 0.4,
          metalness: 0.12,
        });
        const awning = new THREE.Mesh(awningGeo, awningMat);
        awning.position.set(0, bayH - 0.34, facingZ * (bayD / 2 + 0.18));
        awning.rotation.x = facingZ * 0.28;
        awning.userData = { shopId: item.shop.id };
        shopGrp.add(awning);
        disposables.push(awningTex, awningGeo, awningMat);

        // Storefront entrance door + display window frame on front facade
        const facadeZ = facingZ * (bayD / 2 - 0.03);
        const doorGeo = new THREE.BoxGeometry(0.76, 1.38, 0.08);
        const doorMat = new THREE.MeshStandardMaterial({
          color: isSelected ? 0xffffff : 0x1e1b4b,
          roughness: 0.3,
          metalness: 0.45,
        });
        const doorMesh = new THREE.Mesh(doorGeo, doorMat);
        doorMesh.position.set(-bayW * 0.22, 0.82, facadeZ);
        doorMesh.userData = { shopId: item.shop.id };
        shopGrp.add(doorMesh);
        disposables.push(doorGeo, doorMat);

        const winGeo = new THREE.BoxGeometry(1.18, 1.05, 0.08);
        const winMat = new THREE.MeshStandardMaterial({
          color: 0xe0e7ff,
          emissive: 0xc7d2fe,
          emissiveIntensity: 0.35,
          roughness: 0.15,
          metalness: 0.2,
        });
        const winMesh = new THREE.Mesh(winGeo, winMat);
        winMesh.position.set(bayW * 0.18, 1.02, facadeZ);
        winMesh.userData = { shopId: item.shop.id };
        shopGrp.add(winMesh);
        disposables.push(winGeo, winMat);

        // Single Floating Pointer Tag showing Shop Name + Status Pill + Tenant
        const tagTex = makeFloatingTagTexture(
          item.shop.number,
          item.tenantName || '',
          item.status,
          isSelected
        );
        const tagMat = new THREE.SpriteMaterial({
          map: tagTex,
          transparent: true,
          depthTest: false,
        });
        const tagSprite = new THREE.Sprite(tagMat);
        tagSprite.position.set(0, bayH + 0.72, facingZ * (bayD * 0.25));
        tagSprite.scale.set(2.9, 1.02, 1);
        tagSprite.renderOrder = 10;
        tagSprite.userData = { shopId: item.shop.id };
        shopGrp.add(tagSprite);
        disposables.push(tagTex, tagMat);

        // Selection halo outline when picked
        if (isSelected) {
          const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(bayW + 0.18, bayH + 0.28, bayD + 0.18));
          const edgesMat = new THREE.LineBasicMaterial({ color: 0xffffff });
          const wire = new THREE.LineSegments(edgesGeo, edgesMat);
          wire.position.y = bayH / 2 + 0.14;
          shopGrp.add(wire);
          disposables.push(edgesGeo, edgesMat);
        }

        floorGroup.add(shopGrp);
        shopGroups.push(shopGrp);
      });

      buildingGroup.add(floorGroup);
    });

    // Roof Canopy (only in Exploded view or when upper floor has shops, kept semi-open so Ground Floor is always clear)
    if (visibleFloors.length > 0 && (floorLayer === 'all' || floorLayer === 'exploded')) {
      const roofY = (visibleFloors.length - 1) * floorSpacing + 3.4;
      const roofGeo = new THREE.BoxGeometry(slabWidth + 0.3, 0.24, slabDepth + 0.3);
      const roofMat = new THREE.MeshStandardMaterial({
        color: 0x1e1b4b,
        roughness: 0.48,
        metalness: 0.38,
        transparent: floorLayer === 'all',
        opacity: floorLayer === 'all' ? 0.55 : 0.95,
      });
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.set(0, roofY, 0);
      buildingGroup.add(roof);
      disposables.push(roofGeo, roofMat);

      const crownGeo = new THREE.BoxGeometry(slabWidth + 0.36, 0.1, slabDepth + 0.36);
      const crownMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        roughness: 0.35,
        metalness: 0.35,
        emissive: 0xbe123c,
        emissiveIntensity: 0.25,
      });
      const crown = new THREE.Mesh(crownGeo, crownMat);
      crown.position.set(0, roofY + 0.12, 0);
      buildingGroup.add(crown);
      disposables.push(crownGeo, crownMat);
    }

    // Set initial camera framing angled nicely from front-right so all storefronts are crystal clear
    const centerY =
      floorLayer === 'all' || floorLayer === 'exploded'
        ? Math.max(1.3, (visibleFloors.length - 1) * (floorSpacing / 2) + 1.1)
        : 1.4;
    camera.position.set(14, centerY + 6.8 + visibleFloors.length * 1.1, 18);
    controls.target.set(0, centerY, 0);
    controls.update();

    // Pointer interaction with drag vs tap threshold (< 8px)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const handlePointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (dist > 8) return; // User was orbiting/panning, not tapping a shop

      const rect = canvas.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(shopGroups, true);
      if (hits.length > 0) {
        let obj: THREE.Object3D | null = hits[0].object;
        while (obj && !obj.userData?.shopId) {
          obj = obj.parent;
        }
        if (obj?.userData?.shopId) {
          onSelectRef.current(obj.userData.shopId as string);
        }
      }
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('webglcontextlost', handleContextLost);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 240);
      const h = Math.max(container.clientHeight, 260);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    ro.observe(container);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    renderer.setSize(width, height, false);
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      controls.dispose();
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      }
      renderer.dispose();
    };
  }, [groupedFloors, floorLayer, selectedShopId, buildingName]);

  if (webglFailed) {
    return (
      <div className="rounded-2xl border border-indigo-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
          Interactive Architectural Floor Blueprint (2D Fallback)
        </p>
        <div className="space-y-4">
          {groupedFloors.map((fl) => (
            <div key={fl.floor} className="space-y-2">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {fl.floor} ({fl.list.length})
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {fl.list.map((item) => (
                  <button
                    key={item.shop.id}
                    type="button"
                    onClick={() => onSelectShop(item.shop.id)}
                    className={`rounded-xl border p-3 text-left ${
                      item.status === 'occupied'
                        ? 'border-emerald-300 bg-emerald-50/50 dark:bg-emerald-950/30'
                        : item.status === 'expiring'
                        ? 'border-amber-300 bg-amber-50/50 dark:bg-amber-950/30'
                        : 'border-rose-300 bg-rose-50/50 dark:bg-rose-950/30'
                    }`}
                  >
                    <p className="text-sm font-bold font-mono-num">Shop {item.shop.number}</p>
                    <p className="text-xs truncate text-slate-600 dark:text-slate-300">
                      {item.tenantName || 'Vacant'}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[46dvh] sm:h-[54dvh] min-h-[260px] sm:min-h-[340px] max-h-[540px] rounded-3xl overflow-hidden border border-indigo-200/80 dark:border-slate-800 bg-gradient-to-b from-indigo-50 via-slate-50 to-indigo-100/70 dark:from-[#0f132a] dark:via-[#11152c] dark:to-[#181c3a] shadow-inner"
    >
      <canvas ref={canvasRef} className="w-full h-full block touch-none cursor-grab active:cursor-grabbing" />

      {/* Minimal Gesture Guide + Zoom Controls (NO backdrop-blur over WebGL) */}
      <div className="absolute top-3 left-3 bg-white/95 dark:bg-slate-900/95 border border-indigo-100 dark:border-slate-700 rounded-xl px-3 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 shadow-sm pointer-events-none">
        Drag to orbit · Pinch to zoom · Tap any shop tag
      </div>

      <div className="absolute bottom-3 right-3 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => zoomStep(0.8)}
          aria-label="Zoom in 3D building"
          className="w-10 h-10 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-indigo-100 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-sm hover:bg-indigo-50"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => zoomStep(1.25)}
          aria-label="Zoom out 3D building"
          className="w-10 h-10 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-indigo-100 dark:border-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-sm hover:bg-indigo-50"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          aria-label="Reset 3D camera"
          className="w-10 h-10 rounded-xl bg-white/95 dark:bg-slate-900/95 border border-indigo-100 dark:border-slate-700 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-sm hover:bg-indigo-50"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      <div className="absolute bottom-3 left-3 flex items-center gap-3 bg-white/95 dark:bg-slate-900/95 border border-indigo-100 dark:border-slate-700 rounded-xl px-3 py-1.5 text-[11px] font-medium shadow-sm pointer-events-none">
        <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
          Occupied
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
          Expiring
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
          Vacant
        </span>
      </div>
    </div>
  );
};

// Re-export icon helper so import stays clean if needed
export { Maximize2 };
