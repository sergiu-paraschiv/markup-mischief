import { SceneLoadedEvent } from '@engine';
import { GlobalContext, Scene, Vector } from '@engine/core';
import { AnimatedSprite, Node2D } from '@engine/elements';
import { MouseButton, MouseButtonAction, MouseInputEvent } from '@engine/input';
import type { AssetsMap } from '@engine/loaders';
import { getScreenKind, type Rect, type ScreenKind } from '@game/screen';
import { Balloon, Button, Text } from '@gui';
import CharacterSelectionManager from '../../CharacterSelectionManager';
import { CHARACTER_ASSET_MAP } from '../../entities/characters/Player1';
import { getGuide } from '../level/guideLines';
import { useArrowKeys, useEscapeKey } from '../menu/keys';
import { TILE } from '../menu/island/pieces';
import MapPicture from './MapPicture';
import type { Story, StoryLine } from './storyLines';
import Voyage, { DECK, MIDDLE } from './Voyage';

const GROUND = DECK * TILE;
const CENTER = MIDDLE * TILE;
/** Where the feet of all characters are in their pictures */
const FEET = 64;

/** How a kind of screen shows it, in pixels of the art */
interface Layout {
  /** What is always visible */
  view: [width: number, height: number];
  /** Below the deck, for the buttons */
  below: number;
  mapScale: number;
  /** From the middle to each of the two */
  distance: number;
  /** From the middle to the player, if there is space */
  playerDistance?: number;
}
const LAYOUTS: Record<ScreenKind, Layout> = {
  computer: {
    view: [376, 251],
    below: 42,
    mapScale: 3,
    distance: 70,
    playerDistance: 112,
  },
  sideways: {
    view: [348, 230],
    below: 38,
    mapScale: 3,
    distance: 70,
    playerDistance: 112,
  },
  upright: { view: [190, 324], below: 60, mapScale: 5, distance: 56 },
};
const MARGIN = 6;

/** From the deck to the tail of a balloon, just above the head */
const BALLOON_HEIGHT = 33;
export const BALLOON_MAX_WIDTH = 150;
const BUTTON_GAP = 10;

const wantsNoMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function createCharacter(asset: string): AnimatedSprite {
  const { animations } = GlobalContext.get<AssetsMap>('assets')[asset];
  return new AnimatedSprite(animations['Idle']);
}

/** The captain and his teacher look at the map, between two levels */
export default class StoryScene extends Scene {
  private kind: ScreenKind | undefined;
  private readonly voyage: Voyage;
  private readonly map: MapPicture;
  private readonly people: Record<StoryLine['who'], AnimatedSprite>;
  private readonly player: AnimatedSprite;
  private readonly next: Button;
  private readonly skip: Button;
  private balloon: Balloon | undefined;
  /** Of the line that can be read. Before the first one something happens. */
  private line = -1;
  private isSailing = false;
  private isOver = false;

  /** @param onEnd Also if the player skips it */
  constructor(
    private readonly story: Story,
    private readonly onEnd: () => void
  ) {
    super();
    const character =
      CharacterSelectionManager.getInstance().getSelectedCharacterType();
    this.voyage = new Voyage(story.place, !wantsNoMotion());
    this.map = new MapPicture(story.colors);
    this.people = {
      captain: createCharacter('Captain Clown Nose'),
      teacher: createCharacter(
        CHARACTER_ASSET_MAP[
          getGuide('css', character) as keyof typeof CHARACTER_ASSET_MAP
        ]
      ),
    };
    this.player = createCharacter(CHARACTER_ASSET_MAP[character]);
    // The others look to the left in their pictures
    this.player.flipH = true;

    this.next = new Button(new Vector(), new Text('Next'), 'primary', {
      isLarge: true,
    });
    this.next.action = () => this.goOn();
    this.skip = new Button(new Vector(), new Text('Skip'), 'secondary');
    this.skip.action = () => this.end();

    const { captain, teacher } = this.people;
    const parts = [this.voyage, this.player, captain, teacher, this.map];
    const controls = new Node2D(undefined, [this.skip, this.next]);
    [...parts, controls].forEach(part => this.addChild(part));
    this.adaptToScreen();

    useEscapeKey(this, () => this.end());
    useArrowKeys(controls, () => this.next.focus());
    this.on(MouseInputEvent, ({ action, button }) => {
      if (action === MouseButtonAction.DOWN && button === MouseButton.LEFT) {
        this.goOn();
      }
    });
    this.on(SceneLoadedEvent, () => this.next.focus());

    const talk = () => this.say(0);
    if (story.getsColor) {
      this.map.addColor(story.colors + 1, talk);
    } else {
      this.map.assemble(talk);
    }
    if (wantsNoMotion()) this.map.finish();
  }

