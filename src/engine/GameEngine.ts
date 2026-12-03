import * as THREE from 'three';
import {
  ARENAS,
  getArenaConfig,
  getTowerArenaId,
  resolveArenaChoice,
  type ArenaId,
  type ArenaSelectChoice,
} from '../data/arenas';
import {
  FIGHTER_ROSTER,
  getFighterConfig,
  type MoveConfig,
  type SpellKind,
} from '../data/fighters';
import { uiSfx } from '../audio/uiSfx';
import { arcadeBgm } from '../audio/bgm';
import { AIController, type AIDifficulty } from './AIController';
import {
  AnimationController,
  loadFighterAssets,
  preloadRosterAssets,
  type LoadedFighterAssets,
} from './AnimationController';
import { Arena, ARENA_BOUNDS } from './Arena';
import { CameraController } from './CameraController';
import { isMobileViewport } from '../utils/device';
import { Fighter, type Box2D } from './Fighter';
import { SoundFX, resolveRoastPairKey } from './SoundFX';
import { VFXManager } from './VFXManager';
import {
  ArcadeScreens,
  type GameFlowState,
  type GameMode,
  type SelectRenderState,
} from '../ui/ArcadeScreens';
import {
  HUD,
  type PostActionMode,
  type TouchInputAction,
} from '../ui/HUD';

type MatchPhase = 'loading' | 'fighting' | 'round_over' | 'finish_him' | 'roastality' | 'ended';

interface ActiveProjectile {
  ownerId: 'p1' | 'p2';
  kind: 'special' | SpellKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  traveled: number;
  maxRangeTravel?: number;
  radius: number;
  damage: number;
  chipDamage: number;
  hitStopMs: number;
  meterGain: number;
  moveName: string;
  moveConfig: MoveConfig;
  guardFatigueGain?: number;
  applySlow?: boolean;
  mesh: THREE.Group;
}

const MAX_SEPARATION = 6.8;
const ROUND_TIME_SECONDS = 99;
const ROUNDS_TO_WIN = 2;
const TOWER_LADDER_DURATION = 2.2;
const VS_SPLASH_DURATION = 1.8;

function shuffleIds(ids: string[]): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function boxesOverlap(a: Box2D, b: Box2D): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

export class GameEngine {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly arena: Arena;
  private readonly cameraController: CameraController;
  private readonly vfx: VFXManager;
  private readonly sfx = new SoundFX();
  private readonly ai = new AIController();
  private readonly hud: HUD;
  private readonly arcadeScreens: ArcadeScreens;

  private readonly previewGroup = new THREE.Group();
  private readonly previewRigs = new Map<string, AnimationController>();
  private readonly assetsCache = new Map<string, LoadedFighterAssets>();

  private flowState: GameFlowState = 'TITLE';
  private gameMode: GameMode = 'tower';
  private difficulty: AIDifficulty = 'patia';
  private selectedArenaChoice: ArenaSelectChoice = 'patia_arena';
  private activeArenaId: ArenaId = 'patia_arena';
  private roastSubtitles: Record<string, string> = {};
  private activeRoastSubtitle = '';

  private towerOpponents: string[] = [];
  private towerStageIndex = 0;
  private towerStartTimeMs = 0;
  private towerClearTimeMs = 0;
  private towerLadderStartMs = 0;

  private titleLeftRig: AnimationController | null = null;
  private titleRightRig: AnimationController | null = null;
  private titleActionTimer = 0;

  private selectState: SelectRenderState = {
    mode: 'tower',
    difficulty: 'patia',
    p1CursorIndex: 0,
    p2CursorIndex: 1,
    p1FighterId: FIGHTER_ROSTER[0].id,
    p2FighterId: FIGHTER_ROSTER[1].id,
    p1Locked: false,
    p2Locked: false,
    p1JustLocked: false,
    p2JustLocked: false,
    selectedArenaChoice: 'patia_arena',
  };
  private selectAutoAdvanceTimer = 0;

  private vsStartTimeMs = 0;
  private vsMatchReady = false;

  private p1FighterId = 'sidhant';
  private p2FighterId = 'arijit';
  private p1: Fighter | null = null;
  private p2: Fighter | null = null;
  private isSwappingMatchup = false;
  private isMoveListOpen = false;

  private phase: MatchPhase = 'loading';
  private roundTimer = ROUND_TIME_SECONDS;
  private p1Rounds = 0;
  private p2Rounds = 0;
  private currentRound = 1;
  private roundTransitionEndMs = 0;
  private hitStopTimer = 0;
  private timeScale = 1;
  private bannerHideTimer = 0;
  private aiRoastalityTimer = 0;
  private roastalityElapsed = 0;
  private roastalityImpactDone = false;

  private readonly keysDown = new Set<string>();
  private readonly touchState = { left: false, right: false, block: false };
  private projectiles: ActiveProjectile[] = [];
  private p1ComboCount = 0;
  private p2ComboCount = 0;
  private lastTapP1: { dir: -1 | 1; timeMs: number } | null = null;
  private lastTapP2: { dir: -1 | 1; timeMs: number } | null = null;
  private lastTouchTapP1: { dir: -1 | 1; timeMs: number } | null = null;
  private lastTimestamp = 0;
  private animFrameId = 0;
  private dashTrailTimer = 0;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.applyRendererPixelRatio();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;

    this.scene = new THREE.Scene();
    this.arena = new Arena(this.scene);
    this.scene.add(this.previewGroup);

    this.cameraController = new CameraController(window.innerWidth / window.innerHeight);
    this.vfx = new VFXManager(this.scene);

    this.sfx.setRoastDuckHandler((ducked) => {
      if (this.phase === 'roastality' || this.flowState === 'POST_MATCH') {
        arcadeBgm.setDucked(ducked);
        this.sfx.setBgmDucked(ducked);
      }
    });

    this.hud = new HUD(hudRoot, {
      onRematch: () => this.restartMatch(),
      onNextChallenger: () => this.handleNextChallenger(),
      onCharacterSelect: () => this.enterCharacterSelect(this.gameMode),
      onToggleMoveList: () => this.setMoveListOpen(!this.isMoveListOpen),
      onCloseMoveList: () => this.setMoveListOpen(false),
      onTouchInput: (action, pressed) => this.handleTouchInput(action, pressed),
    });

    this.arcadeScreens = new ArcadeScreens(hudRoot, {
      onSelectMode: (mode) => {
        this.sfx.unlock();
        uiSfx.unlock();
        arcadeBgm.unlock();
        uiSfx.playConfirm();
        this.enterCharacterSelect(mode);
      },
      onSelectDifficulty: (diff) => {
        this.sfx.unlock();
        uiSfx.unlock();
        uiSfx.playHover();
        this.setDifficulty(diff);
      },
      onCycleArena: (delta) => {
        this.sfx.unlock();
        uiSfx.unlock();
        uiSfx.playHover();
        this.cycleArenaSelection(delta);
      },
      onToggleRandomArena: () => {
        this.sfx.unlock();
        uiSfx.unlock();
        uiSfx.playHover();
        this.toggleRandomArenaSelection();
      },
      onSelectHover: (slot, idx) => this.handleSelectHover(slot, idx),
      onSelectCardClick: (idx) => {
        this.sfx.unlock();
        this.handleSelectCardClick(idx);
      },
      onOpenSelectMoves: () => {
        this.sfx.unlock();
        uiSfx.playHover();
        this.setMoveListOpen(!this.isMoveListOpen);
      },
      onFightStartClick: () => {
        this.sfx.unlock();
        uiSfx.playConfirm();
        if (this.gameMode === 'tower') {
          this.beginTowerRun();
        } else {
          this.beginVsSplash();
        }
      },
      onBackToTitle: () => {
        this.sfx.unlock();
        uiSfx.playBack();
        this.enterTitleScreen();
      },
      onToggleMute: () => {
        const muted = uiSfx.toggleMute();
        this.sfx.setMuted(muted);
        arcadeBgm.setMuted(muted);
        this.sfx.unlock();
        return muted;
      },
      onTitleHover: () => uiSfx.playHover(),
      onChampionNewRun: () => {
        this.sfx.unlock();
        uiSfx.playConfirm();
        this.beginTowerRun();
      },
      onChampionCharSelect: () => {
        this.sfx.unlock();
        uiSfx.playBack();
        this.enterCharacterSelect('tower');
      },
      onChampionTitle: () => {
        this.sfx.unlock();
        uiSfx.playBack();
        this.enterTitleScreen();
      },
    });

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('pointerdown', this.handlePointerDown);

