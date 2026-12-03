import {
  FIGHTER_ROSTER,
  getFighterConfig,
  getFighterDisplayStats,
  type FighterConfig,
} from '../data/fighters';
import {
  getArenaConfig,
  getTowerArenaId,
  type ArenaSelectChoice,
} from '../data/arenas';
import type { AIDifficulty } from '../engine/AIController';

export type GameMode = 'tower' | 'quick' | 'versus';
export type GameFlowState =
  | 'TITLE'
  | 'SELECT'
  | 'TOWER_LADDER'
  | 'VS_SPLASH'
  | 'FIGHT'
  | 'POST_MATCH'
  | 'TOWER_CHAMPION';

export interface SelectRenderState {
  mode: GameMode;
  difficulty: AIDifficulty;
  p1CursorIndex: number; // 0..4 fighters, 5 = RANDOM
  p2CursorIndex: number;
  p1FighterId: string;
  p2FighterId: string;
  p1Locked: boolean;
  p2Locked: boolean;
  p1JustLocked: boolean;
  p2JustLocked: boolean;
  selectedArenaChoice: ArenaSelectChoice;
}

export interface TowerLadderRenderState {
  p1FighterId: string;
  difficulty: AIDifficulty;
  opponents: string[]; // length 4, stage 0..3
  currentStageIndex: number; // 0..3
}

export interface TowerChampionRenderState {
  winnerId: string;
  difficulty: AIDifficulty;
  clearTimeMs: number;
}

export interface ArcadeScreenCallbacks {
  onSelectMode: (mode: GameMode) => void;
  onSelectDifficulty: (difficulty: AIDifficulty) => void;
  onCycleArena: (delta: number) => void;
  onToggleRandomArena: () => void;
  onSelectHover: (slot: 'p1' | 'p2', cursorIndex: number) => void;
  onSelectCardClick: (cursorIndex: number) => void;
  onOpenSelectMoves: () => void;
  onFightStartClick: () => void;
  onBackToTitle: () => void;
  onToggleMute: () => boolean;
  onTitleHover: () => void;
  onChampionNewRun: () => void;
  onChampionCharSelect: () => void;
  onChampionTitle: () => void;
}

const VS_MATCHUP_TAGLINES = [
  'PATIA STREET SHOWDOWN',
  'KIIT SQUARE KOMBAT',
  'INFOCITY RIVALRY',
  'CHAI TAPRI CLASH',
  'NIGHT HOSTEL RUMBLE',
];

const DIFFICULTY_META: Record<AIDifficulty, { label: string; desc: string }> = {
  chill: { label: 'CHILL', desc: 'Relaxed reactions, light blocking' },
  patia: { label: 'PATIA', desc: 'Balanced spacing & specials' },
  toxic: { label: 'TOXIC', desc: 'Blocks strings, punishes whiffs, aggressive specials' },
  brutal: { label: 'BRUTAL', desc: 'NO MERCY — Boss reads, anti-airs & ruthless kombos' },
};

const TITLE_MODES: GameMode[] = ['tower', 'quick', 'versus'];

