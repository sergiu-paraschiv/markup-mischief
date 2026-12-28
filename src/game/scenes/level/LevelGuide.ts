import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import type { AssetsMap } from '@engine/loaders';
import { TickEvent } from '@engine/renderer';
import { CHARACTER_ASSET_MAP } from '../../entities/characters/Player1';
import type { Rect } from '@game/screen';
import { Balloon, createTexture, isPhone, Magnifier, SpriteButton } from '@gui';
import {
  GUIDE_JOKES,
  type GuideType,
  type Lesson,
  type LevelLines,
  type Words,
} from './guideLines';

/** Where he stands in a level, and where his balloons may be */
export interface GuideSpot {
  /** The middle of his feet */
  x: number;
  y: number;
  /**
   * Nothing else may be here. If he is below it, the tail hangs down to its
   * lower edge, and if he is beside it, the tail is at that side.
   */
  balloon: Rect;
  /** How much bigger than their art the balloons are */
  scale: number;
  /** Something about this kind of screen, after all other tips */
  tip?: string;
  /** What he stands behind. From his feet. */
  cover?: Node2D;
}

interface Look {
  asset: string;
  name: string;
  /** With his hat */
  height: number;
  /** Above his feet */
  mouth: number;
  /** Where he looks in his pictures */
  looksLeft?: boolean;
}
const LOOKS: Record<GuideType, Look> = {
  Captain: {
    asset: 'Captain Clown Nose',
    name: 'the captain',
    height: 28,
    mouth: 11,
  },
  Crabby: {
    asset: CHARACTER_ASSET_MAP.Crabby,
    name: 'Crabby',
    height: 28,
    mouth: 11,
    looksLeft: true,
  },
  PinkStar: {
    asset: CHARACTER_ASSET_MAP.PinkStar,
    name: 'Pink Star',
    height: 30,
    mouth: 11,
    looksLeft: true,
  },
};
/** How far down in their pictures all of them stand, in the middle */
const FEET = 64;
/** What can be pressed. Fingers need more. */
const getPressArea = () =>
  isPhone() ? new Vector(44, 44) : new Vector(28, 32);

const START_DELAY = 800;
/** Nobody needs less than this to read something */
const SHORTEST_MS = 2500;
const MS_PER_LETTER = 80;
/** So that a new lesson does not replace one that nobody could read */
const LESSON_MS = 1500;

/** Somebody who plays, but needs that long, gets another tip */
const STUCK_MS = 75_000;
/** The same for somebody who does nothing at all */
const IDLE_MS = 25_000;
const JOKE_PAUSE_MS = 45_000;
/** After that he thinks that nobody is there */
const MAX_JOKES = 3;
/** Within this he does not turn around */
const TURN_DISTANCE = 12;

const getReadingTime = (text: string) =>
  SHORTEST_MS + text.length * MS_PER_LETTER;

/** An invisible button with a small question mark, for those who find it */
class AskButton extends SpriteButton {
  private readonly mark: Node2D;

  constructor({ name, height: top }: Look, onAsk: () => void) {
    const { width, height } = getPressArea();
    const area = new Vector(-Math.round(width / 2), -height);
    const nothing = createTexture(width, height, () => undefined);
    const mark = createMark(area, top);
    super(area, undefined, new Sprite(nothing), new Node2D(undefined, [mark]));
    this.mark = mark;
    this.label = `Ask ${name}`;
    this.action = () => {
      // Else space would press this again, and not grab a tag. And after a tap
      // nothing says that this button is left.
      this.blur();
      this._isHovered = false;
      this.updateVisualState();
      onAsk();
    };
  }

  /** There is no room for it below a balloon */
  public set hasMark(hasMark: boolean) {
    this.mark.isVisible = hasMark;
  }
}

/** How much air there is below it in its picture */
const MARK_AIR = 6;

/** Above his head */
function createMark(area: Vector, top: number): Node2D {
  const { frames } =
    GlobalContext.get<AssetsMap>('assets')['The Crusty Crew Dialogue']
      .animations['Interrogation'];
  // One in the middle: the first ones only grow
  const { texture } = frames[Math.floor(frames.length / 2)];
  return new Sprite(
    texture,
    new Vector(
      -Math.round(texture.width / 2),
      MARK_AIR - top - texture.height
    ).sub(area)
  );
}

