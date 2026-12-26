import { Query, Vector } from '@engine/core';
import { Character, getTagSize, Tag } from '@game/entities';
import { GameLevelScene } from '@game/scenes';
import { Game } from './game';

/** Plays a level like a person would: only by pressing keys. */
export class Autopilot {
  constructor(
    private game: Game,
    private scene: GameLevelScene
  ) {}

  get player(): Character {
    return this.scene['activePlayer']!;
  }
  get grabbed(): Tag | undefined {
    return this.scene['tagInteraction']!.getGrabbedTag();
  }
  /** What would be picked up now */
  private get highlighted(): Tag | undefined {
    return this.scene['tagInteraction']!['highlightedTag'];
  }
  get won(): boolean {
    return this.scene['hasWon'];
  }

  private get centre() {
    const { position, dimensions } = this.player.collider;
    return position.x + dimensions.x / 2;
  }
  /** Of the active character, where they are on this kind of screen */
  private get myPlatforms() {
    const { html, css, arrangements } = this.scene['place'];
    if (!css || this.player !== this.scene['player2']) return html.platforms;
    const { x, y } = arrangements[this.scene['kind']].cssShift ?? new Vector();
    return css.platforms.map(platform => ({
      ...platform,
      x: platform.x + x / 32,
      y: platform.y + y / 32,
    }));
  }
  /** Platform rows count up from the bottom; -1 is the floor. */
  private rowAt(y: number) {
    const [lowest] = this.myPlatforms;
    return Math.floor((lowest.y * 32 - y + 1) / 32);
  }
  private get row() {
    const { position, dimensions } = this.player.collider;
    return this.rowAt(position.y + dimensions.y);
  }

  walkTo(x: number) {
    for (let i = 0; i < 600 && Math.abs(this.centre - x) > 3; i += 1) {
      const key = this.centre < x ? 'ArrowRight' : 'ArrowLeft';
      this.game.press(key);
      this.game.step(Math.abs(this.centre - x) > 20 ? 6 : 1);
      this.game.release(key);
      this.game.step(Math.abs(this.centre - x) > 20 ? 0 : 12);
    }
  }

  private get platforms() {
    return this.myPlatforms.map(({ x, y, width }) => ({
      row: this.rowAt(y * 32),
      left: x * 32,
      right: (x + width) * 32,
    }));
  }

  /** Where there is a platform on every row. Rows with gaps have several. */
  private get stairs() {
    const { platforms } = this;
    const rows = [...new Set(platforms.map(({ row }) => row))].map(row =>
      platforms.filter(platform => platform.row === row)
    );
    return rows.reduce((stairs, row) =>
      stairs.flatMap(a =>
        row
          .map(b => ({
            ...a,
            left: Math.max(a.left, b.left),
            right: Math.min(a.right, b.right),
          }))
          .filter(({ left, right }) => left < right)
      )
    );
  }

  /** Whether one can walk there without falling through a gap */
  private isOnTheWay(x: number) {
    const { row, centre } = this;
    const platforms = this.platforms.filter(platform => platform.row === row);
    const under = (at: number) =>
      platforms.findIndex(({ left, right }) => at >= left && at <= right);
    return platforms.length < 2 || under(centre) === under(x);
  }

  /** @param x Where to go next on that row */
  climbTo(row: number, x = this.centre) {
    if (this.row === row && this.isOnTheWay(x)) return;
    const distance = ({ left, right }: { left: number; right: number }) =>
      Math.max(left - x, x - right, 0);
    const [{ left, right }] = [...this.stairs].sort(
      (a, b) => distance(a) - distance(b)
    );
    if (this.centre < left || this.centre > right) {
      this.walkTo(Math.min(Math.max(this.centre, left + 10), right - 10));
    }
    for (let i = 0; i < 40 && this.row !== row; i += 1) {
      const key = this.row < row ? 'ArrowUp' : 'ArrowDown';
      this.game.press(key);
      this.game.step(key === 'ArrowUp' ? 3 : 10);
      this.game.release(key);
      this.game.step(50);
    }
  }

  /** Carries a tag to the given row, near x. */
  carry(tag: Tag, row: number, x: number) {
    for (let i = 0; i < 5 && this.grabbed !== tag; i += 1) {
      if (this.grabbed) {
        this.game.tap(' ');
      }
      const middle = tag.position.x + tag.width / 2;
      this.climbTo(this.rowAt(tag.position.y + tag.height), middle);
      // From the middle of it, one can also reach a tag right above it
      const side = [0, 1, -1][i % 3];
      if (side !== 0) {
        // One may stand on it, and has to step down first
        this.walkTo(middle + side * (tag.width / 2 + 24));
        this.game.step(20);
      }
      this.walkTo(middle + side * (tag.width / 2));
      this.game.step(20);
      if (this.highlighted === tag) {
        this.game.tap(' ');
      }
    }
    if (this.grabbed !== tag) {
      throw new Error(`Could not pick up "${tag.text}"`);
    }
    this.climbTo(row, x);
    this.walkTo(x);
    this.game.tap(' ');
    this.game.step(40);
  }

  /** Puts each tag on its own row, first one on top. */
  solve(tags: string[], type: 'html' | 'css', rows: number[], x: number) {
    const slots = rows.map(row => ({ row, x }));
    this.putAll(tags, type, slots);
  }

  /** Fills the rows from left to right, like text, if there are many tags. */
  solveInLines(tags: string[], type: 'html' | 'css') {
    // One is never exactly where one wants to be
    const gap = 20;
    const lines = [...this.platforms].sort((a, b) => b.row - a.row);
    let line = 0;
    // Close to the edge, but there can be a wall
    const startOf = ({ left }: { left: number }) => left + 8 - gap;
    let end = startOf(lines[0]);
    const slots = tags.map(text => {
      const { width } = getTagSize(text);
      if (end + gap + width > lines[line].right) {
        line += 1;
        end = startOf(lines[line]);
      }
      const x = end + gap + width / 2;
      end += gap + width;
      return { row: lines[line].row, x };
    });
    this.putAll(tags, type, slots);
  }

  private putAll(
    tags: string[],
    type: 'html' | 'css',
    slots: { row: number; x: number }[]
  ) {
    const left = Query.childrenByType(Tag, this.scene).filter(
      t => t.tagType === type
    );
    tags.forEach((text, i) => {
      // With luck, the others are in the right order already
      if (this.won) return;
      const index = left.findIndex(t => t.text === text);
      const [tag] = left.splice(index, 1);
      this.carry(tag, slots[i].row, slots[i].x);
    });
  }
}
