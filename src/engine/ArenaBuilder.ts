import * as THREE from 'three';
import type { ArenaId } from '../data/arenas';
import { isMobileViewport } from '../utils/device';

export interface ArenaRuntime {
  id: ArenaId;
  group: THREE.Group;
  background: THREE.Color;
  fog: THREE.FogExp2 | THREE.Fog;
  update: (dt: number) => void;
  dispose: () => void;
}

interface LightingRigOptions {
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillColor: number;
  fillIntensity: number;
  rimLeftColor: number;
  rimLeftIntensity: number;
  rimRightColor: number;
  rimRightIntensity: number;
  frontFillColor?: number;
  frontFillIntensity?: number;
}

function setupThreePointLighting(group: THREE.Group, opts: LightingRigOptions): void {
  const hemi = new THREE.HemisphereLight(opts.hemiSky, opts.hemiGround, opts.hemiIntensity);
  group.add(hemi);

  const keyLight = new THREE.DirectionalLight(opts.keyColor, opts.keyIntensity);
  keyLight.position.set(opts.keyPos[0], opts.keyPos[1], opts.keyPos[2]);
  keyLight.castShadow = true;
  const shadowSize = isMobileViewport() ? 1024 : 2048;
  keyLight.shadow.mapSize.width = shadowSize;
  keyLight.shadow.mapSize.height = shadowSize;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 35;
  keyLight.shadow.camera.left = -12;
  keyLight.shadow.camera.right = 12;
  keyLight.shadow.camera.top = 10;
  keyLight.shadow.camera.bottom = -4;
  keyLight.shadow.bias = -0.0005;
  group.add(keyLight);

  const fillLight = new THREE.DirectionalLight(opts.fillColor, opts.fillIntensity);
  fillLight.position.set(-7, 5, 4);
  group.add(fillLight);

  const rimLeft = new THREE.SpotLight(opts.rimLeftColor, opts.rimLeftIntensity, 28, Math.PI / 3.4, 0.55, 1.0);
  rimLeft.position.set(-6, 5.5, -4);
  rimLeft.target.position.set(-1.5, 1.1, 0);
  group.add(rimLeft);
  group.add(rimLeft.target);

  const rimRight = new THREE.SpotLight(opts.rimRightColor, opts.rimRightIntensity, 28, Math.PI / 3.4, 0.55, 1.0);
  rimRight.position.set(6, 5.5, -4);
  rimRight.target.position.set(1.5, 1.1, 0);
  group.add(rimRight);
  group.add(rimRight.target);

  const frontFill = new THREE.DirectionalLight(
    opts.frontFillColor ?? 0xdde5f0,
    opts.frontFillIntensity ?? 1.15
  );
  frontFill.position.set(0, 4.5, 9);
  group.add(frontFill);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function makeRepeatingTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  srgb = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNoiseFloorTextures(
  baseHex: string,
  accentHex: string,
  tileGrid: number,
  repeatX = 12,
  repeatY = 8,
  roughBase = 210
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 512;
  const [cColor, ctxColor] = makeCanvas(size, size);
  const [cBump, ctxBump] = makeCanvas(size, size);
  const [cRough, ctxRough] = makeCanvas(size, size);

  ctxColor.fillStyle = baseHex;
  ctxColor.fillRect(0, 0, size, size);
  ctxBump.fillStyle = '#888888';
  ctxBump.fillRect(0, 0, size, size);
  ctxRough.fillStyle = `rgb(${roughBase},${roughBase},${roughBase})`;
  ctxRough.fillRect(0, 0, size, size);

  if (tileGrid > 0) {
    const step = size / tileGrid;
    for (let r = 0; r < tileGrid; r++) {
      for (let col = 0; col < tileGrid; col++) {
        const x = col * step;
        const y = r * step;
        const shade = ((r * 7 + col * 13) % 16) - 8;
        ctxColor.fillStyle = shade > 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
        ctxColor.fillRect(x + 2, y + 2, step - 4, step - 4);
        ctxColor.strokeStyle = accentHex;
        ctxColor.lineWidth = 3;
        ctxColor.strokeRect(x + 1, y + 1, step - 2, step - 2);

        ctxBump.strokeStyle = '#383838';
        ctxBump.lineWidth = 4;
        ctxBump.strokeRect(x + 1, y + 1, step - 2, step - 2);
      }
    }
  }

  for (let i = 0; i < 4200; i++) {
    const px = Math.random() * size;
    const py = Math.random() * size;
    const w = 1 + Math.random() * 2.5;
    const v = Math.random();
    ctxColor.fillStyle = v > 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.06)';
    ctxColor.fillRect(px, py, w, w);
    const bv = Math.floor(110 + v * 45);
    ctxBump.fillStyle = `rgb(${bv},${bv},${bv})`;
    ctxBump.fillRect(px, py, w, w);
  }

  return {
    map: makeRepeatingTexture(cColor, repeatX, repeatY, true),
    bumpMap: makeRepeatingTexture(cBump, repeatX, repeatY, false),
    roughnessMap: makeRepeatingTexture(cRough, repeatX, repeatY, false),
  };
}