  /** What has to be visible */
  get focus(): Rect {
    const { view, below } = this.layout;
    const [width, height] = view;
    return {
      x: CENTER - width / 2,
      y: GROUND + below - height,
      width,
      height,
    };
  }

  private get layout(): Layout {
    return LAYOUTS[this.kind!];
  }

  /** Also when somebody turns the phone */
  public adaptToScreen(): void {
    const kind = getScreenKind();
    if (kind === this.kind) return;
    this.kind = kind;
    const { mapScale, distance, playerDistance, below } = this.layout;

    this.map.contentScale = mapScale;
    this.map.position = new Vector(
      CENTER - Math.round(this.map.width / 2),
      this.focus.y + MARGIN
    );

    const stand = (who: Node2D, x: number) => {
      who.position = new Vector(x - Math.round(who.width / 2), GROUND - FEET);
    };
    stand(this.people.captain, CENTER - distance);
    stand(this.people.teacher, CENTER + distance);
    stand(this.player, CENTER - (playerDistance ?? 0));
    this.player.isVisible = playerDistance !== undefined;

    const { skip, next } = this;
    const middle = GROUND + Math.round(below / 2);
    const width = skip.width + BUTTON_GAP + next.width;
    const left = CENTER - Math.round(width / 2);
    skip.position = new Vector(left, middle - Math.round(skip.height / 2));
    next.position = new Vector(
      left + skip.width + BUTTON_GAP,
      middle - Math.round(next.height / 2)
    );
    this.showBalloon();
  }

  /** What is said now */
  get words(): string | undefined {
    return this.isSailing ? undefined : this.story.lines[this.line]?.text;
  }

  private goOn(): void {
    if (this.line < 0) {
      this.map.finish();
    } else if (this.isSailing) {
      this.end();
    } else if (this.line < this.story.lines.length - 1) {
      this.say(this.line + 1);
    } else if (this.story.sails && !wantsNoMotion()) {
      this.isSailing = true;
      this.showBalloon();
      this.voyage.sail(() => this.end());
    } else {
      this.end();
    }
  }

  private end(): void {
    if (this.isOver) return;
    this.isOver = true;
    this.onEnd();
  }

  private say(line: number): void {
    this.line = line;
    this.showBalloon();
  }

  private showBalloon(): void {
    this.balloon?.remove();
    this.balloon = undefined;
    const { words } = this;
    if (words === undefined) return;

    const { distance } = this.layout;
    const { x: start, width: space } = this.focus;
    const side = this.story.lines[this.line].who === 'captain' ? -1 : 1;
    const mouth = CENTER + side * distance;
    const balloon = new Balloon(new Vector(), words, {
      maxWidth: BALLOON_MAX_WIDTH,
      isBalanced: true,
    });
    const { width, height } = balloon;
    // As near to the middle above who speaks as there is space
    const left = Math.min(
      Math.max(mouth - Math.round(width / 2), start + MARGIN),
      start + space - MARGIN - width
    );
    balloon.position = new Vector(left, GROUND - BALLOON_HEIGHT - height);
    balloon.pointTo(mouth - left);
    this.addChild(balloon);
    this.balloon = balloon;
  }
}
