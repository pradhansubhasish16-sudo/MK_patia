import * as THREE from 'three';
import type {
  ComboInputButton,
  ComboRouteConfig,
  ComboStepSpec,
  FighterConfig,
  MoveConfig,
  SpecialMoveConfig,
  SpellKind,
  SpellMoveConfig,
} from '../data/fighters';
import { AnimationController, type LoadedFighterAssets } from './AnimationController';
import { ARENA_BOUNDS } from './Arena';

export type FighterState =
  | 'idle'
  | 'walk_forward'
  | 'walk_back'
  | 'block'
  | 'attack_light'
  | 'attack_heavy'
  | 'special'
  | 'hitstun'
  | 'dizzy'
  | 'knockout';

export interface Box2D {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface HitResult {
  landed: boolean;
  blocked: boolean;
  armored: boolean;
  guardBroken: boolean;
  damageDealt: number;
  koTriggered: boolean;
  impactX: number;
  impactY: number;
}

type BufferedAction = 'light' | 'heavy' | 'special' | 'uppercut' | 'sweep' | 'spell';

const OPEN_STANCE_YAW_RAD = THREE.MathUtils.degToRad(22);
const JUMP_VELOCITY = 7.4;
const GRAVITY = -21.0;

export class Fighter {
  readonly id: 'p1' | 'p2';
  readonly config: FighterConfig;
  readonly anim: AnimationController;
  readonly group = new THREE.Group();
  readonly maxHp: number;
  readonly isBoss: boolean;

  x = 0;
  y = 0;
  facing: 1 | -1 = 1;
  hp: number;
  roastMeter = 0;
  guardFatigue = 0;
  meterGainMultiplier = 1;

  state: FighterState = 'idle';
  stateTimer = 0;
  stateDuration = 0;
  activeMove: MoveConfig | SpecialMoveConfig | SpellMoveConfig | null = null;
  hasHitCurrentSwing = false;
  comboStep = 0;
  activeComboName: string | null = null;
  isUppercutSwing = false;
  isLauncherSwing = false;
  isSweepSwing = false;
  isSpellCastActive = false;
  activeGuardFatigueGain: number | undefined = undefined;
  pendingProjectileSpawn = false;
  pendingSwingSfx: 'light' | 'heavy' | 'special' | null = null;
  pendingSpellSpawn: SpellKind | null = null;
  pendingSpellSfx: SpellKind | null = null;

  private alternateHit = false;
  private velocityX = 0;
  private velocityY = 0;
  private airMoveVelX = 0;
  private dashCooldown = 0;
  private dashPhaseTimer = 0;
  private armorFlashTimer = 0;
  private wakeupInvulnTimer = 0;
  private slowTimer = 0;
  private bellyTimer = 0;
  private pendingDelayedSpell: SpellKind | null = null;
  private wasHeavyHitstun = false;
  private activeArmorOverride = false;
  private comboHistory: ComboInputButton[] = [];
  private comboQueue: ComboInputButton[] = [];
  private comboQueueTimer = 0;
  private specialStrikeTriggered = false;
  private specialFlurrySecondHitDone = false;
  private bufferedAction: BufferedAction | null = null;
  private bufferTimer = 0;
  private opponentX: number | null = null;
  private isVictoryPose = false;
  private victoryTurnTimer = 0;
  private victoryStartYaw = 0;
  private readonly baseRing: THREE.Mesh;
  private readonly bossAuraLight: THREE.PointLight | null = null;

  constructor(
    id: 'p1' | 'p2',
    config: FighterConfig,
    assets: LoadedFighterAssets,
    startX: number,
    facing: 1 | -1,
    isMirrorOrOptions: boolean | { isMirrorTint?: boolean; isBoss?: boolean } = false,
  ) {
    const opts =
      typeof isMirrorOrOptions === 'boolean'
        ? { isMirrorTint: isMirrorOrOptions, isBoss: false }
        : isMirrorOrOptions;
    this.id = id;
    this.config = config;
    this.isBoss = opts.isBoss ?? false;
    this.maxHp = Math.round(config.stats.maxHp * (this.isBoss ? 1.2 : 1));
    this.hp = this.maxHp;

    this.anim = new AnimationController(assets, {
      targetHeight: config.targetHeight,
      isMirrorTint: opts.isMirrorTint ?? false,
      isBossAura: this.isBoss,
    });

    this.group.add(this.anim.root);

    // Subtle ground ring for crisp mirror-match / boss readability
    const ringGeo = new THREE.RingGeometry(
      this.isBoss ? 0.44 : 0.42,
      this.isBoss ? 0.56 : 0.5,
      32,
    );
    const ringMat = new THREE.MeshBasicMaterial({
      color: this.isBoss ? 0xfacc15 : id === 'p1' ? 0xf59e0b : 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: this.isBoss ? 0.78 : 0.45,
    });
    this.baseRing = new THREE.Mesh(ringGeo, ringMat);
    this.baseRing.rotation.x = -Math.PI / 2;
    this.baseRing.position.y = 0.016;
    this.group.add(this.baseRing);

    if (this.isBoss) {
      this.bossAuraLight = new THREE.PointLight(0xfbbf24, 1.45, 2.9, 1.8);
      this.bossAuraLight.position.set(0, 1.15, 0.45);
      this.group.add(this.bossAuraLight);
    }

    this.reset(startX, facing);
  }

