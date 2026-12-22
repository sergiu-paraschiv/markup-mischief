import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Query, Scene, Vector } from '@engine/core';
import {
  AnimatedSprite,
  Node2D,
  Sprite,
  SpriteMash,
  SpriteMashData,
} from '@engine/elements';
import {
  AnimationPickEvent,
  AnimationSelectEvent,
  AnimationSpeedChangeEvent,
  DataChangeEvent,
  DataPasteEvent,
  Editor,
  GridStepChangeEvent,
  ItemNudgeEvent,
  ItemSelectEvent,
  SelectedLayerChangeEvent,
  SelectedToolChangeEvent,
  TexturePickEvent,
  TileSelectEvent,
  TileUnselectEvent,
} from '@editor';
import History from '@src/editor/History';
import { structuredClone } from '@tests/helpers/oldBrowser';
import { DYNAMIC, loadGameAssets } from '@tests/helpers/gameAssets';
import { Game } from '@tests/helpers/game';
import { readRGBA } from '@tests/helpers/pixels';

const v = (x: number, y: number) => new Vector(x, y);
const SHIP = {
  'Pirate Ship': DYNAMIC['Pirate Ship'],
  'The Crusty Crew Crabby': DYNAMIC['The Crusty Crew Crabby'],
};
const TILE = new TileSelectEvent('Pirate Ship', 'Platforms', 51);
const CRAB = new AnimationSelectEvent('The Crusty Crew Crabby', 'Idle');

describe('History', () => {
  it('undoes and redoes', () => {
    const changes: string[] = [];
    const history = new History('a', item => changes.push(item));
    expect([history.getUndo(), history.getRedo()]).toEqual([
      undefined,
      undefined,
    ]);
    history.add('b');
    history.add('c');
    history.getUndo()!();
    history.getUndo()!();
    expect(history.getUndo()).toBeUndefined();
    history.getRedo()!();
    expect(changes).toEqual(['b', 'a', 'b']);
    expect(history.getCurrentData()).toBe('b');
  });

  it('forgets what was undone when something new happens', () => {
    const history = new History('a', () => undefined);
    history.add('b');
    history.getUndo()!();
    history.add('c');
    expect(history.getRedo()).toBeUndefined();
    history.getUndo()!();
    expect(history.getCurrentData()).toBe('a');
  });
});

