import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SceneLoadedEvent } from '@engine';
import { Scene, Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { KeyboardInputEvent, KeyAction, MouseMoveEvent } from '@engine/input';
import { DynamicBody } from '@engine/physics';
import { Game } from '@tests/helpers/game';
import { readPixels, solid } from '@tests/helpers/pixels';

const v = (x: number, y: number) => new Vector(x, y);

describe('Engine', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  it('sizes the canvas to its viewport', () => {
    const game = new Game(v(40, 30));
    expect([game.canvas.width, game.canvas.height]).toEqual([40, 30]);
    expect(game.engine.viewport).toEqual(v(40, 30));
  });

  it('draws, simulates and sends input to the loaded scene', () => {
    const game = new Game(v(4, 4));
    const scene = new Scene();
    scene.addChild(new Sprite(solid('R', 2, 2)));
    const body = new DynamicBody(v(0, 0));
    scene.addChild(body);
    const events: unknown[] = [];
    scene.on(KeyboardInputEvent, e => void events.push([e.key, e.action]));
    scene.on(MouseMoveEvent, e => void events.push([e.point.x, e.point.y]));

    game.load(scene, true);
    game.step(3);
    game.press('a');
    game.canvas.dispatchEvent(
      new MouseEvent('mousemove', { clientX: 3, clientY: 2 })
    );

    expect(readPixels(game.canvas)).toEqual(['RR..', 'RR..', '....', '....']);
    expect(body.position.y).toBeGreaterThan(0);
    expect(events).toEqual([
      ['a', KeyAction.DOWN],
      [3, 2],
    ]);
  });

  it('tells its listeners and the scene that a scene was loaded', () => {
    const game = new Game();
    const scene = new Scene();
    const seen: string[] = [];
    game.engine.on(SceneLoadedEvent, e => {
      expect(e.scene).toBe(scene);
      seen.push('engine');
    });
    scene.on(SceneLoadedEvent, () => void seen.push('scene'));
    game.engine.loadScene(scene);
    expect(seen).toEqual(['engine', 'scene']);
  });

  it('replaces the previous scene completely', () => {
    const game = new Game(v(2, 1));
    const first = new Scene();
    first.addChild(new Sprite(solid('R', 2, 1)));
    const second = new Scene();
    second.addChild(new Sprite(solid('B', 1, 1)));
    const lost = vi.fn();
    first.on(KeyboardInputEvent, lost);

    game.load(first);
    game.step();
    game.load(second);
    game.step();
    game.press('a');

    expect(readPixels(game.canvas)).toEqual(['B.']);
    expect(lost).not.toHaveBeenCalled();
  });

  it('starts physics half a second after loading, and only when asked', () => {
    const game = new Game();
    game.engine.loadScene(new Scene(), true);
    vi.advanceTimersByTime(499);
    expect(game.physics.pause).toBe(true);
    vi.advanceTimersByTime(1);
    expect(game.physics.pause).toBe(false);

    game.engine.loadScene(new Scene());
    expect(game.physics.pause).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(game.physics.pause).toBe(true);
  });

  it('does not start physics in a menu opened right after a level', () => {
    const game = new Game();
    game.engine.loadScene(new Scene(), true);
    vi.advanceTimersByTime(200);
    game.engine.loadScene(new Scene());
    vi.advanceTimersByTime(500);
    expect(game.physics.pause).toBe(true);
  });

  it('holds every new level still for half a second', () => {
    const game = new Game();
    game.engine.loadScene(new Scene(), true);
    vi.advanceTimersByTime(500);
    game.engine.loadScene(new Scene(), true);
    expect(game.physics.pause).toBe(true);
  });

  it('handles a new body once in a scene that is shown again', () => {
    // The app keeps one login and one register scene and shows them repeatedly.

    const game = new Game();
    const scene = new Scene();
    game.engine.loadScene(scene);
    game.engine.loadScene(new Scene());
    game.engine.loadScene(scene);
    const body = new DynamicBody();
    const attach = vi.spyOn(body, 'attachToSimulation');
    scene.addChild(body);
    expect(attach.mock.calls.length).toBe(1);
  });
});