  reset(startX: number, facing: 1 | -1, preserveMeter = false): void {
    this.x = startX;
    this.y = 0;
    this.facing = facing;
    this.hp = this.maxHp;
    if (!preserveMeter) {
      this.roastMeter = 0;
    }
    this.guardFatigue = 0;
    this.state = 'idle';
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.activeMove = null;
    this.hasHitCurrentSwing = false;
    this.comboStep = 0;
    this.comboHistory = [];
    this.comboQueue = [];
    this.comboQueueTimer = 0;
    this.activeComboName = null;
    this.activeArmorOverride = false;
    this.activeGuardFatigueGain = undefined;
    this.isUppercutSwing = false;
    this.isLauncherSwing = false;
    this.isSweepSwing = false;
    this.isSpellCastActive = false;
    this.pendingProjectileSpawn = false;
    this.pendingSwingSfx = null;
    this.pendingSpellSpawn = null;
    this.pendingSpellSfx = null;
    this.velocityX = 0;
    this.velocityY = 0;
    this.airMoveVelX = 0;
    this.dashCooldown = 0;
    this.dashPhaseTimer = 0;
    this.armorFlashTimer = 0;
    this.wakeupInvulnTimer = 0;
    this.slowTimer = 0;
    this.bellyTimer = 0;
    this.pendingDelayedSpell = null;
    this.anim.setBellyPulse(0);
    this.wasHeavyHitstun = false;
    this.alternateHit = false;
    this.specialStrikeTriggered = false;
    this.specialFlurrySecondHitDone = false;
    this.bufferedAction = null;
    this.bufferTimer = 0;
    this.isVictoryPose = false;
    this.victoryTurnTimer = 0;
    this.victoryStartYaw = 0;

    this.syncTransform(1);
    this.anim.play('idle', 0, { forceRestart: true });
    this.anim.update(0);
  }

  isAirborne(): boolean {
    return this.y > 0.01 || this.velocityY > 0;
  }

  launchAirborne(vy: number): void {
    this.velocityY = vy;
    this.y = Math.max(this.y, 0.03);
  }

  private getTargetRootYaw(): number {
    if (this.isVictoryPose) {
      return this.facing === 1 ? 0.22 : -0.22;
    }
    const baseYaw = this.facing === 1 ? Math.PI / 2 : -Math.PI / 2;
    const isOpenStance =
      this.state === 'idle' ||
      this.state === 'walk_forward' ||
      this.state === 'walk_back' ||
      this.state === 'block' ||
      this.state === 'dizzy';
    if (!isOpenStance) {
      return baseYaw;
    }
    return this.facing === 1
      ? baseYaw - OPEN_STANCE_YAW_RAD
      : baseYaw + OPEN_STANCE_YAW_RAD;
  }

  private syncTransform(dt = 0): void {
    this.group.position.set(this.x, ARENA_BOUNDS.floorY + this.y, 0);
    // Keep ground ring anchored visually on the arena floor even while jumping
    this.baseRing.position.y = 0.016 - this.y;

    const targetYaw = this.getTargetRootYaw();
    if (dt >= 1 || dt <= 0) {
      this.anim.root.rotation.y = targetYaw;
    } else if (this.isVictoryPose) {
      this.victoryTurnTimer = Math.min(0.2, this.victoryTurnTimer + dt);
      const t = this.victoryTurnTimer / 0.2;
      const smoothT = t * t * (3 - 2 * t);
      this.anim.root.rotation.y = THREE.MathUtils.lerp(
        this.victoryStartYaw,
        targetYaw,
        smoothT,
      );
    } else {
      const alpha = 1 - Math.exp(-16 * dt);
      this.anim.root.rotation.y = THREE.MathUtils.lerp(
        this.anim.root.rotation.y,
        targetYaw,
        alpha,
      );
    }
  }

  canAct(): boolean {
    return (
      this.state === 'idle' ||
      this.state === 'walk_forward' ||
      this.state === 'walk_back' ||
      this.state === 'block'
    );
  }

  hasSuperArmor(): boolean {
    if (this.state === 'special') {
      return this.isSpellCastActive
        ? Boolean((this.activeMove as SpellMoveConfig | null)?.hasSuperArmor)
        : this.config.moves.special.unstoppable;
    }
    if (this.state === 'attack_heavy') {
      return (
        ((this.config.passive.superArmorOnHeavy || Boolean(this.activeMove?.hasSuperArmor)) &&
          !this.isUppercutSwing &&
          !this.isSweepSwing) ||
        this.activeArmorOverride
      );
    }
    return false;
  }

  applySlowDebuff(duration = 3.0): void {
    this.slowTimer = Math.max(this.slowTimer, duration);
  }

  isSlowed(): boolean {
    return this.slowTimer > 0;
  }

  isKnockedDown(): boolean {
    return this.state === 'hitstun' && (this.wasHeavyHitstun || this.y > 0.15);
  }

  setOpponentX(x: number): void {
    this.opponentX = x;
  }

  getAirMoveVelX(): number {
    return this.airMoveVelX;
  }

  /**
   * Orient facing toward the current opponent X coordinate; optionally snaps root yaw immediately.
   */
  faceOpponent(snap = false): void {
    if (this.opponentX !== null) {
      const dx = this.opponentX - this.x;
      if (Math.abs(dx) >= 0.05) {
        this.facing = dx >= 0 ? 1 : -1;
      }
    }
    if (snap) {
      this.syncTransform(1);
    }
  }

  syncPosition(): void {
    this.group.position.set(this.x, ARENA_BOUNDS.floorY + this.y, 0);
    this.baseRing.position.y = 0.016 - this.y;
  }

  setFacing(dir: 1 | -1, snap = false): void {
    if (this.canAct() && !this.isAirborne()) {
      const changed = this.facing !== dir;
      this.facing = dir;
      if (snap && changed) {
        this.syncTransform(1);
      }
    }
  }

  isDashingThrough(): boolean {
    return this.dashPhaseTimer > 0;
  }

  isFirstFlurryHit(): boolean {
    return (
      this.state === 'special' &&
      !this.isSpellCastActive &&
      (this.activeMove as SpecialMoveConfig | null)?.kind === 'flurry' &&
      !this.specialFlurrySecondHitDone
    );
  }