function createSignTexture(
  bgHex: string,
  borderHex: string,
  title: string,
  subtitle: string,
  textHex = '#111111',
  w = 512,
  h = 256
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(w, h);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = textHex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px Impact, Arial Black, sans-serif';
  ctx.fillText(title, w / 2, subtitle ? h * 0.42 : h * 0.5);

  if (subtitle) {
    ctx.font = 'bold 26px Arial, sans-serif';
    ctx.fillText(subtitle, w / 2, h * 0.72);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloatingParticles(
  group: THREE.Group,
  count: number,
  colorHex: number,
  size: number,
  spreadX: number,
  maxY: number,
  zMin: number,
  zMax: number,
  opacity = 0.85
): { points: THREE.Points; seeds: Float32Array; basePos: Float32Array } {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * spreadX;
    positions[i * 3 + 1] = 0.25 + Math.random() * maxY;
    positions[i * 3 + 2] = zMin + Math.random() * (zMax - zMin);
    seeds[i] = Math.random() * Math.PI * 2;
  }
  const basePos = new Float32Array(positions);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: colorHex,
    size,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  group.add(points);
  return { points, seeds, basePos };
}

function disposeGroupResources(group: THREE.Group): void {
  const textures = new Set<THREE.Texture>();
  const materials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();

  group.traverse((obj) => {
    const shadowLight = obj as THREE.DirectionalLight;
    if (shadowLight.shadow?.map) {
      shadowLight.shadow.map.dispose();
    }
    const meshLike = obj as THREE.Mesh;
    if (meshLike.geometry) {
      geometries.add(meshLike.geometry);
    }
    const mat = meshLike.material;
    if (mat) {
      const matList = Array.isArray(mat) ? mat : [mat];
      for (const m of matList) {
        materials.add(m);
        const rec = m as unknown as Record<string, unknown>;
        for (const key of ['map', 'roughnessMap', 'bumpMap', 'emissiveMap', 'normalMap', 'alphaMap']) {
          const val = rec[key];
          if (val instanceof THREE.Texture) {
            textures.add(val);
          }
        }
      }
    }
  });

  for (const g of geometries) g.dispose();
  for (const m of materials) m.dispose();
  for (const t of textures) t.dispose();
  group.clear();
}

// ---------------------------------------------------------------------------
// 0. PATIA ARENA (Default / Tower Final Boss)
// ---------------------------------------------------------------------------
function buildPatiaArena(): ArenaRuntime {
  const group = new THREE.Group();
  const background = new THREE.Color(0x0b101d);
  const fog = new THREE.FogExp2(0x0d1323, 0.022);

  setupThreePointLighting(group, {
    hemiSky: 0x384d78,
    hemiGround: 0x161214,
    hemiIntensity: 1.05,
    keyColor: 0xffddb8,
    keyIntensity: 2.3,
    keyPos: [6, 12, 7],
    fillColor: 0x5c80cc,
    fillIntensity: 1.25,
    rimLeftColor: 0xff6b2c,
    rimLeftIntensity: 15,
    rimRightColor: 0x3b82f6,
    rimRightIntensity: 14,
  });

  const tex = createNoiseFloorTextures('#343946', '#1c2028', 4, 14, 7, 175);
  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.map,
    bumpMap: tex.bumpMap,
    bumpScale: 0.04,
    roughnessMap: tex.roughnessMap,
    roughness: 0.58,
    metalness: 0.14,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(42, 22), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const stagePlatformMat = new THREE.MeshStandardMaterial({
    color: 0x262b36,
    roughness: 0.85,
    metalness: 0.1,
  });
  const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(20, 0.4, 8), stagePlatformMat);
  stepMesh.position.set(0, -0.21, 0);
  stepMesh.receiveShadow = true;
  group.add(stepMesh);

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x282d38, roughness: 0.88, metalness: 0.12 });
  const carvingMat = new THREE.MeshStandardMaterial({ color: 0x393f4e, roughness: 0.75, metalness: 0.18 });
  const templeMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.9, metalness: 0.1 });

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(36, 7.5, 1.2), templeMat);
  backWall.position.set(0, 3.5, -7.2);
  backWall.receiveShadow = true;
  group.add(backWall);

  const archGroup = new THREE.Group();
  const colPositions = [-6.2, -3.1, 3.1, 6.2];
  for (const cx of colPositions) {
    const colBase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.7, 1.15), carvingMat);
    colBase.position.set(cx, 0.35, -5.2);
    colBase.castShadow = true;
    colBase.receiveShadow = true;
    archGroup.add(colBase);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 5.2, 12), stoneMat);
    col.position.set(cx, 3.0, -5.2);
    col.castShadow = true;
    col.receiveShadow = true;
    archGroup.add(col);

    const colCap = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 1.1), carvingMat);
    colCap.position.set(cx, 5.65, -5.2);
    archGroup.add(colCap);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.9, 1.2), carvingMat);
  lintel.position.set(0, 6.3, -5.2);
  archGroup.add(lintel);

  const shrine = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.6, 0.8), stoneMat);
  shrine.position.set(0, 1.8, -6.2);
  archGroup.add(shrine);

  const spireMat = new THREE.MeshStandardMaterial({
    color: 0x2f3542,
    roughness: 0.7,
    metalness: 0.25,
    emissive: 0x2a1408,
    emissiveIntensity: 0.5,
  });
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4.2, 6), spireMat);
  spire.position.set(0, 7.8, -5.6);
  archGroup.add(spire);
  group.add(archGroup);

  // Skyline buildings behind wall
  const bldgMat = new THREE.MeshStandardMaterial({ color: 0x111520, roughness: 0.9, metalness: 0.2 });
  const winGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffd28a,
    emissive: 0xffaa44,
    emissiveIntensity: 1.6,
    roughness: 0.3,
  });
  const specs = [
    { x: -12, w: 3.4, h: 11, z: -15 },
    { x: -8, w: 2.8, h: 14, z: -17 },
    { x: -3.5, w: 3.2, h: 12.5, z: -19 },
    { x: 3.8, w: 3.0, h: 13.5, z: -18 },
    { x: 8.2, w: 3.6, h: 11.5, z: -16 },
    { x: 12.5, w: 3.2, h: 15, z: -19 },
  ];
  for (const b of specs) {
    const bMesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, 2.8), bldgMat);
    bMesh.position.set(b.x, b.h / 2 - 1, b.z);
    group.add(bMesh);
    for (let row = 0; row < 4; row++) {
      if ((Math.abs(b.x) + row) % 2 === 0) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(b.w * 0.55, 0.22), winGlowMat);
        win.position.set(b.x, b.h - 2.2 - row * 1.4, b.z + 1.41);
        group.add(win);
      }
    }
  }

  // Braziers
  const fireLights: THREE.PointLight[] = [];
  const fireFlames: THREE.Mesh[] = [];
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.7, roughness: 0.4 });
  for (const bx of [-7.5, -4.6, 4.6, 7.5]) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.9, 8), bowlMat);
    ped.position.set(bx, 0.45, -3.7);
    group.add(ped);

    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xffaa33,
      emissive: 0xff5500,
      emissiveIntensity: 3.2,
      roughness: 0.2,
      transparent: true,
      opacity: 0.92,
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.75, 7), flameMat);
    flame.position.set(bx, 1.15, -3.7);
    group.add(flame);
    fireFlames.push(flame);

    const pl = new THREE.PointLight(0xff7722, 4.5, 9, 1.5);
    pl.position.set(bx, 1.4, -3.7);
    group.add(pl);
    fireLights.push(pl);
  }

  const embers = createFloatingParticles(group, 65, 0xff8833, 0.08, 16, 4.5, -6, 0.5, 0.85);
  let elapsed = 0;

  return {
    id: 'patia_arena',
    group,
    background,
    fog,
    update(dt: number) {
      elapsed += dt;
      fireFlames.forEach((f, idx) => {
        const s = 0.85 + Math.sin(elapsed * 9 + idx * 1.7) * 0.18;
        f.scale.set(0.95, s, 0.95);
      });
      fireLights.forEach((l, idx) => {
        l.intensity = 4.0 + Math.sin(elapsed * 11 + idx * 2.1) * 1.1;
      });
      const attr = embers.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < embers.seeds.length; i++) {
        let y = attr.getY(i) + dt * (0.38 + (i % 4) * 0.09);
        if (y > 5.0) y = 0.15;
        attr.setY(i, y);
        attr.setX(i, embers.basePos[i * 3] + Math.sin(elapsed * 1.4 + embers.seeds[i]) * 0.28);
      }
      attr.needsUpdate = true;
    },
    dispose() {
      disposeGroupResources(group);
    },
  };
}

