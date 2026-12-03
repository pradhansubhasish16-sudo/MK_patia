import * as THREE from 'three';
import type { SpellKind } from '../data/fighters';

interface ParticleBurst {
  points: THREE.Points;
  velocities: Float32Array;
  age: number;
  maxAge: number;
}

export class VFXManager {
  private readonly scene: THREE.Scene;
  private readonly bursts: ParticleBurst[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  spawnImpactSparks(
    x: number,
    y: number,
    colorHex: number,
    count = 22,
    speed = 5.2,
    maxAge = 0.34,
  ): void {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 0.25;

      const angle = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      velocities[i * 3] = Math.cos(angle) * spd;
      velocities[i * 3 + 1] = Math.sin(angle) * spd + 1.1;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * spd * 0.65;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.PointsMaterial({
      color: colorHex,
      size: 0.11,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    this.scene.add(points);
    this.bursts.push({ points, velocities, age: 0, maxAge });
  }

  spawnHitBurst(x: number, y: number, heavy: boolean): void {
    // Bright white-gold core flash right at contact midpoint
    this.spawnImpactSparks(x, y, 0xfff7cc, heavy ? 16 : 10, heavy ? 3.2 : 2.2, 0.14);
    // Outer directional orange/crimson impact sparks
    this.spawnImpactSparks(
      x,
      y,
      heavy ? 0xff3b30 : 0xff9f1c,
      heavy ? 32 : 20,
      heavy ? 6.4 : 4.4,
      heavy ? 0.38 : 0.26,
    );
  }

  spawnBlockSparks(x: number, y: number): void {
    this.spawnImpactSparks(x, y, 0x38bdf8, 16, 4.4, 0.25);
  }

  spawnArmorFlash(x: number, y: number): void {
    this.spawnImpactSparks(x, y, 0xfacc15, 24, 5.0, 0.32);
  }

  spawnDashTrail(x: number, y: number): void {
    this.spawnImpactSparks(x, y, 0xf97316, 8, 2.2, 0.2);
  }

  spawnRoastalityExplosion(x: number, y: number): void {
    this.spawnImpactSparks(x, y, 0xef4444, 55, 8.2, 0.75);
    this.spawnImpactSparks(x, y, 0xfbbf24, 35, 6.5, 0.65);
  }

  spawnGuardBreakBurst(x: number, y: number): void {
    this.spawnImpactSparks(x, y, 0x38bdf8, 26, 6.2, 0.42);
    this.spawnImpactSparks(x, y, 0xfbbf24, 18, 4.8, 0.35);
  }

  spawnBhangaBurst(x: number, y: number): void {
    this.spawnImpactSparks(x, y, 0x4ade80, 32, 5.2, 0.52);
    this.spawnImpactSparks(x, y, 0xfacc15, 16, 4.2, 0.42);
  }

  createProjectileMesh(colorHex = 0xc084fc): THREE.Group {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7 }),
    );
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 12, 12),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
      }),
    );
    group.add(core);
    group.add(halo);
    this.scene.add(group);
    return group;
  }

  private createCanvasBannerTexture(label: string, bg: string, fg: string, border: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = border;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, 246, 118);
      ctx.fillStyle = fg;
      ctx.font = 'bold 42px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 128, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  private buildTinyPiglet(scale = 1): THREE.Group {
    const pig = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.6 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.5 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.22), bodyMat);
    body.position.y = 0.16;
    pig.add(body);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.14), snoutMat);
    snout.position.set(0.2, 0.16, 0);
    pig.add(snout);

    for (const zOff of [-0.07, 0.07]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 4), snoutMat);
      ear.position.set(0.11, 0.29, zOff);
      pig.add(ear);
    }
    for (const [lx, lz] of [[-0.1, -0.07], [-0.1, 0.07], [0.1, -0.07], [0.1, 0.07]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.05), snoutMat);
      leg.position.set(lx, 0.05, lz);
      pig.add(leg);
    }
    pig.scale.setScalar(scale);
    return pig;
  }

  createSpellMesh(kind: SpellKind, facing: 1 | -1): THREE.Group {
    const group = new THREE.Group();

    if (kind === 'court_paper') {
      const tex = this.createCanvasBannerTexture('SUMMONS', '#ffffff', '#b91c1c', '#7c3aed');
      const page = new THREE.Mesh(
        new THREE.BoxGeometry(0.64, 0.04, 0.46),
        new THREE.MeshBasicMaterial({ map: tex }),
      );
      page.rotation.x = 0.55;
      const glow = new THREE.Mesh(
        new THREE.TorusGeometry(0.38, 0.04, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.78 }),
      );
      glow.rotation.x = 0.55;
      group.add(page, glow);
    } else if (kind === 'sonic_scream') {
      const ring1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.065, 10, 24),
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.88 }),
      );
      ring1.rotation.y = Math.PI / 2;
      const ring2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.26, 0.05, 10, 20),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.92 }),
      );
      ring2.rotation.y = Math.PI / 2;
      ring2.position.x = facing * 0.16;

      const labelTex = this.createCanvasBannerTexture('AAHHH!!', '#7f1d1d', '#fef08a', '#ef4444');
      const card = new THREE.Mesh(
        new THREE.PlaneGeometry(0.76, 0.38),
        new THREE.MeshBasicMaterial({ map: labelTex, side: THREE.DoubleSide, transparent: true, opacity: 0.96 }),
      );
      card.position.set(0, 0.46, 0);
      group.add(ring1, ring2, card);
    } else if (kind === 'piglets') {
      const offsets = [
        [0, 0, 0.06],
        [-facing * 0.42, 0, 0.3],
        [-facing * 0.38, 0, -0.26],
      ];
      offsets.forEach(([ox, oy, oz], idx) => {
        const piglet = this.buildTinyPiglet(idx === 0 ? 1.38 : 1.15);
        piglet.position.set(ox, oy, oz);
        if (facing === -1) piglet.rotation.y = Math.PI;
        group.add(piglet);
      });
    } else if (kind === 'belly_unleash') {
      const shockRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.46, 0.065, 10, 24),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.92 }),
      );
      shockRing.rotation.y = Math.PI / 2;
      const innerRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.045, 8, 20),
        new THREE.MeshBasicMaterial({ color: 0xfef3c7, transparent: true, opacity: 0.85 }),
      );
      innerRing.rotation.y = Math.PI / 2;
      innerRing.position.x = facing * 0.14;
      group.add(shockRing, innerRing);
    } else {
      // bhanga_ladu
      const ladu = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 16),
        new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x14532d, roughness: 0.5 }),
      );
      const haze = new THREE.Mesh(
        new THREE.SphereGeometry(0.38, 12, 12),
        new THREE.MeshBasicMaterial({
          color: 0xa3e635,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
        }),
      );
      group.add(ladu, haze);
    }

    this.scene.add(group);
    return group;
  }

  disposeObject3D(obj: THREE.Object3D): void {
    this.scene.remove(obj);
    obj.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!m) continue;
          const basic = m as THREE.MeshBasicMaterial;
          basic.map?.dispose();
          m.dispose();
        }
      }
    });
  }

  update(dt: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i];
      burst.age += dt;
      const progress = burst.age / burst.maxAge;

      if (progress >= 1) {
        this.scene.remove(burst.points);
        burst.points.geometry.dispose();
        (burst.points.material as THREE.Material).dispose();
        this.bursts.splice(i, 1);
        continue;
      }

      const posAttr = burst.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let p = 0; p < arr.length / 3; p++) {
        const idx = p * 3;
        burst.velocities[idx + 1] -= 9.5 * dt;
        arr[idx] += burst.velocities[idx] * dt;
        arr[idx + 1] = Math.max(0.02, arr[idx + 1] + burst.velocities[idx + 1] * dt);
        arr[idx + 2] += burst.velocities[idx + 2] * dt;
      }
      posAttr.needsUpdate = true;

      const mat = burst.points.material as THREE.PointsMaterial;
      mat.opacity = 1 - progress;
    }
  }
}