  moveHorizontal(inputDir: -1 | 0 | 1, dt: number): void {
    if (this.isAirborne()) {
      if (this.state !== 'hitstun' && this.state !== 'dizzy' && this.state !== 'knockout' && inputDir !== 0) {
        const targetAirVel = inputDir * Math.max(3.9, this.config.stats.walkForwardSpeed * 1.3);
        const alpha = 1 - Math.exp(-10 * dt);
        this.airMoveVelX = THREE.MathUtils.lerp(this.airMoveVelX, targetAirVel, alpha);
      }
      return;
    }
    if (!this.canAct()) return;
    if (this.dashPhaseTimer > 0) return;

    if (inputDir === 0) {
      if (this.state !== 'idle') {
        this.state = 'idle';
        this.anim.play('idle', 0.12);
      }
      return;
    }

    const isForward = inputDir === this.facing;
    const baseSpeed = isForward
      ? this.config.stats.walkForwardSpeed
      : this.config.stats.walkBackSpeed;
    const speed = baseSpeed * (this.slowTimer > 0 ? 0.68 : 1);

    this.x = THREE.MathUtils.clamp(
      this.x + inputDir * speed * dt,
      ARENA_BOUNDS.minX,
      ARENA_BOUNDS.maxX,
    );

    const nextState: FighterState = isForward ? 'walk_forward' : 'walk_back';
    if (this.state !== nextState) {
      this.state = nextState;
      this.anim.play(isForward ? 'walk_forward' : 'walk_back', 0.12);
    }
  }

  setBlocking(blocking: boolean): void {
    if (!this.canAct() || this.isAirborne()) return;
    if (blocking) {
      if (this.state !== 'block') {
        this.state = 'block';
        this.anim.play('block', 0.12);
      }
    } else if (this.state === 'block') {
      this.state = 'idle';
      this.anim.play('idle', 0.12);
    }
  }

  startJump(dir: -1 | 0 | 1): boolean {
    if (!this.canAct() || this.isAirborne()) return false;
    this.state = 'idle';
    this.dashPhaseTimer = 0;
    this.velocityY = JUMP_VELOCITY;
    this.y = 0.03;
    this.airMoveVelX = dir * Math.max(3.9, this.config.stats.walkForwardSpeed * 1.3);
    this.anim.play('step_back', 0.08, { forceRestart: true, maxDuration: 0.72 });
    return true;
  }

  startDash(dir: -1 | 1): boolean {
    if (!this.canAct() || this.isAirborne() || this.dashCooldown > 0) return false;
    const isBackdash = dir !== this.facing;
    this.dashCooldown = 0.42;
    if (isBackdash) {
      this.velocityX = dir * 9.8;
      this.dashPhaseTimer = 0;
      this.wakeupInvulnTimer = Math.max(this.wakeupInvulnTimer, 0.16);
      this.anim.play('step_back', 0.08, { forceRestart: true, maxDuration: 0.28 });
    } else {
      this.velocityX = dir * 13.8;
      this.dashPhaseTimer = 0.28;
      this.anim.play('run', 0.08, { forceRestart: true, maxDuration: 0.28 });
    }
    return true;
  }

  private bufferInput(action: BufferedAction, duration = 0.18): void {
    this.bufferedAction = action;
    this.bufferTimer = duration;
  }

  private findMatchingComboStep(
    prefix: ComboInputButton[],
    nextInput: ComboInputButton,
  ): { route: ComboRouteConfig; stepSpec: ComboStepSpec; isFinal: boolean } | null {
    if (prefix.length === 0) return null;
    const candidate = [...prefix.slice(1), nextInput];
    for (const route of this.config.combos) {
      if (route.steps.length < candidate.length) continue;
      let matches = true;
      for (let i = 0; i < candidate.length; i++) {
        if (route.steps[i].input !== candidate[i]) {
          matches = false;
          break;
        }
      }
      if (matches) {
        const idx = candidate.length - 1;
        return {
          route,
          stepSpec: route.steps[idx],
          isFinal: idx === route.steps.length - 1,
        };
      }
    }
    return null;
  }

  private enqueueComboInput(nextInput: ComboInputButton): boolean {
    const projectedPrefix = [...this.comboHistory, ...this.comboQueue];
    if (!this.findMatchingComboStep(projectedPrefix, nextInput)) {
      return false;
    }
    if (this.comboQueue.length < 3) {
      this.comboQueue.push(nextInput);
      this.comboQueueTimer = 0.55;
      return true;
    }
    return false;
  }

  getNextComboButtons(): ComboInputButton[] {
    if (this.comboHistory.length === 0) return [];
    const projected = [...this.comboHistory, ...this.comboQueue];
    const options: ComboInputButton[] = [];
    if (this.findMatchingComboStep(projected, 'light')) options.push('light');
    if (this.findMatchingComboStep(projected, 'heavy')) options.push('heavy');
    return options;
  }

  startLightPunch(): boolean {
    if (this.isAirborne()) {
      if (!this.canAct()) return false;
      this.faceOpponent(true);
      const base = this.config.moves.light;
      const move: MoveConfig = {
        ...base,
        name: `Air ${base.name}`,
        damage: base.damage + 2,
        startup: 0.06,
        active: 0.24,
        recovery: 0.18,
        lungeDistance: 0,
      };
      this.state = 'attack_light';
      this.stateTimer = 0;
      this.stateDuration = move.startup + move.active + move.recovery;
      this.activeMove = move;
      this.hasHitCurrentSwing = false;
      this.comboStep = 0;
      this.comboHistory = [];
      this.comboQueue = [];
      this.comboQueueTimer = 0;
      this.activeComboName = null;
      this.activeArmorOverride = false;
      this.activeGuardFatigueGain = undefined;
      this.isUppercutSwing = false;
      this.isLauncherSwing = false;
      this.pendingSwingSfx = 'light';
      this.anim.play('jump_attack', 0.08, { forceRestart: true, maxDuration: this.stateDuration });
      return true;
    }

    if (this.canAct()) {
      this.faceOpponent(true);
      const move = this.config.moves.light;
      this.state = 'attack_light';
      this.stateTimer = 0;
      this.stateDuration = move.startup + move.active + move.recovery;
      this.activeMove = move;
      this.hasHitCurrentSwing = false;
      this.comboStep = 1;
      this.comboHistory = ['light'];
      this.comboQueue = [];
      this.comboQueueTimer = 0;
      this.activeComboName = null;
      this.activeArmorOverride = false;
      this.activeGuardFatigueGain = undefined;
      this.isUppercutSwing = false;
      this.isLauncherSwing = false;
      this.velocityX = 0;
      this.pendingSwingSfx = 'light';
      this.anim.play('punch_light', 0.1, {
        forceRestart: true,
        maxDuration: this.stateDuration,
      });
      return true;
    }

    if (
      (this.state === 'attack_light' || this.state === 'attack_heavy') &&
      !this.isAirborne() &&
      this.enqueueComboInput('light')
    ) {
      return false;
    }

    if (
      this.state === 'attack_light' ||
      this.state === 'attack_heavy' ||
      this.state === 'special' ||
      this.state === 'hitstun'
    ) {
      this.bufferInput('light', 0.18);
    }
    return false;
  }