/**
 * Who guides the player: the captain, or a teacher when he plays himself. He
 * only stands there and talks, never in the way of anything. He gives the first tip at the start and the next ones to
 * those who ask him or take long. When nobody plays he tells some jokes.
 */
export default class LevelGuide extends Node2D {
  private look: Look;
  private body!: AnimatedSprite;
  private button!: AskButton;
  private spot: GuideSpot;
  private cover: Node2D | undefined;

  private line: string | undefined;
  private balloon: Node2D | undefined;
  /** Until when the line can be read */
  private lineEnd = 0;
  private lineStart = 0;

  /** The time without breaks, since he is there */
  private now = 0;
  private lastTick: number | undefined;
  private lastInput = 0;
  /** When he said something, except as an answer */
  private lastWord = 0;
  private _isQuiet = false;

  private tip = -1;
  private jokes = 0;
  /** Decides which joke is first */
  private readonly firstJoke = Math.random();
  private lesson: keyof Lesson | 'done';

  constructor(
    spot: GuideSpot,
    private type: GuideType,
    private readonly lines: LevelLines,
    private readonly usesTouch: boolean
  ) {
    super();
    this.look = LOOKS[type];
    this.dress();
    this.lesson = lines.lesson ? 'start' : 'done';
    this.spot = spot;
    this.arrange(spot);
    this.on(TickEvent, ({ currentTime }) => this.update(currentTime));
  }

  private get tips(): Words[] {
    const { tip } = this.spot;
    return tip ? [...this.lines.tips, tip] : this.lines.tips;
  }

  /** Only himself, without his button and balloon */
  get figure(): Node2D {
    return this.body;
  }

  /** What he says now */
  get words(): string | undefined {
    return this.line;
  }

  /** Somebody else takes over, and knows what was said */
  public become(type: GuideType): void {
    if (type === this.type) return;
    const { flipH } = this.body;
    const looksAway = this.look.looksLeft !== LOOKS[type].looksLeft;
    this.type = type;
    this.look = LOOKS[type];
    this.body.remove();
    this.button.remove();
    this.dress();
    this.body.flipH = flipH !== looksAway;
    this.button.isVisible = !this._isQuiet;
    // The cover and the balloon are above him
    this.arrange(this.spot);
  }

  private dress(): void {
    const { animations } =
      GlobalContext.get<AssetsMap>('assets')[this.look.asset];
    const idle = animations['Idle'];
    const { width } = idle.frames[0].texture;
    this.body = new AnimatedSprite(idle, new Vector(-width / 2, -FEET));
    this.button = new AskButton(this.look, () => this.answer());
    this.addChild(this.body);
    this.addChild(this.button);
  }

  /** Moves him to where he stands on another kind of screen */
  public arrange(spot: GuideSpot): void {
    this.spot = spot;
    this.tip = Math.min(this.tip, this.tips.length - 1);
    this.position = new Vector(spot.x, spot.y);
    this.cover?.remove();
    this.cover = spot.cover;
    if (spot.cover) this.addChild(spot.cover);
    this.showBalloon();
  }

  /** While a menu is open. He goes on from there after it. */
  public set isQuiet(isQuiet: boolean) {
    this._isQuiet = isQuiet;
    this.button.isVisible = !isQuiet;
    if (this.balloon) {
      this.balloon.isVisible = !isQuiet;
    }
  }

  /** Somebody plays */
  public noticeInput(): void {
    this.lastInput = this.now;
    this.jokes = 0;
  }

