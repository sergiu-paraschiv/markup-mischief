import type { Scene } from '@engine/core';
import {
  ShaderOverlay,
  type CanvasRenderer,
  type RenderedFrame,
} from '@engine/renderer';
import { DeviceSettings } from '@game/settings';
import GameLevelScene from '../scenes/GameLevelScene';
import { SpeedCheck } from '../scenes/menu/island';
import { getLampUniforms, LAMP_SHADER } from './lampShader';
import LightMask, { type View } from './LightMask';
import { getLitPlace, type LitPlace } from './LitScene';
import { getSunUniforms, SUN_SHADER } from './sunShader';
import type { PlaceLight } from './types';

/** Below that it is not worth it. Half of the usual 60 is too little to play. */
const SLOWEST_FPS = 45;
/** How long the light takes to come and go, in seconds */
const FADE = 0.4;

const KINDS = ['sun', 'lamps'] as const satisfies PlaceLight['kind'][];
type Kind = (typeof KINDS)[number];
const SHADERS: Record<Kind, string> = {
  sun: SUN_SHADER,
  lamps: LAMP_SHADER,
};
/** Around the lit part, where the light fades out, in pixels */
const EDGE = 48;

/** Whether something of it can be seen, on the island for example */
function isInView(light: PlaceLight, view: View): boolean {
  const { origin, width, height } = view;
  if (light.kind === 'sun') return origin.y < light.bottom + EDGE;
  const { room } = light;
  return (
    origin.x < room.x + room.width + EDGE &&
    origin.x + width > room.x - EDGE &&
    origin.y < room.y + room.height + EDGE &&
    origin.y + height > room.y - EDGE
  );
}

/**
 * Light over the levels and the menus on the island. The game itself is drawn
 * as always, so without a graphics card, or where it is too slow, they only
 * have less of a show.
 */
export default class GameLight {
  private readonly mask: LightMask;
  /** One for each kind that was needed so far, or that it can't work here */
  private readonly overlays = new Map<Kind, ShaderOverlay | 'impossible'>();
  private place: LitPlace | undefined;
  private strength = 0;
  /** In milliseconds */
  private start = 0;
  private previous = 0;
  /** Levels can be slower than the menus, or the other way round */
  private readonly speedChecks = {
    level: this.createSpeedCheck(),
    menu: this.createSpeedCheck(),
  };
  private speedCheck = this.speedChecks.level;

  /** @param options.isForced Also without a graphics card */
  constructor(
    private readonly renderer: CanvasRenderer,
    private readonly options: { isForced?: boolean } = {}
  ) {
    this.mask = new LightMask(renderer);
    renderer.onRendered = frame => this.update(frame);
  }

  /** Whether this computer can do it at all */
  public get isPossible(): boolean {
    return this.getOverlay('sun') !== undefined;
  }

  /** To be called with every scene */
  public enter(scene: Scene): void {
    this.speedCheck.pause();
    const isLevel = scene instanceof GameLevelScene;
    this.speedCheck = this.speedChecks[isLevel ? 'level' : 'menu'];

    const place = getLitPlace(scene);
    // From menu to menu everything goes on
    if (place && place === this.place) return;

    this.hide();
    this.start = 0;
    const lights = place?.litThings.lights ?? [];
    // All of them are made, not only the first one
    const overlays = lights.map(({ kind }) => this.getOverlay(kind));
    const isPossible = overlays.some(overlay => overlay !== undefined);
    this.place = isPossible ? place : undefined;
    if (isPossible) {
      if (isLevel) scene.offerLight();
      this.strength = Number(DeviceSettings.getInstance().hasLight);
    }
  }

  private createSpeedCheck(): SpeedCheck {
    return new SpeedCheck(
      () => DeviceSettings.getInstance().noteSlowLight(),
      SLOWEST_FPS
    );
  }

  private getOverlay(kind: Kind): ShaderOverlay | undefined {
    let overlay = this.overlays.get(kind);
    if (!overlay || (overlay !== 'impossible' && overlay.isLost)) {
      overlay =
        ShaderOverlay.create(SHADERS[kind], this.options) ?? 'impossible';
      this.overlays.set(kind, overlay);
    }
    return overlay === 'impossible' ? undefined : overlay;
  }

  /** @param kinds By default all of them */
  private hide(kinds: readonly Kind[] = KINDS): void {
    for (const kind of kinds) {
      const overlay = this.overlays.get(kind);
      if (overlay && overlay !== 'impossible') overlay.hide();
    }
  }

  private update({ canvas, origin, currentTime }: RenderedFrame): void {
    const { place } = this;
    if (!place) return;

    this.start ||= currentTime;
    const passed = (currentTime - this.previous) / 1000;
    this.previous = currentTime;
    const { hasLight, isLightChosen } = DeviceSettings.getInstance();
    const change = passed / FADE;
    this.strength = hasLight
      ? Math.min(1, this.strength + change)
      : Math.max(0, this.strength - change);
    if (this.strength === 0) {
      this.hide();
      return;
    }

    const { width, height } = canvas;
    const things = place.litThings;
    const { shift } = things;
    const view = {
      width,
      height,
      origin: { x: origin.x - shift.x, y: origin.y - shift.y },
    };
    const lights = things.lights.filter(light => isInView(light, view));
    this.hide(KINDS.filter(kind => lights.every(light => light.kind !== kind)));
    if (lights.length === 0) return;

    const seconds = (currentTime - this.start) / 1000;
    this.mask.update(place, things, view, seconds);
    const time = things.isStill ? 0 : seconds;
    for (const light of lights) {
      this.draw(light, canvas, {
        size: [width, height],
        origin: [view.origin.x, view.origin.y],
        time,
        strength: this.strength,
      });
    }

    // Who wants it even though it is slow gets it
    if (hasLight && !isLightChosen) {
      this.speedCheck.onFrame(currentTime);
    }
  }

  private draw(
    light: PlaceLight,
    canvas: HTMLCanvasElement,
    uniforms: Record<string, number | readonly number[]>
  ): void {
    const overlay = this.overlays.get(light.kind);
    if (!overlay || overlay === 'impossible') return;
    overlay.draw(canvas, this.mask.canvas, {
      ...uniforms,
      ...(light.kind === 'sun'
        ? getSunUniforms(light)
        : getLampUniforms(light)),
    });
  }
}
