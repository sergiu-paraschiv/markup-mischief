import type { Scene } from '@engine/core';
import {
  ShaderOverlay,
  type CanvasRenderer,
  type RenderedFrame,
} from '@engine/renderer';
import { DeviceSettings } from '@game/settings';
import GameLevelScene from '../scenes/GameLevelScene';
import { SpeedCheck } from '../scenes/menu/island';
import { HORIZON } from '../scenes/menu/island/Sky';
import LightMask from './LightMask';
import { LIGHT_SHADER } from './shader';

/** Below that it is not worth it. Half of the usual 60 is too little to play. */
const SLOWEST_FPS = 45;
/** How long the light takes to come and go, in seconds */
const FADE = 0.4;

/**
 * Light and shadows over the levels that have some. The game itself is drawn
 * as always, so without a graphics card, or where it is too slow, the levels
 * only have less of a show.
 */
export default class LevelLight {
  private readonly mask: LightMask;
  /** There is none until a level needs it, and never where it can't work */
  private overlay: ShaderOverlay | undefined;
  private isPossible = true;
  private scene: GameLevelScene | undefined;
  private strength = 0;
  /** In milliseconds */
  private start = 0;
  private previous = 0;
  private readonly speedCheck = new SpeedCheck(
    () => DeviceSettings.getInstance().noteSlowLight(),
    SLOWEST_FPS
  );

  /** @param options.isForced Also without a graphics card */
  constructor(
    private readonly renderer: CanvasRenderer,
    private readonly options: { isForced?: boolean } = {}
  ) {
    this.mask = new LightMask(renderer);
    renderer.onRendered = frame => this.update(frame);
  }

  /** To be called with every scene */
  public enter(scene: Scene): void {
    this.overlay?.hide();
    this.speedCheck.pause();
    this.scene = undefined;
    this.start = 0;
    if (!(scene instanceof GameLevelScene) || !scene.light) return;

    if (this.isPossible && (!this.overlay || this.overlay.isLost)) {
      this.overlay = ShaderOverlay.create(LIGHT_SHADER, this.options);
      this.isPossible = this.overlay !== undefined;
    }
    if (this.overlay) {
      this.scene = scene;
      scene.offerLight();
      this.strength = Number(DeviceSettings.getInstance().hasLight);
    }
  }

  private update({ canvas, origin, currentTime }: RenderedFrame): void {
    const { scene, overlay } = this;
    if (!scene?.light || !overlay) return;

    this.start ||= currentTime;
    const passed = (currentTime - this.previous) / 1000;
    this.previous = currentTime;
    const { hasLight, isLightChosen } = DeviceSettings.getInstance();
    const change = passed / FADE;
    this.strength = hasLight
      ? Math.min(1, this.strength + change)
      : Math.max(0, this.strength - change);
    if (this.strength === 0) {
      overlay.hide();
      return;
    }

    const { sun, pool } = scene.light;
    const { width, height } = canvas;
    const seconds = (currentTime - this.start) / 1000;
    const view = { width, height, origin };
    this.mask.update(scene, scene.light, view, seconds);
    overlay.draw(canvas, this.mask.canvas, {
      size: [width, height],
      origin: [origin.x, origin.y],
      sun: [sun.x, sun.y],
      time: seconds,
      horizon: HORIZON,
      pool: [pool.x, pool.y, pool.x + pool.width, pool.y + pool.height],
      strength: this.strength,
    });

    // Who wants it even though it is slow gets it
    if (hasLight && !isLightChosen) {
      this.speedCheck.onFrame(currentTime);
    }
  }
}
