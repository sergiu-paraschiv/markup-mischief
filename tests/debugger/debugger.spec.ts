import { beforeEach, describe, expect, it } from 'vitest';
import { Debugger } from '@debugger';
import FpsCounter from '@src/debugger/FpsCounter';
import RenderGraph from '@src/debugger/RenderGraph';
import { Scene, Vector } from '@engine/core';
import { Sprite } from '@engine/elements';
import { StaticBody } from '@engine/physics';
import { FixedSizeLayoutFlex, Wall } from '@game/entities';
import { OffscreenCanvas } from '@tests/helpers/oldBrowser';
import { Game } from '@tests/helpers/game';
import { readRGBA, solid } from '@tests/helpers/pixels';

const v = (x: number, y: number) => new Vector(x, y);

describe('FpsCounter', () => {
  it('averages frames since it started', () => {
    const counter = new FpsCounter();
    for (let i = 0; i <= 100; i += 1) counter.advance(1000 + i * 20);
    expect(counter.fps).toBeCloseTo(50.5, 5); // counts the first frame too
  });

  it('starts over every ten seconds', () => {
    const counter = new FpsCounter();
    for (let t = 1000; t <= 11_000; t += 10) counter.advance(t);
    for (let t = 11_020; t <= 13_000; t += 20) counter.advance(t);
    expect(counter.fps).toBeCloseTo(50, 0);
  });
});

describe('RenderGraph', () => {
  const canvas = () => new OffscreenCanvas(120, 40);
  const draw = (graph: RenderGraph, target: OffscreenCanvas) =>
    graph.draw(
      target.getContext('2d') as unknown as CanvasRenderingContext2D,
      0,
      0,
      120,
      40
    );
  const green = (target: OffscreenCanvas, x: number, y: number) => {
    const [r, g, b] = readRGBA(target, x, y, 1, 1);
    return g > 150 && r < 100 && b < 100;
  };

  it('keeps the last 120 samples', () => {
    const graph = new RenderGraph();
    expect([graph.currentValue, graph.averageValue]).toEqual([0, 0]);
    for (let i = 1; i <= 130; i += 1) graph.addSample(i);
    expect(graph.currentValue).toBe(130);
    expect(graph.averageValue).toBe(70.5);
    graph.clear();
    expect(graph.currentValue).toBe(0);
  });

  it('draws nothing without samples', () => {
    const target = canvas();
    draw(new RenderGraph(), target);
    expect(readRGBA(target).every(byte => byte === 0)).toBe(true);
  });

  it('draws its line at the right height', () => {
    const graph = new RenderGraph();
    for (let i = 0; i < 60; i += 1) graph.addSample(i < 30 ? 10 : 5);
    const target = canvas();
    draw(graph, target);
    expect(green(target, 15, 0)).toBe(true); // the maximum, at the top
    expect(green(target, 45, 20)).toBe(true); // half of it
    expect(green(target, 45, 30)).toBe(false);
  });
});

describe('Debugger', () => {
  let game: Game;
  let debug: Debugger;
  let scene: Scene;
  const color = (x: number, y: number) => [
    ...readRGBA(game.canvas, x, y, 1, 1),
  ];
  const painted = () => readRGBA(game.canvas).some(byte => byte !== 0);

  beforeEach(() => {
    game = new Game(v(100, 80));
    debug = new Debugger(game.root);
    debug.attachTo(game.engine);
    scene = new Scene();
  });

  it('follows the loaded scene, on top of everything', () => {
    game.load(scene);
    expect(debug.parent).toBe(scene);
    expect(debug.depth).toBe(99999);
    const next = game.load(new Scene());
    expect(debug.parent).toBe(next);
    expect(scene.children).toHaveLength(0);
  });

  it('draws nothing until something is switched on', () => {
    game.load(scene);
    game.step(2);
    expect(painted()).toBe(false);
  });

  it('draws a grid', () => {
    debug.enableGridLines = true;
    game.load(scene);
    game.step();
    expect(color(32, 10)[3]).toBeGreaterThan(0);
    expect(color(10, 32)[3]).toBeGreaterThan(0);
    expect(color(20, 20)[3]).toBe(0);
    expect(color(0, 50)[0]).toBeGreaterThan(100); // red border
  });

  it('draws colliders', () => {
    debug.enablePhysicsDebugLines = true;
    const body = new StaticBody(v(20, 20));
    body.setColliderDimensions(v(30, 20));
    scene.addChild(body);
    game.load(scene, true);
    game.step(3);
    expect(color(30, 20)[3]).toBeGreaterThan(0);
    expect(color(35, 30)[3]).toBe(0);
  });

  it('outlines what is under the mouse', () => {
    const move = (x: number, y: number) =>
      game.canvas.dispatchEvent(
        new MouseEvent('mousemove', { clientX: x, clientY: y })
      );
    scene.addChild(new Wall(v(20, 20), v(30, 20)));
    game.load(scene);
    move(30, 30);
    game.step();
    expect(painted()).toBe(false);
    debug.enableHoverHighlight = true;
    move(30, 30);
    game.step();
    expect(color(30, 20)).toEqual([0, 255, 0, 255]);
    move(90, 70);
    game.step();
    expect(painted()).toBe(false);
  });

  it('draws flex containers, their children and gaps, both ways', () => {
    debug.enableFlexDebugLines = true;
    for (const [direction, x] of [
      ['row', 2],
      ['column', 52],
    ] as const) {
      const flex = new FixedSizeLayoutFlex(v(x, 5), v(44, 60));
      flex.flexDirection = direction;
      flex.gap = 10;
      flex.addChild(new Wall(v(0, 0), v(10, 10)));
      flex.addChild(new Wall(v(0, 0), v(10, 10)));
      scene.addChild(flex);
    }
    game.load(scene);
    game.step();
    expect(color(2, 50)).toEqual([0, 136, 255, 255]); // container
    const isPink = (x: number, y: number, w: number, h: number) => {
      const data = readRGBA(game.canvas, x, y, w, h);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 80 && data[i + 1] < 80 && data[i + 2] > 80) return true;
      }
      return false;
    };
    expect(isPink(13, 34, 8, 2)).toBe(true); // gap in the row
    expect(isPink(73, 17, 2, 8)).toBe(true); // gap in the column
  });

  it('shows graphs on their own canvas', () => {
    game.load(scene, true);
    const graphs = game.root.querySelectorAll('canvas')[1];
    expect(graphs.style.display).toBe('none');
    debug.enableRenderGraph = true;
    scene.addChild(new Sprite(solid('R', 1, 1)));
    game.step(5);
    expect(graphs.style.display).toBe('block');
    const context = graphs.getContext('2d')!;
    // Render FPS, physics FPS, render count and cache hits, below each other.
    for (const top of [22, 139, 256, 373]) {
      expect(
        context.getImageData(200, top + 60, 1, 1).data[3],
        `graph at ${top}`
      ).toBeGreaterThan(0);
    }
  });
});
