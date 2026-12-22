import { Query } from '@engine/core';
import { Character, Tag } from '@game/entities';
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
  get won(): boolean {
    return this.scene['hasWon'];
  }

  private get centre() {
    const { position, dimensions } = this.player.collider;
    return position.x + dimensions.x / 2;
  }
  /** Platform rows count up from the bottom; -1 is the floor. */
  private rowAt(y: number) {
    const [lowest] = this.scene['place'].html.platforms;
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

  /** Where there is a platform on every row */
  private get stairs(): [left: number, right: number] {
    const { html, css } = this.scene['place'];
    const isSecond = this.player === this.scene['player2'];
    const { platforms } = isSecond && css ? css : html;
    return [
      Math.max(...platforms.map(({ x }) => x * 32)),
      Math.min(...platforms.map(({ x, width }) => (x + width) * 32)),
    ];
  }

  climbTo(row: number) {
    const [left, right] = this.stairs;
    if (this.row !== row && (this.centre < left || this.centre > right)) {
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
      this.climbTo(this.rowAt(tag.position.y + tag.height));
      this.walkTo(tag.position.x + tag.width / 2);
      this.game.step(20);
      this.game.tap(' ');
    }
    if (this.grabbed !== tag) {
      throw new Error(`Could not pick up "${tag.text}"`);
    }
    this.climbTo(row);
    this.walkTo(x);
    this.game.tap(' ');
    this.game.step(40);
  }

  /** Puts each tag on its own row, first one on top. */
  solve(tags: string[], type: 'html' | 'css', rows: number[], x: number) {
    const left = Query.childrenByType(Tag, this.scene).filter(
      t => t.tagType === type
    );
    tags.forEach((text, i) => {
      // With luck, the others are in the right order already
      if (this.won) return;
      const index = left.findIndex(t => t.text === text);
      const [tag] = left.splice(index, 1);
      this.carry(tag, rows[i], x);
    });
  }
}