  private triggerComboStep(nextInput: ComboInputButton): boolean {
    const match = this.findMatchingComboStep(this.comboHistory, nextInput);
    if (!match) return false;

    this.faceOpponent(true);
    const { route, stepSpec, isFinal } = match;
    this.comboHistory = [...this.comboHistory, nextInput];
    this.comboStep = this.comboHistory.length;
    this.state = stepSpec.input === 'heavy' ? 'attack_heavy' : 'attack_light';
    this.stateTimer = 0;
    this.stateDuration = stepSpec.startup + stepSpec.active + stepSpec.recovery;
    this.activeMove = stepSpec;
    this.activeComboName = isFinal ? route.name : null;
    this.hasHitCurrentSwing = false;
    this.isUppercutSwing = false;
    this.isLauncherSwing = Boolean(stepSpec.launchUp);
    this.activeArmorOverride = Boolean(stepSpec.hasSuperArmor);
    this.activeGuardFatigueGain = stepSpec.guardFatigueGain;
    this.bufferedAction = null;
    this.bufferTimer = 0;
    this.pendingSwingSfx = stepSpec.input;

    if (stepSpec.selfLaunchVy) {
      this.launchAirborne(stepSpec.selfLaunchVy);
    }

    this.anim.play(stepSpec.anim, 0.08, {
      forceRestart: true,
      maxDuration: this.stateDuration,
      speed: stepSpec.animSpeed,
    });
    return true;
  }

  startHeavyPunch(): boolean {
    if (this.isAirborne()) {
      if (!this.canAct()) return false;
      this.faceOpponent(true);
      const base = this.config.moves.heavy;
      const move: MoveConfig = {
        ...base,
        name: `Air ${base.name}`,
        damage: Math.max(9, base.damage - 1),
        startup: 0.08,
        active: 0.24,
        recovery: 0.2,
        lungeDistance: 0,
      };
      this.state = 'attack_heavy';
      this.stateTimer = 0;
      this.stateDuration = move.startup + move.active + move.recovery;
      this.activeMove = move;
      this.hasHitCurrentSwing = false;
      this.comboStep = 0;
      this.comboHistory = [];
      this.activeComboName = null;
      this.activeArmorOverride = false;
      this.activeGuardFatigueGain = undefined;
      this.isUppercutSwing = false;
      this.isLauncherSwing = false;
      this.pendingSwingSfx = 'heavy';
      this.anim.play('jump_attack', 0.08, { forceRestart: true, maxDuration: this.stateDuration });
      return true;
    }

    if (this.canAct()) {
      this.faceOpponent(true);
      const move = this.config.moves.heavy;
      this.state = 'attack_heavy';
      this.stateTimer = 0;
      this.stateDuration = move.startup + move.active + move.recovery;
      this.activeMove = move;
      this.hasHitCurrentSwing = false;
      this.comboStep = 0;
      this.comboHistory = [];
      this.activeComboName = null;
      this.activeArmorOverride = false;
      this.activeGuardFatigueGain = undefined;
      this.isUppercutSwing = false;
      this.isLauncherSwing = false;
      this.velocityX = 0;
      this.pendingSwingSfx = 'heavy';
      this.anim.play('punch_heavy', 0.12, {
        forceRestart: true,
        maxDuration: this.stateDuration,
      });
      return true;
    }

    if (
      (this.state === 'attack_light' || this.state === 'attack_heavy') &&
      !this.isAirborne() &&
      this.enqueueComboInput('heavy')
    ) {
      return false;
    }

    if (
      this.state === 'attack_light' ||
      this.state === 'attack_heavy' ||
      this.state === 'special' ||
      this.state === 'hitstun'
    ) {
      this.bufferInput('heavy', 0.18);
    }
    return false;
  }

  startUppercut(): boolean {
    if (this.isAirborne()) return false;
    if (!this.canAct()) {
      this.bufferInput('uppercut', 0.18);
      return false;
    }
    this.faceOpponent(true);
    const base = this.config.moves.heavy;
    const move: MoveConfig = {
      ...base,
      name: 'Patia Uppercut',
      damage: Math.round(base.damage * 1.2),
      startup: 0.14,
      active: 0.15,
      recovery: 0.34,
      range: 1.52,
      lungeDistance: 0.22,
      knockback: 1.45,
      hitStopMs: 56,
      hasSuperArmor: false,
    };
    this.state = 'attack_heavy';
    this.stateTimer = 0;
    this.stateDuration = move.startup + move.active + move.recovery;
    this.activeMove = move;
    this.hasHitCurrentSwing = false;
    this.comboStep = 0;
    this.comboHistory = [];
    this.comboQueue = [];
    this.comboQueueTimer = 0;
    this.activeComboName = null;
    this.activeArmorOverride = false;
    this.activeGuardFatigueGain = undefined;
    this.isUppercutSwing = true;
    this.isLauncherSwing = true;
    this.velocityX = 0;
    this.pendingSwingSfx = 'heavy';
    const animKey =
      this.config.id === 'sidhant' || this.config.id === 'padhy'
        ? 'punch_light'
        : 'punch_heavy';
    this.anim.play(animKey, 0.08, {
      forceRestart: true,
      maxDuration: this.stateDuration,
    });
    return true;
  }

