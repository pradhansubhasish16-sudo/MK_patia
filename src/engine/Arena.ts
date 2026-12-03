import * as THREE from 'three';
import type { ArenaId } from '../data/arenas';
import { buildArenaRuntime, type ArenaRuntime } from './ArenaBuilder';

export const ARENA_BOUNDS = {
  minX: -9.0,
  maxX: 9.0,
  floorY: 0,
};

export class Arena {
  private scene: THREE.Scene;
  private runtime: ArenaRuntime | null = null;
  private currentArenaId: ArenaId = 'patia_arena';

  constructor(scene: THREE.Scene, initialArenaId: ArenaId = 'patia_arena') {
    this.scene = scene;
    this.setArena(initialArenaId);
  }

  public getArenaId(): ArenaId {
    return this.currentArenaId;
  }

  public setArena(arenaId: ArenaId, forceRebuild = false): void {
    if (!forceRebuild && this.runtime && this.currentArenaId === arenaId) {
      return;
    }

    if (this.runtime) {
      this.scene.remove(this.runtime.group);
      this.runtime.dispose();
      this.runtime = null;
    }

    this.currentArenaId = arenaId;
    const nextRuntime = buildArenaRuntime(arenaId);
    this.runtime = nextRuntime;
    this.scene.background = nextRuntime.background;
    this.scene.fog = nextRuntime.fog;
    this.scene.add(nextRuntime.group);
  }

  public update(dt: number): void {
    this.runtime?.update(dt);
  }

  public dispose(): void {
    if (this.runtime) {
      this.scene.remove(this.runtime.group);
      this.runtime.dispose();
      this.runtime = null;
    }
  }
}
