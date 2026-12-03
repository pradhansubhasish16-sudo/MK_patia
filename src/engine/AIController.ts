import { ARENA_BOUNDS } from './Arena';
import type { Fighter } from './Fighter';

export type AIDifficulty = 'chill' | 'patia' | 'toxic' | 'brutal';

type PlayerMoveKind = 'light' | 'heavy' | 'sweep' | 'uppercut' | 'special' | 'spell' | 'projectile';

interface AIProfile {
  isBrutal: boolean;
  initialDelay: number;
  blockChance: number;
  blockRange: number;
  blockMinDuration: number;
  blockExtraDuration: number;
  blockCooldown: number;
  specialChance: number;
  fullMeterSpecialChance: number;
  specialCooldown: number;
  lightChance: number;
  heavyChance: number;
  attackCooldownMin: number;
  attackCooldownSpread: number;
  pokeChance: number;
  stepBackCooldown: number;
  approachCooldown: number;
  whiffPunishChance: number;
  idlePauseChance: number;
  comboChainChance: number;
  specialCancelChance: number;
  antiAirChance: number;
  throwMixupChance: number;
  turtleThreshold: number;
  dashPunishChance: number;
  sweepChance: number;
}

const AI_PROFILES: Record<AIDifficulty | 'brutal_boss', AIProfile> = {
  chill: {
    isBrutal: false,
    initialDelay: 0.95,
    blockChance: 0.12,
    blockRange: 1.75,
    blockMinDuration: 0.18,
    blockExtraDuration: 0.1,
    blockCooldown: 0.55,
    specialChance: 0.14,
    fullMeterSpecialChance: 0.22,
    specialCooldown: 0.95,
    lightChance: 0.36,
    heavyChance: 0.22,
    attackCooldownMin: 0.85,
    attackCooldownSpread: 0.48,
    pokeChance: 0.14,
    stepBackCooldown: 0.48,
    approachCooldown: 0.42,
    whiffPunishChance: 0.08,
    idlePauseChance: 0.28,
    comboChainChance: 0.15,
    specialCancelChance: 0,
    antiAirChance: 0.1,
    throwMixupChance: 0.15,
    turtleThreshold: 1.4,
    dashPunishChance: 0,
    sweepChance: 0.1,
  },
  patia: {
    isBrutal: false,
    initialDelay: 0.72,
    blockChance: 0.44,
    blockRange: 2.0,
    blockMinDuration: 0.28,
    blockExtraDuration: 0.18,
    blockCooldown: 0.32,
    specialChance: 0.42,
    fullMeterSpecialChance: 0.55,
    specialCooldown: 0.65,
    lightChance: 0.42,
    heavyChance: 0.3,
    attackCooldownMin: 0.62,
    attackCooldownSpread: 0.32,
    pokeChance: 0.28,
    stepBackCooldown: 0.34,
    approachCooldown: 0.25,
    whiffPunishChance: 0.32,
    idlePauseChance: 0.06,
    comboChainChance: 0.52,
    specialCancelChance: 0.15,
    antiAirChance: 0.3,
    throwMixupChance: 0.42,
    turtleThreshold: 0.78,
    dashPunishChance: 0.2,
    sweepChance: 0.22,
  },
  toxic: {
    isBrutal: false,
    initialDelay: 0.42,
    blockChance: 0.78,
    blockRange: 2.25,
    blockMinDuration: 0.26,
    blockExtraDuration: 0.16,
    blockCooldown: 0.16,
    specialChance: 0.58,
    fullMeterSpecialChance: 0.94,
    specialCooldown: 0.46,
    lightChance: 0.48,
    heavyChance: 0.38,
    attackCooldownMin: 0.34,
    attackCooldownSpread: 0.2,
    pokeChance: 0.52,
    stepBackCooldown: 0.2,
    approachCooldown: 0.14,
    whiffPunishChance: 0.86,
    idlePauseChance: 0,
    comboChainChance: 0.86,
    specialCancelChance: 0.45,
    antiAirChance: 0.55,
    throwMixupChance: 0.75,
    turtleThreshold: 0.65,
    dashPunishChance: 0.45,
    sweepChance: 0.26,
  },
  brutal: {
    isBrutal: true,
    initialDelay: 0.16,
    blockChance: 0.88,
    blockRange: 2.48,
    blockMinDuration: 0.16,
    blockExtraDuration: 0.08,
    blockCooldown: 0.065,
    specialChance: 0.76,
    fullMeterSpecialChance: 0.98,
    specialCooldown: 0.28,
    lightChance: 0.52,
    heavyChance: 0.38,
    attackCooldownMin: 0.065,
    attackCooldownSpread: 0.03,
    pokeChance: 0.78,
    stepBackCooldown: 0.08,
    approachCooldown: 0.07,
    whiffPunishChance: 0.95,
    idlePauseChance: 0,
    comboChainChance: 0.96,
    specialCancelChance: 0.92,
    antiAirChance: 0.92,
    throwMixupChance: 0.85,
    turtleThreshold: 0.42,
    dashPunishChance: 0.88,
    sweepChance: 0.32,
  },
  brutal_boss: {
    isBrutal: true,
    initialDelay: 0.12,
    blockChance: 0.91,
    blockRange: 2.55,
    blockMinDuration: 0.14,
    blockExtraDuration: 0.08,
    blockCooldown: 0.06,
    specialChance: 0.82,
    fullMeterSpecialChance: 1.0,
    specialCooldown: 0.24,
    lightChance: 0.54,
    heavyChance: 0.4,
    attackCooldownMin: 0.06,
    attackCooldownSpread: 0.025,
    pokeChance: 0.84,
    stepBackCooldown: 0.07,
    approachCooldown: 0.06,
    whiffPunishChance: 0.98,
    idlePauseChance: 0,
    comboChainChance: 0.98,
    specialCancelChance: 0.96,
    antiAirChance: 0.95,
    throwMixupChance: 0.9,
    turtleThreshold: 0.36,
    dashPunishChance: 0.92,
    sweepChance: 0.36,
  },
};