    (window as unknown as Record<string, unknown>).__mkPatia = this;
  }

  private handleWindowBlur = (): void => {
    this.keysDown.clear();
    this.touchState.left = false;
    this.touchState.right = false;
    this.touchState.block = false;
  };

  private handlePointerDown = (): void => {
    this.sfx.unlock();
    uiSfx.unlock();
    arcadeBgm.unlock();
  };

  private playCombatBgm(): void {
    // Intentionally skip fight BGM MP3/synth loop so combat SFX & Odia roasts stay loud and crisp
    arcadeBgm.setTrack('none');
    arcadeBgm.setDucked(false);
    this.sfx.fadeOutBgm(350);
  }

  private playVictoryBgm(): void {
    arcadeBgm.setTrack('none');
    this.sfx.playBgm('victory', () => arcadeBgm.setTrack('victory'));
  }

  private isCpuMode(): boolean {
    return this.gameMode === 'tower' || this.gameMode === 'quick';
  }

  private isTowerFinalBoss(): boolean {
    return this.gameMode === 'tower' && this.towerStageIndex === 3;
  }

  private setDifficulty(diff: AIDifficulty): void {
    this.difficulty = diff;
    this.ai.setDifficulty(diff);
    this.selectState.difficulty = diff;
    if (this.flowState === 'SELECT') {
      this.arcadeScreens.renderSelect(this.selectState);
    }
  }

  private async loadRoastSubtitles(): Promise<void> {
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}assets/audio/roasts/subtitles.json`);
      if (!res.ok) return;
      const data = (await res.json()) as unknown;
      if (data && typeof data === 'object') {
        this.roastSubtitles = data as Record<string, string>;
      }
    } catch {
      // Graceful fallback to fighter roastLines if subtitles.json is unavailable
    }
  }

  async init(): Promise<void> {
    this.hud.setVisible(false);
    this.hud.setLoading(true, 'Loading MK Patia Arena & Kombtants...');

    await Promise.all([
      preloadRosterAssets(FIGHTER_ROSTER),
      this.loadRoastSubtitles(),
    ]);
    await Promise.all(
      FIGHTER_ROSTER.map(async (cfg) => {
        const assets = await loadFighterAssets(cfg);
        this.assetsCache.set(cfg.id, assets);
      }),
    );

    this.hud.setLoading(false);
    this.enterTitleScreen();

    this.lastTimestamp = performance.now();
    this.animFrameId = requestAnimationFrame(this.loop);
  }

  private getOrCreatePreviewRig(slot: 'p1' | 'p2', fighterId: string): AnimationController {
    const key = `${slot}:${fighterId}`;
    const existing = this.previewRigs.get(key);
    if (existing) return existing;

    const cfg = getFighterConfig(fighterId);
    const assets = this.assetsCache.get(fighterId);
    if (!assets) {
      throw new Error(`Assets not preloaded for ${fighterId}`);
    }
    const rig = new AnimationController(assets, {
      targetHeight: cfg.targetHeight,
      isMirrorTint: false,
    });
    this.previewRigs.set(key, rig);
    return rig;
  }

  private clearPreviewGroup(): void {
    while (this.previewGroup.children.length > 0) {
      this.previewGroup.remove(this.previewGroup.children[0]);
    }
  }

  private clearProjectiles(): void {
    for (const proj of this.projectiles) {
      this.scene.remove(proj.mesh);
      this.vfx.disposeObject3D(proj.mesh);
    }
    this.projectiles = [];
  }

  private clearCombatFighters(): void {
    this.clearProjectiles();
    if (this.p1) {
      this.scene.remove(this.p1.group);
      this.p1.dispose();
      this.p1 = null;
    }
    if (this.p2) {
      this.scene.remove(this.p2.group);
      this.p2.dispose();
      this.p2 = null;
    }
  }

  private applyRendererPixelRatio(): void {
    const cap = isMobileViewport() ? 1.35 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cap));
  }

  private setMoveListOpen(open: boolean): void {
    if (
      open &&
      this.flowState !== 'FIGHT' &&
      this.flowState !== 'POST_MATCH' &&
      this.flowState !== 'SELECT'
    ) {
      return;
    }
    this.keysDown.clear();
    this.touchState.left = false;
    this.touchState.right = false;
    this.touchState.block = false;
    this.isMoveListOpen = open;

    if (!open) {
      this.hud.closeMoveList();
      if (this.flowState === 'SELECT') {
        this.hud.setVisible(false);
      }
      return;
    }

    const p1Cfg = this.p1?.config ?? getFighterConfig(this.selectState.p1FighterId);
    const p2Cfg = this.p2?.config ?? getFighterConfig(this.selectState.p2FighterId);
    const modeLabel =
      this.gameMode === 'tower'
        ? `PATIA TOWER · STAGE ${this.towerStageIndex + 1}/4 (${this.difficulty.toUpperCase()})`
        : this.gameMode === 'quick'
          ? `QUICK MATCH · ${this.difficulty.toUpperCase()}`
          : '2P LOCAL VERSUS';
    if (this.flowState === 'SELECT') {
      this.hud.setVisible(true, true);
    }
    this.hud.openMoveList(p1Cfg, p2Cfg, this.gameMode === 'versus', modeLabel);
  }

  enterTitleScreen(): void {
    this.setMoveListOpen(false);
    this.sfx.stopRoast();
    this.sfx.stopBgmImmediate(true);
    this.clearCombatFighters();
    this.clearPreviewGroup();
    arcadeBgm.setTrack('none');
    this.hud.hideBanner();
    this.hud.setVisible(false);
    this.selectAutoAdvanceTimer = 0;

    this.flowState = 'TITLE';
    this.phase = 'loading';
    this.activeArenaId = 'patia_arena';
    this.arena.setArena('patia_arena');
    this.arcadeScreens.setFlowState('TITLE');
    this.cameraController.setMode('title_orbit', true);

    // Pick two random fighters to shadow-box/idle framing the left & right sides of the logo
    const idxA = Math.floor(Math.random() * FIGHTER_ROSTER.length);
    const idxB = (idxA + 1 + Math.floor(Math.random() * (FIGHTER_ROSTER.length - 1))) % FIGHTER_ROSTER.length;
    const rigA = this.getOrCreatePreviewRig('p1', FIGHTER_ROSTER[idxA].id);
    const rigB = this.getOrCreatePreviewRig('p2', FIGHTER_ROSTER[idxB].id);

    rigA.setMirrorTint(false);
    rigB.setMirrorTint(false);
    rigA.root.position.set(-2.15, ARENA_BOUNDS.floorY, 0.25);
    rigA.root.rotation.y = 0.48;
    rigB.root.position.set(2.15, ARENA_BOUNDS.floorY, 0.25);
    rigB.root.rotation.y = -0.48;

    rigA.play('idle', 0, { forceRestart: true });
    rigB.play('idle', 0, { forceRestart: true });

    this.titleLeftRig = rigA;
    this.titleRightRig = rigB;
    this.titleActionTimer = 1.8;

    this.previewGroup.visible = true;
    this.previewGroup.add(rigA.root);
    this.previewGroup.add(rigB.root);
  }

  enterCharacterSelect(mode: GameMode = this.gameMode): void {
    this.setMoveListOpen(false);
    this.sfx.stopRoast();
    this.clearCombatFighters();
    arcadeBgm.setTrack('none');
    this.sfx.playBgm('menu');
    this.hud.hideBanner();
    this.hud.setVisible(false);
    this.gameMode = mode;
    this.flowState = 'SELECT';
    this.phase = 'loading';
    this.selectAutoAdvanceTimer = 0;

    const p1Idx = Math.max(0, FIGHTER_ROSTER.findIndex((f) => f.id === this.p1FighterId));
    let p2Idx = Math.max(0, FIGHTER_ROSTER.findIndex((f) => f.id === this.p2FighterId));
    if (mode === 'tower' && p2Idx === p1Idx) {
      p2Idx = (p1Idx + 1) % FIGHTER_ROSTER.length;
    }

    this.selectState = {
      mode,
      difficulty: this.difficulty,
      p1CursorIndex: p1Idx,
      p2CursorIndex: p2Idx,
      p1FighterId: FIGHTER_ROSTER[p1Idx].id,
      p2FighterId: FIGHTER_ROSTER[p2Idx].id,
      p1Locked: false,
      p2Locked: false,
      p1JustLocked: false,
      p2JustLocked: false,
      selectedArenaChoice: this.selectedArenaChoice,
    };

    const previewArenaId =
      mode === 'tower'
        ? getTowerArenaId(0)
        : this.selectedArenaChoice === 'random'
          ? this.activeArenaId
          : this.selectedArenaChoice;
    this.activeArenaId = previewArenaId;
    this.arena.setArena(previewArenaId);

    this.arcadeScreens.setFlowState('SELECT');
    this.cameraController.setMode('select', true);
    this.syncSelectPreviews();
    this.arcadeScreens.renderSelect(this.selectState);
  }

  public setArena(arenaId: ArenaId): void {
    this.activeArenaId = arenaId;
    if (this.selectedArenaChoice !== 'random') {
      this.selectedArenaChoice = arenaId;
      this.selectState.selectedArenaChoice = arenaId;
    }
    this.arena.setArena(arenaId);
    if (this.flowState === 'SELECT') {
      this.arcadeScreens.renderSelect(this.selectState);
    }
  }

  private cycleArenaSelection(delta: number): void {
    const baseId: ArenaId =
      this.selectedArenaChoice === 'random' ? this.activeArenaId : this.selectedArenaChoice;
    const currentIdx = Math.max(0, ARENAS.findIndex((a) => a.id === baseId));
    const nextIdx = (currentIdx + delta + ARENAS.length) % ARENAS.length;
    const nextId = ARENAS[nextIdx].id;
    this.selectedArenaChoice = nextId;
    this.activeArenaId = nextId;
    this.selectState.selectedArenaChoice = nextId;
    if (this.flowState === 'SELECT') {
      this.arena.setArena(nextId);
      this.arcadeScreens.renderSelect(this.selectState);
    }
  }

  private toggleRandomArenaSelection(): void {
    if (this.selectedArenaChoice === 'random') {
      this.selectedArenaChoice = this.activeArenaId;
    } else {
      this.selectedArenaChoice = 'random';
    }
    this.selectState.selectedArenaChoice = this.selectedArenaChoice;
    if (this.flowState === 'SELECT') {
      this.arcadeScreens.renderSelect(this.selectState);
    }
  }

  private syncSelectPreviews(confirmSlot?: 'p1' | 'p2'): void {
    this.clearPreviewGroup();
    this.previewGroup.visible = true;

    const rig1 = this.getOrCreatePreviewRig('p1', this.selectState.p1FighterId);
    const rig2 = this.getOrCreatePreviewRig('p2', this.selectState.p2FighterId);

    const isMirror =
      this.selectState.p1Locked &&
      this.selectState.p1FighterId === this.selectState.p2FighterId;
    rig1.setMirrorTint(false);
    rig2.setMirrorTint(isMirror);

    rig1.root.position.set(-0.78, ARENA_BOUNDS.floorY, 0.25);
    rig1.root.rotation.y = 0.36;
    rig2.root.position.set(0.78, ARENA_BOUNDS.floorY, 0.25);
    rig2.root.rotation.y = -0.36;

    if (confirmSlot === 'p1') {
      rig1.play('punch_heavy', 0.1, { forceRestart: true });
    } else if (rig1.getCurrentAnimation() !== 'punch_heavy') {
      rig1.play('idle', 0.12);
    }

    if (confirmSlot === 'p2') {
      rig2.play('punch_heavy', 0.1, { forceRestart: true });
    } else if (rig2.getCurrentAnimation() !== 'punch_heavy') {
      rig2.play('idle', 0.12);
    }

    this.previewGroup.add(rig1.root);
    this.previewGroup.add(rig2.root);
  }

  private resolveCursorToFighterId(cursorIndex: number, fallbackId: string): string {
    if (cursorIndex >= 0 && cursorIndex < FIGHTER_ROSTER.length) {
      return FIGHTER_ROSTER[cursorIndex].id;
    }
    return fallbackId;
  }

  private handleSelectHover(slot: 'p1' | 'p2' | 'auto', cursorIndex: number): void {
    if (this.flowState !== 'SELECT') return;
    this.selectState.p1JustLocked = false;
    this.selectState.p2JustLocked = false;

    const targetSlot: 'p1' | 'p2' =
      slot === 'auto'
        ? !this.selectState.p1Locked
          ? 'p1'
          : !this.selectState.p2Locked
            ? 'p2'
            : 'p2'
        : slot;

    if (targetSlot === 'p1' && !this.selectState.p1Locked) {
      if (this.selectState.p1CursorIndex !== cursorIndex) {
        this.selectState.p1CursorIndex = cursorIndex;
        this.selectState.p1FighterId = this.resolveCursorToFighterId(
          cursorIndex,
          this.selectState.p1FighterId,
        );
        if (this.selectState.mode === 'tower') {
          const nextOpp =
            FIGHTER_ROSTER.find((f) => f.id !== this.selectState.p1FighterId) ?? FIGHTER_ROSTER[0];
          this.selectState.p2FighterId = nextOpp.id;
        }
        uiSfx.playHover();
        this.syncSelectPreviews();
        this.arcadeScreens.renderSelect(this.selectState);
      }
    } else if (this.selectState.mode !== 'tower' && targetSlot === 'p2' && !this.selectState.p2Locked) {
      if (this.selectState.p2CursorIndex !== cursorIndex) {
        this.selectState.p2CursorIndex = cursorIndex;
        this.selectState.p2FighterId = this.resolveCursorToFighterId(
          cursorIndex,
          this.selectState.p2FighterId,
        );
        uiSfx.playHover();
        this.syncSelectPreviews();
        this.arcadeScreens.renderSelect(this.selectState);
      }
    }
  }

  private moveSelectCursor(slot: 'p1' | 'p2', delta: number): void {
    const totalCards = FIGHTER_ROSTER.length + 1; // 5 fighters + RANDOM
    if (slot === 'p1' && !this.selectState.p1Locked) {
      const next = (this.selectState.p1CursorIndex + delta + totalCards) % totalCards;
      this.handleSelectHover('p1', next);
    } else if (slot === 'p2' && !this.selectState.p2Locked) {
      const next = (this.selectState.p2CursorIndex + delta + totalCards) % totalCards;
      this.handleSelectHover('p2', next);
    }
  }

  private confirmSelectSlot(slot: 'p1' | 'p2', forcedCursorIndex?: number): void {
    if (this.flowState !== 'SELECT') return;
    this.selectState.p1JustLocked = false;
    this.selectState.p2JustLocked = false;

    if (slot === 'p1') {
      const idx = forcedCursorIndex ?? this.selectState.p1CursorIndex;
      const resolvedIdx =
        idx >= FIGHTER_ROSTER.length
          ? Math.floor(Math.random() * FIGHTER_ROSTER.length)
          : idx;
      this.selectState.p1CursorIndex = resolvedIdx;
      this.selectState.p1FighterId = FIGHTER_ROSTER[resolvedIdx].id;
      this.selectState.p1Locked = true;
      this.selectState.p1JustLocked = true;
      if (this.selectState.mode === 'tower') {
        const nextOpp =
          FIGHTER_ROSTER.find((f) => f.id !== this.selectState.p1FighterId) ?? FIGHTER_ROSTER[0];
        this.selectState.p2FighterId = nextOpp.id;
        this.selectState.p2Locked = true;
      }
      uiSfx.playConfirm();
      this.syncSelectPreviews('p1');
    } else {
      const idx = forcedCursorIndex ?? this.selectState.p2CursorIndex;
      const resolvedIdx =
        idx >= FIGHTER_ROSTER.length
          ? Math.floor(Math.random() * FIGHTER_ROSTER.length)
          : idx;
      this.selectState.p2CursorIndex = resolvedIdx;
      this.selectState.p2FighterId = FIGHTER_ROSTER[resolvedIdx].id;
      this.selectState.p2Locked = true;
      this.selectState.p2JustLocked = true;
      uiSfx.playConfirm();
      this.syncSelectPreviews('p2');
    }

    const selectionComplete =
      this.selectState.mode === 'tower'
        ? this.selectState.p1Locked
        : this.selectState.p1Locked && this.selectState.p2Locked;
    if (selectionComplete) {
      this.sfx.fadeOutBgm(350);
      this.selectAutoAdvanceTimer = 0.65;
    }

    this.arcadeScreens.renderSelect(this.selectState);
  }

  private handleSelectCardClick(cursorIndex: number): void {
    if (this.flowState !== 'SELECT') return;
    if (this.selectState.mode === 'tower') {
      this.selectState.p1Locked = false;
      this.selectState.p2Locked = false;
      this.confirmSelectSlot('p1', cursorIndex);
      return;
    }
    if (!this.selectState.p1Locked) {
      this.confirmSelectSlot('p1', cursorIndex);
    } else if (!this.selectState.p2Locked) {
      this.confirmSelectSlot('p2', cursorIndex);
    } else {
      // Allow re-picking P2 if user clicks another card before auto-advance
      this.selectState.p2Locked = false;
      this.confirmSelectSlot('p2', cursorIndex);
    }
  }

  beginTowerRun(): void {
    this.sfx.stopRoast();
    this.selectAutoAdvanceTimer = 0;
    this.gameMode = 'tower';
    this.p1FighterId = this.selectState.p1FighterId;

    const others = FIGHTER_ROSTER.filter((f) => f.id !== this.p1FighterId).map((f) => f.id);
    this.towerOpponents = shuffleIds(others);
    this.towerStageIndex = 0;
    this.towerStartTimeMs = performance.now();
    this.towerClearTimeMs = 0;
    this.enterTowerLadder();
  }

  enterTowerLadder(): void {
    this.sfx.stopRoast();
    this.sfx.fadeOutBgm(350);
    this.clearCombatFighters();
    this.clearPreviewGroup();
    arcadeBgm.setTrack('none');
    this.hud.hideBanner();
    this.hud.setVisible(false);

    this.flowState = 'TOWER_LADDER';
    this.phase = 'loading';
    this.towerLadderStartMs = performance.now();
    this.p2FighterId =
      this.towerOpponents[this.towerStageIndex] ??
      FIGHTER_ROSTER.find((f) => f.id !== this.p1FighterId)?.id ??
      FIGHTER_ROSTER[0].id;
    this.selectState.p2FighterId = this.p2FighterId;
    this.activeArenaId = getTowerArenaId(this.towerStageIndex);
    this.arena.setArena(this.activeArenaId);

    this.arcadeScreens.setFlowState('TOWER_LADDER');
    this.arcadeScreens.showTowerLadder({
      p1FighterId: this.p1FighterId,
      difficulty: this.difficulty,
      opponents: this.towerOpponents,
      currentStageIndex: this.towerStageIndex,
    });
    uiSfx.playConfirm();
  }

  handleNextChallenger(): void {
    if (this.gameMode !== 'tower' || this.flowState !== 'POST_MATCH') return;
    this.sfx.stopRoast();
    uiSfx.playConfirm();
    if (this.towerStageIndex < this.towerOpponents.length - 1) {
      this.towerStageIndex++;
      this.enterTowerLadder();
    } else {
      this.enterTowerChampionship();
    }
  }

  enterTowerChampionship(): void {
    this.sfx.stopRoast();
    this.clearCombatFighters();
    this.clearPreviewGroup();
    this.hud.hideBanner();
    this.hud.setVisible(false);
    this.flowState = 'TOWER_CHAMPION';
    this.phase = 'ended';
    if (this.towerClearTimeMs <= 0 && this.towerStartTimeMs > 0) {
      this.towerClearTimeMs = Math.max(0, performance.now() - this.towerStartTimeMs);
    }
    arcadeBgm.setDucked(false);
    this.playVictoryBgm();
    this.arcadeScreens.setFlowState('TOWER_CHAMPION');
    this.arcadeScreens.showChampionScreen({
      winnerId: this.p1FighterId,
      difficulty: this.difficulty,
      clearTimeMs: this.towerClearTimeMs,
    });
  }

  beginVsSplash(): void {
    if (this.flowState === 'VS_SPLASH') return;
    this.sfx.stopRoast();
    this.sfx.fadeOutBgm(350);
    this.selectAutoAdvanceTimer = 0;
    this.flowState = 'VS_SPLASH';
    this.vsStartTimeMs = performance.now();
    this.vsMatchReady = false;

    this.p1FighterId = this.selectState.p1FighterId;
    this.p2FighterId =
      this.gameMode === 'tower'
        ? this.towerOpponents[this.towerStageIndex] ?? this.selectState.p2FighterId
        : this.selectState.p2FighterId;

    const p1Cfg = getFighterConfig(this.p1FighterId);
    const p2Cfg = getFighterConfig(this.p2FighterId);
    const isBoss = this.isTowerFinalBoss();
    const resolvedArenaId =
      this.gameMode === 'tower'
        ? getTowerArenaId(this.towerStageIndex)
        : resolveArenaChoice(this.selectedArenaChoice);
    this.activeArenaId = resolvedArenaId;
    this.arena.setArena(resolvedArenaId);
    const arenaCfg = getArenaConfig(resolvedArenaId);

    const stageLabel =
      this.gameMode === 'tower'
        ? isBoss
          ? 'PATIA TOWER · FINAL BOSS 4/4'
          : `PATIA TOWER · STAGE ${this.towerStageIndex + 1}/4`
        : undefined;

    this.arcadeScreens.setFlowState('VS_SPLASH');
    this.arcadeScreens.showVsSplash(p1Cfg, p2Cfg, {
      stageLabel,
      isBoss,
      arenaName: arenaCfg.name,
      arenaSubtitle: arenaCfg.subtitle,
    });
    uiSfx.playVsClash();

    window.setTimeout(() => {
      if (this.flowState !== 'VS_SPLASH') return;
      void this.loadAndSpawnMatchup(this.p1FighterId, this.p2FighterId, isBoss).then(() => {
        this.vsMatchReady = true;
      });
    }, 80);
  }

  private enterFightFromSplash(): void {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.flowState = 'FIGHT';
    this.previewGroup.visible = false;
    this.clearPreviewGroup();
    this.arcadeScreens.setFlowState('FIGHT');
    this.hud.setVisible(true);
    this.cameraController.setMode('fight', true);
    this.startMatch();
  }

  private async loadAndSpawnMatchup(
    p1Id: string,
    p2Id: string,
    isBoss = false,
  ): Promise<void> {
    const p1Config = getFighterConfig(p1Id);
    const p2Config = getFighterConfig(p2Id);
    const [p1Assets, p2Assets] = await Promise.all([
      this.assetsCache.get(p1Id)
        ? Promise.resolve(this.assetsCache.get(p1Id)!)
        : loadFighterAssets(p1Config),
      this.assetsCache.get(p2Id)
        ? Promise.resolve(this.assetsCache.get(p2Id)!)
        : loadFighterAssets(p2Config),
    ]);
    this.assetsCache.set(p1Id, p1Assets);
    this.assetsCache.set(p2Id, p2Assets);

    this.clearCombatFighters();

    const isMirrorMatch = p1Id === p2Id;
    this.p1FighterId = p1Id;
    this.p2FighterId = p2Id;
    this.p1 = new Fighter('p1', p1Config, p1Assets, -1.75, 1, false);
    this.p2 = new Fighter('p2', p2Config, p2Assets, 1.75, -1, {
      isMirrorTint: isMirrorMatch && !isBoss,
      isBoss,
    });

    this.ai.setDifficulty(this.difficulty);
    this.ai.setBossBoost(isBoss);
    this.p2.meterGainMultiplier =
      this.isCpuMode() && this.ai.getEffectiveDifficulty() === 'brutal' ? 1.1 : 1;

    this.scene.add(this.p1.group);
    this.scene.add(this.p2.group);
  }

  async setMatchup(p1Id: string, p2Id: string): Promise<void> {
    if (this.phase === 'loading' || this.isSwappingMatchup) return;
    this.isSwappingMatchup = true;
    try {
      const p1Label = getFighterConfig(p1Id).displayName;
      const p2Label = getFighterConfig(p2Id).displayName;
      this.hud.setLoading(true, `Summoning ${p1Label} vs ${p2Label}...`);
      await this.loadAndSpawnMatchup(p1Id, p2Id);
      this.hud.setLoading(false);
      this.startMatch();
    } finally {
      this.isSwappingMatchup = false;
    }
  }

  async swapPlayerFighter(): Promise<void> {
    if (this.flowState !== 'FIGHT' && this.flowState !== 'POST_MATCH') return;
    const idx = FIGHTER_ROSTER.findIndex((f) => f.id === this.p1FighterId);
    const next = FIGHTER_ROSTER[(idx + 1) % FIGHTER_ROSTER.length];
    await this.setMatchup(next.id, this.p2FighterId);
  }

  async swapOpponentFighter(): Promise<void> {
    if (this.flowState !== 'FIGHT' && this.flowState !== 'POST_MATCH') return;
    const idx = FIGHTER_ROSTER.findIndex((f) => f.id === this.p2FighterId);
    const next = FIGHTER_ROSTER[(idx + 1) % FIGHTER_ROSTER.length];
    await this.setMatchup(this.p1FighterId, next.id);
  }

  private getMatchupLabels(): { p2Name: string; p2Subtitle: string; isMirrorMatch: boolean; isBossMatch: boolean } {
    const isMirrorMatch = this.p1FighterId === this.p2FighterId;
    const isBossMatch = this.isTowerFinalBoss();
    const p2Cfg = this.p2?.config ?? getFighterConfig(this.p2FighterId);
    return {
      isMirrorMatch,
      isBossMatch,
      p2Name: isMirrorMatch && !isBossMatch
        ? `${p2Cfg.nickname.toUpperCase()} [SHADOW]`
        : p2Cfg.displayName,
      p2Subtitle: isBossMatch
        ? 'FINAL BOSS · +20% HP'
        : isMirrorMatch
          ? 'MIRROR CHALLENGER'
          : p2Cfg.archetype,
    };
  }

  private pickRoastLine(winner: Fighter): string {
    const lines = winner.config.roastality.roastLines;
    if (lines && lines.length > 0) {
      return lines[Math.floor(Math.random() * lines.length)];
    }
    return winner.config.roastality.headline;
  }

  private startMatch(): void {
    if (!this.p1 || !this.p2) return;
    this.sfx.stopRoast();
    this.p1Rounds = 0;
    this.p2Rounds = 0;
    this.currentRound = 1;
    this.startRound(false);
  }

  private startRound(preserveMeter: boolean): void {
    if (!this.p1 || !this.p2) return;
    this.sfx.stopRoast();
    this.clearProjectiles();
    this.p1ComboCount = 0;
    this.p2ComboCount = 0;
    this.lastTapP1 = null;
    this.lastTapP2 = null;
    this.p1.reset(-2.2, 1, preserveMeter);
    this.p2.reset(2.2, -1, preserveMeter);
    this.p1.setOpponentX(this.p2.x);
    this.p2.setOpponentX(this.p1.x);
    this.p1.faceOpponent(true);
    this.p2.faceOpponent(true);
    this.ai.setDifficulty(this.difficulty);
    this.ai.setBossBoost(this.isTowerFinalBoss());
    this.p2.meterGainMultiplier =
      this.isCpuMode() && this.ai.getEffectiveDifficulty() === 'brutal' ? 1.1 : 1;
    this.ai.reset();
    this.cameraController.setMode('fight', true);

    this.flowState = 'FIGHT';
    this.phase = 'fighting';
    this.roundTimer = ROUND_TIME_SECONDS;
    this.roundTransitionEndMs = 0;
    this.aiRoastalityTimer = 0;
    this.hitStopTimer = 0;
    this.timeScale = 1;
    this.roastalityElapsed = 0;
    this.roastalityImpactDone = false;
    this.roastalityWinner = null;
    this.roastalityLoser = null;
    this.activeRoastSubtitle = '';
    this.touchState.left = false;
    this.touchState.right = false;
    this.touchState.block = false;

    this.playCombatBgm();

    const { p2Name, isBossMatch } = this.getMatchupLabels();
    const isFinalRound = this.p1Rounds === 1 && this.p2Rounds === 1;
    const headline = isFinalRound
      ? 'FINAL ROUND — FIGHT!'
      : `ROUND ${this.currentRound} — FIGHT!`;
    const bossTag = isBossMatch ? ' [PATIA BOSS]' : '';
    const stagePrefix =
      this.gameMode === 'tower'
        ? isBossMatch
          ? 'FINAL BOSS 4/4 · '
          : `STAGE ${this.towerStageIndex + 1}/4 · `
        : '';
    const subtext =
      this.currentRound === 1
        ? `${stagePrefix}${this.p1.config.displayName} vs ${p2Name}${bossTag}`
        : `SCORE ${this.p1Rounds} – ${this.p2Rounds}`;

    this.hud.showBanner(headline, subtext, 'neutral');
    this.bannerHideTimer = 1.25;
    this.syncHud();
  }

  restartMatch(): void {
    if (this.flowState !== 'FIGHT' && this.flowState !== 'POST_MATCH') return;
    this.sfx.unlock();
    this.sfx.stopRoast();
    this.startMatch();
  }

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.applyRendererPixelRatio();
    this.renderer.setSize(w, h);
    this.cameraController.resize(w / h);
  };

  private handleTouchInput(
    action: TouchInputAction,
    pressed: boolean,
  ): void {
    this.sfx.unlock();
    uiSfx.unlock();
    arcadeBgm.unlock();
    if (action === 'left' || action === 'right' || action === 'block') {
      this.touchState[action] = pressed;
      if (pressed && (action === 'left' || action === 'right') && this.flowState === 'FIGHT' && this.phase === 'fighting' && this.p1) {
        const dir: -1 | 1 = action === 'left' ? -1 : 1;
        this.lastTouchTapP1 = this.checkDoubleTapDash(this.p1, this.lastTouchTapP1, dir);
      }
      return;
    }
    if (!pressed || this.flowState !== 'FIGHT' || !this.p1) return;

    if (action === 'roastality' && this.phase === 'finish_him') {
      this.triggerRoastality(this.p1, this.p2!);
      return;
    }
    if (this.phase !== 'fighting' || !this.p2) return;

    if (action === 'dash') {
      const dashDir: -1 | 1 = this.touchState.left ? -1 : this.touchState.right ? 1 : this.p1.facing;
      if (this.p1.startDash(dashDir)) {
        this.vfx.spawnDashTrail(this.p1.x, 0.9);
      }
    } else if (action === 'jump') {
      const dir: -1 | 0 | 1 = this.touchState.left ? -1 : this.touchState.right ? 1 : 0;
      this.p1.startJump(dir);
    } else if (action === 'throw') {
      this.executeThrow(this.p1, this.p2, 'left');
    } else if (action === 'light') {
      if (this.touchState.block) {
        this.p1.startSweep();
      } else {
        this.p1.startLightPunch();
      }
    } else if (action === 'heavy') {
      if (this.touchState.block) {
        this.p1.startUppercut();
      } else {
        this.p1.startHeavyPunch();
      }
    } else if (action === 'special') {
      if (this.touchState.block) {
        this.tryTriggerSpell(this.p1, 'left');
      } else {
        this.tryTriggerSpecial(this.p1, 'left');
      }
    }
  }

  private tryTriggerSpell(fighter: Fighter, side: 'left' | 'right'): void {
    const spell = fighter.config.moves.spell;
    if (fighter.roastMeter < spell.meterCost) {
      this.hud.spawnCallout(side, `NEED ${spell.meterCost}% ROAST`, 'crimson');
    } else if (fighter.startSpell()) {
      this.hud.spawnCallout(side, `${spell.name.toUpperCase()}!`, 'gold');
    }
  }

  private tryTriggerSpecial(fighter: Fighter, side: 'left' | 'right'): void {
    const special = fighter.config.moves.special;
    if (fighter.roastMeter < special.meterCost) {
      this.hud.spawnCallout(side, 'NEED 50% ROAST', 'crimson');
    } else if (fighter.startSpecial()) {
      this.hud.spawnCallout(side, `${special.name.toUpperCase()}!`, 'gold');
    }
  }

  private executeThrow(attacker: Fighter, defender: Fighter, attackerSide: 'left' | 'right'): void {
    attacker.setOpponentX(defender.x);
    attacker.faceOpponent(true);
    const inRange =
      Math.abs(attacker.x - defender.x) <= 1.72 && Math.abs(attacker.y - defender.y) <= 0.65;
    const outcome = attacker.startThrow(inRange);
    if (outcome === 'busy') return;
    if (outcome === 'whiff') {
      this.sfx.playSwing(false);
      return;
    }

    const res = defender.receiveThrow(attacker.facing);
    this.sfx.playHit(true);
    this.vfx.spawnGuardBreakBurst(defender.x, Math.max(0.9, defender.y + 1.15));
    this.cameraController.addShake(0.45);
    this.hitStopTimer = 0.055;
    if (attackerSide === 'left') {
      this.p1ComboCount = 1;
    } else {
      this.p2ComboCount = 1;
    }
    this.hud.spawnCallout(attackerSide, 'THROW!', 'gold');

    if (res.koTriggered) {
      this.handleRoundKnockout(attacker, defender, 'ko');
    }
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.sfx.unlock();
    uiSfx.unlock();
    arcadeBgm.unlock();
    if (e.repeat) return;

    this.keysDown.add(e.code);

    if (this.flowState === 'TITLE') {
      this.arcadeScreens.skipTitleIntro();
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        this.arcadeScreens.moveTitleCursor(-1);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        this.arcadeScreens.moveTitleCursor(1);
      } else if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.arcadeScreens.confirmTitleCursor();
      }
      return;
    }

    if (this.flowState === 'SELECT') {
      if (e.code === 'Escape') {
        e.preventDefault();
        uiSfx.playBack();
        this.enterTitleScreen();
        return;
      }
      if (e.code === 'Backspace') {
        e.preventDefault();
        if (this.selectState.mode === 'tower') {
          if (this.selectState.p1Locked || this.selectState.p2Locked) {
            this.selectState.p1Locked = false;
            this.selectState.p2Locked = false;
            this.selectAutoAdvanceTimer = 0;
            uiSfx.playBack();
            this.sfx.playBgm('menu');
          }
        } else if (this.selectState.p2Locked) {
          this.selectState.p2Locked = false;
          this.selectAutoAdvanceTimer = 0;
          uiSfx.playBack();
          this.sfx.playBgm('menu');
        } else if (this.selectState.p1Locked) {
          this.selectState.p1Locked = false;
          uiSfx.playBack();
          this.sfx.playBgm('menu');
        }
        this.syncSelectPreviews();
        this.arcadeScreens.renderSelect(this.selectState);
        return;
      }

      if (this.selectState.mode === 'tower') {
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          this.moveSelectCursor('p1', -1);
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          this.moveSelectCursor('p1', 1);
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          if (this.selectState.p1Locked) {
            uiSfx.playConfirm();
            this.beginTowerRun();
          } else {
            this.confirmSelectSlot('p1');
          }
        }
      } else if (this.selectState.mode === 'quick') {
        const activeSlot: 'p1' | 'p2' = !this.selectState.p1Locked ? 'p1' : 'p2';
        if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
          this.moveSelectCursor(activeSlot, -1);
        } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
          this.moveSelectCursor(activeSlot, 1);
        } else if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          if (this.selectState.p1Locked && this.selectState.p2Locked) {
            uiSfx.playConfirm();
            this.beginVsSplash();
          } else {
            this.confirmSelectSlot(activeSlot);
          }
        }
      } else {
        // 2P Local keyboard controls
        if (e.code === 'KeyA') this.moveSelectCursor('p1', -1);
        else if (e.code === 'KeyD') this.moveSelectCursor('p1', 1);
        else if (e.code === 'KeyF' || e.code === 'Space') {
          e.preventDefault();
          this.confirmSelectSlot('p1');
        } else if (e.code === 'ArrowLeft') this.moveSelectCursor('p2', -1);
        else if (e.code === 'ArrowRight') this.moveSelectCursor('p2', 1);
        else if (e.code === 'Enter') {
          e.preventDefault();
          if (this.selectState.p1Locked && this.selectState.p2Locked) {
            uiSfx.playConfirm();
            this.beginVsSplash();
          } else {
            this.confirmSelectSlot('p2');
          }
        }
      }
      return;
    }

    if (this.flowState === 'TOWER_CHAMPION') {
      if (e.code === 'KeyR') {
        e.preventDefault();
        uiSfx.playConfirm();
        this.beginTowerRun();
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        uiSfx.playBack();
        this.enterCharacterSelect('tower');
      } else if (e.code === 'Escape') {
        e.preventDefault();
        uiSfx.playBack();
        this.enterTitleScreen();
      }
      return;
    }

    if (this.flowState === 'TOWER_LADDER' || this.flowState === 'VS_SPLASH') {
      if (e.code === 'Escape') {
        e.preventDefault();
        uiSfx.playBack();
        this.enterCharacterSelect(this.gameMode);
      }
      return;
    }

    // FIGHT / POST_MATCH controls
    if (e.code === 'KeyI') {
      e.preventDefault();
      uiSfx.playHover();
      this.setMoveListOpen(!this.isMoveListOpen);
      return;
    }

    if (this.isMoveListOpen) {
      if (e.code === 'Escape') {
        e.preventDefault();
        uiSfx.playBack();
        this.setMoveListOpen(false);
      }
      return;
    }

    if (e.code === 'Escape') {
      e.preventDefault();
      uiSfx.playBack();
      this.enterCharacterSelect(this.gameMode);
      return;
    }

    if (e.code === 'KeyC' && this.flowState === 'POST_MATCH') {
      e.preventDefault();
      uiSfx.playBack();
      this.enterCharacterSelect(this.gameMode);
      return;
    }

    if (
      e.code === 'Enter' &&
      this.flowState === 'POST_MATCH' &&
      this.gameMode === 'tower' &&
      this.p1Rounds >= ROUNDS_TO_WIN
    ) {
      e.preventDefault();
      this.handleNextChallenger();
      return;
    }

    if (e.code === 'Tab' && this.gameMode !== 'tower') {
      e.preventDefault();
      void this.swapPlayerFighter();
      return;
    }

    if (e.code === 'KeyQ' && this.gameMode !== 'tower') {
      void this.swapOpponentFighter();
      return;
    }

    if (e.code === 'KeyR') {
      if (this.gameMode === 'tower' && this.flowState === 'POST_MATCH' && this.p1Rounds >= ROUNDS_TO_WIN) {
        return;
      }
      this.restartMatch();
      return;
    }

    if (!this.p1 || !this.p2) return;
    this.p1.setOpponentX(this.p2.x);
    this.p2.setOpponentX(this.p1.x);

    if (this.phase === 'finish_him') {
      if (e.code === 'Space' && this.p2.state === 'dizzy') {
        e.preventDefault();
        this.triggerRoastality(this.p1, this.p2);
        return;
      }
      if (this.gameMode === 'versus' && e.code === 'Enter' && this.p1.state === 'dizzy') {
        e.preventDefault();
        this.triggerRoastality(this.p2, this.p1);
        return;
      }
    }

    if (this.phase !== 'fighting') return;

    const p1AllowArrows = this.isCpuMode();
    const p1HoldingBlock =
      this.keysDown.has('KeyS') || (p1AllowArrows && this.keysDown.has('ArrowDown'));
    const p1MoveDir: -1 | 0 | 1 =
      (this.keysDown.has('KeyA') || (p1AllowArrows && this.keysDown.has('ArrowLeft')) ? -1 : 0) +
        (this.keysDown.has('KeyD') || (p1AllowArrows && this.keysDown.has('ArrowRight')) ? 1 : 0) as
      | -1
      | 0
      | 1;

    // P1 Jump, Dash, Throw & Strikes
    if (e.code === 'KeyW' || (p1AllowArrows && e.code === 'ArrowUp')) {
      e.preventDefault();
      this.p1.startJump(p1MoveDir);
    } else if (e.code === 'KeyA' || (p1AllowArrows && e.code === 'ArrowLeft')) {
      this.lastTapP1 = this.checkDoubleTapDash(this.p1, this.lastTapP1, -1);
    } else if (e.code === 'KeyD' || (p1AllowArrows && e.code === 'ArrowRight')) {
      this.lastTapP1 = this.checkDoubleTapDash(this.p1, this.lastTapP1, 1);
    } else if (e.code === 'ShiftLeft') {
      const dashDir: -1 | 1 = p1MoveDir !== 0 ? (p1MoveDir as -1 | 1) : this.p1.facing;
      if (this.p1.startDash(dashDir)) {
        this.vfx.spawnDashTrail(this.p1.x, 0.9);
      }
    } else if (e.code === 'KeyE' || (this.gameMode === 'versus' && e.code === 'KeyU')) {
      this.executeThrow(this.p1, this.p2, 'left');
    } else if (e.code === 'KeyJ' || (this.gameMode === 'versus' && e.code === 'KeyF')) {
      if (p1HoldingBlock) {
        this.p1.startSweep();
      } else {
        this.p1.startLightPunch();
      }
    } else if (e.code === 'KeyK' || (this.gameMode === 'versus' && e.code === 'KeyG')) {
      if (p1HoldingBlock) {
        this.p1.startUppercut();
      } else {
        this.p1.startHeavyPunch();
      }
    } else if (e.code === 'KeyT') {
      if (this.p1.playTaunt()) {
        this.hud.spawnCallout('left', `${this.p1.config.nickname.toUpperCase()} TAUNT!`, 'gold');
      }
    } else if (e.code === 'KeyL' || (this.gameMode === 'versus' && e.code === 'KeyH')) {
      if (p1HoldingBlock) {
        this.tryTriggerSpell(this.p1, 'left');
      } else {
        this.tryTriggerSpecial(this.p1, 'left');
      }
    }

    // P2 controls (2P Local mode)
    if (this.gameMode === 'versus') {
      const p2HoldingBlock = this.keysDown.has('ArrowDown');
      const p2MoveDir: -1 | 0 | 1 =
        (this.keysDown.has('ArrowLeft') ? -1 : 0) + (this.keysDown.has('ArrowRight') ? 1 : 0) as
        | -1
        | 0
        | 1;

      if (e.code === 'ArrowUp') {
        e.preventDefault();
        this.p2.startJump(p2MoveDir);
      } else if (e.code === 'ArrowLeft') {
        this.lastTapP2 = this.checkDoubleTapDash(this.p2, this.lastTapP2, -1);
      } else if (e.code === 'ArrowRight') {
        this.lastTapP2 = this.checkDoubleTapDash(this.p2, this.lastTapP2, 1);
      } else if (e.code === 'KeyO' || e.code === 'Numpad0' || e.code === 'Quote') {
        this.executeThrow(this.p2, this.p1, 'right');
      } else if (e.code === 'Comma' || e.code === 'Numpad1') {
        if (p2HoldingBlock) {
          this.p2.startSweep();
        } else {
          this.p2.startLightPunch();
        }
      } else if (e.code === 'Period' || e.code === 'Numpad2') {
        if (p2HoldingBlock) {
          this.p2.startUppercut();
        } else {
          this.p2.startHeavyPunch();
        }
      } else if (e.code === 'Slash' || e.code === 'Numpad3' || e.code === 'ShiftRight') {
        if (p2HoldingBlock && e.code !== 'ShiftRight') {
          this.tryTriggerSpell(this.p2, 'right');
        } else {
          this.tryTriggerSpecial(this.p2, 'right');
        }
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private roastalityWinner: Fighter | null = null;
  private roastalityLoser: Fighter | null = null;

  private triggerRoastality(winner: Fighter, loser: Fighter): void {
    this.phase = 'roastality';
    this.roastalityElapsed = 0;
    this.roastalityImpactDone = false;
    this.roastalityWinner = winner;
    this.roastalityLoser = loser;
    this.timeScale = 0.72;

    const roastPairKey = resolveRoastPairKey(winner.config.id, loser.config.id);
    if (roastPairKey) {
      this.activeRoastSubtitle = this.roastSubtitles[roastPairKey] ?? this.pickRoastLine(winner);
      this.sfx.playRoast(roastPairKey);
    } else {
      // Mirror match (same fighter on both sides): no directed finishing dialogue
      this.activeRoastSubtitle = '';
      this.sfx.stopRoast();
    }

    if (this.gameMode === 'tower' && winner.id === 'p1' && this.towerStageIndex === 3) {
      this.towerClearTimeMs = Math.max(0, performance.now() - this.towerStartTimeMs);
    }

    const dist = Math.abs(loser.x - winner.x);
    const dirToLoser: 1 | -1 = loser.x >= winner.x ? 1 : -1;
    winner.facing = dirToLoser;
    loser.facing = dirToLoser === 1 ? -1 : 1;

    if (dist > 1.7) {
      winner.x = THREE.MathUtils.clamp(
        loser.x - dirToLoser * 1.36,
        ARENA_BOUNDS.minX,
        ARENA_BOUNDS.maxX,
      );
    }

    winner.triggerFinisherBlow();
    this.sfx.playSwing(true);
    this.cameraController.setRoastalityCloseUp(true, (winner.x + loser.x) * 0.5);
    this.hud.hideBanner();
  }

  private handlePlayerMovement(dt: number): void {
    if (!this.p1 || !this.p2) return;

    const p1AllowArrows = this.isCpuMode();
    const p1Blocking =
      this.keysDown.has('KeyS') ||
      this.touchState.block ||
      (p1AllowArrows && this.keysDown.has('ArrowDown'));
    if (p1Blocking) {
      this.p1.setBlocking(true);
    } else {
      this.p1.setBlocking(false);
      let dir: -1 | 0 | 1 = 0;
      if (this.keysDown.has('KeyA') || this.touchState.left || (p1AllowArrows && this.keysDown.has('ArrowLeft'))) {
        dir -= 1;
      }
      if (this.keysDown.has('KeyD') || this.touchState.right || (p1AllowArrows && this.keysDown.has('ArrowRight'))) {
        dir += 1;
      }
      this.p1.moveHorizontal(dir as -1 | 0 | 1, dt);
    }

    if (this.gameMode === 'versus') {
      const p2Blocking = this.keysDown.has('ArrowDown');
      if (p2Blocking) {
        this.p2.setBlocking(true);
      } else {
        this.p2.setBlocking(false);
        let dir2: -1 | 0 | 1 = 0;
        if (this.keysDown.has('ArrowLeft')) dir2 -= 1;
        if (this.keysDown.has('ArrowRight')) dir2 += 1;
        this.p2.moveHorizontal(dir2 as -1 | 0 | 1, dt);
      }
    }
  }

  private resolveAutoFacing(): void {
    if (!this.p1 || !this.p2) return;
    this.p1.setOpponentX(this.p2.x);
    this.p2.setOpponentX(this.p1.x);
    if (Math.abs(this.p1.x - this.p2.x) < 0.05) return;
    if (this.p1.canAct()) {
      this.p1.setFacing(this.p2.x >= this.p1.x ? 1 : -1, true);
    }
    if (this.p2.canAct()) {
      this.p2.setFacing(this.p1.x >= this.p2.x ? 1 : -1, true);
    }
  }

  private checkDoubleTapDash(
    fighter: Fighter,
    lastTap: { dir: -1 | 1; timeMs: number } | null,
    dir: -1 | 1,
  ): { dir: -1 | 1; timeMs: number } {
    const now = performance.now();
    if (lastTap && lastTap.dir === dir && now - lastTap.timeMs <= 240) {
      if (fighter.startDash(dir)) {
        this.vfx.spawnDashTrail(fighter.x, 0.9);
      }
      return { dir, timeMs: 0 };
    }
    return { dir, timeMs: now };
  }

  private flushFighterEvents(fighter: Fighter): void {
    if (fighter.pendingSwingSfx) {
      if (fighter.pendingSwingSfx === 'special') {
        this.sfx.playSpecialDash();
      } else {
        this.sfx.playSwing(fighter.pendingSwingSfx === 'heavy');
      }
      fighter.pendingSwingSfx = null;
    }

    if (fighter.pendingSpellSfx) {
      this.sfx.playSpellCast(fighter.pendingSpellSfx);
      fighter.pendingSpellSfx = null;
    }

    if (fighter.pendingProjectileSpawn) {
      fighter.pendingProjectileSpawn = false;
      const move = fighter.config.moves.special;
      const mesh = this.vfx.createProjectileMesh(0xc084fc);
      const startX = fighter.x + fighter.facing * 0.65;
      const startY = Math.max(1.05, fighter.y + 1.1);
      mesh.position.set(startX, startY, 0);
      this.projectiles.push({
        ownerId: fighter.id,
        kind: 'special',
        x: startX,
        y: startY,
        vx: fighter.facing * 10.4,
        vy: 0,
        gravity: 0,
        traveled: 0,
        radius: 0.38,
        damage: move.damage,
        chipDamage: move.chipDamage,
        hitStopMs: move.hitStopMs,
        meterGain: move.meterGain,
        moveName: move.name,
        moveConfig: move,
        guardFatigueGain: move.guardFatigueGain,
        mesh,
      });
    }

    if (fighter.pendingSpellSpawn) {
      const kind = fighter.pendingSpellSpawn;
      fighter.pendingSpellSpawn = null;
      const spell = fighter.config.moves.spell;
      const mesh = this.vfx.createSpellMesh(kind, fighter.facing);

      let startX = fighter.x + fighter.facing * 0.6;
      let startY = 1.15;
      let vx = fighter.facing * 9.6;
      let vy = 0;
      let gravity = 0;
      let maxRangeTravel: number | undefined;
      let radius = 0.38;
      let guardFatigueGain: number | undefined;
      let applySlow = false;

      if (kind === 'piglets') {
        // Piglets burst out from behind Pig and rush low across the floor
        startX = fighter.x - fighter.facing * 0.55;
        startY = 0.0;
        vx = fighter.facing * 7.4;
        radius = 0.42;
      } else if (kind === 'sonic_scream') {
        startX = fighter.x + fighter.facing * 0.58;
        startY = 1.24;
        vx = fighter.facing * 8.2;
        radius = 0.45;
        maxRangeTravel = 5.0;
        guardFatigueGain = 38;
      } else if (kind === 'belly_unleash') {
        startX = fighter.x + fighter.facing * 0.56;
        startY = 0.98;
        vx = fighter.facing * 7.8;
        radius = 0.42;
        maxRangeTravel = 3.2;
        guardFatigueGain = 45;
      } else if (kind === 'bhanga_ladu') {
        startX = fighter.x + fighter.facing * 0.55;
        startY = 1.08;
        vx = fighter.facing * 6.4;
        vy = 3.3;
        gravity = -11.5;
        radius = 0.38;
        applySlow = true;
      } else {
        // court_paper: slower pressure-trapping summons
        startX = fighter.x + fighter.facing * 0.62;
        startY = 1.12;
        vx = fighter.facing * 5.0;
        maxRangeTravel = 5.8;
        radius = 0.38;
        guardFatigueGain = 32;
      }

      mesh.position.set(startX, startY, 0);
      this.projectiles.push({
        ownerId: fighter.id,
        kind,
        x: startX,
        y: startY,
        vx,
        vy,
        gravity,
        traveled: 0,
        maxRangeTravel,
        radius,
        damage: spell.damage,
        chipDamage: spell.chipDamage,
        hitStopMs: spell.hitStopMs,
        meterGain: spell.meterGain,
        moveName: spell.name,
        moveConfig: spell,
        guardFatigueGain,
        applySlow,
        mesh,
      });
    }
  }

  private updateProjectiles(dt: number): void {
    if (!this.p1 || !this.p2 || this.projectiles.length === 0) return;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      const dx = proj.vx * dt;
      proj.x += dx;
      proj.traveled += Math.abs(dx);
      if (proj.gravity !== 0) {
        proj.vy += proj.gravity * dt;
        proj.y += proj.vy * dt;
      }

      const displayY =
        proj.kind === 'piglets' ? Math.abs(Math.sin(proj.traveled * 12)) * 0.08 : proj.y;
      proj.mesh.position.set(proj.x, displayY, 0);

      if (proj.kind === 'court_paper') {
        proj.mesh.rotation.y += dt * 16;
        proj.mesh.rotation.z = Math.sin(proj.traveled * 4) * 0.25;
      } else if (proj.kind === 'sonic_scream') {
        proj.mesh.scale.setScalar(1 + proj.traveled * 0.14);
      } else if (proj.kind === 'belly_unleash') {
        proj.mesh.scale.setScalar(1 + proj.traveled * 0.16);
      } else if (proj.kind === 'bhanga_ladu' || proj.kind === 'special') {
        proj.mesh.rotation.z += dt * 10;
      }

      const outOfBounds =
        proj.x < ARENA_BOUNDS.minX - 1.5 ||
        proj.x > ARENA_BOUNDS.maxX + 1.5 ||
        (proj.maxRangeTravel !== undefined && proj.traveled >= proj.maxRangeTravel) ||
        (proj.gravity !== 0 && proj.y <= 0.08);

      if (outOfBounds) {
        this.scene.remove(proj.mesh);
        this.vfx.disposeObject3D(proj.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      const attacker = proj.ownerId === 'p1' ? this.p1 : this.p2;
      const defender = proj.ownerId === 'p1' ? this.p2 : this.p1;
      const attackerSide: 'left' | 'right' = proj.ownerId === 'p1' ? 'left' : 'right';
      const defenderSide: 'left' | 'right' = attackerSide === 'left' ? 'right' : 'left';

      const projBox: Box2D =
        proj.kind === 'piglets'
          ? {
              minX: proj.x - proj.radius,
              maxX: proj.x + proj.radius,
              minY: 0,
              maxY: 0.68,
            }
          : {
              minX: proj.x - proj.radius,
              maxX: proj.x + proj.radius,
              minY: proj.y - proj.radius,
              maxY: proj.y + proj.radius,
            };
      if (!boxesOverlap(projBox, defender.getHurtbox())) continue;

      const projFacing: 1 | -1 = proj.vx >= 0 ? 1 : -1;
      const result = defender.receiveAttack(proj.moveConfig, projFacing, true, {
        guardFatigueGain: proj.guardFatigueGain,
      });

      this.scene.remove(proj.mesh);
      this.vfx.disposeObject3D(proj.mesh);
      this.projectiles.splice(i, 1);

      if (!result.landed) continue;

      if (proj.applySlow && !result.blocked && !result.armored) {
        defender.applySlowDebuff(3.0);
        this.vfx.spawnBhangaBurst(proj.x, Math.max(0.8, proj.y));
        this.hud.spawnCallout(defenderSide, 'BHANGA HIGH! 0.7× SLOW!', 'gold');
      }

      this.applyHitFeedback(
        attacker,
        defender,
        attackerSide,
        defenderSide,
        proj.moveName,
        null,
        proj.hitStopMs,
        proj.meterGain,
        true,
        true,
        false,
        false,
        proj.x,
        Math.max(0.5, proj.y),
        result,
      );
    }
  }

  private getMinPushboxSeparation(): number {
    if (!this.p1 || !this.p2) return 0.94;
    const sumWidth = this.p1.config.stats.hurtboxWidth + this.p2.config.stats.hurtboxWidth;
    return THREE.MathUtils.clamp(sumWidth * 0.7, 0.85, 1.0);
  }

  private resolveFighterSeparation(dt = 0.016): void {
    if (!this.p1 || !this.p2) return;
    if (this.p1.state === 'knockout' || this.p2.state === 'knockout') return;

    const dx = this.p2.x - this.p1.x;
    const absDx = Math.abs(dx);

    // Keep both fighters inside the scrolling camera viewport on the wider stage
    if (absDx > MAX_SEPARATION) {
      const left = this.p1.x <= this.p2.x ? this.p1 : this.p2;
      const right = this.p1.x <= this.p2.x ? this.p2 : this.p1;
      const excess = absDx - MAX_SEPARATION;
      if (left.x <= ARENA_BOUNDS.minX + 0.05) {
        right.x = left.x + MAX_SEPARATION;
      } else if (right.x >= ARENA_BOUNDS.maxX - 0.05) {
        left.x = right.x - MAX_SEPARATION;
      } else {
        left.x += excess * 0.5;
        right.x -= excess * 0.5;
      }
      this.p1.syncPosition();
      this.p2.syncPosition();
      return;
    }

    const maxY = Math.max(this.p1.y, this.p2.y);
    // Allow cross-ups ONLY while one fighter is clearly airborne above the other
    if (maxY > 0.45) return;

    const minSeparation = this.getMinPushboxSeparation();
    if (absDx >= minSeparation) return;

    // Pick nearest side cleanly; if nearly dead-center, follow horizontal air drift or facing
    let sign: 1 | -1;
    if (absDx >= 0.015) {
      sign = dx >= 0 ? 1 : -1;
    } else if (Math.abs(this.p1.getAirMoveVelX()) > 0.1) {
      sign = this.p1.getAirMoveVelX() >= 0 ? -1 : 1;
    } else if (Math.abs(this.p2.getAirMoveVelX()) > 0.1) {
      sign = this.p2.getAirMoveVelX() >= 0 ? 1 : -1;
    } else {
      sign = this.p1.facing;
    }

    const deficit = minSeparation - absDx;
    const bothGrounded = !this.p1.isAirborne() && !this.p2.isAirborne();
    // Smoothly slide apart while descending close to the ground; hard-enforce once both are grounded
    const stepPush = bothGrounded ? deficit : Math.min(deficit, Math.max(0.08, 10.5 * dt));

    const prevP1X = this.p1.x;
    const prevP2X = this.p2.x;
    this.p1.x = THREE.MathUtils.clamp(
      prevP1X - sign * stepPush * 0.5,
      ARENA_BOUNDS.minX,
      ARENA_BOUNDS.maxX,
    );
    this.p2.x = THREE.MathUtils.clamp(
      prevP2X + sign * stepPush * 0.5,
      ARENA_BOUNDS.minX,
      ARENA_BOUNDS.maxX,
    );

    // If one fighter is against an arena wall, push the other out by the remaining deficit
    if (bothGrounded) {
      const remaining = minSeparation - Math.abs(this.p2.x - this.p1.x);
      if (remaining > 0.001) {
        if (this.p1.x <= ARENA_BOUNDS.minX + 0.001 || this.p1.x >= ARENA_BOUNDS.maxX - 0.001) {
          this.p2.x = THREE.MathUtils.clamp(
            this.p2.x + sign * remaining,
            ARENA_BOUNDS.minX,
            ARENA_BOUNDS.maxX,
          );
        } else {
          this.p1.x = THREE.MathUtils.clamp(
            this.p1.x - sign * remaining,
            ARENA_BOUNDS.minX,
            ARENA_BOUNDS.maxX,
          );
        }
      }
    }

    this.p1.syncPosition();
    this.p2.syncPosition();
  }

  private resolveCombatHits(): void {
    if (!this.p1 || !this.p2) return;
    this.checkAttackHit(this.p1, this.p2, 'left', 'right');
    if (this.phase === 'fighting') {
      this.checkAttackHit(this.p2, this.p1, 'right', 'left');
    }
  }

  private checkAttackHit(
    attacker: Fighter,
    defender: Fighter,
    attackerSide: 'left' | 'right',
    defenderSide: 'left' | 'right',
  ): void {
    const hitbox = attacker.getActiveHitbox();
    if (!hitbox || !attacker.activeMove) return;

    const hurtbox = defender.getHurtbox();
    if (!boxesOverlap(hitbox, hurtbox)) return;

    const baseMove = attacker.activeMove;
    const isFirstFlurryHit = attacker.isFirstFlurryHit();
    const move = isFirstFlurryHit ? { ...baseMove, knockback: 0.42 } : baseMove;
    const isHeavy = attacker.state === 'attack_heavy' || attacker.state === 'special';
    attacker.hasHitCurrentSwing = true;

    const specialGuardFatigue =
      attacker.state === 'special' && !attacker.isSpellCastActive
        ? attacker.config.moves.special.guardFatigueGain
        : undefined;

    const result = defender.receiveAttack(move, attacker.facing, isHeavy, {
      launchUp: attacker.isUppercutSwing || attacker.isLauncherSwing,
      sweepKnockdown: attacker.isSweepSwing,
      guardFatigueGain: attacker.activeGuardFatigueGain ?? specialGuardFatigue,
    });
    if (!result.landed) return;

    const fistPos = attacker.getActiveFistPosition();
    const contactX = (fistPos.x + defender.x) * 0.5;
    const contactY = THREE.MathUtils.clamp((fistPos.y + 1.2) * 0.5, 0.85, 1.55);

    this.applyHitFeedback(
      attacker,
      defender,
      attackerSide,
      defenderSide,
      move.name,
      attacker.activeComboName,
      move.hitStopMs,
      move.meterGain,
      isHeavy,
      attacker.state === 'special',
      attacker.isUppercutSwing,
      attacker.isSweepSwing,
      contactX,
      contactY,
      result,
    );
  }

  private applyHitFeedback(
    attacker: Fighter,
    defender: Fighter,
    attackerSide: 'left' | 'right',
    defenderSide: 'left' | 'right',
    moveName: string,
    comboName: string | null,
    hitStopMs: number,
    meterGain: number,
    isHeavy: boolean,
    isSpecial: boolean,
    isUppercut: boolean,
    isSweep: boolean,
    contactX: number,
    contactY: number,
    result: { blocked: boolean; armored: boolean; guardBroken: boolean; koTriggered: boolean },
  ): void {
    attacker.gainMeter(result.blocked ? Math.round(meterGain * 0.4) : meterGain);
    this.hitStopTimer = (isHeavy ? THREE.MathUtils.clamp(hitStopMs, 45, 65) : hitStopMs) / 1000;

    if (result.blocked) {
      this.sfx.playBlock();
      this.vfx.spawnBlockSparks(contactX, contactY);
      this.cameraController.addShake(0.18);
      this.hud.spawnCallout(defenderSide, 'BLOCKED', 'cyan');
    } else if (result.armored) {
      this.sfx.playArmorClank();
      this.vfx.spawnArmorFlash(contactX, contactY);
      this.cameraController.addShake(0.35);
      this.hud.spawnCallout(defenderSide, `${defender.config.passive.name.toUpperCase()}!`, 'gold');
    } else {
      this.sfx.playHit(isHeavy);
      this.vfx.spawnHitBurst(contactX, contactY, isHeavy);
      this.cameraController.addShake(isHeavy ? 0.58 : 0.28);

      const newCombo =
        attackerSide === 'left' ? (this.p1ComboCount += 1) : (this.p2ComboCount += 1);

      if (result.guardBroken) {
        this.sfx.playArmorClank();
        this.vfx.spawnGuardBreakBurst(contactX, contactY);
        this.cameraController.addShake(0.7);
        this.hud.triggerScreenFlash('rgba(249, 115, 22, 0.35)');
        this.hud.spawnCallout(defenderSide, 'GUARD CRUSH!', 'crimson');
      } else if (isSpecial) {
        this.hud.triggerScreenFlash('rgba(249, 115, 22, 0.35)');
      }

      if (comboName) {
        const hitLabel = newCombo >= 2 ? ` · ${newCombo} HITS!` : '!';
        this.hud.spawnCallout(attackerSide, `${comboName.toUpperCase()}${hitLabel}`, 'gold');
      } else if (newCombo >= 2) {
        this.hud.spawnCallout(attackerSide, `${newCombo} HITS! KOMBO!`, 'gold');
      } else if (isSweep) {
        this.hud.spawnCallout(attackerSide, 'SWEEP KNOCKDOWN!', 'gold');
      } else if (isUppercut) {
        this.hud.spawnCallout(attackerSide, 'KHATAK! UPPERCUT!', 'gold');
      } else if (isHeavy) {
        this.hud.spawnCallout(attackerSide, `${moveName.toUpperCase()}!`, 'gold');
      }
    }

    if (result.koTriggered) {
      this.handleRoundKnockout(attacker, defender, 'ko');
    }
  }

  private handleRoundKnockout(
    winner: Fighter,
    loser: Fighter,
    reason: 'ko' | 'time',
  ): void {
    if (this.phase !== 'fighting') return;
    if (winner.id === 'p1') {
      this.p1Rounds = Math.min(ROUNDS_TO_WIN, this.p1Rounds + 1);
    } else {
      this.p2Rounds = Math.min(ROUNDS_TO_WIN, this.p2Rounds + 1);
    }

    const winnerRounds = winner.id === 'p1' ? this.p1Rounds : this.p2Rounds;
    arcadeBgm.setDucked(true);

    if (winnerRounds >= ROUNDS_TO_WIN) {
      this.enterFinishHim(winner, loser);
      return;
    }

    // Non-deciding round win: quick KO -> next round reset
    this.phase = 'round_over';
    this.roundTransitionEndMs = performance.now() + 1900;
    loser.enterKnockout();
    this.sfx.playFinishHimGong();
    this.cameraController.addShake(0.6);
    this.hud.triggerScreenFlash('rgba(245, 158, 11, 0.35)');

    const winnerLabel =
      winner.id === 'p1' ? winner.config.displayName : this.getMatchupLabels().p2Name;
    this.hud.showBanner(
      reason === 'time' ? 'TIME OVER!' : 'K.O.!',
      `${winnerLabel} TAKES ROUND ${this.currentRound}`,
      'neutral',
    );
  }

  private enterFinishHim(winner: Fighter, loser: Fighter): void {
    this.phase = 'finish_him';
    this.aiRoastalityTimer = 0;
    loser.enterDizzy();
    arcadeBgm.setDucked(true);
    this.sfx.playFinishHimGong();
    this.cameraController.addShake(0.65);
    this.hud.triggerScreenFlash('rgba(220, 38, 38, 0.42)');
    if (winner.id === 'p2' && this.isCpuMode()) {
      const { p2Name } = this.getMatchupLabels();
      const isBrutalAi = this.ai.getEffectiveDifficulty() === 'brutal';
      this.aiRoastalityTimer = isBrutalAi ? 0.22 : 0.8;
      this.hud.showBanner(
        'FINISH HIM!',
        `${p2Name} PREPARES ROASTALITY...`,
        'finish',
      );
      return;
    }
    const triggerKey = winner.id === 'p1' ? 'SPACE' : this.gameMode === 'versus' ? 'ENTER' : 'SPACE';
    this.hud.showBanner(
      'FINISH HIM!',
      `${winner.config.displayName}: PRESS [${triggerKey}] FOR ROASTALITY`,
      'finish',
    );
  }

  private handleTimeOver(): void {
    if (!this.p1 || !this.p2) return;
    if (this.p2.hp <= this.p1.hp) {
      this.p2.hp = 0;
      this.handleRoundKnockout(this.p1, this.p2, 'time');
    } else {
      this.p1.hp = 0;
      this.handleRoundKnockout(this.p2, this.p1, 'time');
    }
  }

  private syncHud(): void {
    if (!this.p1 || !this.p2) return;
    const { p2Name, p2Subtitle, isMirrorMatch, isBossMatch } = this.getMatchupLabels();
    const towerStageLabel =
      this.gameMode === 'tower'
        ? isBossMatch
          ? 'FINAL BOSS 4/4'
          : `STAGE ${this.towerStageIndex + 1}/4`
        : undefined;
    const effectiveDiff = this.ai.getEffectiveDifficulty();
    const isBrutalAi = this.isCpuMode() && effectiveDiff === 'brutal';
    const difficultyLabel = this.isCpuMode() ? effectiveDiff.toUpperCase() : undefined;
    this.hud.setFinisherReady(this.phase === 'finish_him' && this.p2.state === 'dizzy');

    this.hud.update({
      p1Id: this.p1.config.nickname,
      p1Name: this.p1.config.displayName,
      p1Subtitle: this.p1.config.archetype,
      p1PortraitUrl: this.p1.config.portraitUrl,
      p1Hp: this.p1.hp,
      p1MaxHp: this.p1.maxHp,
      p1Roast: this.p1.roastMeter,
      p1Rounds: this.p1Rounds,
      p2Id: this.p2.config.nickname,
      p2Name,
      p2Subtitle,
      p2PortraitUrl: this.p2.config.portraitUrl,
      p2Hp: this.p2.hp,
      p2MaxHp: this.p2.maxHp,
      p2Roast: this.p2.roastMeter,
      p2Rounds: this.p2Rounds,
      isMirrorMatch,
      isBossMatch,
      isBrutalAi,
      towerStageLabel,
      difficultyLabel,
      timerSeconds: this.roundTimer,
      specialCost: this.p1.config.moves.special.meterCost,
      specialName: this.p1.config.moves.special.name,
      spellCost: this.p1.config.moves.spell.meterCost,
      spellName: this.p1.config.moves.spell.name,
    });
  }

  private loop = (timestamp: number): void => {
    const rawDt = Math.min(0.05, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;

    this.arena.update(rawDt);
    this.vfx.update(rawDt);

    if (this.flowState === 'TITLE') {
      this.titleActionTimer -= rawDt;
      if (this.titleActionTimer <= 0 && this.titleLeftRig && this.titleRightRig) {
        this.titleActionTimer = 2.6;
        const moves = ['idle', 'punch_light', 'block', 'taunt'] as const;
        const pickA = moves[Math.floor(Math.random() * moves.length)];
        const pickB = moves[Math.floor(Math.random() * moves.length)];
        this.titleLeftRig.play(pickA, 0.14, { forceRestart: pickA !== 'idle' });
        this.titleRightRig.play(pickB, 0.14, { forceRestart: pickB !== 'idle' });
      }
      this.titleLeftRig?.update(rawDt);
      this.titleRightRig?.update(rawDt);
      this.cameraController.update(rawDt, -2.15, 2.15);
      this.renderer.render(this.scene, this.cameraController.camera);
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    if (this.flowState === 'SELECT') {
      const rig1 = this.previewRigs.get(`p1:${this.selectState.p1FighterId}`);
      const rig2 = this.previewRigs.get(`p2:${this.selectState.p2FighterId}`);
      rig1?.update(rawDt);
      rig2?.update(rawDt);

      if (this.selectAutoAdvanceTimer > 0) {
        this.selectAutoAdvanceTimer -= rawDt;
        if (this.selectAutoAdvanceTimer <= 0) {
          if (this.selectState.mode === 'tower') {
            this.beginTowerRun();
          } else {
            this.beginVsSplash();
          }
        }
      }

      this.cameraController.update(rawDt, -0.78, 0.78);
      this.renderer.render(this.scene, this.cameraController.camera);
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    if (this.flowState === 'TOWER_LADDER') {
      const elapsedSec = (performance.now() - this.towerLadderStartMs) / 1000;
      if (elapsedSec >= TOWER_LADDER_DURATION) {
        this.beginVsSplash();
      }
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    if (this.flowState === 'VS_SPLASH') {
      const elapsedSec = (performance.now() - this.vsStartTimeMs) / 1000;
      if (elapsedSec >= VS_SPLASH_DURATION && this.vsMatchReady) {
        this.enterFightFromSplash();
      }
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    if (this.flowState === 'TOWER_CHAMPION') {
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    if (!this.p1 || !this.p2) {
      this.renderer.render(this.scene, this.cameraController.camera);
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    if (this.isMoveListOpen) {
      if (this.phase === 'round_over' && this.roundTransitionEndMs > 0) {
        this.roundTransitionEndMs += rawDt * 1000;
      }
      this.renderer.render(this.scene, this.cameraController.camera);
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    if (this.bannerHideTimer > 0 && this.phase === 'fighting') {
      this.bannerHideTimer -= rawDt;
      if (this.bannerHideTimer <= 0) {
        this.hud.hideBanner();
      }
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= rawDt;
      this.cameraController.update(rawDt, this.p1.x, this.p2.x, Math.max(this.p1.y, this.p2.y));
      this.renderer.render(this.scene, this.cameraController.camera);
      this.animFrameId = requestAnimationFrame(this.loop);
      return;
    }

    const simDt = rawDt * this.timeScale;

    if (this.phase === 'fighting') {
      this.roundTimer = Math.max(0, this.roundTimer - rawDt);
      if (this.roundTimer <= 0) {
        this.handleTimeOver();
      } else {
        this.handlePlayerMovement(simDt);
        if (this.isCpuMode()) {
          const incomingToAi = this.projectiles.find((p) => p.ownerId === 'p1') ?? null;
          const aiAction = this.ai.update(
            simDt,
            this.p2,
            this.p1,
            incomingToAi ? { x: incomingToAi.x, vx: incomingToAi.vx } : null,
          );
          if (aiAction.usedSpell) {
            this.hud.spawnCallout('right', `${this.p2.config.moves.spell.name.toUpperCase()}!`, 'crimson');
          } else if (aiAction.usedSpecial) {
            this.hud.spawnCallout('right', `${this.p2.config.moves.special.name.toUpperCase()}!`, 'crimson');
          } else if (aiAction.usedThrow) {
            this.executeThrow(this.p2, this.p1, 'right');
          }
        }

        this.resolveAutoFacing();
        this.p1.update(simDt);
        this.p2.update(simDt);
        this.flushFighterEvents(this.p1);
        this.flushFighterEvents(this.p2);
        this.resolveFighterSeparation(simDt);
        this.resolveAutoFacing();
        this.resolveCombatHits();
        this.updateProjectiles(simDt);
        if (this.p2.state !== 'hitstun') this.p1ComboCount = 0;
        if (this.p1.state !== 'hitstun') this.p2ComboCount = 0;
      }
    } else if (this.phase === 'round_over') {
      this.p1.update(simDt);
      this.p2.update(simDt);
      if (performance.now() >= this.roundTransitionEndMs) {
        this.currentRound++;
        this.startRound(true);
      }
    } else if (this.phase === 'finish_him') {
      if (this.aiRoastalityTimer > 0) {
        this.aiRoastalityTimer -= rawDt;
        if (this.aiRoastalityTimer <= 0 && this.p1 && this.p2) {
          this.aiRoastalityTimer = 0;
          this.triggerRoastality(this.p2, this.p1);
        }
      } else {
        this.handlePlayerMovement(simDt);
      }
      this.resolveAutoFacing();
      this.p1.update(simDt);
      this.p2.update(simDt);
      this.resolveFighterSeparation(simDt);
      this.resolveAutoFacing();
    } else if (this.phase === 'roastality') {
      this.roastalityElapsed += rawDt;
      const winner = this.roastalityWinner ?? this.p1;
      const loser = this.roastalityLoser ?? this.p2;

      if (!this.roastalityImpactDone && this.roastalityElapsed >= 0.42) {
        this.roastalityImpactDone = true;
        this.timeScale = 0.35;
        loser.enterKnockout();
        this.sfx.playRoastalityImpact();
        this.vfx.spawnRoastalityExplosion(loser.x, 1.25);
        this.cameraController.addShake(0.95);
        this.hud.triggerScreenFlash('rgba(239, 68, 68, 0.58)');
        const actionMode: PostActionMode =
          this.gameMode === 'tower'
            ? winner.id === 'p1'
              ? this.towerStageIndex < 3
                ? 'tower_win'
                : 'tower_boss_win'
              : 'tower_loss'
            : 'default';
        this.hud.showBanner(
          'ROASTALITY',
          this.activeRoastSubtitle,
          'roastality',
          true,
          actionMode,
        );
      }

      if (this.roastalityImpactDone && this.roastalityElapsed >= 1.7) {
        this.timeScale = 1;
        this.phase = 'ended';
        this.flowState = 'POST_MATCH';
        winner.playVictoryDance();
        this.playVictoryBgm();
        const roastPlaying = this.sfx.isRoastPlaying();
        arcadeBgm.setDucked(roastPlaying);
        this.sfx.setBgmDucked(roastPlaying);
        this.cameraController.setRoastalityCloseUp(true, winner.x);
      }

      this.p1.update(simDt);
      this.p2.update(simDt);
    } else {
      this.p1.update(simDt);
      this.p2.update(simDt);
    }

    if (this.p1.state === 'special' || this.p2.state === 'special') {
      this.dashTrailTimer += rawDt;
      if (this.dashTrailTimer >= 0.04) {
        this.dashTrailTimer = 0;
        if (this.p1.state === 'special') this.vfx.spawnDashTrail(this.p1.x, 0.95);
        if (this.p2.state === 'special') this.vfx.spawnDashTrail(this.p2.x, 0.95);
      }
    }

    this.cameraController.update(rawDt, this.p1.x, this.p2.x, Math.max(this.p1.y, this.p2.y));
    this.syncHud();
    this.renderer.render(this.scene, this.cameraController.camera);

    this.animFrameId = requestAnimationFrame(this.loop);
  };

  dispose(): void {
    this.sfx.stopRoast();
    this.sfx.disposeBgm();
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('pointerdown', this.handlePointerDown);
    this.clearCombatFighters();
    this.clearPreviewGroup();
    for (const rig of this.previewRigs.values()) {
      rig.dispose();
    }
    this.previewRigs.clear();
    this.arcadeScreens.dispose();
    this.renderer.dispose();
  }
}
