import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Query, Scene, Vector } from '@engine/core';
import { SpriteMash } from '@engine/elements';
import { StaticBody } from '@engine/physics';
import { CaptainClownNose, Platform, Player1, Tag } from '@game/entities';
import { LEVELS } from '@game/scenes';
import { LevelBuilder, makeTagTile } from '@src/game/scenes/level/LevelBuilder';
import { LevelData } from '@src/game/scenes/level/LevelData';
import { WinConditionChecker } from '@src/game/scenes/level/WinConditionChecker';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { seedRandom } from '@tests/helpers/random';
import { NO_GRAVITY, World } from '@tests/helpers/world';

const html = LEVELS.htmlLevels as LevelData[];
const css = LEVELS.cssLevels as LevelData[];

beforeEach(async () => {
  localStorage.clear();
  await loadGameAssets();
});

function build(level: LevelData, mode: 'html' | 'css') {
  const scene = new Scene();
  const players = new LevelBuilder(scene, level, mode).build();
  return { scene, ...players, tags: Query.childrenByType(Tag, scene) };
}

describe('LevelBuilder', () => {
  it('builds an HTML level: background, 5 walls, 6 platforms, one player', () => {
    const { scene, player1, player2, tags } = build(html[0], 'html');
    const platforms = Query.childrenByType(Platform, scene);
    expect(Query.childrenByType(SpriteMash, scene)).toHaveLength(1);
    expect(platforms).toHaveLength(6);
    expect(Query.childrenByType(StaticBody, scene)).toHaveLength(6 + 5);
    expect(player1).toBeInstanceOf(Player1);
    expect(player2).toBeUndefined();
    expect(scene.children).toContain(player1.ghost);
    expect(tags.map(t => t.text).sort()).toEqual([...html[0].html.tags].sort());
    expect(new Set(tags.map(t => t.tagType))).toEqual(new Set(['html']));
    expect([player1.depth, tags[0].depth, player1.ghost.depth]).toEqual([
      700, 800, 900,
    ]);
  });

  it('builds a CSS level: two sides, a wall between, two players', () => {
    const { scene, player2, tags } = build(css[0], 'css');
    expect(Query.childrenByType(SpriteMash, scene)).toHaveLength(2);
    expect(Query.childrenByType(Platform, scene)).toHaveLength(12);
    expect(Query.childrenByType(StaticBody, scene)).toHaveLength(12 + 6);
    expect(player2).toBeInstanceOf(CaptainClownNose);
    const middle = 11 * 32;
    for (const tag of tags) {
      expect(tag.position.x > middle).toBe(tag.tagType === 'css');
    }
  });

  it('skips the CSS side when the level has no CSS', () => {
    const { player2, tags } = build(html[0], 'css');
    expect(player2).toBeUndefined();
    expect(tags.every(t => t.tagType === 'html')).toBe(true);
  });

  for (const [mode, levels] of [
    ['html', html],
    ['css', css],
  ] as const) {
    it(`never starts a ${mode} level already solved`, () => {
      for (const level of levels) {
        for (let seed = 1; seed <= 5; seed += 1) {
          seedRandom(level.id * 100 + seed);
          const { scene } = build(level, mode);
          expect(
            new WinConditionChecker(scene, level, mode).isCorrect(),
            `level ${level.id}`
          ).toBe(false);
        }
      }
    });
  }

  it('starts differently each time', () => {
    const starts = new Set<string>();
    for (let seed = 0; seed < 20; seed += 1) {
      seedRandom(seed);
      const { tags } = build(html[9], 'html');
      starts.add(
        tags.map(t => `${t.text}@${t.position.x},${t.position.y}`).join()
      );
    }
    expect(starts.size).toBeGreaterThan(15);
  });

  it('can hand out the tags in every order but the right one', () => {
    const level = { id: 1, name: '', html: { tags: ['<p>', 'text', '</p>'] } };
    const orders = new Set<string>();
    for (let seed = 0; seed < 100; seed += 1) {
      seedRandom(seed);
      orders.add(
        build(level, 'html')
          .tags.map(t => t.text)
          .join(' ')
      );
    }
    expect(orders.size).toBe(5);
    expect(orders).not.toContain('<p> text </p>');
  });

  it('does not start with another solution either', () => {
    const [a, b, c] = ['<p>', 'text', '</p>'];
    const level: LevelData = {
      id: 1,
      name: '',
      html: { tags: [a, b, c], alternativeSolutions: [[c, b, a]] },
    };
    for (let seed = 0; seed < 100; seed += 1) {
      seedRandom(seed);
      const { scene } = build(level, 'html');
      const checker = new WinConditionChecker(scene, level, 'html');
      expect(checker.isCorrect(), `${seed}`).toBe(false);
    }
  });

  it('falls back to a shuffle when every layout is the solution', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    build({ id: 1, name: 'one tag', html: { tags: ['<p>'] } }, 'html');
    expect(warn.mock.calls.flat().join()).toContain(
      'Could not generate non-winning layout'
    );
  });
});

describe('Tags as platforms', () => {
  it('stop each other and fall onto each other', () => {
    const world = new World();
    world.wall(0, 100, 200, 20);
    const low = makeTagTile(new Vector(10, 60), 'low', 'html');
    const high = makeTagTile(new Vector(10, 20), 'high', 'html');
    world.scene.addChild(low);
    world.scene.addChild(high);
    world.step(90);
    expect(low.position.y + low.height).toBeCloseTo(100, 6);
    expect(high.position.y + high.height).toBeCloseTo(low.position.y, 6);
  });

  it('let characters pass sideways and from below, but not from above', () => {
    const { player1 } = build(html[0], 'html');
    const tag = makeTagTile(new Vector(0, 0), 'x', 'html');
    const world = new World(undefined, NO_GRAVITY);
    const other = world.body(0, 0);
    const blocks = (x: number, y: number, collider: typeof other = player1) =>
      tag.filterCollision({ collider, velocity: new Vector(x, y) });
    expect([blocks(5, 0), blocks(0, -5), blocks(0, 5)]).toEqual([
      false,
      false,
      true,
    ]);
    expect(blocks(0, -5, other)).toBe(true);
    player1['_dropping'] = true;
    expect(blocks(0, 5)).toBe(false);
  });
});