// ---------------------------------------------------------------------------
// 1. AUNTY DOKAN (Chai-Sutta Stall & Shopkeeper Aunty)
// ---------------------------------------------------------------------------
function buildAuntyDokanArena(): ArenaRuntime {
  const group = new THREE.Group();
  const background = new THREE.Color(0x0c0e18);
  const fog = new THREE.FogExp2(0x101321, 0.025);

  setupThreePointLighting(group, {
    hemiSky: 0x3b4268,
    hemiGround: 0x22170e,
    hemiIntensity: 1.0,
    keyColor: 0xffd28e,
    keyIntensity: 2.25,
    keyPos: [5, 11, 7],
    fillColor: 0x5c74a8,
    fillIntensity: 1.15,
    rimLeftColor: 0xffa63d,
    rimLeftIntensity: 14,
    rimRightColor: 0x628cff,
    rimRightIntensity: 11,
    frontFillColor: 0xffe4c4,
    frontFillIntensity: 1.1,
  });

  // Asphalt road floor + yellow roadside line
  const roadTex = createNoiseFloorTextures('#23262e', '#2d3039', 0, 14, 7, 220);
  const roadFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 24),
    new THREE.MeshStandardMaterial({
      map: roadTex.map,
      bumpMap: roadTex.bumpMap,
      bumpScale: 0.03,
      roughnessMap: roadTex.roughnessMap,
      roughness: 0.85,
      metalness: 0.05,
    })
  );
  roadFloor.rotation.x = -Math.PI / 2;
  roadFloor.receiveShadow = true;
  group.add(roadFloor);

  // Subtle paved sidewalk ledge behind fighters (z = -2.9)
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x3f434e, roughness: 0.88 });
  const sidewalk = new THREE.Mesh(new THREE.BoxGeometry(26, 0.14, 4.8), curbMat);
  sidewalk.position.set(0, 0.07, -5.3);
  sidewalk.receiveShadow = true;
  group.add(sidewalk);

  const roadStripeMat = new THREE.MeshStandardMaterial({ color: 0xd19f2a, roughness: 0.75 });
  for (let sx = -9; sx <= 9; sx += 3.6) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.02, 0.14), roadStripeMat);
    dash.position.set(sx, 0.01, -2.2);
    group.add(dash);
  }

  // --- AUNTY'S CHAI-SUTTA STALL (Centered behind action at z = -4.6) ---
  const stallGroup = new THREE.Group();
  stallGroup.position.set(-0.4, 0.14, -4.6);

  const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x51321d, roughness: 0.86 });
  const woodCounterMat = new THREE.MeshStandardMaterial({ color: 0x734928, roughness: 0.72 });
  const stallWallMat = new THREE.MeshStandardMaterial({ color: 0x264854, roughness: 0.8 });
  const tinRoofMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, roughness: 0.55, metalness: 0.45 });

  // Back + side kiosk shell
  const kioskBack = new THREE.Mesh(new THREE.BoxGeometry(4.6, 2.75, 0.16), stallWallMat);
  kioskBack.position.set(0, 1.38, -1.2);
  stallGroup.add(kioskBack);

  for (const sx of [-2.22, 2.22]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.75, 2.3), stallWallMat);
    side.position.set(sx, 1.38, -0.1);
    stallGroup.add(side);
  }

  // Front wooden counter
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.96, 0.82), woodDarkMat);
  counterBase.position.set(0, 0.48, 0.72);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  stallGroup.add(counterBase);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.08, 0.98), woodCounterMat);
  counterTop.position.set(0, 0.98, 0.74);
  stallGroup.add(counterTop);

  // Corrugated tin roof + support posts
  for (const px of [-2.18, 2.18]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.95, 0.12), woodDarkMat);
    post.position.set(px, 1.48, 1.05);
    stallGroup.add(post);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.12, 2.95), tinRoofMat);
  roof.position.set(0, 2.92, -0.05);
  roof.rotation.x = 0.09;
  stallGroup.add(roof);

  // Corrugation ribs on roof front edge
  for (let rx = -2.35; rx <= 2.35; rx += 0.34) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 2.96), tinRoofMat);
    rib.position.set(rx, 2.98, -0.05);
    rib.rotation.x = 0.09;
    stallGroup.add(rib);
  }

  // Stall Signboard ("AUNTY TEA & PAN SHOP")
  const signTex = createSignTexture('#f7b52c', '#8a1f11', 'AUNTY CHAI & PAN', 'GARAM CHAI • CIGARETTE • SNACKS', '#1b1108');
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.62),
    new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 })
  );
  signMesh.position.set(0, 2.52, 1.15);
  stallGroup.add(signMesh);

  // Naked warm yellow bulb hanging inside stall
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe488,
    emissive: 0xffb830,
    emissiveIntensity: 3.4,
    roughness: 0.2,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bulbMat);
  bulb.position.set(0.25, 2.45, 0.45);
  stallGroup.add(bulb);

  const bulbCord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6),
    new THREE.MeshStandardMaterial({ color: 0x111111 })
  );
  bulbCord.position.set(0.25, 2.68, 0.45);
  stallGroup.add(bulbCord);

  const stallLight = new THREE.PointLight(0xffb44c, 6.2, 11, 1.4);
  stallLight.position.set(0.25, 2.32, 0.65);
  stallGroup.add(stallLight);

  // Rows of colorful cigarette packs on hanging rack behind counter
  const packColors = [0xd62828, 0x1d3557, 0xf77f00, 0x2a9d8f, 0xe9c46a, 0x6a4c93, 0x0077b6];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 7; col++) {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.15, 0.22, 0.06),
        new THREE.MeshStandardMaterial({
          color: packColors[(row * 3 + col) % packColors.length],
          roughness: 0.45,
        })
      );
      pack.position.set(-1.3 + col * 0.2, 2.1 - row * 0.3, -1.06);
      stallGroup.add(pack);
    }
  }

  // Glass jars with biscuits/snacks on counter
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd9f2ff,
    roughness: 0.15,
    metalness: 0.1,
    transparent: true,
    opacity: 0.42,
  });
  const snackColors = [0xd89c45, 0xc7632d, 0x769c3e];
  for (let j = 0; j < 3; j++) {
    const jx = -1.55 + j * 0.44;
    const jarContent = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.24, 10),
      new THREE.MeshStandardMaterial({ color: snackColors[j], roughness: 0.85 })
    );
    jarContent.position.set(jx, 1.15, 0.78);
    stallGroup.add(jarContent);

    const jarGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.34, 12), glassMat);
    jarGlass.position.set(jx, 1.2, 0.78);
    stallGroup.add(jarGlass);

    const lid = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.145, 0.05, 12),
      new THREE.MeshStandardMaterial({ color: 0xb52b27, roughness: 0.5 })
    );
    lid.position.set(jx, 1.38, 0.78);
    stallGroup.add(lid);
  }

  // Boiling tea kettle & burner on right end of counter
  const burnerMat = new THREE.MeshStandardMaterial({ color: 0x3a3f47, metalness: 0.6, roughness: 0.5 });
  const burner = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 0.46), burnerMat);
  burner.position.set(1.55, 1.07, 0.74);
  stallGroup.add(burner);

  const kettleMat = new THREE.MeshStandardMaterial({ color: 0xc2c9d1, metalness: 0.8, roughness: 0.28 });
  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.26, 12), kettleMat);
  kettle.position.set(1.55, 1.25, 0.74);
  stallGroup.add(kettle);

  const kettleSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.18, 8), kettleMat);
  kettleSpout.position.set(1.73, 1.3, 0.74);
  kettleSpout.rotation.z = -0.65;
  stallGroup.add(kettleSpout);

  // Hanging lighter on a string (animated sway)
  const lighterPivot = new THREE.Group();
  lighterPivot.position.set(1.02, 2.75, 1.06);
  const stringMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.01, 0.01, 1.05, 6),
    new THREE.MeshStandardMaterial({ color: 0xdedede })
  );
  stringMesh.position.y = -0.52;
  lighterPivot.add(stringMesh);

  const lighterBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.18, 0.045),
    new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.35 })
  );
  lighterBody.position.y = -1.08;
  lighterPivot.add(lighterBody);
  stallGroup.add(lighterPivot);

  // --- SHOPKEEPER AUNTY (Middle-aged Indian woman in saree sitting behind counter) ---
  const auntyGroup = new THREE.Group();
  auntyGroup.position.set(0.0, 0.96, 0.05);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xa86f4c, roughness: 0.65 });
  const sareeMat = new THREE.MeshStandardMaterial({ color: 0xb82256, roughness: 0.72 });
  const sareeGoldMat = new THREE.MeshStandardMaterial({ color: 0xe3a83b, roughness: 0.45, metalness: 0.25 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a1718, roughness: 0.85 });

  // Seated torso + draped saree pallu
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.27, 0.56, 12), sareeMat);
  torso.position.set(0, 0.24, 0);
  auntyGroup.add(torso);

  const pallu = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.58, 0.34), sareeGoldMat);
  pallu.position.set(-0.15, 0.26, 0.05);
  pallu.rotation.z = 0.22;
  auntyGroup.add(pallu);

  const blouse = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.22, 0.22, 12), sareeGoldMat);
  blouse.position.set(0, 0.36, 0);
  auntyGroup.add(blouse);

  // Arms resting on counter
  for (const ax of [-0.26, 0.26]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.38, 8), skinMat);
    arm.position.set(ax, 0.24, 0.14);
    arm.rotation.x = Math.PI / 2.6;
    auntyGroup.add(arm);
  }

  // Head + bun + bindi (pivoted for subtle watching animation)
  const auntyHeadPivot = new THREE.Group();
  auntyHeadPivot.position.set(0, 0.58, 0);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), skinMat);
  head.position.set(0, 0.14, 0);
  auntyHeadPivot.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.168, 12, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.set(0, 0.16, -0.02);
  hair.rotation.x = -0.2;
  auntyHeadPivot.add(hair);

  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), hairMat);
  bun.position.set(0, 0.17, -0.17);
  auntyHeadPivot.add(bun);

  const bindi = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0xd91c1c, emissive: 0x4a0000 })
  );
  bindi.position.set(0, 0.18, 0.155);
  auntyHeadPivot.add(bindi);

  auntyGroup.add(auntyHeadPivot);
  stallGroup.add(auntyGroup);

  group.add(stallGroup);

  // --- RED PLASTIC STOOLS IN FRONT OF STALL (at z = -3.2) ---
  const stoolMat = new THREE.MeshStandardMaterial({ color: 0xc92a2a, roughness: 0.42 });
  for (const sx of [-2.1, -0.8, 1.35]) {
    const stoolTop = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.06, 10), stoolMat);
    stoolTop.position.set(sx, 0.48, -3.15);
    stoolTop.castShadow = true;
    group.add(stoolTop);

    const stoolBody = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.27, 0.45, 8, 1, true), stoolMat);
    stoolBody.position.set(sx, 0.24, -3.15);
    group.add(stoolBody);
  }

  // --- STREETLIGHT POLE ON LEFT (x = -5.4, z = -4.2) ---
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b424d, metalness: 0.65, roughness: 0.4 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 10), poleMat);
  pole.position.set(-5.4, 2.7, -4.3);
  group.add(pole);

  const poleArm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.08), poleMat);
  poleArm.position.set(-4.9, 5.3, -4.3);
  group.add(poleArm);

  const lampHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.12, 0.24),
    new THREE.MeshStandardMaterial({ color: 0xffefb3, emissive: 0xffd066, emissiveIntensity: 2.5 })
  );
  lampHousing.position.set(-4.45, 5.22, -4.3);
  group.add(lampHousing);

  const streetGlow = new THREE.PointLight(0xffcb70, 5.2, 13, 1.5);
  streetGlow.position.set(-4.45, 4.9, -4.1);
  group.add(streetGlow);

  // --- PARKED SCOOTER SILHOUETTE ON RIGHT (x = 4.5, z = -4.0) ---
  const scooterGroup = new THREE.Group();
  scooterGroup.position.set(4.55, 0.14, -4.1);
  scooterGroup.rotation.y = -0.35;
  const scBodyMat = new THREE.MeshStandardMaterial({ color: 0x2a3444, roughness: 0.45, metalness: 0.4 });
  const scTireMat = new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.9 });

  for (const wx of [-0.52, 0.52]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 12), scTireMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, 0.24, 0);
    scooterGroup.add(wheel);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 0.34), scBodyMat);
  deck.position.set(0, 0.34, 0);
  scooterGroup.add(deck);
  const rearHull = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.38, 0.42), scBodyMat);
  rearHull.position.set(-0.32, 0.58, 0);
  scooterGroup.add(rearHull);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.32), scTireMat);
  seat.position.set(-0.28, 0.81, 0);
  scooterGroup.add(seat);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 8), scBodyMat);
  stem.position.set(0.44, 0.72, 0);
  stem.rotation.z = 0.22;
  scooterGroup.add(stem);
  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.58, 8), scBodyMat);
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(0.35, 1.15, 0);
  scooterGroup.add(handleBar);
  const headlight = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xfff3cc, emissive: 0xffd570, emissiveIntensity: 1.5 })
  );
  headlight.position.set(0.43, 1.06, 0);
  scooterGroup.add(headlight);
  group.add(scooterGroup);

  // Neighboring shuttered shop blocks + night trees far back
  const bgShopMat = new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.9 });
  for (const bx of [-7.5, 7.6]) {
    const shop = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.8, 2.5), bgShopMat);
    shop.position.set(bx, 1.9, -7.2);
    group.add(shop);
  }

  // Boiling kettle rising steam particles
  const steamCount = 26;
  const steamPos = new Float32Array(steamCount * 3);
  const steamSeeds = new Float32Array(steamCount);
  for (let i = 0; i < steamCount; i++) {
    steamPos[i * 3] = 1.25 + (Math.random() - 0.5) * 0.22; // matches kettle world X (~1.15-1.35)
    steamPos[i * 3 + 1] = 1.5 + Math.random() * 1.4;
    steamPos[i * 3 + 2] = -3.86 + (Math.random() - 0.5) * 0.14;
    steamSeeds[i] = Math.random() * Math.PI * 2;
  }
  const steamGeo = new THREE.BufferGeometry();
  steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
  const steamPoints = new THREE.Points(
    steamGeo,
    new THREE.PointsMaterial({
      color: 0xf4f6f9,
      size: 0.16,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  group.add(steamPoints);

  let elapsed = 0;
  return {
    id: 'aunty_dokan',
    group,
    background,
    fog,
    update(dt: number) {
      elapsed += dt;
      // Aunty breathing & glancing back and forth at the fighters
      auntyGroup.position.y = 0.96 + Math.sin(elapsed * 2.1) * 0.012;
      auntyHeadPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.34;
      auntyHeadPivot.rotation.x = Math.sin(elapsed * 1.6) * 0.05;

      // Swaying lighter on a string
      lighterPivot.rotation.z = Math.sin(elapsed * 2.4) * 0.14;
      lighterPivot.rotation.x = Math.cos(elapsed * 1.8) * 0.06;

      // Warm bulb flicker
      stallLight.intensity = 6.0 + Math.sin(elapsed * 13) * 0.35;

      // Rising tea steam
      const posAttr = steamPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < steamCount; i++) {
        let y = posAttr.getY(i) + dt * 0.72;
        if (y > 3.1) y = 1.48;
        posAttr.setY(i, y);
        posAttr.setX(i, 1.28 + Math.sin(elapsed * 2.5 + steamSeeds[i] + y * 2.0) * 0.11);
      }
      posAttr.needsUpdate = true;
    },
    dispose() {
      disposeGroupResources(group);
    },
  };
}

// ---------------------------------------------------------------------------
// 2. CHANDAKA JUNGLE (Forest Trail, Bamboo, Fireflies, Elephant Crossing Sign)
// ---------------------------------------------------------------------------
function buildChandakaJungleArena(): ArenaRuntime {
  const group = new THREE.Group();
  const background = new THREE.Color(0x0b1f22);
  const fog = new THREE.FogExp2(0x10292b, 0.032);

  setupThreePointLighting(group, {
    hemiSky: 0x3b7a6c,
    hemiGround: 0x1c170f,
    hemiIntensity: 1.15,
    keyColor: 0xc2f2d0,
    keyIntensity: 2.1,
    keyPos: [6, 12, 6],
    fillColor: 0x458077,
    fillIntensity: 1.2,
    rimLeftColor: 0x52ffb8,
    rimLeftIntensity: 12,
    rimRightColor: 0xffd15c,
    rimRightIntensity: 11,
  });

  // Earthy dirt trail floor + grassy edge
  const dirtTex = createNoiseFloorTextures('#3e3326', '#2c2319', 0, 12, 6, 235);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 24),
    new THREE.MeshStandardMaterial({
      map: dirtTex.map,
      bumpMap: dirtTex.bumpMap,
      bumpScale: 0.05,
      roughnessMap: dirtTex.roughnessMap,
      roughness: 0.92,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  const grassStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 14),
    new THREE.MeshStandardMaterial({ color: 0x1c3a26, roughness: 0.95 })
  );
  grassStrip.rotation.x = -Math.PI / 2;
  grassStrip.position.set(0, 0.015, -9.8);
  group.add(grassStrip);

  // Bamboo stalks + trees (all z <= -3.3)
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x4d7c3e, roughness: 0.65 });
  const bambooNodeMat = new THREE.MeshStandardMaterial({ color: 0x345929, roughness: 0.75 });
  const bambooClusterPositions: [number, number][] = [
    [-7.8, -4.4], [-7.2, -5.1], [-6.7, -4.2],
    [-4.8, -5.6], [-4.2, -6.2],
    [4.4, -5.7], [4.9, -6.3],
    [6.8, -4.2], [7.4, -4.8], [8.0, -4.3],
  ];
  const bambooGroup: THREE.Group[] = [];
  for (const [bx, bz] of bambooClusterPositions) {
    const stalk = new THREE.Group();
    const h = 4.6 + (Math.abs(bx) % 2.4);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, h, 8), bambooMat);
    pole.position.y = h / 2;
    pole.castShadow = true;
    stalk.add(pole);
    for (let ny = 0.8; ny < h; ny += 0.9) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 8), bambooNodeMat);
      ring.position.y = ny;
      stalk.add(ring);
    }
    stalk.position.set(bx, 0, bz);
    group.add(stalk);
    bambooGroup.push(stalk);
  }

  // Forest trees behind bamboo
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2b1e, roughness: 0.92 });
  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1a472a, roughness: 0.88 });
  const foliageDarkMat = new THREE.MeshStandardMaterial({ color: 0x133520, roughness: 0.9 });
  const treeSpecs: [number, number, number][] = [
    [-9.5, -7.2, 1.3],
    [-5.8, -7.8, 1.1],
    [-2.4, -8.5, 1.35],
    [1.6, -8.8, 1.25],
    [5.6, -7.9, 1.15],
    [9.4, -7.0, 1.3],
  ];
  for (const [tx, tz, sc] of treeSpecs) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * sc, 0.38 * sc, 4.4 * sc, 8), trunkMat);
    trunk.position.set(tx, 2.2 * sc, tz);
    group.add(trunk);
    const crown1 = new THREE.Mesh(new THREE.ConeGeometry(1.7 * sc, 3.0 * sc, 8), foliageMat);
    crown1.position.set(tx, 4.3 * sc, tz);
    group.add(crown1);
    const crown2 = new THREE.Mesh(new THREE.ConeGeometry(1.35 * sc, 2.4 * sc, 8), foliageDarkMat);
    crown2.position.set(tx, 5.5 * sc, tz);
    group.add(crown2);
  }

  // Roadside yellow "ELEPHANT CROSSING" sign (z = -3.7, x = -1.6)
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5c646d, metalness: 0.5, roughness: 0.5 });
  const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8), postMat);
  signPost.position.set(-1.6, 1.3, -3.7);
  group.add(signPost);

  const elTex = createSignTexture('#f4c41c', '#181818', 'ELEPHANT', 'CROSSING ZONE', '#111111', 512, 320);
  const elSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 0.9, 0.06),
    new THREE.MeshStandardMaterial({ map: elTex, roughness: 0.45 })
  );
  elSign.position.set(-1.6, 2.45, -3.65);
  elSign.rotation.y = 0.12;
  group.add(elSign);

  // Small wooden mile marker on right
  const stoneSignTex = createSignTexture('#e5e0d4', '#2e5932', 'CHANDAKA', 'DAMPARA 4 KM', '#1f2b20', 256, 256);
  const milestone = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.85, 0.25),
    new THREE.MeshStandardMaterial({ map: stoneSignTex, roughness: 0.8 })
  );
  milestone.position.set(3.2, 0.42, -3.6);
  group.add(milestone);

  // Glowing fireflies
  const fireflies = createFloatingParticles(group, 75, 0xc8ff57, 0.11, 18, 4.2, -8, -1.2, 0.92);

  let elapsed = 0;
  return {
    id: 'chandaka_jungle',
    group,
    background,
    fog,
    update(dt: number) {
      elapsed += dt;
      bambooGroup.forEach((b, idx) => {
        b.rotation.z = Math.sin(elapsed * 1.1 + idx * 0.7) * 0.025;
      });
      const attr = fireflies.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < fireflies.seeds.length; i++) {
        const s = fireflies.seeds[i];
        attr.setX(i, fireflies.basePos[i * 3] + Math.sin(elapsed * 0.9 + s) * 0.55);
        attr.setY(i, fireflies.basePos[i * 3 + 1] + Math.sin(elapsed * 1.5 + s * 1.3) * 0.32);
      }
      attr.needsUpdate = true;
    },
    dispose() {
      disposeGroupResources(group);
    },
  };
}

