import * as THREE from 'three';

export type CameraMode = 'fight' | 'title_orbit' | 'select';

export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  private mode: CameraMode = 'fight';
  private orbitAngle = 0.35;
  private currentX = 0;
  private currentY = 1.18;
  private currentZ = 4.02;
  private lookX = 0;
  private lookY = 0.96;
  private lookZ = 0;

  private shakeTrauma = 0;
  private roastalityTarget: { x: number; y: number; active: boolean } = {
    x: 0,
    y: 1.38,
    active: false,
  };

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 80);
    this.camera.position.set(this.currentX, this.currentY, this.currentZ);
    this.camera.lookAt(this.lookX, this.lookY, this.lookZ);
  }

  setMode(mode: CameraMode, snap = false): void {
    this.mode = mode;
    if (mode !== 'fight') {
      this.roastalityTarget.active = false;
      this.shakeTrauma = 0;
    }
    if (snap) {
      if (mode === 'select') {
        this.currentX = 0;
        this.currentY = 1.08;
        this.currentZ = 4.55;
        this.lookX = 0;
        this.lookY = 0.82;
        this.lookZ = 0;
      } else if (mode === 'title_orbit') {
        this.orbitAngle = 0;
        this.currentX = 0;
        this.currentY = 1.62;
        this.currentZ = 6.2;
        this.lookX = 0;
        this.lookY = 1.05;
        this.lookZ = 0;
      } else {
        this.reset();
      }
      this.camera.position.set(this.currentX, this.currentY, this.currentZ);
      this.camera.lookAt(this.lookX, this.lookY, this.lookZ);
    }
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  addShake(amount: number): void {
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount);
  }

  setRoastalityCloseUp(active: boolean, centerX = 0): void {
    this.roastalityTarget = {
      active,
      x: centerX,
      y: 1.38,
    };
  }

  reset(): void {
    this.roastalityTarget.active = false;
    this.shakeTrauma = 0;
    this.currentX = 0;
    this.currentY = 1.18;
    this.currentZ = 4.02;
    this.lookX = 0;
    this.lookY = 0.96;
    this.lookZ = 0;
  }

  update(dt: number, p1X: number, p2X: number, maxY = 0): void {
    if (this.mode === 'title_orbit') {
      this.orbitAngle += dt * 0.26;
      const swayAngle = Math.sin(this.orbitAngle) * 0.34;
      const radius = 6.2;
      const targetX = Math.sin(swayAngle) * radius;
      const targetZ = Math.cos(swayAngle) * radius;
      const alpha = 1 - Math.exp(-3.5 * dt);
      this.currentX = THREE.MathUtils.lerp(this.currentX, targetX, alpha);
      this.currentY = THREE.MathUtils.lerp(this.currentY, 1.62, alpha);
      this.currentZ = THREE.MathUtils.lerp(this.currentZ, targetZ, alpha);
      this.lookX = THREE.MathUtils.lerp(this.lookX, 0, alpha);
      this.lookY = THREE.MathUtils.lerp(this.lookY, 1.05, alpha);
      this.lookZ = THREE.MathUtils.lerp(this.lookZ, 0, alpha);
      this.camera.position.set(this.currentX, this.currentY, this.currentZ);
      this.camera.lookAt(this.lookX, this.lookY, this.lookZ);
      return;
    }

    if (this.mode === 'select') {
      const alpha = 1 - Math.exp(-6.5 * dt);
      this.currentX = THREE.MathUtils.lerp(this.currentX, 0, alpha);
      this.currentY = THREE.MathUtils.lerp(this.currentY, 1.08, alpha);
      this.currentZ = THREE.MathUtils.lerp(this.currentZ, 4.55, alpha);
      this.lookX = THREE.MathUtils.lerp(this.lookX, 0, alpha);
      this.lookY = THREE.MathUtils.lerp(this.lookY, 0.82, alpha);
      this.lookZ = THREE.MathUtils.lerp(this.lookZ, 0, alpha);
      this.camera.position.set(this.currentX, this.currentY, this.currentZ);
      this.camera.lookAt(this.lookX, this.lookY, this.lookZ);
      return;
    }

    const midX = (p1X + p2X) * 0.5;
    const distance = Math.abs(p1X - p2X);
    const airLift = Math.max(0, maxY - 0.12);

    let targetX = midX;
    let targetY = 1.18 + airLift * 0.42;
    let targetZ = THREE.MathUtils.clamp(2.65 + distance * 0.62 + airLift * 1.15, 3.65, 8.2);
    let targetLookX = midX;
    let targetLookY = 0.96 + airLift * 0.46;
    let targetLookZ = 0;

    if (this.roastalityTarget.active) {
      targetX = this.roastalityTarget.x + 0.15;
      targetY = 1.38;
      targetZ = 3.05;
      targetLookX = this.roastalityTarget.x + 0.12;
      targetLookY = 1.28;
      targetLookZ = 0;
    }

    const followRate = this.roastalityTarget.active ? 7.5 : airLift > 0.1 ? 8.5 : 6.0;
    const alpha = 1 - Math.exp(-followRate * dt);

    this.currentX = THREE.MathUtils.lerp(this.currentX, targetX, alpha);
    this.currentY = THREE.MathUtils.lerp(this.currentY, targetY, alpha);
    this.currentZ = THREE.MathUtils.lerp(this.currentZ, targetZ, alpha);
    this.lookX = THREE.MathUtils.lerp(this.lookX, targetLookX, alpha);
    this.lookY = THREE.MathUtils.lerp(this.lookY, targetLookY, alpha);
    this.lookZ = THREE.MathUtils.lerp(this.lookZ, targetLookZ, alpha);

    // Decaying trauma-based impact shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTrauma > 0.001) {
      const intensity = this.shakeTrauma * this.shakeTrauma * 0.24;
      shakeX = (Math.random() * 2 - 1) * intensity;
      shakeY = (Math.random() * 2 - 1) * intensity;
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 3.4);
    }

    this.camera.position.set(this.currentX + shakeX, this.currentY + shakeY, this.currentZ);
    this.camera.lookAt(this.lookX + shakeX * 0.35, this.lookY + shakeY * 0.35, this.lookZ);
  }
}
