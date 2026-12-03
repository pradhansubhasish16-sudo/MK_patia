import './style.css';
import { GameEngine } from './engine/GameEngine';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
const hudRoot = document.getElementById('hud-root') as HTMLElement | null;

if (!canvas || !hudRoot) {
  throw new Error('Missing #game-canvas or #hud-root in index.html');
}

const engine = new GameEngine(canvas, hudRoot);
engine.init().catch((err) => {
  console.error('Failed to initialize MK Patia:', err);
  hudRoot.innerHTML = `
    <div class="mk-loading">
      <div class="mk-loading-card">
        <div class="mk-loading-logo">LOAD ERROR</div>
        <div class="mk-loading-sub">${String(err)}</div>
      </div>
    </div>
  `;
});