export class AIController {
  private difficulty: AIDifficulty = 'patia';
  private bossBoost = false;
  private decisionCooldown = 0;
  private blockTimer = 0;
  private moveIntent: -1 | 0 | 1 = 0;
  private prevPlayerAttacking = false;
  private prevIncomingProjectile = false;
  private whiffPunishTimer = 0;
  private playerBlockDuration = 0;
  private wasPlayerHeavyOrSpecial = false;
  private counterPunishTimer = 0;
  private lastPlayerMoveKind: PlayerMoveKind | null = null;
  private playerRepeatCount = 0;
  private tauntCooldown = 0;
  private wasPlayerKnockedDown = false;
  private lastComboQueuedStep = 0;

  setDifficulty(difficulty: AIDifficulty): void {
    this.difficulty = difficulty;
  }

  getDifficulty(): AIDifficulty {
    return this.difficulty;
  }

  setBossBoost(enabled: boolean): void {
    this.bossBoost = enabled;
  }

  getEffectiveDifficulty(): AIDifficulty {
    if (!this.bossBoost) return this.difficulty;
    if (this.difficulty === 'chill') return 'patia';
    if (this.difficulty === 'patia') return 'toxic';
    return 'brutal';
  }

  private getEffectiveProfile(): AIProfile {
    if (!this.bossBoost) {
      return AI_PROFILES[this.difficulty];
    }
    if (this.difficulty === 'chill') return AI_PROFILES.patia;
    if (this.difficulty === 'patia') return AI_PROFILES.toxic;
    if (this.difficulty === 'toxic') return AI_PROFILES.brutal;
    return AI_PROFILES.brutal_boss;
  }

  reset(): void {
    const profile = this.getEffectiveProfile();
    this.decisionCooldown = profile.initialDelay;
    this.blockTimer = 0;
    this.moveIntent = 0;
    this.prevPlayerAttacking = false;
    this.prevIncomingProjectile = false;
    this.whiffPunishTimer = 0;
    this.playerBlockDuration = 0;
    this.wasPlayerHeavyOrSpecial = false;
    this.counterPunishTimer = 0;
    this.lastPlayerMoveKind = null;
    this.playerRepeatCount = 0;
    this.tauntCooldown = 0;
    this.wasPlayerKnockedDown = false;
    this.lastComboQueuedStep = 0;
  }