  private clearComboState(): void {
    this.comboStep = 0;
    this.comboHistory = [];
    this.comboQueue = [];
    this.comboQueueTimer = 0;
    this.activeComboName = null;
    this.activeArmorOverride = false;
    this.activeGuardFatigueGain = undefined;
    this.isUppercutSwing = false;
    this.isLauncherSwing = false;
    this.isSweepSwing = false;
    this.isSpellCastActive = false;
    this.pendingDelayedSpell = null;
  }

  startSpell(): boolean {
    if (this.isAirborne()) return false;
    const spell = this.config.moves.spell;
    if (this.roastMeter < spell.meterCost) return false;

    const canSpellCancel =
      (this.state === 'attack_light' || this.state === 'attack_heavy') &&
      this.hasHitCurrentSwing;

    if (!this.canAct() && !canSpellCancel) {
      if (this.state === 'attack_light' || this.state === 'attack_heavy') {
        this.bufferInput('spell', 0.25);
      }
      return false;
    }

    this.faceOpponent(true);
    this.roastMeter = Math.max(0, this.roastMeter - spell.meterCost);
    this.state = 'special';
    this.stateTimer = 0;
    this.stateDuration = spell.startup + spell.active + spell.recovery;
    this.activeMove = spell;
    this.hasHitCurrentSwing = false;
    this.clearComboState();
    this.isSpellCastActive = true;
    this.pendingDelayedSpell = spell.kind;
    this.pendingSpellSfx = spell.kind;
    this.bufferedAction = null;
    this.bufferTimer = 0;
    this.velocityX = spell.kind === 'belly_unleash' ? this.facing * 2.4 : 0;

    if (spell.kind === 'belly_unleash') {
      this.bellyTimer = 0.56;
    }

    this.anim.play('spell_cast', 0.08, {
      forceRestart: true,
      maxDuration: this.stateDuration,
    });
    return true;
  }

  startSweep(): boolean {
    if (this.isAirborne()) return false;
    if (!this.canAct()) {
      this.bufferInput('sweep', 0.18);
      return false;
    }
    this.faceOpponent(true);
    const base = this.config.moves.heavy;
    const move: MoveConfig = {
      ...base,
      name: 'Patia Sweep',
      damage: 10,
      chipDamage: 3,
      startup: 0.14,
      active: 0.18,
      recovery: 0.32,
      range: 1.66,
      lungeDistance: 0.25,
      knockback: 1.05,
      hitStopMs: 50,
      meterGain: 20,
      hasSuperArmor: false,
    };
    this.state = 'attack_heavy';
    this.stateTimer = 0;
    this.stateDuration = move.startup + move.active + move.recovery;
    this.activeMove = move;
    this.hasHitCurrentSwing = false;
    this.clearComboState();
    this.isSweepSwing = true;
    this.activeGuardFatigueGain = 34;
    this.velocityX = 0;
    this.pendingSwingSfx = 'heavy';
    this.anim.play('sweep', 0.08, {
      forceRestart: true,
      maxDuration: this.stateDuration,
    });
    return true;
  }

  startThrow(targetInRange: boolean): 'landed' | 'whiff' | 'busy' {
    if (!this.canAct() || this.isAirborne()) return 'busy';
    this.faceOpponent(true);
    this.state = 'attack_light';
    this.stateTimer = 0;
    this.stateDuration = targetInRange ? 0.34 : 0.38;
    this.activeMove = null;
    this.hasHitCurrentSwing = true;
    this.clearComboState();
    this.velocityX = 0;
    this.pendingSwingSfx = 'light';
    this.anim.play('close_strike', 0.08, {
      forceRestart: true,
      maxDuration: this.stateDuration,
    });
    return targetInRange ? 'landed' : 'whiff';
  }

  startSpecial(): boolean {
    if (this.isAirborne()) return false;
    const special = this.config.moves.special;
    if (this.roastMeter < special.meterCost) return false;

    const canSpecialCancel =
      (this.state === 'attack_light' || this.state === 'attack_heavy') &&
      this.hasHitCurrentSwing;

    if (!this.canAct() && !canSpecialCancel) {
      if (this.state === 'attack_light' || this.state === 'attack_heavy') {
        this.bufferInput('special', 0.25);
      }
      return false;
    }

    this.faceOpponent(true);
    this.roastMeter = Math.max(0, this.roastMeter - special.meterCost);
    this.state = 'special';
    this.stateTimer = 0;
    this.stateDuration = special.startup + special.active + special.recovery;
    this.activeMove = special;
    this.hasHitCurrentSwing = false;
    this.comboStep = 0;
    this.comboHistory = [];
    this.comboQueue = [];
    this.comboQueueTimer = 0;
    this.activeComboName = null;
    this.activeArmorOverride = false;
    this.activeGuardFatigueGain = undefined;
    this.isUppercutSwing = false;
    this.isLauncherSwing = special.kind === 'spin_launcher';
    this.specialStrikeTriggered = false;
    this.specialFlurrySecondHitDone = false;
    this.pendingProjectileSpawn = special.kind === 'projectile';
    this.bufferedAction = null;
    this.bufferTimer = 0;
    this.velocityX = 0;
    this.pendingSwingSfx = 'special';

    if (special.kind === 'projectile') {
      this.anim.play('special_strike', 0.08, {
        forceRestart: true,
        maxDuration: this.stateDuration,
      });
    } else {
      this.anim.play('run', 0.1, {
        forceRestart: true,
      });
    }
    return true;
  }

  triggerFinisherBlow(): void {
    const move = this.config.moves.heavy;
    this.y = 0;
    this.velocityY = 0;
    this.airMoveVelX = 0;
    this.state = 'attack_heavy';
    this.stateTimer = 0;
    this.stateDuration = 0.95;
    this.activeMove = move;
    this.hasHitCurrentSwing = true;
    this.comboStep = 0;
    this.isUppercutSwing = false;
    this.isLauncherSwing = false;
    this.velocityX = this.facing * 0.4;
    this.anim.play('close_strike', 0.12, {
      forceRestart: true,
      speed: 0.95,
    });
  }

  playVictoryDance(): void {
    this.y = 0;
    this.velocityY = 0;
    this.airMoveVelX = 0;
    this.state = 'idle';
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.activeMove = null;
    this.velocityX = 0;
    this.isVictoryPose = true;
    this.victoryTurnTimer = 0;
    this.victoryStartYaw = this.anim.root.rotation.y;
    this.anim.play('victory', 0.22, { forceRestart: true });
  }

