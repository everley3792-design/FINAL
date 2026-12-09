import { render } from 'preact';
import './ui/style.css';
import { App } from './ui/App';
import { game } from './game';

(async () => {
  await game.boot(document.getElementById('world')!);
  render(<App />, document.getElementById('ui')!);
  // Expose for debugging and the Android bridge (whitelisted methods added in P5).
  (window as any).OCS = game;
})();