export function formatClearTime(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalTenths = Math.floor(safeMs / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const secs = totalSec % 60;
  const mins = Math.floor(totalSec / 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export class ArcadeScreens {
  private readonly root: HTMLElement;
  private readonly callbacks: ArcadeScreenCallbacks;

  private readonly muteBtn: HTMLButtonElement;
  private readonly fullscreenBtn: HTMLButtonElement;
  private readonly rotateOverlay: HTMLElement;
  private readonly rotateDismissBtn: HTMLButtonElement;
  private readonly titleOverlay: HTMLElement;
  private readonly titleModeBtns: HTMLButtonElement[];

  private readonly selectOverlay: HTMLElement;
  private readonly selectModeBadge: HTMLElement;
  private readonly selectBackBtn: HTMLButtonElement;
  private readonly selectMovesBtn: HTMLButtonElement;
  private readonly difficultyBarEl: HTMLElement;
  private readonly difficultyDescEl: HTMLElement;
  private readonly difficultyPills: HTMLButtonElement[];
  private readonly p1CardEl: HTMLElement;
  private readonly p2CardEl: HTMLElement;
  private readonly stageBarEl: HTMLElement;
  private readonly stagePrevBtn: HTMLButtonElement;
  private readonly stageNextBtn: HTMLButtonElement;
  private readonly stageNamePillEl: HTMLElement;
  private readonly stageRandomBtn: HTMLButtonElement;
  private readonly rosterGridEl: HTMLElement;
  private readonly fightNowBtn: HTMLButtonElement;
  private readonly selectHintEl: HTMLElement;

  private readonly towerOverlay: HTMLElement;
  private readonly towerHeaderMetaEl: HTMLElement;
  private readonly towerStageCalloutEl: HTMLElement;
  private readonly towerRungsEl: HTMLElement;

  private readonly vsOverlay: HTMLElement;
  private readonly vsP1Img: HTMLImageElement;
  private readonly vsP1Name: HTMLElement;
  private readonly vsP1Role: HTMLElement;
  private readonly vsP2Wrap: HTMLElement;
  private readonly vsP2Img: HTMLImageElement;
  private readonly vsP2Name: HTMLElement;
  private readonly vsP2Role: HTMLElement;
  private readonly vsTaglineEl: HTMLElement;
  private readonly vsArenaPillEl: HTMLElement;

  private readonly championOverlay: HTMLElement;
  private readonly champPortraitImg: HTMLImageElement;
  private readonly champNameEl: HTMLElement;
  private readonly champRoleEl: HTMLElement;
  private readonly champDiffBadgeEl: HTMLElement;
  private readonly champTimeEl: HTMLElement;
  private readonly champReplayBtn: HTMLButtonElement;
  private readonly champSelectBtn: HTMLButtonElement;
  private readonly champTitleBtn: HTMLButtonElement;

  private titleSelectedIdx = 0;

  constructor(hostRoot: HTMLElement, callbacks: ArcadeScreenCallbacks) {
    this.callbacks = callbacks;

    const wrapper = document.createElement('div');
    wrapper.className = 'arcade-screens-layer';
    wrapper.innerHTML = `
      <button class="arcade-fullscreen-btn" id="arcade-fullscreen-btn" type="button" aria-label="Toggle Fullscreen" title="Toggle Fullscreen">
        <span>⛶</span>
      </button>
      <button class="arcade-mute-btn" id="arcade-mute-btn" type="button" aria-label="Toggle Sound" title="Toggle Sound">
        <span class="mute-icon">🔊</span>
      </button>

      <!-- MOBILE PORTRAIT ROTATE PROMPT -->
      <div class="mobile-rotate-overlay" id="mobile-rotate-overlay" role="dialog" aria-live="polite">
        <div class="rotate-card">
          <div class="rotate-icon">📱↻</div>
          <div class="rotate-title">ROTATE DEVICE FOR BEST EXPERIENCE</div>
          <p class="rotate-sub">Landscape mode gives full 3D arena visibility &amp; ergonomic thumb controls.</p>
          <button class="rotate-dismiss-btn" id="rotate-dismiss-btn" type="button">PLAY IN PORTRAIT ANYWAY</button>
        </div>
      </div>

      <!-- TITLE SCREEN -->
      <section class="arcade-title-screen" id="arcade-title-screen">
        <div class="title-vignette"></div>
        <div class="title-content">
          <div class="title-kicker">BHUBANESWAR STREET KOMBAT</div>
          <h1 class="title-logo">MK PATIA</h1>
          <div class="title-sub">BHUBANESWAR ROAST KOMBAT</div>

          <div class="title-menu" role="menu">
            <button class="title-mode-btn active" id="btn-mode-tower" type="button" data-mode="tower">
              <span class="btn-diamond">◆</span> PATIA TOWER <small>(ARCADE LADDER)</small>
            </button>
            <button class="title-mode-btn" id="btn-mode-quick" type="button" data-mode="quick">
              <span class="btn-diamond">◆</span> QUICK MATCH <small>(1P VS CPU)</small>
            </button>
            <button class="title-mode-btn" id="btn-mode-versus" type="button" data-mode="versus">
              <span class="btn-diamond">◆</span> VERSUS <small>(2P LOCAL)</small>
            </button>
          </div>

          <div class="title-controls-legend">
            <div><strong>1P:</strong> <kbd>A</kbd><kbd>D</kbd> Move (2× Dash) · <kbd>W</kbd> Jump · <kbd>S</kbd> Block · <kbd>E</kbd> Throw · <kbd>J·J·K</kbd> Kombo · <kbd>S+J</kbd> Sweep · <kbd>S+K</kbd> Uppercut · <kbd>S+L</kbd> Spell · <kbd>L</kbd> Special</div>
            <div><strong>2P Local:</strong> <kbd>←</kbd><kbd>→</kbd> Move (2× Dash) · <kbd>↑</kbd> Jump · <kbd>↓</kbd> Block · <kbd>O</kbd> Throw · <kbd>,</kbd><kbd>,</kbd><kbd>.</kbd> Kombo · <kbd>↓+,</kbd> Sweep · <kbd>↓+.</kbd> Uppercut · <kbd>↓+/</kbd> Spell · <kbd>/</kbd> Special</div>
            <div class="touch-note">Touch controls appear automatically on mobile / tablet screens</div>
          </div>
        </div>
      </section>

      <!-- CHARACTER SELECT SCREEN -->
      <section class="arcade-select-screen hidden" id="arcade-select-screen">
        <header class="select-header">
          <div class="select-nav-group">
            <button class="select-back-btn" id="select-back-btn" type="button">← BACK [ESC]</button>
            <button class="select-moves-btn" id="select-moves-btn" type="button">MOVES</button>
          </div>
          <div class="select-title-wrap">
            <h2 class="select-title">CHOOSE YOUR FIGHTER</h2>
            <div class="difficulty-selector" id="select-difficulty-bar">
              <span class="difficulty-label">CPU:</span>
              <div class="difficulty-pills" role="group" aria-label="CPU Difficulty">
                <button class="difficulty-pill" type="button" data-difficulty="chill">CHILL</button>
                <button class="difficulty-pill active" type="button" data-difficulty="patia">PATIA</button>
                <button class="difficulty-pill" type="button" data-difficulty="toxic">TOXIC</button>
                <button class="difficulty-pill" type="button" data-difficulty="brutal">BRUTAL</button>
              </div>
              <span class="difficulty-desc" id="select-difficulty-desc">Balanced spacing &amp; specials</span>
            </div>
          </div>
          <div class="select-mode-badge" id="select-mode-badge">PATIA TOWER</div>
        </header>

        <div class="select-stage-row">
          <aside class="fighter-info-card p1" id="select-p1-card"></aside>
          <div class="select-preview-spacer"></div>
          <aside class="fighter-info-card p2" id="select-p2-card"></aside>
        </div>

        <footer class="select-bottom">
          <button class="select-fight-btn hidden" id="select-fight-btn" type="button">FIGHT!</button>
          <div class="stage-selector-bar" id="select-stage-bar">
            <span class="stage-selector-label">STAGE</span>
            <button class="stage-arrow-btn" id="stage-prev-btn" type="button" aria-label="Previous Stage">&lt;</button>
            <div class="stage-name-pill" id="stage-name-pill">PATIA ARENA</div>
            <button class="stage-arrow-btn" id="stage-next-btn" type="button" aria-label="Next Stage">&gt;</button>
            <button class="stage-random-btn" id="stage-random-btn" type="button">RANDOM</button>
          </div>
          <div class="roster-grid" id="select-roster-grid"></div>
          <div class="select-controls-hint" id="select-controls-hint"></div>
        </footer>
      </section>

      <!-- PATIA TOWER LADDER OVERLAY -->
      <section class="arcade-tower-screen hidden" id="arcade-tower-screen">
        <div class="tower-backdrop"></div>
        <div class="tower-panel">
          <div class="tower-kicker" id="tower-header-meta">P1: HONDU · CPU: PATIA</div>
          <h2 class="tower-title">PATIA TOWER</h2>
          <div class="tower-stage-callout" id="tower-stage-callout">STAGE 1/4</div>
          <div class="tower-rungs" id="tower-rungs"></div>
        </div>
      </section>

      <!-- VS SPLASH SCREEN -->
      <section class="arcade-vs-screen hidden" id="arcade-vs-screen">
        <div class="vs-backdrop"></div>
        <div class="vs-tagline" id="vs-tagline">PATIA STREET SHOWDOWN</div>
        <div class="vs-arena-pill" id="vs-arena-pill">ARENA: PATIA ARENA</div>
        <div class="vs-cards-row">
          <div class="vs-fighter-panel p1">
            <div class="vs-portrait-frame p1">
              <img id="vs-p1-img" alt="P1 Portrait" />
            </div>
            <div class="vs-fighter-name" id="vs-p1-name">HONDU</div>
            <div class="vs-fighter-role" id="vs-p1-role">Heavy Tank / Brawler</div>
          </div>

          <div class="vs-emblem">VS</div>

          <div class="vs-fighter-panel p2">
            <div class="vs-portrait-frame p2" id="vs-p2-frame">
              <img id="vs-p2-img" alt="P2 Portrait" />
            </div>
            <div class="vs-fighter-name" id="vs-p2-name">PIG</div>
            <div class="vs-fighter-role" id="vs-p2-role">Heavy Brawler</div>
          </div>
        </div>
      </section>

      <!-- KING OF PATIA CHAMPIONSHIP SCREEN -->
      <section class="arcade-champion-screen hidden" id="arcade-champion-screen">
        <div class="champion-backdrop"></div>
        <div class="champion-card">
          <div class="champion-kicker">PATIA TOWER CLEARED · 4 / 4 STAGES</div>
          <h2 class="champion-title">KING OF PATIA</h2>
          <div class="champion-portrait-frame">
            <img id="champ-portrait" alt="Champion Portrait" />
          </div>
          <div class="champion-name" id="champ-name">HONDU</div>
          <div class="champion-role" id="champ-role">Heavy Tank / Brawler</div>
          <div class="champion-meta-row">
            <span class="champion-badge" id="champ-difficulty">PATIA</span>
            <span class="champion-time-pill">CLEAR TIME <strong id="champ-time">00:00.0</strong></span>
          </div>
          <div class="champion-actions">
            <button class="mk-rematch-btn" id="champ-replay-btn" type="button">NEW TOWER RUN [R]</button>
            <button class="mk-rematch-btn secondary" id="champ-select-btn" type="button">CHARACTER SELECT [C]</button>
            <button class="mk-rematch-btn secondary" id="champ-title-btn" type="button">MAIN MENU [ESC]</button>
          </div>
        </div>
      </section>
    `;

    hostRoot.appendChild(wrapper);
    this.root = wrapper;

    this.muteBtn = wrapper.querySelector('#arcade-mute-btn') as HTMLButtonElement;
    this.fullscreenBtn = wrapper.querySelector('#arcade-fullscreen-btn') as HTMLButtonElement;
    this.rotateOverlay = wrapper.querySelector('#mobile-rotate-overlay') as HTMLElement;
    this.rotateDismissBtn = wrapper.querySelector('#rotate-dismiss-btn') as HTMLButtonElement;
    this.titleOverlay = wrapper.querySelector('#arcade-title-screen') as HTMLElement;
    this.titleModeBtns = [
      wrapper.querySelector('#btn-mode-tower') as HTMLButtonElement,
      wrapper.querySelector('#btn-mode-quick') as HTMLButtonElement,
      wrapper.querySelector('#btn-mode-versus') as HTMLButtonElement,
    ];

    this.selectOverlay = wrapper.querySelector('#arcade-select-screen') as HTMLElement;
    this.selectModeBadge = wrapper.querySelector('#select-mode-badge') as HTMLElement;
    this.selectBackBtn = wrapper.querySelector('#select-back-btn') as HTMLButtonElement;
    this.selectMovesBtn = wrapper.querySelector('#select-moves-btn') as HTMLButtonElement;
    this.difficultyBarEl = wrapper.querySelector('#select-difficulty-bar') as HTMLElement;
    this.difficultyDescEl = wrapper.querySelector('#select-difficulty-desc') as HTMLElement;
    this.difficultyPills = Array.from(
      wrapper.querySelectorAll<HTMLButtonElement>('.difficulty-pill'),
    );
    this.p1CardEl = wrapper.querySelector('#select-p1-card') as HTMLElement;
    this.p2CardEl = wrapper.querySelector('#select-p2-card') as HTMLElement;
    this.stageBarEl = wrapper.querySelector('#select-stage-bar') as HTMLElement;
    this.stagePrevBtn = wrapper.querySelector('#stage-prev-btn') as HTMLButtonElement;
    this.stageNextBtn = wrapper.querySelector('#stage-next-btn') as HTMLButtonElement;
    this.stageNamePillEl = wrapper.querySelector('#stage-name-pill') as HTMLElement;
    this.stageRandomBtn = wrapper.querySelector('#stage-random-btn') as HTMLButtonElement;
    this.rosterGridEl = wrapper.querySelector('#select-roster-grid') as HTMLElement;
    this.fightNowBtn = wrapper.querySelector('#select-fight-btn') as HTMLButtonElement;
    this.selectHintEl = wrapper.querySelector('#select-controls-hint') as HTMLElement;

    this.towerOverlay = wrapper.querySelector('#arcade-tower-screen') as HTMLElement;
    this.towerHeaderMetaEl = wrapper.querySelector('#tower-header-meta') as HTMLElement;
    this.towerStageCalloutEl = wrapper.querySelector('#tower-stage-callout') as HTMLElement;
    this.towerRungsEl = wrapper.querySelector('#tower-rungs') as HTMLElement;

    this.vsOverlay = wrapper.querySelector('#arcade-vs-screen') as HTMLElement;
    this.vsP1Img = wrapper.querySelector('#vs-p1-img') as HTMLImageElement;
    this.vsP1Name = wrapper.querySelector('#vs-p1-name') as HTMLElement;
    this.vsP1Role = wrapper.querySelector('#vs-p1-role') as HTMLElement;
    this.vsP2Wrap = wrapper.querySelector('#vs-p2-frame') as HTMLElement;
    this.vsP2Img = wrapper.querySelector('#vs-p2-img') as HTMLImageElement;
    this.vsP2Name = wrapper.querySelector('#vs-p2-name') as HTMLElement;
    this.vsP2Role = wrapper.querySelector('#vs-p2-role') as HTMLElement;
    this.vsTaglineEl = wrapper.querySelector('#vs-tagline') as HTMLElement;
    this.vsArenaPillEl = wrapper.querySelector('#vs-arena-pill') as HTMLElement;

    this.championOverlay = wrapper.querySelector('#arcade-champion-screen') as HTMLElement;
    this.champPortraitImg = wrapper.querySelector('#champ-portrait') as HTMLImageElement;
    this.champNameEl = wrapper.querySelector('#champ-name') as HTMLElement;
    this.champRoleEl = wrapper.querySelector('#champ-role') as HTMLElement;
    this.champDiffBadgeEl = wrapper.querySelector('#champ-difficulty') as HTMLElement;
    this.champTimeEl = wrapper.querySelector('#champ-time') as HTMLElement;
    this.champReplayBtn = wrapper.querySelector('#champ-replay-btn') as HTMLButtonElement;
    this.champSelectBtn = wrapper.querySelector('#champ-select-btn') as HTMLButtonElement;
    this.champTitleBtn = wrapper.querySelector('#champ-title-btn') as HTMLButtonElement;

    this.buildRosterGrid();
    this.bindEvents();
  }

  private buildRosterGrid(): void {
    const cardsHtml = FIGHTER_ROSTER.map(
      (f, idx) => `
      <button class="roster-card" type="button" data-index="${idx}" data-fighter-id="${f.id}">
        <img class="roster-card-img" src="${f.portraitUrl ?? ''}" alt="${f.displayName}" />
        <span class="roster-card-name">${f.displayName}</span>
        <span class="roster-card-tags"></span>
      </button>`,
    ).join('');

    const randomIdx = FIGHTER_ROSTER.length;
    const randomCardHtml = `
      <button class="roster-card roster-random" type="button" data-index="${randomIdx}" data-fighter-id="random">
        <div class="random-q">?</div>
        <span class="roster-card-name">RANDOM</span>
        <span class="roster-card-tags"></span>
      </button>`;

    this.rosterGridEl.innerHTML = cardsHtml + randomCardHtml;
  }

  private bindEvents(): void {
    this.muteBtn.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.syncMuteIcon(muted);
      this.muteBtn.blur();
    });

    this.fullscreenBtn.addEventListener('click', () => {
      this.fullscreenBtn.blur();
      void this.toggleFullscreen();
    });

    this.rotateDismissBtn.addEventListener('click', () => {
      this.rotateDismissBtn.blur();
      this.rotateOverlay.classList.add('dismissed');
    });

    this.titleModeBtns.forEach((btn, idx) => {
      btn.addEventListener('mouseenter', () => {
        if (this.titleSelectedIdx !== idx) {
          this.titleSelectedIdx = idx;
          this.syncTitleFocus();
          this.callbacks.onTitleHover();
        }
      });
      btn.addEventListener('click', () => {
        btn.blur();
        const mode = (btn.dataset.mode as GameMode) ?? 'tower';
        this.callbacks.onSelectMode(mode);
      });
    });

    this.titleOverlay.addEventListener('pointerdown', () => {
      this.titleOverlay.classList.add('intro-skipped');
    });

    this.selectBackBtn.addEventListener('click', () => {
      this.selectBackBtn.blur();
      this.callbacks.onBackToTitle();
    });

    this.selectMovesBtn.addEventListener('click', () => {
      this.selectMovesBtn.blur();
      this.callbacks.onOpenSelectMoves();
    });

    this.difficultyPills.forEach((pill) => {
      pill.addEventListener('click', () => {
        pill.blur();
        const diff = (pill.dataset.difficulty as AIDifficulty) ?? 'patia';
        this.callbacks.onSelectDifficulty(diff);
      });
    });

    this.stagePrevBtn.addEventListener('click', () => {
      this.stagePrevBtn.blur();
      this.callbacks.onCycleArena(-1);
    });

    this.stageNextBtn.addEventListener('click', () => {
      this.stageNextBtn.blur();
      this.callbacks.onCycleArena(1);
    });

    this.stageRandomBtn.addEventListener('click', () => {
      this.stageRandomBtn.blur();
      this.callbacks.onToggleRandomArena();
    });

    this.fightNowBtn.addEventListener('click', () => {
      this.fightNowBtn.blur();
      this.callbacks.onFightStartClick();
    });

    this.rosterGridEl.querySelectorAll<HTMLButtonElement>('.roster-card').forEach((card) => {
      const idx = Number(card.dataset.index ?? '0');
      card.addEventListener('mouseenter', () => {
        this.callbacks.onSelectHover('auto' as 'p1' | 'p2', idx);
      });
      card.addEventListener('click', () => {
        card.blur();
        this.callbacks.onSelectCardClick(idx);
      });
    });

    this.champReplayBtn.addEventListener('click', () => this.callbacks.onChampionNewRun());
    this.champSelectBtn.addEventListener('click', () => this.callbacks.onChampionCharSelect());
    this.champTitleBtn.addEventListener('click', () => this.callbacks.onChampionTitle());
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        const orientation = (screen as unknown as { orientation?: { lock?: (o: string) => Promise<void> } }).orientation;
        await orientation?.lock?.('landscape').catch(() => {});
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen/orientation lock errors in unsupported webviews
    }
  }

  syncMuteIcon(muted: boolean): void {
    const icon = this.muteBtn.querySelector('.mute-icon');
    if (icon) {
      icon.textContent = muted ? '🔇' : '🔊';
    }
    this.muteBtn.classList.toggle('muted', muted);
  }

  skipTitleIntro(): void {
    this.titleOverlay.classList.add('intro-skipped');
  }

  moveTitleCursor(delta: number): void {
    const total = this.titleModeBtns.length;
    this.titleSelectedIdx = (this.titleSelectedIdx + delta + total) % total;
    this.syncTitleFocus();
    this.callbacks.onTitleHover();
  }

  confirmTitleCursor(): void {
    const mode = TITLE_MODES[this.titleSelectedIdx] ?? 'tower';
    this.callbacks.onSelectMode(mode);
  }

  private syncTitleFocus(): void {
    this.titleModeBtns.forEach((btn, idx) => {
      btn.classList.toggle('active', idx === this.titleSelectedIdx);
    });
  }

  setFlowState(state: GameFlowState): void {
    this.titleOverlay.classList.toggle('hidden', state !== 'TITLE');
    this.selectOverlay.classList.toggle('hidden', state !== 'SELECT');
    this.towerOverlay.classList.toggle('hidden', state !== 'TOWER_LADDER');
    this.vsOverlay.classList.toggle('hidden', state !== 'VS_SPLASH');
    this.championOverlay.classList.toggle('hidden', state !== 'TOWER_CHAMPION');

    if (state === 'TITLE') {
      this.titleOverlay.classList.remove('intro-skipped');
      this.syncTitleFocus();
    }
  }

  private renderInfoCard(
    el: HTMLElement,
    cfg: FighterConfig,
    slotLabel: string,
    isLocked: boolean,
    justLocked: boolean,
    isMirrorShadow: boolean,
  ): void {
    const stats = getFighterDisplayStats(cfg);
    const displayName = isMirrorShadow ? `${cfg.displayName} [SHADOW]` : cfg.displayName;
    const role = isMirrorShadow ? `SHADOW ${cfg.archetype}` : cfg.archetype;

    el.classList.toggle('locked', isLocked);
    el.classList.toggle('just-locked', justLocked);
    el.innerHTML = `
      <div class="info-card-top">
        <span class="info-slot-badge">${slotLabel}</span>
        <span class="info-lock-badge ${isLocked ? 'is-locked' : ''}">${isLocked ? 'LOCKED' : 'SELECTING'}</span>
      </div>
      <div class="info-fighter-name">${displayName}</div>
      <div class="info-fighter-role">${role}</div>
      <div class="info-stats">
        <div class="stat-row">
          <span class="stat-label">HP</span>
          <div class="stat-bar"><div class="stat-fill hp" style="width:${stats.hpPct}%"></div></div>
        </div>
        <div class="stat-row">
          <span class="stat-label">SPEED</span>
          <div class="stat-bar"><div class="stat-fill speed" style="width:${stats.speedPct}%"></div></div>
        </div>
        <div class="stat-row">
          <span class="stat-label">POWER</span>
          <div class="stat-bar"><div class="stat-fill power" style="width:${stats.powerPct}%"></div></div>
        </div>
      </div>
      <div class="info-move-tag"><strong>Spell [S+L]:</strong> ${cfg.moves.spell.name} · <strong>Special [L]:</strong> ${cfg.moves.special.name}</div>
      <div class="info-combos-list">
        ${cfg.combos
          .map(
            (c) =>
              `<div class="info-combo-row"><kbd>${c.notation}</kbd> <strong>${c.name}</strong> <span>${c.tag}</span></div>`,
          )
          .join('')}
      </div>
    `;
  }

  private renderTowerPreviewCard(
    el: HTMLElement,
    p1FighterId: string,
    difficulty: AIDifficulty,
  ): void {
    const opponents = FIGHTER_ROSTER.filter((f) => f.id !== p1FighterId);
    const diffMeta = DIFFICULTY_META[difficulty];

    el.classList.remove('locked', 'just-locked');
    el.innerHTML = `
      <div class="info-card-top">
        <span class="info-slot-badge">ARCADE LADDER</span>
        <span class="info-lock-badge is-locked">4 STAGES</span>
      </div>
      <div class="info-fighter-name">PATIA TOWER</div>
      <div class="info-fighter-role">CPU: ${diffMeta.label}${difficulty === 'toxic' ? ' (BOSS: BRUTAL)' : ''} · BOSS +20% HP</div>
      <div class="tower-preview-list">
        ${opponents
          .map((opp, idx) => {
            const arenaCfg = getArenaConfig(getTowerArenaId(idx));
            return `
          <div class="tower-preview-row ${idx === opponents.length - 1 ? 'boss' : ''}">
            <span class="tower-preview-stage">${idx === opponents.length - 1 ? 'BOSS' : `STG ${idx + 1}`}</span>
            <span class="tower-preview-name">${opp.displayName} <small class="tower-preview-arena">· ${arenaCfg.name}</small></span>
          </div>`;
          })
          .join('')}
      </div>
      <div class="info-move-tag"><strong>Clear All 4:</strong> Claim KING OF PATIA</div>
    `;
  }

  renderSelect(state: SelectRenderState): void {
    if (state.mode === 'tower') {
      this.selectModeBadge.textContent = 'PATIA TOWER · 4 STAGES';
    } else if (state.mode === 'quick') {
      this.selectModeBadge.textContent = 'QUICK MATCH · 1P VS CPU';
    } else {
      this.selectModeBadge.textContent = '2P LOCAL';
    }

    const showDifficulty = state.mode === 'tower' || state.mode === 'quick';
    this.difficultyBarEl.classList.toggle('hidden', !showDifficulty);
    if (showDifficulty) {
      this.difficultyPills.forEach((pill) => {
        const diff = pill.dataset.difficulty as AIDifficulty;
        pill.classList.toggle('active', diff === state.difficulty);
      });
      this.difficultyDescEl.textContent = DIFFICULTY_META[state.difficulty].desc;
    }

    const p1Cfg = getFighterConfig(state.p1FighterId);
    const p2Cfg = getFighterConfig(state.p2FighterId);
    const isMirror = state.p1Locked && state.p1FighterId === state.p2FighterId;

    this.renderInfoCard(
      this.p1CardEl,
      p1Cfg,
      'PLAYER 1',
      state.p1Locked,
      state.p1JustLocked,
      false,
    );

    if (state.mode === 'tower') {
      this.renderTowerPreviewCard(this.p2CardEl, state.p1FighterId, state.difficulty);
    } else {
      this.renderInfoCard(
        this.p2CardEl,
        p2Cfg,
        state.mode === 'quick' ? 'CPU OPPONENT' : 'PLAYER 2',
        state.p2Locked,
        state.p2JustLocked,
        isMirror,
      );
    }

    const cards = this.rosterGridEl.querySelectorAll<HTMLButtonElement>('.roster-card');
    cards.forEach((card) => {
      const idx = Number(card.dataset.index ?? '0');
      const isP1 = idx === state.p1CursorIndex;
      const isP2 =
        state.mode !== 'tower' &&
        idx === state.p2CursorIndex &&
        (state.mode === 'versus' || state.p1Locked);
      card.classList.toggle('hover-p1', isP1 && !isP2);
      card.classList.toggle('hover-p2', isP2 && !isP1);
      card.classList.toggle('hover-both', isP1 && isP2);
      card.classList.toggle('locked-p1', isP1 && state.p1Locked);
      card.classList.toggle('locked-p2', isP2 && state.p2Locked);

      const tagsEl = card.querySelector('.roster-card-tags');
      if (tagsEl) {
        if (isP1 && isP2) {
          tagsEl.innerHTML = `<span class="tag-p1">P1</span><span class="tag-p2">${state.mode === 'quick' ? 'CPU' : 'P2'}</span>`;
        } else if (isP1) {
          tagsEl.innerHTML = `<span class="tag-p1">P1</span>`;
        } else if (isP2) {
          tagsEl.innerHTML = `<span class="tag-p2">${state.mode === 'quick' ? 'CPU' : 'P2'}</span>`;
        } else {
          tagsEl.innerHTML = '';
        }
      }
    });

    const showStageSelector = state.mode !== 'tower';
    this.stageBarEl.classList.toggle('hidden', !showStageSelector);
    if (showStageSelector) {
      const isRandomStage = state.selectedArenaChoice === 'random';
      this.stageRandomBtn.classList.toggle('active', isRandomStage);
      if (state.selectedArenaChoice === 'random') {
        this.stageNamePillEl.textContent = 'RANDOM ARENA';
        this.stageNamePillEl.title = 'Picks one of the 6 Bhubaneswar arenas at random';
      } else {
        const arenaCfg = getArenaConfig(state.selectedArenaChoice);
        this.stageNamePillEl.textContent = arenaCfg.name.toUpperCase();
        this.stageNamePillEl.title = `${arenaCfg.name} — ${arenaCfg.subtitle}`;
      }
    }

    const readyToStart =
      state.mode === 'tower' ? state.p1Locked : state.p1Locked && state.p2Locked;
    this.fightNowBtn.textContent = state.mode === 'tower' ? 'CLIMB TOWER!' : 'FIGHT!';
    this.fightNowBtn.classList.toggle('hidden', !readyToStart);

    if (state.mode === 'tower') {
      this.selectHintEl.innerHTML = !state.p1Locked
        ? `<span><kbd>A</kbd>/<kbd>D</kbd> or Click to lock <strong>P1</strong></span> · <span>Pick CPU difficulty above</span> · <span><kbd>Enter</kbd>/<kbd>Space</kbd> Start</span>`
        : `<span>Entering Patia Tower... or click <strong>CLIMB TOWER!</strong></span>`;
    } else if (state.mode === 'quick') {
      this.selectHintEl.innerHTML = !state.p1Locked
        ? `<span><kbd>A</kbd>/<kbd>D</kbd> or Click to lock <strong>P1</strong></span> · <span><kbd>Enter</kbd>/<kbd>Space</kbd> Confirm</span>`
        : !state.p2Locked
          ? `<span><kbd>A</kbd>/<kbd>D</kbd> or Click to pick <strong>CPU</strong></span> · <span><kbd>Backspace</kbd> Re-pick P1</span>`
          : `<span>Launching match... or click <strong>FIGHT!</strong></span>`;
    } else {
      this.selectHintEl.innerHTML = `<span>P1: <kbd>A</kbd>/<kbd>D</kbd> + <kbd>F</kbd>/<kbd>Space</kbd></span> · <span>P2: <kbd>←</kbd>/<kbd>→</kbd> + <kbd>Enter</kbd></span> · <span>Click locks sequentially</span>`;
    }
  }

  showTowerLadder(state: TowerLadderRenderState): void {
    const p1Cfg = getFighterConfig(state.p1FighterId);
    const diffLabel = DIFFICULTY_META[state.difficulty].label;
    const isBoss = state.currentStageIndex === state.opponents.length - 1;

    this.towerHeaderMetaEl.textContent = `KOMBATANT: ${p1Cfg.displayName} · DIFFICULTY: ${diffLabel}`;
    this.towerStageCalloutEl.textContent = isBoss
      ? 'FINAL BOSS 4/4'
      : `STAGE ${state.currentStageIndex + 1}/4`;
    this.towerStageCalloutEl.classList.toggle('is-boss', isBoss);

    // Render vertically from top (FINAL BOSS 4/4) down to bottom (STAGE 1/4)
    const rungsHtml = [...state.opponents]
      .map((oppId, idx) => ({ oppId, idx }))
      .reverse()
      .map(({ oppId, idx }) => {
        const opp = getFighterConfig(oppId);
        const arenaCfg = getArenaConfig(getTowerArenaId(idx));
        const defeated = idx < state.currentStageIndex;
        const current = idx === state.currentStageIndex;
        const bossRung = idx === state.opponents.length - 1;
        const stageLabel = bossRung ? 'FINAL BOSS 4/4' : `STAGE ${idx + 1}/4`;
        const statusText = defeated
          ? 'DEFEATED ✕'
          : current
            ? bossRung
              ? 'BOSS FIGHT'
              : 'NEXT CHALLENGER'
            : 'UPCOMING';

        return `
          <div class="tower-rung ${defeated ? 'is-defeated' : ''} ${current ? 'is-current' : ''} ${bossRung ? 'is-boss' : ''}" data-stage="${idx + 1}">
            <span class="tower-rung-stage">${stageLabel}</span>
            <div class="tower-rung-portrait">
              <img src="${opp.portraitUrl ?? ''}" alt="${opp.displayName}" />
            </div>
            <div class="tower-rung-info">
              <div class="tower-rung-name">${opp.displayName}</div>
              <div class="tower-rung-role">${arenaCfg.name.toUpperCase()} · ${bossRung ? 'PATIA BOSS +20% HP' : opp.archetype}</div>
            </div>
            <span class="tower-rung-status">${statusText}</span>
          </div>
        `;
      })
      .join('');

    this.towerRungsEl.innerHTML = rungsHtml;
  }

  showVsSplash(
    p1: FighterConfig,
    p2: FighterConfig,
    options?: { stageLabel?: string; isBoss?: boolean; arenaName?: string; arenaSubtitle?: string },
  ): void {
    const isMirror = p1.id === p2.id;
    const isBoss = Boolean(options?.isBoss);
    const tagline =
      options?.stageLabel ??
      VS_MATCHUP_TAGLINES[Math.floor(Math.random() * VS_MATCHUP_TAGLINES.length)];
    this.vsTaglineEl.textContent = tagline;

    if (options?.arenaName) {
      this.vsArenaPillEl.textContent = options.arenaSubtitle
        ? `STAGE: ${options.arenaName.toUpperCase()} · ${options.arenaSubtitle.toUpperCase()}`
        : `STAGE: ${options.arenaName.toUpperCase()}`;
      this.vsArenaPillEl.classList.remove('hidden');
    } else {
      this.vsArenaPillEl.classList.add('hidden');
    }

    this.vsP1Img.src = p1.portraitUrl ?? '';
    this.vsP1Name.textContent = p1.displayName;
    this.vsP1Role.textContent = p1.archetype;

    this.vsP2Img.src = p2.portraitUrl ?? '';
    this.vsP2Img.classList.toggle('mirrored', true);
    this.vsP2Wrap.classList.toggle('shadow-tint', isMirror && !isBoss);
    this.vsP2Wrap.classList.toggle('boss-tint', isBoss);
    this.vsP2Name.textContent = isBoss
      ? `${p2.displayName} [PATIA BOSS]`
      : isMirror
        ? `${p2.displayName} [SHADOW]`
        : p2.displayName;
    this.vsP2Role.textContent = isBoss
      ? 'FINAL BOSS · +20% HP'
      : isMirror
        ? 'MIRROR CHALLENGER'
        : p2.archetype;

    // Retrigger entrance animations cleanly
    this.vsOverlay.classList.remove('animate-in');
    void this.vsOverlay.offsetWidth;
    this.vsOverlay.classList.add('animate-in');
  }

  showChampionScreen(state: TowerChampionRenderState): void {
    const winner = getFighterConfig(state.winnerId);
    const diffLabel = DIFFICULTY_META[state.difficulty].label;

    this.champPortraitImg.src = winner.portraitUrl ?? '';
    this.champNameEl.textContent = winner.displayName;
    this.champRoleEl.textContent = winner.archetype;
    this.champDiffBadgeEl.textContent = `DIFFICULTY: ${diffLabel}`;
    this.champDiffBadgeEl.dataset.difficulty = state.difficulty;
    this.champTimeEl.textContent = formatClearTime(state.clearTimeMs);
  }

  dispose(): void {
    this.root.remove();
  }
}
