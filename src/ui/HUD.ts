import type { FighterConfig } from '../data/fighters';

export interface HUDState {
  p1Id: string;
  p1Name: string;
  p1Subtitle: string;
  p1PortraitUrl?: string;
  p1Hp: number;
  p1MaxHp: number;
  p1Roast: number;
  p1Rounds: number;
  p2Id: string;
  p2Name: string;
  p2Subtitle: string;
  p2PortraitUrl?: string;
  p2Hp: number;
  p2MaxHp: number;
  p2Roast: number;
  p2Rounds: number;
  isMirrorMatch: boolean;
  isBossMatch?: boolean;
  isBrutalAi?: boolean;
  towerStageLabel?: string;
  difficultyLabel?: string;
  timerSeconds: number;
  specialCost: number;
  specialName: string;
  spellCost: number;
  spellName: string;
}

export type PostActionMode = 'default' | 'tower_win' | 'tower_boss_win' | 'tower_loss';

export type TouchInputAction =
  | 'left'
  | 'right'
  | 'dash'
  | 'block'
  | 'jump'
  | 'light'
  | 'heavy'
  | 'special'
  | 'throw'
  | 'roastality';

export interface HUDCallbacks {
  onRematch: () => void;
  onNextChallenger: () => void;
  onCharacterSelect: () => void;
  onToggleMoveList: () => void;
  onCloseMoveList: () => void;
  onTouchInput: (action: TouchInputAction, pressed: boolean) => void;
}

export class HUD {
  private readonly root: HTMLElement;
  private readonly hudEl: HTMLElement;
  private readonly p1NameEl: HTMLElement;
  private readonly p1RoleEl: HTMLElement;
  private readonly p2HudEl: HTMLElement;
  private readonly p2NameEl: HTMLElement;
  private readonly p2BossTagEl: HTMLElement;
  private readonly p2BrutalTagEl: HTMLElement;
  private readonly p2RoleEl: HTMLElement;
  private readonly p1PortraitImg: HTMLImageElement;
  private readonly p2PortraitImg: HTMLImageElement;
  private readonly p1PortraitFrame: HTMLElement;
  private readonly p2PortraitFrame: HTMLElement;
  private readonly p1Fill: HTMLElement;
  private readonly p1Trail: HTMLElement;
  private readonly p2Fill: HTMLElement;
  private readonly p2Trail: HTMLElement;
  private readonly p1RoundPipEls: HTMLElement[];
  private readonly p2RoundPipEls: HTMLElement[];
  private readonly timerEl: HTMLElement;
  private readonly matchBadgeEl: HTMLElement;

  private readonly p1RoastFill: HTMLElement;
  private readonly p1RoastText: HTMLElement;
  private readonly p1RoastTitleEl: HTMLElement;
  private readonly p1SpecialBadge: HTMLElement;

  private readonly p2RoastFill: HTMLElement;
  private readonly p2RoastText: HTMLElement;
  private readonly p2RoastTitleEl: HTMLElement;

  private readonly movesBtn: HTMLButtonElement;
  private readonly movesModalEl: HTMLElement;
  private readonly movesModeBadgeEl: HTMLElement;
  private readonly movesBodyEl: HTMLElement;
  private readonly movesCloseBtn: HTMLButtonElement;

  private readonly centerStageEl: HTMLElement;
  private readonly bannerEl: HTMLElement;
  private readonly subBannerEl: HTMLElement;
  private readonly postActionsEl: HTMLElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly rematchBtn: HTMLButtonElement;
  private readonly charSelectBtn: HTMLButtonElement;
  private readonly loadingEl: HTMLElement;
  private readonly loadingStatusEl: HTMLElement;
  private readonly flashOverlay: HTMLElement;
  private readonly calloutLayer: HTMLElement;
  private readonly touchFinBtn: HTMLButtonElement;

