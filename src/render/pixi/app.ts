import { Application, Container } from 'pixi.js';
import { Mocha } from '../../theme/catppuccin';

export interface PixiApp {
  app: Application;
  playfield: Container; // panes, hero, enemy
  hud: Container;       // overlay
}

export async function createPixiApp(mount: HTMLElement): Promise<PixiApp> {
  const app = new Application();
  await app.init({
    background: Mocha.base,
    resizeTo: mount,
    antialias: false, // crisp pixel look
  });
  mount.appendChild(app.canvas);
  const playfield = new Container();
  const hud = new Container();
  app.stage.addChild(playfield, hud);
  return { app, playfield, hud };
}