  private recordPlayerMove(kind: PlayerMoveKind): void {
    if (this.lastPlayerMoveKind === kind) {
      this.playerRepeatCount += 1;
    } else {
      this.lastPlayerMoveKind = kind;
      this.playerRepeatCount = 1;
    }
  }

  update(
    dt: number,
    ai: Fighter,
    player: Fighter,
    incomingProjectile?: { x: number; vx: number } | null,
  ): {
    usedSpecial: boolean;
    usedSpell: boolean;
    usedAttack: boolean;
    usedThrow: boolean;
    usedTaunt: boolean;
  } {
    let usedSpecial = false;
    let usedSpell = false;
    let usedAttack = false;
    let usedThrow = false;
    let usedTaunt = false;
    const profile = this.getEffectiveProfile();

    if (
      ai.state === 'dizzy' ||
      ai.state === 'knockout' ||
      player.state === 'dizzy' ||
      player.state === 'knockout'
    ) {
      ai.setBlocking(false);
      ai.moveHorizontal(0, dt);
      this.prevPlayerAttacking = false;
      this.whiffPunishTimer = 0;
      this.counterPunishTimer = 0;
      this.playerBlockDuration = 0;
      return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
    }

    if (this.tauntCooldown > 0) {
      this.tauntCooldown = Math.max(0, this.tauntCooldown - dt);
    }

    this.playerBlockDuration = player.state === 'block' ? this.playerBlockDuration + dt : 0;

    const playerAttacking =
      player.state === 'attack_light' ||
      player.state === 'attack_heavy' ||
      player.state === 'special';

    if (playerAttacking && !this.prevPlayerAttacking) {
      const kind: PlayerMoveKind = player.isSweepSwing
        ? 'sweep'
        : player.isUppercutSwing
          ? 'uppercut'
          : player.state === 'special' && player.isSpellCastActive
            ? 'spell'
            : player.state === 'special'
              ? 'special'
              : player.state === 'attack_heavy'
                ? 'heavy'
                : 'light';
      this.recordPlayerMove(kind);
      this.wasPlayerHeavyOrSpecial =
        player.state === 'attack_heavy' || player.state === 'special' || player.isSweepSwing;
    }

    const hasIncomingProj = Boolean(incomingProjectile);
    if (hasIncomingProj && !this.prevIncomingProjectile) {
      this.recordPlayerMove('projectile');
    }
    this.prevIncomingProjectile = hasIncomingProj;

    const playerInRecovery =
      playerAttacking &&
      player.activeMove !== null &&
      player.stateTimer > player.activeMove.startup + player.activeMove.active;

    if ((this.prevPlayerAttacking && !playerAttacking) || playerInRecovery) {
      if (ai.state !== 'hitstun') {
        this.whiffPunishTimer = profile.isBrutal ? 0.34 : 0.28;
        if (this.wasPlayerHeavyOrSpecial) {
          this.counterPunishTimer = profile.isBrutal ? 0.36 : 0.22;
        }
      }
      if (!playerAttacking) {
        this.wasPlayerHeavyOrSpecial = false;
      }
    }
    this.prevPlayerAttacking = playerAttacking;

    if (this.whiffPunishTimer > 0) {
      this.whiffPunishTimer = Math.max(0, this.whiffPunishTimer - dt);
    }
    if (this.counterPunishTimer > 0) {
      this.counterPunishTimer = Math.max(0, this.counterPunishTimer - dt);
    }

    const dx = player.x - ai.x;
    const dist = Math.abs(dx);
    const dirToPlayer: -1 | 1 = dx >= 0 ? 1 : -1;
    const isSharpTier = profile.isBrutal || this.difficulty !== 'chill' || this.bossBoost;

    // 1. Signature combo continuation + Special-cancel on hit confirm
    if (ai.state !== 'attack_light' && ai.state !== 'attack_heavy') {
      this.lastComboQueuedStep = 0;
    }
    const nextComboOptions = ai.getNextComboButtons();
    if (
      isSharpTier &&
      (ai.state === 'attack_light' || ai.state === 'attack_heavy') &&
      ai.hasHitCurrentSwing &&
      ai.activeMove &&
      ai.stateTimer >= ai.activeMove.startup + 0.03
    ) {
      if (ai.comboStep > 0 && nextComboOptions.length > 0 && this.lastComboQueuedStep !== ai.comboStep) {
        this.lastComboQueuedStep = ai.comboStep;
        if (Math.random() < profile.comboChainChance) {
          // Prefer full 3-hit chains when available on Brutal
          const pick =
            profile.isBrutal && nextComboOptions.includes('light') && ai.comboStep === 1
              ? 'light'
              : nextComboOptions[Math.floor(Math.random() * nextComboOptions.length)];
          if (pick === 'light') {
            ai.startLightPunch();
          } else {
            ai.startHeavyPunch();
          }
        }
        return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
      }

      // Special-cancel at the end of a confirmed combo / heavy hit when meter is ready
      if (nextComboOptions.length === 0 && profile.specialCancelChance > 0 && Math.random() < profile.specialCancelChance) {
        const specialCost = ai.config.moves.special.meterCost;
        const spellCost = ai.config.moves.spell.meterCost;
        if (ai.roastMeter >= specialCost && dist <= 3.6 && ai.startSpecial()) {
          usedSpecial = true;
          this.decisionCooldown = profile.specialCooldown;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
        if (ai.roastMeter >= spellCost && dist <= 3.4 && ai.startSpell()) {
          usedSpell = true;
          this.decisionCooldown = profile.specialCooldown;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
      }
    }

    if (!ai.canAct()) {
      return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
    }

    // 2. Aerial follow-ups when jumping over opponent
    if (ai.isAirborne() && isSharpTier && dist <= 1.95 && Math.abs(ai.y - player.y) <= 1.3) {
      if (Math.random() < (profile.isBrutal ? 0.92 : this.difficulty === 'toxic' ? 0.65 : 0.35)) {
        if (Math.random() < 0.6 ? ai.startHeavyPunch() : ai.startLightPunch()) {
          usedAttack = true;
        }
      }
      return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
    }

    // 3. Anti-spam projectile evasion / jump-in punish
    const spammingProjectile =
      profile.isBrutal &&
      this.playerRepeatCount >= 2 &&
      (this.lastPlayerMoveKind === 'projectile' ||
        this.lastPlayerMoveKind === 'special' ||
        this.lastPlayerMoveKind === 'spell');

    if (
      incomingProjectile &&
      isSharpTier &&
      !ai.isAirborne() &&
      Math.abs(incomingProjectile.x - ai.x) < (profile.isBrutal ? 2.7 : 2.25) &&
      Math.sign(ai.x - incomingProjectile.x) === Math.sign(incomingProjectile.vx)
    ) {
      const evadeProb = spammingProjectile ? 0.95 : profile.isBrutal ? 0.9 : this.difficulty === 'toxic' ? 0.78 : 0.45;
      if (Math.random() < evadeProb) {
        if (spammingProjectile && dist <= 3.9 && Math.random() < 0.42 && ai.startDash(dirToPlayer)) {
          this.decisionCooldown = 0.08;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
        if (ai.startJump(dirToPlayer)) {
          this.decisionCooldown = profile.isBrutal ? 0.09 : 0.24;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
      }
    }

    // 4. Reactive high/low blocking & instant counter-punish window
    if (this.blockTimer > 0) {
      this.blockTimer -= dt;
      if (
        (this.counterPunishTimer > 0 || (this.whiffPunishTimer > 0 && profile.whiffPunishChance > 0.6)) &&
        !playerAttacking
      ) {
        this.blockTimer = 0;
        ai.setBlocking(false);
      } else {
        ai.setBlocking(true);
        return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
      }
    }
    ai.setBlocking(false);

    if (playerAttacking && !playerInRecovery && dist < profile.blockRange && this.decisionCooldown <= 0.09) {
      const isSpamMelee = profile.isBrutal && this.playerRepeatCount >= 2;
      const sweepBoost = profile.isBrutal && player.isSweepSwing ? 0.93 : 0;
      const effectiveBlockChance = Math.max(
        profile.blockChance,
        sweepBoost,
        isSpamMelee ? 0.95 : 0,
      );
      if (Math.random() < effectiveBlockChance) {
        this.blockTimer = profile.blockMinDuration + Math.random() * profile.blockExtraDuration;
        ai.setBlocking(true);
        this.decisionCooldown = profile.blockCooldown;
        return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
      }
    }

    // 5. Brutal fast wake-up triggers for anti-air, counter-punish & whiff punish
    if (profile.isBrutal) {
      if (player.isAirborne() && player.y > 0.28 && dist <= 2.25) {
        this.decisionCooldown = Math.min(this.decisionCooldown, 0.04);
      } else if (this.counterPunishTimer > 0 && dist <= 3.8) {
        this.decisionCooldown = 0;
      } else if (this.whiffPunishTimer > 0 && dist <= 4.3 && Math.random() < profile.whiffPunishChance) {
        this.decisionCooldown = Math.min(this.decisionCooldown, 0.05);
      }
    } else if (
      this.whiffPunishTimer > 0 &&
      dist <= 4.3 &&
      Math.random() < profile.whiffPunishChance &&
      this.decisionCooldown <= 0.18
    ) {
      this.decisionCooldown = 0;
    }

    this.decisionCooldown -= dt;

    if (this.decisionCooldown <= 0) {
      // 5a. Anti-air punishment (Uppercut or anti-air Special)
      if (
        player.isAirborne() &&
        player.y > 0.28 &&
        dist <= 2.25 &&
        isSharpTier &&
        Math.random() < profile.antiAirChance
      ) {
        if (dist <= 1.78 && ai.startUppercut()) {
          usedAttack = true;
          this.whiffPunishTimer = 0;
          this.counterPunishTimer = 0;
          this.decisionCooldown = profile.attackCooldownMin + (profile.isBrutal ? 0.04 : 0.24);
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
        if (
          profile.isBrutal &&
          ai.roastMeter >= ai.config.moves.special.meterCost &&
          ai.config.moves.special.kind !== 'projectile' &&
          ai.startSpecial()
        ) {
          usedSpecial = true;
          this.whiffPunishTimer = 0;
          this.counterPunishTimer = 0;
          this.decisionCooldown = profile.specialCooldown;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
      }

      // 5b. Merciless disrespect taunt & Okizeme pressure when player is knocked down
      const playerKnockedDown = player.isKnockedDown();
      if (playerKnockedDown && !this.wasPlayerKnockedDown && profile.isBrutal) {
        const hpLead = ai.hp / ai.maxHp - player.hp / player.maxHp;
        if (
          hpLead > 0.5 &&
          this.tauntCooldown <= 0 &&
          dist >= 1.55 &&
          Math.random() < 0.4 &&
          ai.playTaunt()
        ) {
          usedTaunt = true;
          this.tauntCooldown = 8.0;
          this.wasPlayerKnockedDown = true;
          this.decisionCooldown = 0.25;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
      }
      this.wasPlayerKnockedDown = playerKnockedDown;

      if (profile.isBrutal && playerKnockedDown) {
        if (dist > 1.45) {
          if (dist >= 1.85 && Math.random() < 0.72 && ai.startDash(dirToPlayer)) {
            this.decisionCooldown = 0.08;
            return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
          }
          this.moveIntent = dirToPlayer;
          this.decisionCooldown = 0.07;
          ai.moveHorizontal(this.moveIntent, dt);
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
      }

      // 5c. Close-range throw mixup vs blocking/turtling player
      if (
        this.playerBlockDuration >= profile.turtleThreshold &&
        dist <= 1.72 &&
        Math.random() < profile.throwMixupChance
      ) {
        usedThrow = true;
        this.playerBlockDuration = 0;
        this.decisionCooldown = profile.attackCooldownMin + (profile.isBrutal ? 0.09 : 0.28);
        return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
      }

      // 5d. Whiff / Blocked Heavy counter-punish: dash in to combo or punish directly
      if ((this.counterPunishTimer > 0 || this.whiffPunishTimer > 0) && profile.isBrutal) {
        if (dist > 1.62 && dist <= 3.7 && Math.random() < profile.dashPunishChance && ai.startDash(dirToPlayer)) {
          this.decisionCooldown = 0.075;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
        if (dist <= 1.62 && ai.startLightPunch()) {
          usedAttack = true;
          this.whiffPunishTimer = 0;
          this.counterPunishTimer = 0;
          this.decisionCooldown = profile.attackCooldownMin;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
      }

      // 5e. Spells & Specials when Roast Meter is available
      const spellCost = ai.config.moves.spell.meterCost;
      const spellMaxDist = ai.config.moves.spell.kind === 'belly_unleash' ? 2.8 : 6.8;
      if (
        ai.roastMeter >= spellCost &&
        dist >= 1.2 &&
        dist <= spellMaxDist &&
        Math.random() < profile.specialChance * (profile.isBrutal ? 0.65 : 0.52)
      ) {
        if (ai.startSpell()) {
          usedSpell = true;
          this.whiffPunishTimer = 0;
          this.counterPunishTimer = 0;
          this.decisionCooldown = profile.specialCooldown;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
      }

      const meterCost = ai.config.moves.special.meterCost;
      const atFullMeter = ai.roastMeter >= ai.config.stats.maxRoastMeter;
      const specialProb = atFullMeter ? profile.fullMeterSpecialChance : profile.specialChance;
      const maxSpecialDist = ai.config.moves.special.kind === 'projectile' ? 7.5 : 4.3;

      if (
        ai.roastMeter >= meterCost &&
        dist >= 1.15 &&
        dist <= maxSpecialDist &&
        Math.random() < specialProb
      ) {
        if (ai.startSpecial()) {
          usedSpecial = true;
          this.whiffPunishTimer = 0;
          this.counterPunishTimer = 0;
          this.decisionCooldown = profile.specialCooldown;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
      }

      // 5f. Neutral / Close-range offense & spacing
      if (profile.idlePauseChance > 0 && Math.random() < profile.idlePauseChance) {
        this.moveIntent = 0;
        this.decisionCooldown = 0.35 + Math.random() * 0.25;
      } else if (dist <= 1.58) {
        const roll = Math.random();
        if (roll < profile.lightChance) {
          if (ai.startLightPunch()) {
            usedAttack = true;
            this.whiffPunishTimer = 0;
            this.counterPunishTimer = 0;
            this.decisionCooldown =
              profile.attackCooldownMin + Math.random() * profile.attackCooldownSpread;
            return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
          }
        } else if (roll < profile.lightChance + profile.heavyChance) {
          const useSweep = isSharpTier && dist <= 1.66 && Math.random() < profile.sweepChance;
          const attacked = useSweep ? ai.startSweep() : ai.startHeavyPunch();
          if (attacked) {
            usedAttack = true;
            this.whiffPunishTimer = 0;
            this.counterPunishTimer = 0;
            this.decisionCooldown =
              profile.attackCooldownMin + (profile.isBrutal ? 0.05 : 0.16) + Math.random() * profile.attackCooldownSpread;
            return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
          }
        } else {
          // Brutal stays relentlessly inside pocket rather than stepping away needlessly
          const cornered =
            (dirToPlayer === 1 && ai.x < ARENA_BOUNDS.minX + 1.1) ||
            (dirToPlayer === -1 && ai.x > ARENA_BOUNDS.maxX - 1.1);
          this.moveIntent = cornered || profile.isBrutal ? dirToPlayer : dirToPlayer === 1 ? -1 : 1;
          this.decisionCooldown = profile.stepBackCooldown;
        }
      } else if (dist <= 2.1) {
        if (Math.random() < profile.pokeChance && ai.startHeavyPunch()) {
          usedAttack = true;
          this.whiffPunishTimer = 0;
          this.counterPunishTimer = 0;
          this.decisionCooldown = profile.attackCooldownMin + (profile.isBrutal ? 0.06 : 0.18);
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
        if (profile.isBrutal && dist > 1.75 && Math.random() < 0.45 && ai.startDash(dirToPlayer)) {
          this.decisionCooldown = 0.075;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
        this.moveIntent = dirToPlayer;
        this.decisionCooldown = profile.approachCooldown;
      } else {
        if (profile.isBrutal && dist > 2.4 && Math.random() < 0.62 && ai.startDash(dirToPlayer)) {
          this.decisionCooldown = 0.085;
          return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
        }
        this.moveIntent = dirToPlayer;
        this.decisionCooldown = profile.approachCooldown;
      }
    }

    ai.moveHorizontal(this.moveIntent, dt);
    return { usedSpecial, usedSpell, usedAttack, usedThrow, usedTaunt };
  }
}