  /** Tells him what the player is doing. For the lesson, and to look there. */
  public watch(playerX: number, isAtTag: boolean, isHolding: boolean): void {
    const distance = playerX - this.spot.x;
    if (Math.abs(distance) > TURN_DISTANCE) {
      this.body.flipH = distance < 0 !== !!this.look.looksLeft;
    }
    const { lesson } = this.lines;
    if (!lesson || this.lesson === 'done' || this._isQuiet) return;

    const isRead = this.now - this.lineStart >= LESSON_MS;
    if (this.lesson === 'holding') {
      if (!isHolding && isRead) {
        this.lesson = 'done';
        this.giveTip();
      }
    } else if (isHolding) {
      // Found out without him, so there is nothing to wait for
      this.lesson = 'holding';
      this.say(lesson.holding);
    } else if (this.lesson === 'start' && isAtTag && this.line && isRead) {
      this.lesson = 'atTag';
      this.say(lesson.atTag);
    }
  }

  private update(currentTime: number): void {
    const { lastTick = currentTime } = this;
    this.lastTick = currentTime;
    if (this._isQuiet) return;

    this.now += currentTime - lastTick;
    if (this.line !== undefined) {
      if (this.now >= this.lineEnd) {
        this.hush();
      }
      return;
    }
    if (this.lastWord === 0) {
      if (this.now >= START_DELAY) {
        this.continue();
      }
      return;
    }
    const silence = this.now - this.lastWord;
    const idle = this.now - this.lastInput;
    const hasTip = this.tip < this.tips.length - 1;
    if (hasTip && silence >= (idle >= IDLE_MS ? IDLE_MS : STUCK_MS)) {
      this.continue();
    } else if (
      idle >= IDLE_MS &&
      silence >= JOKE_PAUSE_MS &&
      this.jokes < MAX_JOKES
    ) {
      const jokes = GUIDE_JOKES[this.type];
      const joke = Math.floor(this.firstJoke * jokes.length) + this.jokes;
      this.jokes += 1;
      this.say(jokes[joke % jokes.length]);
    }
  }

  /** At the start, and for somebody who takes long */
  private continue(): void {
    const { lesson } = this.lines;
    if (lesson && this.lesson !== 'done') {
      this.say(lesson[this.lesson]);
    } else {
      this.giveTip();
    }
  }

  /** The next one, or the first one again after the last one */
  private giveTip(): void {
    this.tip = (this.tip + 1) % this.tips.length;
    this.say(this.tips[this.tip]);
  }

  /** Says the tip again. Who asks while it is there wants to hear another. */
  private answer(): void {
    if (this._isQuiet) return;
    this.noticeInput();
    const { tips } = this;
    const isTipKnown = this.lesson === 'done' && this.tip >= 0;
    if (isTipKnown && this.line !== this.adapt(tips[this.tip])) {
      this.say(tips[this.tip]);
    } else {
      this.continue();
    }
  }

  private adapt(words: Words): string {
    if (typeof words === 'string') return words;
    return words[this.usesTouch ? 'touch' : 'keyboard'];
  }

  private say(words: Words): void {
    const line = this.adapt(words);
    this.line = line;
    this.lineStart = this.now;
    this.lineEnd = this.now + getReadingTime(line);
    this.lastWord = this.lineEnd;
    this.showBalloon();
  }

  private hush(): void {
    this.line = undefined;
    this.showBalloon();
  }

  private showBalloon(): void {
    this.balloon?.remove();
    this.balloon = undefined;
    this.button.hasMark = this.line === undefined;
    if (this.line === undefined) return;

    const { x, y, scale, balloon: area } = this.spot;
    const maxWidth = Math.floor(area.width / scale);
    const right = area.x + area.width;
    const tail = x < area.x ? 'left' : x > right ? 'right' : 'below';
    const balloon = new Balloon(new Vector(), this.line, {
      maxWidth,
      isBalanced: true,
      tail,
    });
    const magnifier = new Magnifier(balloon, scale);
    const { width, height } = magnifier;
    // As near to the middle above him as there is space
    const left = Math.max(
      Math.min(Math.round(x - width / 2), Math.floor(right - width)),
      area.x
    );
    const top = Math.round(area.y + area.height - height);
    magnifier.position = new Vector(left - x, top - y);
    balloon.pointTo(
      (tail === 'below' ? x - left : y - this.look.mouth - top) / scale
    );
    magnifier.isVisible = !this._isQuiet;
    this.addChild(magnifier);
    this.balloon = magnifier;
  }
}