// ---------------------------------------------------------------------------
// 3. JHUMKA DAM (Concrete Dam Walkway, Railing, Animated Lake, Sunset Sky & Stars)
// ---------------------------------------------------------------------------
function buildJhumkaDamArena(): ArenaRuntime {
  const group = new THREE.Group();
  const background = new THREE.Color(0x2d183b);
  const fog = new THREE.FogExp2(0x3a2042, 0.016);

  setupThreePointLighting(group, {
    hemiSky: 0xd1756c,
    hemiGround: 0x241e2e,
    hemiIntensity: 1.15,
    keyColor: 0xffb36b,
    keyIntensity: 2.35,
    keyPos: [-7, 9, 6],
    fillColor: 0x7b6cb8,
    fillIntensity: 1.2,
    rimLeftColor: 0xff6e40,
    rimLeftIntensity: 15,
    rimRightColor: 0x9b6bff,
    rimRightIntensity: 13,
  });

  // Concrete dam walkway floor
  const concTex = createNoiseFloorTextures('#585d66', '#3d4149', 4, 14, 5, 195);
  const walkway = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 12),
    new THREE.MeshStandardMaterial({
      map: concTex.map,
      bumpMap: concTex.bumpMap,
      bumpScale: 0.03,
      roughnessMap: concTex.roughnessMap,
      roughness: 0.78,
    })
  );
  walkway.rotation.x = -Math.PI / 2;
  walkway.position.set(0, 0, 1.5);
  walkway.receiveShadow = true;
  group.add(walkway);

  // Metal safety railing along dam edge (z = -3.3)
  const railMat = new THREE.MeshStandardMaterial({ color: 0x8d95a0, metalness: 0.72, roughness: 0.35 });
  const curb = new THREE.Mesh(new THREE.BoxGeometry(26, 0.28, 0.35), new THREE.MeshStandardMaterial({ color: 0x454952, roughness: 0.85 }));
  curb.position.set(0, 0.14, -3.3);
  group.add(curb);

  for (let rx = -10.5; rx <= 10.5; rx += 2.1) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.05, 8), railMat);
    post.position.set(rx, 0.78, -3.3);
    group.add(post);
  }
  for (const ry of [0.8, 1.26]) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 22.5, 8), railMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, ry, -3.3);
    group.add(bar);
  }

  // Reflective animated lake water behind railing
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2c4b6e,
    emissive: 0x261433,
    emissiveIntensity: 0.45,
    roughness: 0.16,
    metalness: 0.82,
  });
  const waterPlane = new THREE.Mesh(new THREE.PlaneGeometry(68, 28, 24, 12), waterMat);
  waterPlane.rotation.x = -Math.PI / 2;
  waterPlane.position.set(0, -1.1, -17.5);
  group.add(waterPlane);

  // Orange-violet sunset backdrop + glowing sun disc
  const [skyCanvas, skyCtx] = makeCanvas(512, 256);
  const grad = skyCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#170f2e');
  grad.addColorStop(0.45, '#59235c');
  grad.addColorStop(0.78, '#c9503d');
  grad.addColorStop(1.0, '#f59e42');
  skyCtx.fillStyle = grad;
  skyCtx.fillRect(0, 0, 512, 256);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyDome = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 26),
    new THREE.MeshBasicMaterial({ map: skyTex })
  );
  skyDome.position.set(0, 8.5, -31);
  group.add(skyDome);

  const sunDisc = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 24),
    new THREE.MeshBasicMaterial({ color: 0xffb347 })
  );
  sunDisc.position.set(-4.5, 4.4, -29.8);
  group.add(sunDisc);

  // Sun reflection streak on water
  const reflection = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 22),
    new THREE.MeshBasicMaterial({ color: 0xff9340, transparent: true, opacity: 0.32 })
  );
  reflection.rotation.x = -Math.PI / 2;
  reflection.position.set(-4.5, -1.07, -16);
  group.add(reflection);

  // Distant layered hills
  const hillMat1 = new THREE.MeshStandardMaterial({ color: 0x261d36, roughness: 0.95 });
  const hillMat2 = new THREE.MeshStandardMaterial({ color: 0x3b2645, roughness: 0.95 });
  const hillSpecs: [number, number, number, number, boolean][] = [
    [-16, -24, 9.5, 4.4, true],
    [-6, -26, 11.0, 5.2, false],
    [5, -25, 10.5, 4.7, true],
    [15, -23, 9.0, 4.0, false],
  ];
  for (const [hx, hz, rad, hh, alt] of hillSpecs) {
    const hill = new THREE.Mesh(new THREE.ConeGeometry(rad, hh, 7), alt ? hillMat1 : hillMat2);
    hill.position.set(hx, hh / 2 - 1.2, hz);
    group.add(hill);
  }

  // Stars in upper violet sky
  const stars = createFloatingParticles(group, 85, 0xfff3d6, 0.14, 48, 8.0, -29, -24, 0.9);
  stars.points.position.y = 6.2;

  let elapsed = 0;
  return {
    id: 'jhumka_dam',
    group,
    background,
    fog,
    update(dt: number) {
      elapsed += dt;
      waterMat.roughness = 0.14 + Math.sin(elapsed * 1.8) * 0.04;
      reflection.scale.x = 0.92 + Math.sin(elapsed * 2.6) * 0.14;
      reflection.position.x = -4.5 + Math.sin(elapsed * 1.4) * 0.2;
    },
    dispose() {
      disposeGroupResources(group);
    },
  };
}