  playTaunt(): boolean {
    if (!this.canAct() || this.isAirborne()) return false;
    this.faceOpponent(true);
    this.state = 'attack_light';
    this.stateTimer = 0;
    this.stateDuration = 1.65;
    this.activeMove = null;
    this.hasHitCurrentSwing = true;
    this.velocityX = 0;
    this.anim.play('taunt', 0.12, { forceRestart: true, maxDuration: this.stateDuration });
    return true;
  }

  enterDizzy(): void {
    if (this.state === 'knockout') return;
    this.hp = 0;
    this.y = 0;
    this.velocityY = 0;
    this.airMoveVelX = 0;
    this.state = 'dizzy';
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.activeMove = null;
    this.velocityX = 0;
    this.anim.play('dizzy_idle', 0.12);
  }

  enterKnockout(): void {
    if (this.state === 'knockout') return;
    this.hp = 0;
    this.y = 0;
    this.velocityY = 0;
    this.airMoveVelX = 0;
    this.state = 'knockout';
    this.stateTimer = 0;
    this.stateDuration = 0;
    this.activeMove = null;
    this.velocityX = -this.facing * 2.4;
    this.anim.play('knockout', 0.12, { forceRestart: true });
  }

  getHurtbox(): Box2D {
    const halfW = this.config.stats.hurtboxWidth * 0.5;
    return {
      minX: this.x - halfW,
      maxX: this.x + halfW,
      minY: this.y,
      maxY: this.y + this.config.stats.hurtboxHeight,
    };
  }

  getActiveHitbox(): Box2D | null {
    if (
      !this.activeMove ||
      this.hasHitCurrentSwing ||
      (this.state !== 'attack_light' &&
        this.state !== 'attack_heavy' &&
        this.state !== 'special')
    ) {
      return null;
    }

    if (this.state === 'special' && (this.isSpellCastActive || (this.activeMove as SpecialMoveConfig).kind === 'projectile')) {
      return null;
    }

    const inActiveWindow =
      this.stateTimer >= this.activeMove.startup &&
      this.stateTimer <= this.activeMove.startup + this.activeMove.active;

    if (!inActiveWindow) return null;

    const startX = this.x + this.facing * 0.34;
    const endX = this.x + this.facing * this.activeMove.range;

    return {
      minX: Math.min(startX, endX),
      maxX: Math.max(startX, endX),
      minY: Math.max(0.15, this.y + 0.25),
      maxY: this.y + 1.68,
    };
  }

  getActiveFistPosition(): THREE.Vector3 {
    const out = new THREE.Vector3();
    const handSide = this.state === 'attack_light' ? 'left' : 'right';
    if (this.anim.getHandWorldPosition(handSide, out)) {
      return out;
    }
    return new THREE.Vector3(this.x + this.facing * 0.65, this.y + 1.25, 0);
  }

  receiveThrow(attackerFacing: 1 | -1): HitResult {
    const impactX = this.x - attackerFacing * 0.2;
    const impactY = 1.25;
    const dmg = 11;
    this.hp = Math.max(0, this.hp - dmg);
    this.guardFatigue = 0;
    this.gainMeter(10);
    this.velocityX = attackerFacing * 7.2;
    this.launchAirborne(3.4);
    this.activeMove = null;
    this.hasHitCurrentSwing = false;
    const koTriggered = this.hp <= 0;
    if (!koTriggered && this.state !== 'dizzy') {
      this.state = 'hitstun';
      this.stateTimer = 0;
      this.stateDuration = 0.52;
      this.wasHeavyHitstun = true;
      this.anim.play('hit_head', 0.08, { forceRestart: true, maxDuration: 0.34 });
    }
    return {
      landed: true,
      blocked: false,
      armored: false,
      guardBroken: false,
      damageDealt: dmg,
      koTriggered,
      impactX,
      impactY,
    };
  }

