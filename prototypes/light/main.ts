/**
 * One level with its light, without menus and without the server.
 *
 * `?level=9` picks the level, `&light=off` starts without the light, and
 * `&light=force` has it also without a graphics card. The L key switches it.
 */
import { Engine, SceneLoadedEvent } from '@engine';
import { GlobalContext, Vector } from '@engine/core';
import { Keyboard, Mouse } from '@engine/input';
import { AssetsLoader } from '@engine/loaders';
import { PhysicsSimulation } from '@engine/physics';
import { CanvasRenderer } from '@engine/renderer';
import { DeviceDetection } from '@engine/utils';
import { GameLevelScene } from '@game/scenes';
import { fitScreen, getFocus, startsWithTouch } from '@game/screen';
import { GameLight } from '@game/light';
import { DeviceSettings } from '@game/settings';
import ASSETS from '@src/assets.json';

const query = new URLSearchParams(location.search);
const mode = query.get('light') ?? 'on';
const root = document.querySelector<HTMLElement>('#game')!;
const canvas = root.querySelector('canvas')!;

const viewport = new Vector(768, 512);
GlobalContext.set('viewport', viewport);
GlobalContext.set('deviceInfo', DeviceDetection.getDeviceInfo());
const loader = new AssetsLoader();
await loader.init(ASSETS.dynamic, ASSETS.chars as never);
GlobalContext.set('assets', loader.assets);
GlobalContext.set('chars', loader.chars);

if (query.has('seed')) {
  let seed = Number(query.get('seed'));
  Math.random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

// What was chosen or measured here before doesn't matter
localStorage.clear();
const settings = DeviceSettings.getInstance();
settings.hasLight = mode !== 'off';
if (query.get('style') === 'minimal') settings.playStyle = 'minimal';

const renderer = new CanvasRenderer(canvas, root, 1);
const engine = new Engine(viewport, renderer, new PhysicsSimulation(), [
  new Keyboard(document.documentElement),
  new Mouse(canvas, renderer.globalToLocalPoint.bind(renderer)),
]);
engine.start(60, 60);

const level = Number(query.get('level') ?? 1);
const type = query.get('type') === 'css' ? 'css' : 'html';
const light = new GameLight(renderer, { isForced: mode === 'force' });
/** Milliseconds of the processor for each frame of the light */
const times: number[] = [];
const draw = renderer.onRendered!;
renderer.onRendered = frame => {
  const before = performance.now();
  draw(frame);
  times.push(performance.now() - before);
};

function fit(scene: GameLevelScene): void {
  scene.adaptToScreen();
  const { clientWidth: width, clientHeight: height } = root;
  const {
    canvas: at,
    view,
    zoom,
  } = fitScreen({ width, height }, getFocus(scene, viewport), {
    touch: startsWithTouch(),
    maxZoom: undefined,
    wholePixels: false,
    devicePixelRatio: window.devicePixelRatio,
  });
  renderer.setZoom(zoom);
  renderer.setDevicePixelRatio(window.devicePixelRatio);
  renderer.setViewport(
    new Vector(view.width, view.height),
    new Vector(view.x, view.y)
  );
  canvas.style.left = `${at.x}px`;
  canvas.style.top = `${at.y}px`;
}

const scene = new GameLevelScene(type, level, { finished: level - 1 });
engine.on(SceneLoadedEvent, () => {
  fit(scene);
  light.enter(scene);
});
engine.loadScene(scene, true);
window.addEventListener('resize', () => fit(scene));

window.addEventListener('keydown', ({ key }) => {
  if (key.toLowerCase() === 'l') settings.hasLight = !settings.hasLight;
});

Object.assign(window, { trial: { scene, light, times, ready: true } });