// ---------------------------------------------------------------------------
// 4. THE ROOM (Boys Room — Tiled Floor, Bed, RGB Gaming Desk, Ceiling Fan, Posters)
// ---------------------------------------------------------------------------
function buildBoysRoomArena(): ArenaRuntime {
  const group = new THREE.Group();
  const background = new THREE.Color(0x161424);
  const fog = new THREE.FogExp2(0x1a1729, 0.018);

  setupThreePointLighting(group, {
    hemiSky: 0x625a94,
    hemiGround: 0x261d17,
    hemiIntensity: 1.15,
    keyColor: 0xffe4bd,
    keyIntensity: 2.15,
    keyPos: [4, 10, 6],
    fillColor: 0x6b7cff,
    fillIntensity: 1.2,
    rimLeftColor: 0x00e5ff,
    rimLeftIntensity: 12,
    rimRightColor: 0xff8a3d,
    rimRightIntensity: 12,
  });

  // Tiled bedroom floor
  const tileTex = createNoiseFloorTextures('#8f8b82', '#5c5850', 4, 14, 7, 150);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(40, 22),
    new THREE.MeshStandardMaterial({
      map: tileTex.map,
      bumpMap: tileTex.bumpMap,
      bumpScale: 0.02,
      roughnessMap: tileTex.roughnessMap,
      roughness: 0.42,
      metalness: 0.1,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Back wall & ceiling slab
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3b4158, roughness: 0.85 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x252938, roughness: 0.7 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 7.6, 0.4), wallMat);
  backWall.position.set(0, 3.8, -5.8);
  backWall.receiveShadow = true;
  group.add(backWall);

  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(28, 0.22, 0.44), trimMat);
  baseboard.position.set(0, 0.11, -5.78);
  group.add(baseboard);

  // Bed on left side (x = -2.9, z = -4.6)
  const bedFrameMat = new THREE.MeshStandardMaterial({ color: 0x4f3524, roughness: 0.75 });
  const mattressMat = new THREE.MeshStandardMaterial({ color: 0xd9dce3, roughness: 0.85 });
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x2b508a, roughness: 0.88 });
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 1.9), bedFrameMat);
  bedFrame.position.set(-2.9, 0.225, -4.6);
  group.add(bedFrame);

  const headboard = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.25, 1.95), bedFrameMat);
  headboard.position.set(-4.45, 0.62, -4.6);
  group.add(headboard);

  const mattress = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.28, 1.8), mattressMat);
  mattress.position.set(-2.9, 0.56, -4.6);
  group.add(mattress);

  const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.3, 1.84), blanketMat);
  blanket.position.set(-2.35, 0.57, -4.6);
  group.add(blanket);

  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.95), mattressMat);
  pillow.position.set(-4.0, 0.75, -4.6);
  group.add(pillow);

  // Warm bedside lamp (x = -5.05, z = -5.0)
  const nightStand = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.7), bedFrameMat);
  nightStand.position.set(-5.05, 0.375, -5.0);
  group.add(nightStand);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.32, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xffcf87, emissive: 0xff9f38, emissiveIntensity: 1.8, side: THREE.DoubleSide })
  );
  lampShade.position.set(-5.05, 1.1, -5.0);
  group.add(lampShade);
  const warmLampLight = new THREE.PointLight(0xffaa4d, 4.5, 9, 1.5);
  warmLampLight.position.set(-5.05, 1.15, -4.7);
  group.add(warmLampLight);

  // Glowing RGB Gaming Desk & Monitor on right side (x = 2.8, z = -4.6)
  const deskMat = new THREE.MeshStandardMaterial({ color: 0x1d2028, roughness: 0.45, metalness: 0.35 });
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.1, 1.1), deskMat);
  deskTop.position.set(2.8, 1.05, -4.85);
  group.add(deskTop);
  for (const lx of [1.6, 4.0]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.05, 0.95), deskMat);
    leg.position.set(lx, 0.525, -4.85);
    group.add(leg);
  }

  // Ultrawide RGB monitor
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x3bf0ff,
    emissive: 0x00d8ff,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  const monitorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.85, 0.06), deskMat);
  monitorFrame.position.set(2.7, 1.72, -5.1);
  group.add(monitorFrame);
  const monitorScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.44, 0.74), screenMat);
  monitorScreen.position.set(2.7, 1.72, -5.06);
  group.add(monitorScreen);

  // PC Tower with RGB strip
  const pcTower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.78, 0.72), deskMat);
  pcTower.position.set(3.75, 1.48, -4.85);
  group.add(pcTower);
  const rgbStripMat = new THREE.MeshStandardMaterial({
    color: 0xff38b8,
    emissive: 0xff29a6,
    emissiveIntensity: 2.6,
  });
  const rgbStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 0.04), rgbStripMat);
  rgbStrip.position.set(3.75, 1.48, -4.48);
  group.add(rgbStrip);

  const rgbLight = new THREE.PointLight(0x00e1ff, 5.2, 8, 1.5);
  rgbLight.position.set(2.8, 1.85, -4.4);
  group.add(rgbLight);

  // Wall posters behind fighters
  const poster1 = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.75),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('#1b122b', '#ff3366', 'MK PATIA', 'CHAMPS EDITION', '#ffe66d', 256, 360),
      roughness: 0.5,
    })
  );
  poster1.position.set(-1.35, 3.0, -5.58);
  group.add(poster1);

  const poster2 = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.75),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('#0e2433', '#00e5ff', 'ESPORTS', 'BBSR ARENA', '#ffffff', 256, 360),
      roughness: 0.5,
    })
  );
  poster2.position.set(0.85, 3.0, -5.58);
  group.add(poster2);

  // Spinning ceiling fan overhead (z = -3.8, y = 4.15 — visible in center top frame behind fighters)
  const fanPivot = new THREE.Group();
  fanPivot.position.set(0, 4.15, -3.8);
  const fanMat = new THREE.MeshStandardMaterial({ color: 0xd0d4dc, metalness: 0.4, roughness: 0.4 });
  const fanRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), fanMat);
  fanRod.position.y = 0.6;
  fanPivot.add(fanRod);
  const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 12), fanMat);
  fanPivot.add(fanHub);
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.03, 0.24), fanMat);
    const angle = (b * Math.PI * 2) / 3;
    blade.position.set(Math.cos(angle) * 0.85, 0, Math.sin(angle) * 0.85);
    blade.rotation.y = -angle;
    fanPivot.add(blade);
  }
  group.add(fanPivot);

  let elapsed = 0;
  return {
    id: 'boys_room',
    group,
    background,
    fog,
    update(dt: number) {
      elapsed += dt;
      fanPivot.rotation.y += dt * 7.5;
      // Subtle RGB cycle on gaming desk strip & light
      const hue = (elapsed * 0.12) % 1;
      rgbStripMat.emissive.setHSL(hue, 0.9, 0.52);
      rgbLight.color.setHSL((hue + 0.5) % 1, 0.85, 0.58);
    },
    dispose() {
      disposeGroupResources(group);
    },
  };
}