  receiveAttack(
    move: MoveConfig,
    attackerFacing: 1 | -1,
    isHeavyMove = move.knockback >= 1.1,
    options?: { launchUp?: boolean; sweepKnockdown?: boolean; guardFatigueGain?: number },
  ): HitResult {
    const impactX = this.x - attackerFacing * 0.22;
    const impactY = this.y + (this.alternateHit ? 1.38 : 1.05);
    this.alternateHit = !this.alternateHit;

    if (this.state === 'knockout' || this.wakeupInvulnTimer > 0) {
      return {
        landed: false,
        blocked: false,
        armored: false,
        guardBroken: false,
        damageDealt: 0,
        koTriggered: false,
        impactX,
        impactY,
      };
    }

    // Blocking reduces damage to chip damage unless guard breaks
    if (this.state === 'block' && !this.isAirborne()) {
      const fatigueAdd = options?.guardFatigueGain ?? (isHeavyMove ? 38 : 16);
      this.guardFatigue += fatigueAdd;
      const chip = move.chipDamage;
      this.hp = Math.max(0, this.hp - chip);
      this.velocityX = attackerFacing * move.knockback * 2.2;
      this.gainMeter(6);
      const koTriggered = this.hp <= 0;

      if (!koTriggered && this.guardFatigue >= 100) {
        this.guardFatigue = 0;
        this.state = 'hitstun';
        this.stateTimer = 0;
        this.stateDuration = 0.58;
        this.wasHeavyHitstun = true;
        this.anim.play('hit_head', 0.08, { forceRestart: true, maxDuration: 0.34 });
        return {
          landed: true,
          blocked: false,
          armored: false,
          guardBroken: true,
          damageDealt: chip,
          koTriggered,
          impactX,
          impactY,
        };
      }

      return {
        landed: true,
        blocked: true,
        armored: false,
        guardBroken: false,
        damageDealt: chip,
        koTriggered,
        impactX,
        impactY,
      };
    }

    // Passive: Super Armor during Heavy Punch / Armored Special
    if (this.hasSuperArmor()) {
      const armorDmg = Math.max(
        1,
        Math.round(move.damage * this.config.passive.armorDamageMultiplier),
      );
      this.hp = Math.max(0, this.hp - armorDmg);
      this.armorFlashTimer = 0.22;
      this.gainMeter(10);
      const koTriggered = this.hp <= 0;
      return {
        landed: true,
        blocked: false,
        armored: true,
        guardBroken: false,
        damageDealt: armorDmg,
        koTriggered,
        impactX,
        impactY,
      };
    }

    // Unblocked clean hit
    const isHeavyHit = isHeavyMove;
    this.hp = Math.max(0, this.hp - move.damage);
    this.gainMeter(12);
    this.velocityX = attackerFacing * move.knockback * (isHeavyHit ? 3.6 : 2.1);
    this.activeMove = null;
    this.hasHitCurrentSwing = false;
    this.clearComboState();

    if (options?.launchUp) {
      this.launchAirborne(5.1);
    } else if (this.isAirborne()) {
      // Air juggle bounce
      this.launchAirborne(Math.max(this.velocityY, 3.6));
    }

    const koTriggered = this.hp <= 0;
    if (!koTriggered && this.state !== 'dizzy') {
      this.state = 'hitstun';
      this.stateTimer = 0;
      const isSweep = Boolean(options?.sweepKnockdown);
      // Positive hit-advantage on Light hits so dial-a-combos connect cleanly; Sweep forces extended knockdown stagger
      this.stateDuration = isSweep ? 0.84 : isHeavyHit ? 0.54 : 0.38;
      this.wasHeavyHitstun = isHeavyHit || Boolean(options?.launchUp) || isSweep;

      this.anim.play(isHeavyHit || options?.launchUp ? 'hit_head' : 'hit_body', 0.08, {
        forceRestart: true,
        maxDuration: isSweep ? 0.52 : isHeavyHit ? 0.38 : 0.3,
      });
    }

    return {
      landed: true,
      blocked: false,
      armored: false,
      guardBroken: false,
      damageDealt: move.damage,
      koTriggered,
      impactX,
      impactY,
    };
  }

  gainMeter(amount: number): void {
    if (amount <= 0) return;
    const scaled = Math.max(1, Math.round(amount * 0.45 * this.meterGainMultiplier));
    this.roastMeter = Math.min(this.config.stats.maxRoastMeter, this.roastMeter + scaled);
  }

  setMirrorTint(enabled: boolean): void {
    this.anim.setMirrorTint(enabled);
  }

  dispose(): void {
    this.anim.dispose();
    this.baseRing.geometry.dispose();
    (this.baseRing.material as THREE.Material).dispose();
  }

  private executeBufferedAction(): void {
    const next = this.bufferedAction;
    this.bufferedAction = null;
    this.bufferTimer = 0;
    if (!next) return;
    if (next === 'spell') {
      this.startSpell();
    } else if (next === 'special') {
      this.startSpecial();
    } else if (next === 'uppercut') {
      this.startUppercut();
    } else if (next === 'sweep') {
      this.startSweep();
    } else if (next === 'heavy') {
      this.startHeavyPunch();
    } else if (next === 'light') {
      this.startLightPunch();
    }
  }