  constructor(root: HTMLElement, callbacks: HUDCallbacks) {
    this.root = root;
    this.root.innerHTML = `
      <div class="mk-hud hidden" id="mk-hud">
        <div class="mk-flash" id="mk-flash"></div>

        <!-- Subtle Top-Right [I] MOVES pill tucked beside Mute button -->
        <button
          class="mk-moves-btn"
          id="mk-moves-btn"
          type="button"
          title="Move List & Controls [I]"
        >
          <kbd>I</kbd> MOVES
        </button>

        <!-- Top Health & Timer Bar -->
        <header class="mk-top-bar">
          <div class="fighter-hud p1">
            <div class="fighter-portrait hidden" id="p1-portrait-frame">
              <img class="fighter-portrait-img" id="p1-portrait" alt="P1 Portrait" />
            </div>
            <div class="fighter-bar-col">
              <div class="fighter-meta">
                <span class="fighter-name" id="p1-name">HONDU</span>
                <span class="fighter-role" id="p1-role">HEAVY TANK / BRAWLER</span>
              </div>
              <div class="health-frame tilted-left">
                <div class="health-trail" id="p1-trail"></div>
                <div class="health-fill" id="p1-fill"></div>
              </div>
              <div class="round-pips p1" id="p1-round-pips" aria-label="Player 1 Round Wins">
                <span class="round-pip"></span>
                <span class="round-pip"></span>
              </div>
            </div>
          </div>

          <div class="timer-column">
            <div class="timer-emblem">
              <span class="timer-label">TIME</span>
              <span class="timer-value" id="round-timer">99</span>
            </div>
            <div class="hud-match-badge hidden" id="hud-match-badge"></div>
          </div>

          <div class="fighter-hud p2" id="p2-hud">
            <div class="fighter-bar-col">
              <div class="fighter-meta right">
                <span class="fighter-role" id="p2-role">HEAVY BRAWLER / PIG TANK</span>
                <span class="fighter-name-wrap">
                  <span class="boss-hud-tag hidden" id="p2-boss-tag">[PATIA BOSS]</span>
                  <span class="brutal-hud-tag hidden" id="p2-brutal-tag">BRUTAL</span>
                  <span class="fighter-name" id="p2-name">PIG</span>
                </span>
              </div>
              <div class="health-frame tilted-right">
                <div class="health-trail" id="p2-trail"></div>
                <div class="health-fill" id="p2-fill"></div>
              </div>
              <div class="round-pips p2" id="p2-round-pips" aria-label="Player 2 Round Wins">
                <span class="round-pip"></span>
                <span class="round-pip"></span>
              </div>
            </div>
            <div class="fighter-portrait shadow-tint hidden" id="p2-portrait-frame">
              <img class="fighter-portrait-img mirrored" id="p2-portrait" alt="P2 Portrait" />
            </div>
          </div>
        </header>

        <!-- Center Dramatic Announcements -->
        <div class="mk-center-stage" id="mk-center-stage">
          <div class="mk-callout-layer" id="mk-callout-layer"></div>
          <div class="mk-banner hidden" id="mk-banner"></div>
          <div class="mk-sub-banner hidden" id="mk-sub-banner"></div>
          <div class="mk-post-actions hidden" id="mk-post-actions">
            <button class="mk-rematch-btn hidden" id="mk-next-btn" type="button">
              NEXT CHALLENGER [ENTER]
            </button>
            <button class="mk-rematch-btn" id="mk-rematch-btn" type="button">
              PLAY AGAIN [R]
            </button>
            <button class="mk-rematch-btn secondary" id="mk-select-btn" type="button">
              CHARACTER SELECT [C]
            </button>
          </div>
        </div>

        <!-- Mobile / Touch On-Screen Arcade Controls -->
        <div class="mk-touch-controls" id="mk-touch-controls">
          <div class="touch-dpad">
            <div class="touch-dpad-top">
              <button class="touch-btn dir" data-touch="jump" type="button" aria-label="Jump">▲</button>
              <button class="touch-btn dash" data-touch="dash" type="button" aria-label="Dash">DASH</button>
            </div>
            <div class="touch-dpad-row">
              <button class="touch-btn dir" data-touch="left" type="button" aria-label="Move Left">◀</button>
              <button class="touch-btn block" data-touch="block" type="button" aria-label="Block">BLK</button>
              <button class="touch-btn dir" data-touch="right" type="button" aria-label="Move Right">▶</button>
            </div>
          </div>
          <div class="touch-actions">
            <button class="touch-btn atk roast hidden" id="touch-fin-btn" data-touch="roastality" type="button">FIN!</button>
            <div class="touch-diamond">
              <button class="touch-btn atk" data-touch="light" type="button">JAB</button>
              <button class="touch-btn atk heavy" data-touch="heavy" type="button">HVY</button>
              <button class="touch-btn atk throw" data-touch="throw" type="button">THRW</button>
              <button class="touch-btn atk spec" data-touch="special" type="button">SPEC</button>
            </div>
          </div>
        </div>

        <!-- Bottom Roast Meters (Clean, unobstructed bottom edge) -->
        <footer class="mk-bottom-bar">
          <div class="roast-meters-row">
            <div class="roast-box p1">
              <div class="roast-header">
                <span class="roast-title" id="p1-roast-title">ROAST METER</span>
                <span class="roast-ready hidden" id="p1-special-badge">COLD-CALL READY [L]</span>
                <span class="roast-pct" id="p1-roast-text">0%</span>
              </div>
              <div class="roast-track">
                <div class="roast-fill" id="p1-roast-fill"></div>
                <div class="roast-half-tick"></div>
              </div>
            </div>

            <div class="roast-box p2">
              <div class="roast-header">
                <span class="roast-pct" id="p2-roast-text">0%</span>
                <span class="roast-title" id="p2-roast-title">OPPONENT ROAST</span>
              </div>
              <div class="roast-track">
                <div class="roast-fill p2-fill" id="p2-roast-fill"></div>
                <div class="roast-half-tick"></div>
              </div>
            </div>
          </div>
        </footer>

        <!-- Toggleable [I] Move List & Controls Modal -->
        <div
          class="mk-moves-modal hidden"
          id="mk-moves-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Move List and Controls"
        >
          <div class="mk-moves-card">
            <header class="mk-moves-header">
              <div class="mk-moves-title-wrap">
                <span class="mk-moves-kicker">PAUSED</span>
                <h2 class="mk-moves-title">MOVE LIST &amp; CONTROLS</h2>
                <span class="mk-moves-mode-badge" id="mk-moves-mode-badge">1P ARCADE</span>
              </div>
              <button class="mk-moves-close-btn" id="mk-moves-close-btn" type="button">
                RESUME [I / ESC]
              </button>
            </header>
            <div class="mk-moves-body" id="mk-moves-body"></div>
          </div>
        </div>

        <!-- Loading Screen -->
        <div class="mk-loading" id="mk-loading">
          <div class="mk-loading-card">
            <div class="mk-loading-logo">MK PATIA</div>
            <div class="mk-loading-sub" id="mk-loading-status">Summoning Kombtants &amp; Arena...</div>
            <div class="mk-loading-bar"><div class="mk-loading-pulse"></div></div>
          </div>
        </div>
      </div>
    `;

    this.hudEl = this.el('mk-hud');
    this.p1NameEl = this.el('p1-name');
    this.p1RoleEl = this.el('p1-role');
    this.p2HudEl = this.el('p2-hud');
    this.p2NameEl = this.el('p2-name');
    this.p2BossTagEl = this.el('p2-boss-tag');
    this.p2BrutalTagEl = this.el('p2-brutal-tag');
    this.p2RoleEl = this.el('p2-role');
    this.p1PortraitFrame = this.el('p1-portrait-frame');
    this.p2PortraitFrame = this.el('p2-portrait-frame');
    this.p1PortraitImg = this.el('p1-portrait') as HTMLImageElement;
    this.p2PortraitImg = this.el('p2-portrait') as HTMLImageElement;
    this.p1Fill = this.el('p1-fill');
    this.p1Trail = this.el('p1-trail');
    this.p2Fill = this.el('p2-fill');
    this.p2Trail = this.el('p2-trail');
    this.p1RoundPipEls = Array.from(
      this.el('p1-round-pips').querySelectorAll<HTMLElement>('.round-pip'),
    );
    this.p2RoundPipEls = Array.from(
      this.el('p2-round-pips').querySelectorAll<HTMLElement>('.round-pip'),
    );
    this.timerEl = this.el('round-timer');
    this.matchBadgeEl = this.el('hud-match-badge');

    this.p1RoastFill = this.el('p1-roast-fill');
    this.p1RoastText = this.el('p1-roast-text');
    this.p1RoastTitleEl = this.el('p1-roast-title');
    this.p1SpecialBadge = this.el('p1-special-badge');

    this.p2RoastFill = this.el('p2-roast-fill');
    this.p2RoastText = this.el('p2-roast-text');
    this.p2RoastTitleEl = this.el('p2-roast-title');

    this.movesBtn = this.el('mk-moves-btn') as HTMLButtonElement;
    this.movesModalEl = this.el('mk-moves-modal');
    this.movesModeBadgeEl = this.el('mk-moves-mode-badge');
    this.movesBodyEl = this.el('mk-moves-body');
    this.movesCloseBtn = this.el('mk-moves-close-btn') as HTMLButtonElement;

    this.centerStageEl = this.el('mk-center-stage');
    this.bannerEl = this.el('mk-banner');
    this.subBannerEl = this.el('mk-sub-banner');
    this.postActionsEl = this.el('mk-post-actions');
    this.nextBtn = this.el('mk-next-btn') as HTMLButtonElement;
    this.rematchBtn = this.el('mk-rematch-btn') as HTMLButtonElement;
    this.charSelectBtn = this.el('mk-select-btn') as HTMLButtonElement;
    this.loadingEl = this.el('mk-loading');
    this.loadingStatusEl = this.el('mk-loading-status');
    this.flashOverlay = this.el('mk-flash');
    this.calloutLayer = this.el('mk-callout-layer');
    this.touchFinBtn = this.el('touch-fin-btn') as HTMLButtonElement;

    this.nextBtn.addEventListener('click', () => {
      this.nextBtn.blur();
      callbacks.onNextChallenger();
    });
    this.rematchBtn.addEventListener('click', () => {
      this.rematchBtn.blur();
      callbacks.onRematch();
    });
    this.charSelectBtn.addEventListener('click', () => {
      this.charSelectBtn.blur();
      callbacks.onCharacterSelect();
    });
    this.movesBtn.addEventListener('click', () => {
      this.movesBtn.blur();
      callbacks.onToggleMoveList();
    });
    this.movesCloseBtn.addEventListener('click', () => {
      this.movesCloseBtn.blur();
      callbacks.onCloseMoveList();
    });
    this.movesModalEl.addEventListener('click', (e) => {
      if (e.target === this.movesModalEl) {
        callbacks.onCloseMoveList();
      }
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-touch]').forEach((btn) => {
      const action = btn.dataset.touch as TouchInputAction;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        callbacks.onTouchInput(action, true);
      });
      const release = () => callbacks.onTouchInput(action, false);
      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
      btn.addEventListener('pointerleave', release);
    });
  }

  setVisible(visible: boolean, movesOnly = false): void {
    this.hudEl.classList.toggle('hidden', !visible);
    this.hudEl.classList.toggle('moves-only', visible && movesOnly);
  }

  setFinisherReady(ready: boolean): void {
    this.touchFinBtn.classList.toggle('hidden', !ready);
    this.touchFinBtn.classList.toggle('is-ready', ready);
  }

  private el(id: string): HTMLElement {
    const node = this.root.querySelector(`#${id}`);
    if (!node) {
      throw new Error(`Missing HUD element: #${id}`);
    }
    return node as HTMLElement;
  }

  private syncPortrait(frame: HTMLElement, img: HTMLImageElement, url?: string): void {
    if (!url) {
      frame.classList.add('hidden');
      return;
    }
    if (img.getAttribute('src') !== url) {
      img.setAttribute('src', url);
    }
    frame.classList.remove('hidden');
  }

  setLoading(visible: boolean, statusText?: string): void {
    if (statusText) {
      this.loadingStatusEl.textContent = statusText;
    }
    this.loadingEl.classList.toggle('hidden', !visible);
  }

  update(state: HUDState): void {
    this.p1NameEl.textContent = state.p1Name;
    this.p1RoleEl.textContent = state.p1Subtitle;
    this.p2NameEl.textContent = state.p2Name;
    this.p2RoleEl.textContent = state.p2Subtitle;

    const isBoss = Boolean(state.isBossMatch);
    const isBrutal = Boolean(state.isBrutalAi);
    this.p2HudEl.classList.toggle('boss-mode', isBoss);
    this.p2BossTagEl.classList.toggle('hidden', !isBoss);
    this.p2BrutalTagEl.classList.toggle('hidden', !isBrutal);
    this.p2PortraitFrame.classList.toggle('boss-tint', isBoss);
    this.p2PortraitFrame.classList.toggle('shadow-tint', state.isMirrorMatch && !isBoss);
    this.syncPortrait(this.p1PortraitFrame, this.p1PortraitImg, state.p1PortraitUrl);
    this.syncPortrait(this.p2PortraitFrame, this.p2PortraitImg, state.p2PortraitUrl);

    const badgeParts = [state.towerStageLabel, state.difficultyLabel].filter(Boolean);
    if (badgeParts.length > 0) {
      this.matchBadgeEl.textContent = badgeParts.join(' · ');
      this.matchBadgeEl.classList.remove('hidden');
      this.matchBadgeEl.classList.toggle('boss', isBoss);
      this.matchBadgeEl.classList.toggle('brutal', isBrutal && !isBoss);
    } else {
      this.matchBadgeEl.classList.add('hidden');
      this.matchBadgeEl.classList.remove('brutal', 'boss');
    }

    const p1Pct = Math.max(0, Math.min(100, (state.p1Hp / state.p1MaxHp) * 100));
    const p2Pct = Math.max(0, Math.min(100, (state.p2Hp / state.p2MaxHp) * 100));

    this.p1Fill.style.width = `${p1Pct}%`;
    this.p1Trail.style.width = `${p1Pct}%`;
    this.p2Fill.style.width = `${p2Pct}%`;
    this.p2Trail.style.width = `${p2Pct}%`;

    this.p1RoundPipEls.forEach((pip, idx) => pip.classList.toggle('won', idx < state.p1Rounds));
    this.p2RoundPipEls.forEach((pip, idx) => pip.classList.toggle('won', idx < state.p2Rounds));

    this.timerEl.textContent = String(Math.max(0, Math.ceil(state.timerSeconds))).padStart(2, '0');

    const p1Roast = Math.round(state.p1Roast);
    const p2Roast = Math.round(state.p2Roast);
    const specialReady = state.p1Roast >= state.specialCost;
    const spellReady = state.p1Roast >= state.spellCost;
    this.p1RoastFill.style.width = `${p1Roast}%`;
    this.p1RoastText.textContent = `${p1Roast}%`;
    if (specialReady) {
      this.p1SpecialBadge.textContent = `${state.specialName.toUpperCase()} READY [L]`;
    } else if (spellReady) {
      this.p1SpecialBadge.textContent = `${state.spellName.toUpperCase()} READY [S+L]`;
    }
    this.p1SpecialBadge.classList.toggle('hidden', !specialReady && !spellReady);
    this.p1RoastTitleEl.classList.toggle('hidden', specialReady || spellReady);

    this.p2RoastFill.style.width = `${p2Roast}%`;
    this.p2RoastText.textContent = `${p2Roast}%`;
    this.p2RoastTitleEl.textContent = state.isMirrorMatch ? 'SHADOW ROAST' : `${state.p2Name.split(' ')[0]} ROAST`;
  }

  private renderKeycaps(notation: string, slot: 'p1' | 'p2'): string {
    return notation
      .split('·')
      .map((btn) => {
        const mapped = slot === 'p2' ? (btn === 'J' ? ',' : btn === 'K' ? '.' : btn) : btn;
        return `<kbd>${mapped}</kbd>`;
      })
      .join('<span class="key-sep">·</span>');
  }

  private renderMoveListPanel(
    cfg: FighterConfig,
    slot: 'p1' | 'p2',
    allowArrowAlt: boolean,
  ): string {
    const isP1 = slot === 'p1';
    const kMove = isP1
      ? allowArrowAlt
        ? '<kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd>'
        : '<kbd>A</kbd><kbd>D</kbd>'
      : '<kbd>←</kbd><kbd>→</kbd>';
    const kDash = isP1 ? '<kbd>Shift</kbd> or 2× Move' : '2× <kbd>←</kbd>/<kbd>→</kbd>';
    const kJump = isP1 ? (allowArrowAlt ? '<kbd>W</kbd> / <kbd>↑</kbd>' : '<kbd>W</kbd>') : '<kbd>↑</kbd>';
    const kBlock = isP1 ? (allowArrowAlt ? '<kbd>S</kbd> / <kbd>↓</kbd>' : '<kbd>S</kbd>') : '<kbd>↓</kbd>';
    const kThrow = isP1 ? (allowArrowAlt ? '<kbd>E</kbd>' : '<kbd>E</kbd> / <kbd>U</kbd>') : '<kbd>O</kbd> / <kbd>Num0</kbd>';
    const kLight = isP1 ? '<kbd>J</kbd>' : '<kbd>,</kbd>';
    const kHeavy = isP1 ? '<kbd>K</kbd>' : '<kbd>.</kbd>';
    const kSweep = isP1 ? '<kbd>S</kbd>+<kbd>J</kbd>' : '<kbd>↓</kbd>+<kbd>,</kbd>';
    const kUppercut = isP1 ? '<kbd>S</kbd>+<kbd>K</kbd>' : '<kbd>↓</kbd>+<kbd>.</kbd>';
    const kSpell = isP1 ? '<kbd>S</kbd>+<kbd>L</kbd>' : '<kbd>↓</kbd>+<kbd>/</kbd>';
    const kSpecial = isP1 ? '<kbd>L</kbd>' : '<kbd>/</kbd>';
    const kFinisher = isP1 ? '<kbd>Space</kbd>' : '<kbd>Enter</kbd>';

    const combosHtml = cfg.combos
      .map(
        (c) => `
        <div class="move-row">
          <div class="move-keys">${this.renderKeycaps(c.notation, slot)}</div>
          <div class="move-info">
            <span class="move-name">${c.name}</span>
            <span class="move-note gold">${c.tag}</span>
          </div>
        </div>`,
      )
      .join('');

    return `
      <div class="move-fighter-col">
        <div class="move-hero">
          ${cfg.portraitUrl ? `<img class="move-hero-portrait" src="${cfg.portraitUrl}" alt="${cfg.displayName}" />` : ''}
          <div class="move-hero-meta">
            <div class="move-hero-top">
              <span class="move-slot-tag">${isP1 ? 'PLAYER 1' : 'PLAYER 2'}</span>
              <span class="move-hero-name">${cfg.displayName}</span>
            </div>
            <div class="move-hero-role">${cfg.archetype}</div>
            <div class="move-hero-passive"><strong>PASSIVE · ${cfg.passive.name}:</strong> ${cfg.passive.description}</div>
          </div>
        </div>

        <div class="move-sections-grid">
          <section class="move-section">
            <h3 class="move-section-title">BASIC CONTROLS</h3>
            <div class="move-row"><div class="move-keys">${kMove}</div><div class="move-info"><span class="move-name">Move</span></div></div>
            <div class="move-row"><div class="move-keys">${kDash}</div><div class="move-info"><span class="move-name">Dash-Through / Backdash</span></div></div>
            <div class="move-row"><div class="move-keys">${kJump}</div><div class="move-info"><span class="move-name">Jump-Over (Aerial ${kLight}/${kHeavy})</span></div></div>
            <div class="move-row"><div class="move-keys">${kBlock}</div><div class="move-info"><span class="move-name">Block</span></div></div>
            <div class="move-row"><div class="move-keys">${kThrow}</div><div class="move-info"><span class="move-name">Throw</span><span class="move-note">Breaks Block</span></div></div>
            ${isP1 ? `<div class="move-row"><div class="move-keys"><kbd>T</kbd></div><div class="move-info"><span class="move-name">Taunt</span></div></div>` : ''}
          </section>

          <section class="move-section">
            <h3 class="move-section-title">NORMALS &amp; COMMAND STRIKES</h3>
            <div class="move-row"><div class="move-keys">${kLight}</div><div class="move-info"><span class="move-name">${cfg.moves.light.name}</span><span class="move-note">Fast Starter</span></div></div>
            <div class="move-row"><div class="move-keys">${kSweep}</div><div class="move-info"><span class="move-name">Patia Sweep</span><span class="move-note">Low Knockdown</span></div></div>
            <div class="move-row"><div class="move-keys">${kHeavy}</div><div class="move-info"><span class="move-name">${cfg.moves.heavy.name}</span><span class="move-note">${cfg.moves.heavy.hasSuperArmor ? 'Super Armor' : 'Heavy Strike'}</span></div></div>
            <div class="move-row"><div class="move-keys">${kUppercut}</div><div class="move-info"><span class="move-name">Patia Uppercut</span><span class="move-note">Launches Airborne</span></div></div>
          </section>

          <section class="move-section">
            <h3 class="move-section-title">SIGNATURE KOMBOS</h3>
            ${combosHtml}
          </section>

          <section class="move-section">
            <h3 class="move-section-title">SPELL, SPECIAL &amp; FINISHER</h3>
            <div class="move-row"><div class="move-keys">${kSpell}</div><div class="move-info"><span class="move-name">${cfg.moves.spell.name} <em class="meter-pill">${cfg.moves.spell.meterCost}%</em></span><span class="move-note">${cfg.moves.spell.description}</span></div></div>
            <div class="move-row"><div class="move-keys">${kSpecial}</div><div class="move-info"><span class="move-name">${cfg.moves.special.name} <em class="meter-pill">${cfg.moves.special.meterCost}%</em></span><span class="move-note">${cfg.moves.special.description}</span></div></div>
            <div class="move-row"><div class="move-keys">${kFinisher}</div><div class="move-info"><span class="move-name roast">ROASTALITY: ${cfg.roastality.name}</span><span class="move-note">During FINISH HIM!</span></div></div>
          </section>
        </div>
      </div>
    `;
  }

  openMoveList(
    p1Cfg: FighterConfig,
    p2Cfg: FighterConfig,
    isVersus: boolean,
    modeLabel: string,
  ): void {
    this.movesModeBadgeEl.textContent = modeLabel;
    this.movesBodyEl.classList.toggle('two-col', isVersus);
    if (isVersus) {
      this.movesBodyEl.innerHTML =
        this.renderMoveListPanel(p1Cfg, 'p1', false) +
        this.renderMoveListPanel(p2Cfg, 'p2', false);
    } else {
      this.movesBodyEl.innerHTML = this.renderMoveListPanel(p1Cfg, 'p1', true);
    }
    this.movesModalEl.classList.remove('hidden');
  }

  closeMoveList(): void {
    this.movesModalEl.classList.add('hidden');
  }

  showBanner(
    headline: string,
    subtext = '',
    variant: 'neutral' | 'finish' | 'roastality' | 'defeat' = 'neutral',
    showRematch = false,
    actionMode: PostActionMode = 'default',
  ): void {
    this.centerStageEl.classList.toggle('roastality-layout', variant === 'roastality');
    this.bannerEl.textContent = headline;
    this.bannerEl.className = `mk-banner variant-${variant}`;

    if (subtext) {
      this.subBannerEl.textContent = subtext;
      this.subBannerEl.className = `mk-sub-banner variant-${variant}`;
    } else {
      this.subBannerEl.className = 'mk-sub-banner hidden';
    }

    if (!showRematch) {
      this.postActionsEl.classList.add('hidden');
      return;
    }

    if (actionMode === 'tower_win') {
      this.nextBtn.textContent = 'NEXT CHALLENGER [ENTER]';
      this.nextBtn.classList.remove('hidden');
      this.rematchBtn.classList.add('hidden');
    } else if (actionMode === 'tower_boss_win') {
      this.nextBtn.textContent = 'KING OF PATIA [ENTER]';
      this.nextBtn.classList.remove('hidden');
      this.rematchBtn.classList.add('hidden');
    } else if (actionMode === 'tower_loss') {
      this.nextBtn.classList.add('hidden');
      this.rematchBtn.textContent = 'RETRY STAGE [R]';
      this.rematchBtn.classList.remove('hidden');
    } else {
      this.nextBtn.classList.add('hidden');
      this.rematchBtn.textContent = 'PLAY AGAIN [R]';
      this.rematchBtn.classList.remove('hidden');
    }

    this.postActionsEl.classList.remove('hidden');
  }

  hideBanner(): void {
    this.centerStageEl.classList.remove('roastality-layout');
    this.bannerEl.className = 'mk-banner hidden';
    this.subBannerEl.className = 'mk-sub-banner hidden';
    this.postActionsEl.classList.add('hidden');
  }

  triggerScreenFlash(color = 'rgba(255, 60, 40, 0.45)'): void {
    this.flashOverlay.style.background = color;
    this.flashOverlay.classList.remove('active');
    // Force reflow to restart CSS flash animation
    void this.flashOverlay.offsetWidth;
    this.flashOverlay.classList.add('active');
  }

  spawnCallout(side: 'left' | 'right', text: string, tone: 'gold' | 'crimson' | 'cyan'): void {
    const tag = document.createElement('div');
    tag.className = `mk-callout side-${side} tone-${tone}`;
    tag.textContent = text;
    this.calloutLayer.appendChild(tag);
    window.setTimeout(() => {
      tag.remove();
    }, 950);
  }
}