// ---------------------------------------------------------------------------
// 5. PATIA BAR & LOUNGE (Dark Glossy Floor, Neon Sign, Backlit Bottles, Stools, Spotlights)
// ---------------------------------------------------------------------------
function buildPatiaBarArena(): ArenaRuntime {
  const group = new THREE.Group();
  const background = new THREE.Color(0x0b0514);
  const fog = new THREE.FogExp2(0x140822, 0.025);

  setupThreePointLighting(group, {
    hemiSky: 0x61217a,
    hemiGround: 0x1a0e14,
    hemiIntensity: 1.0,
    keyColor: 0xffd09c,
    keyIntensity: 2.25,
    keyPos: [5, 11, 7],
    fillColor: 0x8038c4,
    fillIntensity: 1.15,
    rimLeftColor: 0xff2ec4,
    rimLeftIntensity: 16,
    rimRightColor: 0xffa62b,
    rimRightIntensity: 14,
  });

  // Dark glossy club floor
  const glossTex = createNoiseFloorTextures('#171420', '#2b1c36', 4, 14, 7, 70);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 22),
    new THREE.MeshStandardMaterial({
      map: glossTex.map,
      bumpMap: glossTex.bumpMap,
      bumpScale: 0.015,
      roughnessMap: glossTex.roughnessMap,
      roughness: 0.18,
      metalness: 0.48,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  // Back wall
  const barWallMat = new THREE.MeshStandardMaterial({ color: 0x1a1224, roughness: 0.78 });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(28, 7.6, 0.5), barWallMat);
  backWall.position.set(0, 3.8, -6.2);
  group.add(backWall);

  // Backlit bar shelf backdrop (amber/magenta glow strip)
  const shelfGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffb74d,
    emissive: 0xff7722,
    emissiveIntensity: 2.0,
    roughness: 0.3,
  });
  const backPanel = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.3), shelfGlowMat);
  backPanel.position.set(0, 2.2, -5.92);
  group.add(backPanel);

  // Bottle shelves & colorful bottles
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x181320, roughness: 0.4, metalness: 0.4 });
  const bottleColors = [0x3be8b0, 0xffb900, 0xff3b9a, 0x38b6ff, 0x8cff45, 0xf25c54];
  for (let row = 0; row < 2; row++) {
    const sy = 1.65 + row * 0.92;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.08, 0.48), shelfMat);
    shelf.position.set(0, sy, -5.68);
    group.add(shelf);

    for (let i = -8; i <= 8; i++) {
      const colHex = bottleColors[Math.abs(i + row * 2) % bottleColors.length];
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.08, 0.46, 8),
        new THREE.MeshStandardMaterial({
          color: colHex,
          emissive: colHex,
          emissiveIntensity: 0.65,
          roughness: 0.2,
          transparent: true,
          opacity: 0.88,
        })
      );
      bottle.position.set(i * 0.46, sy + 0.27, -5.64);
      group.add(bottle);
    }
  }

  // Front bar counter (z = -4.2)
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x291a30, roughness: 0.35, metalness: 0.3 });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.1, 0.95), counterMat);
  counter.position.set(0, 0.55, -4.3);
  group.add(counter);

  const counterTrim = new THREE.Mesh(
    new THREE.BoxGeometry(9.35, 0.09, 1.08),
    new THREE.MeshStandardMaterial({ color: 0xff3db4, emissive: 0xd91c8e, emissiveIntensity: 1.4, roughness: 0.25 })
  );
  counterTrim.position.set(0, 1.12, -4.3);
  group.add(counterTrim);

  // Bar stools in front of counter (z = -3.35)
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xc8ced6, metalness: 0.85, roughness: 0.2 });
  const cushionMat = new THREE.MeshStandardMaterial({ color: 0xa61e5c, roughness: 0.45 });
  for (let sx = -3.6; sx <= 3.6; sx += 1.44) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.78, 8), chromeMat);
    leg.position.set(sx, 0.39, -3.35);
    group.add(leg);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 12), chromeMat);
    base.position.set(sx, 0.02, -3.35);
    group.add(base);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 12), cushionMat);
    seat.position.set(sx, 0.82, -3.35);
    group.add(seat);
  }

  // Glowing neon "PATIA BAR" sign above shelf
  const neonTex = createSignTexture('#14051f', '#ff2ebc', 'PATIA BAR', 'LOUNGE • DRINKS • NIGHTLIFE', '#ffd166', 512, 220);
  const neonSign = new THREE.Mesh(
    new THREE.PlaneGeometry(4.6, 1.35),
    new THREE.MeshStandardMaterial({
      map: neonTex,
      emissive: 0xff2ebc,
      emissiveMap: neonTex,
      emissiveIntensity: 1.35,
      roughness: 0.25,
    })
  );
  neonSign.position.set(0, 4.35, -5.88);
  group.add(neonSign);

  const barGlow = new THREE.PointLight(0xff38b8, 6.0, 14, 1.4);
  barGlow.position.set(0, 3.8, -4.5);
  group.add(barGlow);

  // Subtle animated spotlight cones
  const spotCones: THREE.Mesh[] = [];
  const coneGeo = new THREE.ConeGeometry(1.75, 6.6, 14, 1, true);
  const coneMatL = new THREE.MeshBasicMaterial({
    color: 0xff38c4,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const coneMatR = new THREE.MeshBasicMaterial({
    color: 0xffaa33,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const coneL = new THREE.Mesh(coneGeo, coneMatL);
  coneL.position.set(-4.5, 3.4, -3.9);
  coneL.rotation.z = -0.24;
  group.add(coneL);
  spotCones.push(coneL);

  const coneR = new THREE.Mesh(coneGeo, coneMatR);
  coneR.position.set(4.5, 3.4, -3.9);
  coneR.rotation.z = 0.24;
  group.add(coneR);
  spotCones.push(coneR);

  let elapsed = 0;
  return {
    id: 'patia_bar',
    group,
    background,
    fog,
    update(dt: number) {
      elapsed += dt;
      spotCones[0].rotation.z = -0.24 + Math.sin(elapsed * 1.1) * 0.18;
      spotCones[1].rotation.z = 0.24 - Math.cos(elapsed * 1.0) * 0.18;
      barGlow.intensity = 5.6 + Math.sin(elapsed * 4.2) * 0.7;
    },
    dispose() {
      disposeGroupResources(group);
    },
  };
}

export function buildArenaRuntime(id: ArenaId): ArenaRuntime {
  switch (id) {
    case 'aunty_dokan':
      return buildAuntyDokanArena();
    case 'chandaka_jungle':
      return buildChandakaJungleArena();
    case 'jhumka_dam':
      return buildJhumkaDamArena();
    case 'boys_room':
      return buildBoysRoomArena();
    case 'patia_bar':
      return buildPatiaBarArena();
    case 'patia_arena':
    default:
      return buildPatiaArena();
  }
}