  update(dt: number): void {
    if (this.slowTimer > 0) {
      this.slowTimer = Math.max(0, this.slowTimer - dt);
    }
    const simStep = this.slowTimer > 0 ? dt * 0.72 : dt;
    const prevTimer = this.stateTimer;
    this.stateTimer += simStep;

    if (this.bellyTimer > 0) {
      this.bellyTimer = Math.max(0, this.bellyTimer - dt);
      const progress = 1 - this.bellyTimer / 0.56;
      const bulge = Math.sin(progress * Math.PI);
      this.anim.setBellyPulse(this.bellyTimer > 0 ? bulge : 0);
    } else {
      this.anim.setBellyPulse(0);
    }

    if (
      this.state === 'special' &&
      this.isSpellCastActive &&
      this.pendingDelayedSpell &&
      this.activeMove &&
      this.stateTimer >= this.activeMove.startup
    ) {
      this.pendingSpellSpawn = this.pendingDelayedSpell;
      this.pendingDelayedSpell = null;
    }
    if (this.wakeupInvulnTimer > 0) {
      this.wakeupInvulnTimer = Math.max(0, this.wakeupInvulnTimer - dt);
    }
    if (this.dashCooldown > 0) {
      this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    }
    if (this.dashPhaseTimer > 0) {
      this.dashPhaseTimer = Math.max(0, this.dashPhaseTimer - dt);
      if (this.dashPhaseTimer === 0 && this.state === 'idle' && !this.isAirborne()) {
        this.anim.play('idle', 0.1);
      }
    }
    if (this.bufferTimer > 0) {
      this.bufferTimer -= dt;
      if (this.bufferTimer <= 0) {
        this.bufferTimer = 0;
        this.bufferedAction = null;
      }
    }
    if (this.comboQueueTimer > 0) {
      this.comboQueueTimer -= dt;
      if (this.comboQueueTimer <= 0) {
        this.comboQueueTimer = 0;
        this.comboQueue = [];
      }
    }
    if (this.state !== 'block' && this.guardFatigue > 0) {
      this.guardFatigue = Math.max(0, this.guardFatigue - 26 * dt);
    }

    // Vertical jump / juggle physics
    if (this.y > 0 || this.velocityY > 0) {
      this.velocityY += GRAVITY * dt;
      this.y += this.velocityY * dt;
      if (Math.abs(this.airMoveVelX) > 0.01) {
        this.x = THREE.MathUtils.clamp(
          this.x + this.airMoveVelX * dt,
          ARENA_BOUNDS.minX,
          ARENA_BOUNDS.maxX,
        );
      }
      if (this.y <= 0) {
        this.y = 0;
        this.velocityY = 0;
        this.airMoveVelX = 0;
        if (this.state === 'attack_light' || this.state === 'attack_heavy') {
          this.state = 'idle';
          this.stateTimer = 0;
          this.stateDuration = 0;
          this.activeMove = null;
          this.hasHitCurrentSwing = false;
          this.faceOpponent(true);
          this.anim.play('idle', 0.1);
        } else if (this.canAct()) {
          this.faceOpponent(true);
          this.anim.play('idle', 0.1);
        } else if (this.state === 'hitstun') {
          this.faceOpponent(true);
        }
      }
    }

    // Forward micro-lunge during startup/active frames of grounded Light & Heavy punches
    if (
      !this.isAirborne() &&
      (this.state === 'attack_light' || this.state === 'attack_heavy') &&
      this.activeMove &&
      this.activeMove.lungeDistance > 0
    ) {
      const lungeWindow = this.activeMove.startup + this.activeMove.active;
      if (prevTimer < lungeWindow && lungeWindow > 0) {
        const clampedDt = Math.min(this.stateTimer, lungeWindow) - prevTimer;
        if (clampedDt > 0) {
          const lungeSpeed = this.activeMove.lungeDistance / lungeWindow;
          this.x = THREE.MathUtils.clamp(
            this.x + this.facing * lungeSpeed * clampedDt,
            ARENA_BOUNDS.minX,
            ARENA_BOUNDS.maxX,
          );
        }
      }
    }

    // Special propulsion & kind-specific triggers
    if (this.state === 'special' && !this.isSpellCastActive) {
      const special = this.config.moves.special;
      if (special.kind !== 'projectile') {
        if (
          this.stateTimer >= special.startup &&
          this.stateTimer <= special.startup + special.dashDuration
        ) {
          this.x = THREE.MathUtils.clamp(
            this.x + this.facing * special.dashSpeed * dt,
            ARENA_BOUNDS.minX,
            ARENA_BOUNDS.maxX,
          );
        }
        if (
          !this.specialStrikeTriggered &&
          this.stateTimer >= special.startup + special.dashDuration * 0.42
        ) {
          this.specialStrikeTriggered = true;
          if (special.kind === 'spin_launcher') {
            this.launchAirborne(4.2);
          }
          this.anim.play('special_strike', 0.1, {
            forceRestart: true,
            maxDuration: Math.max(0.45, this.stateDuration - this.stateTimer),
          });
        }
        // Chatta Rush flurry: re-enable hit mid-active for a crisp 2-hit rushdown!
        if (
          special.kind === 'flurry' &&
          !this.specialFlurrySecondHitDone &&
          this.hasHitCurrentSwing &&
          this.stateTimer >= special.startup + special.active * 0.6
        ) {
          this.specialFlurrySecondHitDone = true;
          this.hasHitCurrentSwing = false;
        }
      }
    }

    // Dial-a-combo & special/spell-cancel transitions during active/recovery frames
    if (!this.isAirborne() && this.activeMove) {
      if (
        (this.state === 'attack_light' || this.state === 'attack_heavy') &&
        this.hasHitCurrentSwing &&
        this.bufferedAction === 'spell' &&
        this.roastMeter >= this.config.moves.spell.meterCost
      ) {
        this.startSpell();
      } else if (
        (this.state === 'attack_light' || this.state === 'attack_heavy') &&
        this.hasHitCurrentSwing &&
        this.bufferedAction === 'special' &&
        this.roastMeter >= this.config.moves.special.meterCost
      ) {
        this.startSpecial();
      } else if (
        (this.state === 'attack_light' || this.state === 'attack_heavy') &&
        this.comboHistory.length > 0 &&
        this.comboQueue.length > 0 &&
        this.stateTimer >= this.activeMove.startup + this.activeMove.active
      ) {
        const nextBtn = this.comboQueue.shift();
        if (nextBtn) {
          this.triggerComboStep(nextBtn);
        }
      }
    }

    // Apply decaying knockback/momentum velocity
    if (Math.abs(this.velocityX) > 0.01) {
      this.x = THREE.MathUtils.clamp(
        this.x + this.velocityX * dt,
        ARENA_BOUNDS.minX,
        ARENA_BOUNDS.maxX,
      );
      const velDecay = this.dashPhaseTimer > 0 ? 6.5 : 9.5;
      this.velocityX *= Math.exp(-velDecay * dt);
    } else {
      this.velocityX = 0;
    }

    // Armor & Bhanga Slow visual feedback on ground ring
    const ringMat = this.baseRing.material as THREE.MeshBasicMaterial;
    if (this.armorFlashTimer > 0) {
      this.armorFlashTimer -= dt;
      ringMat.color.setHex(0xfacc15);
      ringMat.opacity = 0.9;
    } else if (this.slowTimer > 0) {
      ringMat.color.setHex(0x4ade80);
      ringMat.opacity = 0.85;
    } else if (this.hasSuperArmor()) {
      ringMat.color.setHex(0xfbbf24);
      ringMat.opacity = 0.72;
    } else if (this.isBoss) {
      ringMat.color.setHex(0xfacc15);
      ringMat.opacity = 0.78;
    } else {
      ringMat.color.setHex(this.id === 'p1' ? 0xf59e0b : 0xf43f5e);
      ringMat.opacity = 0.45;
    }

    // State timeout transitions
    if (
      (this.state === 'attack_light' ||
        this.state === 'attack_heavy' ||
        this.state === 'special' ||
        this.state === 'hitstun') &&
      this.stateTimer >= this.stateDuration
    ) {
      const recoveringFromHeavyKnockdown = this.state === 'hitstun' && this.wasHeavyHitstun;
      this.state = 'idle';
      this.stateTimer = 0;
      this.stateDuration = 0;
      this.activeMove = null;
      this.hasHitCurrentSwing = false;
      this.clearComboState();
      this.wasHeavyHitstun = false;
      if (recoveringFromHeavyKnockdown) {
        this.wakeupInvulnTimer = 0.35;
      }
      this.faceOpponent(true);
      if (this.bufferedAction && this.bufferTimer > 0) {
        this.executeBufferedAction();
      } else {
        this.anim.play('idle', recoveringFromHeavyKnockdown ? 0.25 : 0.12);
      }
    }

    this.anim.update(simStep);
    this.syncTransform(dt);
  }
}