describe('Editor', () => {
  let game: Game;
  let editor: Editor;
  let mash: SpriteMash;
  let events: object[];

  beforeEach(async () => {
    await loadGameAssets();
    game = new Game(v(400, 300));
    editor = new Editor(document.body, game.canvas, SHIP, p => p);
    await vi.waitFor(() => expect(editor.gui!.isConnected).toBe(true), 10_000);
    editor.attachTo(game.engine);
    const scene = new Scene();
    mash = new SpriteMash(3);
    scene.addChild(mash);
    game.load(scene);
    events = [];
    editor.gui!.ee.subscribe(e => events.push(e as object));
    send(new GridStepChangeEvent(v(16, 16)));
    events.length = 0;
  });

  const send = (event: object) => editor.gui!.ee.emit(event);
  const mouse = (type: string, x: number, y: number, button = 0) =>
    game.canvas.dispatchEvent(
      new MouseEvent(type, { clientX: x, clientY: y, button })
    );
  const layer = (i: number) => mash.getLayer(i).children as Node2D[];
  const seen = <T extends object>(type: new (...args: never[]) => T) =>
    events.filter((e): e is T => e instanceof type);
  const paint = (x: number, y: number, what: object = TILE) => {
    send(new SelectedToolChangeEvent('paint'));
    send(new TileUnselectEvent());
    send(what);
    mouse('mousedown', x, y);
  };

  it('tells its interface about the canvas and the layers', () => {
    expect(editor.gui!.numLayers).toBe(3);
    expect(editor.gui!.canvasSize).toEqual(v(400, 300));
    expect(editor.gui!.canvasPosition).toEqual(v(0, 0));
  });

  it('needs exactly one sprite mash', () => {
    expect(() => game.load(new Scene())).toThrow('exactly one SpriteMash');
  });

  it('paints tiles and animations on the grid', () => {
    paint(37, 50);
    paint(100, 100, CRAB);
    const [tile, crab] = layer(0);
    expect(tile).toBeInstanceOf(Sprite);
    expect(tile.position).toEqual(v(32, 48));
    expect(crab).toBeInstanceOf(AnimatedSprite);
    expect(seen(ItemSelectEvent).map(e => e.item)).toEqual([tile, crab]);
    expect(seen(DataChangeEvent)).toHaveLength(2);
    expect(mash.toObject().layers[0]).toHaveLength(2);
  });

  it('paints over what is there, on the selected layer only', () => {
    paint(37, 50);
    paint(37, 50, CRAB);
    expect(layer(0)).toHaveLength(1);
    expect(layer(0)[0]).toBeInstanceOf(AnimatedSprite);
    send(new SelectedLayerChangeEvent(1));
    paint(37, 50);
    expect([layer(0).length, layer(1).length]).toEqual([1, 1]);
  });

  it('ignores other buttons, missing layers and empty selections', () => {
    send(new SelectedToolChangeEvent('paint'));
    mouse('mousedown', 10, 10);
    send(TILE);
    mouse('mousedown', 10, 10, 2);
    mouse('mouseup', 10, 10);
    send(new SelectedLayerChangeEvent(9));
    mouse('mousedown', 10, 10);
    expect(mash.toObject().layers).toEqual([[], [], []]);
  });

  it('erases from the selected layer', () => {
    paint(37, 50);
    send(new SelectedToolChangeEvent('erase'));
    mouse('mousedown', 300, 280);
    expect(layer(0)).toHaveLength(1);
    mouse('mousedown', 37, 50);
    expect(layer(0)).toHaveLength(0);
  });

  it('picks from any layer and switches to it', () => {
    paint(37, 50);
    send(new SelectedLayerChangeEvent(2));
    paint(200, 200, CRAB);
    send(new SelectedToolChangeEvent('pick'));
    events.length = 0;
    mouse('mousedown', 37, 50);
    expect(seen(SelectedLayerChangeEvent).map(e => e.layer)).toEqual([0]);
    expect(seen(TexturePickEvent)[0].texture).toBe(
      (layer(0)[0] as Sprite).texture
    );
    mouse('mousedown', 210, 210);
    expect(seen(AnimationPickEvent)[0].animation).toBe(
      (layer(2)[0] as AnimatedSprite).animation
    );
    events.length = 0;
    mouse('mousedown', 390, 10);
    expect(seen(ItemSelectEvent).map(e => e.item)).toEqual([undefined]);
    expect(seen(TexturePickEvent).map(e => e.texture)).toEqual([undefined]);
  });

  it('nudges the selected item and changes its speed', () => {
    send(new ItemNudgeEvent(1, 1));
    send(new AnimationSpeedChangeEvent(2));
    paint(37, 50, CRAB);
    send(new ItemNudgeEvent(1, -2));
    send(new AnimationSpeedChangeEvent(0.25));
    const [crab] = layer(0) as AnimatedSprite[];
    expect(crab.position).toEqual(v(33, 46));
    expect(crab.animationSpeed).toBe(0.25);
  });

  it('undoes and redoes through its history', () => {
    paint(37, 50);
    paint(100, 100, CRAB);
    const { history } = seen(DataChangeEvent).at(-1)!;
    history.getUndo()!();
    expect(layer(0)).toHaveLength(1);
    history.getUndo()!();
    expect(layer(0)).toHaveLength(0);
    history.getRedo()!();
    history.getRedo()!();
    expect(layer(0).map(n => n.constructor)).toEqual([Sprite, AnimatedSprite]);
  });

  it('loads pasted data', () => {
    paint(37, 50);
    paint(100, 100, CRAB);
    const data = structuredClone(mash.toObject());
    const more: SpriteMashData = {
      numLayers: 4,
      layers: [...data.layers, data.layers[0]],
    };
    send(new DataPasteEvent(more));
    expect(mash.toObject()).toEqual(more);
    expect(editor.gui!.numLayers).toBe(4);
  });

  it('shows a half transparent preview under the mouse while painting', () => {
    const ghost = () => Query.childrenByType(Node2D, editor)[0];
    send(TILE);
    mouse('mousemove', 37, 50);
    expect(ghost()).toBeUndefined();
    send(new SelectedToolChangeEvent('paint'));
    expect(ghost().position).toEqual(v(32, 48));
    expect(ghost().opacity).toBe(0.5);
    game.step();
    expect(readRGBA(game.canvas).some(b => b !== 0)).toBe(true);
    send(new TileUnselectEvent());
    expect(ghost()).toBeUndefined();
    send(CRAB);
    expect(ghost()).toBeInstanceOf(AnimatedSprite);
  });
});
