import { GlobalContext, Vector } from '@engine/core';
import { AnimatedSprite, Node2D, Sprite } from '@engine/elements';
import {
  KeyAction,
  KeyboardInputEvent,
  MouseButton,
  MouseButtonAction,
  MouseInputEvent,
} from '@engine/input';
import type { AssetsMap } from '@engine/loaders';
import { TickEvent } from '@engine/renderer';
import type { GameMode } from '@game/progression';
import type { LitPlace, LitThings } from '@game/light';
import { getScreenKind, type Rect, type ScreenKind } from '@game/screen';
import { DeviceSettings } from '@game/settings';
import { Balloon, Panel, Ribbon } from '@gui';
import CharacterSelectionManager, {
  AVAILABLE_CHARACTERS,
} from '../../../CharacterSelectionManager';
import { CHARACTER_ASSET_MAP } from '../../../entities/characters/Player1';
import Captain, { type WaitingPlace } from './Captain';
import Chest from './Chest';
import { HEIGHTS, type Ground } from './route';
import { createScenery, HATCH, type IslandScenery } from './scenery';
import { createShelves } from './shelves';
import Still from './Still';

export type Place = 'jetty' | 'beach' | 'hill' | 'settings' | 'profile';

interface PlaceInfo {
  ground: Ground;
  /** The side of the sign where the captain stands. It never moves. */
  edge: number;
  captainOn: 'left' | 'right';
  title: string;
  style: 'green' | 'yellow';
}

const PLACES: Record<Place, PlaceInfo> = {
  jetty: {
    ground: 'beach',
    edge: 410,
    captainOn: 'right',
    title: 'Login',
    style: 'green',
  },
  beach: {
    ground: 'beach',
    edge: 890,
    captainOn: 'right',
    title: 'Markup Mischief',
    style: 'green',
  },
  hill: {
    ground: 'hill',
    edge: 1160,
    captainOn: 'left',
    title: 'Map',
    style: 'green',
  },
  settings: {
    ground: 'hold',
    edge: 890,
    captainOn: 'right',
    title: 'Settings',
    style: 'yellow',
  },
  profile: {
    ground: 'hold',
    edge: 1160,
    captainOn: 'left',
    title: 'Profile',
    style: 'yellow',
  },
};
const PLACE_NAMES = Object.keys(PLACES) as Place[];
const getHeight = (place: Place) => HEIGHTS[PLACES[place].ground];

/** How a kind of screen shows the signs, in pixels of the art */
interface Layout {
  /**
   * What is always visible. The biggest usual sign, the map, just fits. All
   * places use the same size, so that pixels don't change their size on the way.
   */
  view: [width: number, height: number];
  /** From the ground to the sign */
  gap: number;
  /** Around a sign */
  margin: number;
  /** Free space beside a sign, where the captain stands */
  beside: number;
  /** How big the signs usually are. This decides where the camera looks. */
  signs: Record<Place, [width: number, height: number]>;
  /** Where the sun is, on the way from left to right */
  sun: Record<'jetty' | 'beach' | 'hill', number>;
}

/** On the side of the captain, where the sky is free */
const SUN_BESIDE_SIGNS = { jetty: 447, beach: 906, hill: 1136 };

const LAYOUTS: Record<ScreenKind, Layout> = {
  computer: {
    view: [376, 251],
    gap: 10,
    margin: 8,
    beside: 60,
    signs: {
      jetty: [247, 184],
      beach: [267, 191],
      hill: [340, 216],
      settings: [242, 174],
      profile: [239, 150],
    },
    sun: SUN_BESIDE_SIGNS,
  },
  sideways: {
    view: [348, 230],
    gap: 4,
    margin: 2,
    beside: 76,
    signs: {
      jetty: [247, 184],
      beach: [267, 193],
      hill: [340, 217],
      settings: [242, 176],
      profile: [240, 152],
    },
    sun: SUN_BESIDE_SIGNS,
  },
  upright: {
    view: [190, 324],
    gap: 52, // The captain stands below the sign
    margin: 2,
    beside: 0,
    signs: {
      jetty: [177, 184],
      beach: [186, 256],
      hill: [172, 317],
      settings: [177, 250],
      profile: [181, 146],
    },
    // Behind them, so that it shines on the sea below
    sun: { jetty: 350, beach: 830, hill: 1280 },
  },
};
/** How much of the ground to show */
const GROUND_HEIGHT = 14;

const TILE = 32;
const GLIDE_MS = 700;
/** Where the feet of all characters are in their pictures */
const FEET = 64;
/** From the sign to the middle of who stands beside it */
const CAPTAIN_DISTANCE = 32;
const PLAYER_DISTANCE = 22;
/** Where the characters live that the player did not choose */
const OTHERS_LIVE = [
  { place: 'hill', x: 1586 },
  { place: 'profile', x: 1442 },
] as const;
const CHARACTER_WIDTH = 24;

/** On the beach, between the captain and the hatch */
const CHEST_X: Record<ScreenKind, number> = {
  computer: 960,
  // The main menu needs almost the whole width
  sideways: 951,
  // Below the sign, because that is above the captain
  upright: 874,
};

/** From the ground to the tail of a balloon, which is just above his hat */
const BALLOON_HEIGHT = 31;
/** From the middle of the captain to the tail, away from the sign */
const BALLOON_DISTANCE = 3;
/** Free space around a balloon */
const BALLOON_MARGIN = 4;
const BALLOON_MAX_WIDTH = 130;
/** With more lines it would be a tower */
const BALLOON_MAX_LINES = 3;

/** From the lower shelf to the ground, high enough for the captain to speak */
const SHELF_HEIGHT = 74;
/** From the shelves to the sign */
const SHELF_DISTANCE = 6;

const DEPTH = {
  shelves: 4,
  signs: 5,
  openSign: 10,
  characters: 20,
  captain: 21,
  balloon: 22,
};

/** These open something, and he goes there from where he is */
const CHOOSING_KEYS = ['Enter', ' ', 'Escape'];

const wantsNoMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Somebody who stands there. The middle of the feet is at the place. */
function createCharacter(asset: string, x: number, ground: number) {
  const character = new AnimatedSprite(
    GlobalContext.get<AssetsMap>('assets')[asset].animations['Idle']
  );
  character.position = new Vector(
    Math.round(x - character.width / 2),
    ground - FEET
  );
  return character;
}

/** Two posts that carry a sign */
function createPosts(sign: Rect, ground: number): Node2D {
  const post =
    GlobalContext.get<AssetsMap>('assets')['Palm Tree Island'].tilemaps[
      'Objects'
    ].get(10);
  const posts = new Node2D();
  for (const x of [sign.x + 32, sign.x + sign.width - 40]) {
    // They start behind the sign
    for (let y = ground - TILE; y > sign.y + sign.height - TILE; y -= TILE) {
      posts.addChild(new Sprite(post, new Vector(Math.round(x), y)));
    }
  }
  return posts;
}

/** What a place shows while its menu is closed: a board with its name */
function createClosedSign(area: Rect, info: PlaceInfo) {
  const { x, y, width, height } = area;
  const board = new Panel(new Vector(), new Vector(width, height), info.style);
  const ribbon = new Ribbon(new Vector(), info.title.toUpperCase(), {
    isAlwaysPixels: true,
  });
  ribbon.position = new Vector(
    Math.round((width - ribbon.width) / 2),
    Math.round((height - ribbon.height) / 2)
  );
  board.addChild(ribbon);
  const id = `${info.title}:${width}x${height}`;
  return new Still(new Vector(x, y), board, id);
}

const isIn = ({ x, y, width, height }: Rect, point: Vector) =>
  point.x >= x && point.x < x + width && point.y >= y && point.y < y + height;

const mix = (from: Vector, to: Vector, t: number) =>
  from.add(to.sub(from).mul(t));

/**
 * All menus are signs on one island. It goes along from scene to scene, and
 * the view glides over it to the place of the next menu, which can be used from
 * the first moment. The captain runs there too.
 */
export default class Island extends Node2D implements LitPlace {
  private kind = getScreenKind();
  private outdoors: IslandScenery | undefined;
  private chest: Chest | undefined;
  private readonly closedSigns = new Node2D();
  private readonly characters = new Node2D();

  private place: Place | undefined;
  private sign: Node2D | undefined;
  private signHeight = 0;
  private posts = new Node2D();
  private leavingPosts: Node2D | undefined;
  private leavingSign: Still | undefined;
  private captain: Captain | undefined;
  /** What he says when he has arrived */
  private line: string | undefined;
  private shelves: Still | undefined;
  /** How many levels of each mode are finished. Decides about the treasure. */
  public finished: Record<GameMode, number> = { html: 0, css: 0 };
  /** `none` if there is no space for it */
  private balloon: Balloon | 'none' | undefined;
  private screen: Rect | undefined;

  /** The part of the island that has to be visible, when the view is there */
  private view: Rect = { x: 0, y: 0, width: 1, height: 1 };
  /** The middle of what is visible now. Not known after a level. */
  private camera: Vector | undefined;
  private glide:
    | { from: Vector; sunFrom: number; swing: number; start?: number }
    | undefined;
  /**
   * The middle of the screen. It is set when a sign opens and stays there if the
   * sign grows, because the screen is only fitted to new scenes.
   */
  private frame = new Vector();
  private isSceneryHidden = false;

  /** @param onVisit Someone clicked the closed sign of another place */
  constructor(private readonly onVisit: (place: Place) => void) {
    super();
    this.addChild(this.closedSigns, DEPTH.signs);
    this.addChild(this.posts, DEPTH.signs);
    this.addChild(this.characters, DEPTH.characters);
    this.on(TickEvent, ({ currentTime }) => this.update(currentTime));
    this.on(MouseInputEvent, event => this.onMouse(event));
    this.on(KeyboardInputEvent, ({ key, action }) => {
      if (action === KeyAction.DOWN && !CHOOSING_KEYS.includes(key)) {
        this.finishWay();
      }
    });
  }

  /**
   * Opens a sign at a place and lets the view glide there
   * @param line What the captain says there
   */
  public open(sign: Node2D, place: Place, line?: string): void {
    const oldPlace = this.place;
    if (place !== oldPlace || line !== this.line) {
      this.hush();
      this.line = line;
    }
    this.closeSign(place);

    const kind = getScreenKind();
    if (!this.outdoors || kind !== this.kind) {
      this.kind = kind;
      this.outdoors?.scenery.remove();
      this.outdoors = createScenery(kind, !wantsNoMotion());
      const { scenery } = this.outdoors;
      this.chest = new Chest(new Vector(CHEST_X[kind], getHeight('beach')));
      scenery.addChild(this.chest);
      this.addChild(scenery);
      this.camera = undefined;
    }

    this.place = place;
    this.sign = sign;
    this.addChild(sign, DEPTH.openSign);
    this.placeSign();
    this.placeCharacters();
    this.placeShelves();
    this.sendCaptain(place);

    this.updateClosedSigns(this.leavingSign && oldPlace);
    this.view = this.getView();
    this.frame = this.target;
    this.moveView(oldPlace);
  }

  /** @param oldPlace If the view goes to another place */
  private moveView(oldPlace = this.place!): void {
    const { camera, target } = this;
    const isThere = camera?.x === target.x && camera?.y === target.y;
    if (camera && !isThere && !wantsNoMotion()) {
      const swing = this.getSwing(oldPlace, camera);
      this.glide = { from: camera, sunFrom: this.outdoors!.sun.x, swing };
      this.look(camera);
    } else {
      this.arrive();
    }
  }

  /**
   * How far the view has to go to the side to show how the captain gets through
   * the hatch. From the jetty he comes there too late for that.
   */
  private getSwing(oldPlace: Place, camera: Vector): number {
    const [from, to] = [oldPlace, this.place!];
    const isInShip = (place: Place) => PLACES[place].ground === 'hold';
    if (isInShip(from) === isInShip(to) || [from, to].includes('jetty')) {
      return 0;
    }
    const middle = (camera.x + this.target.x) / 2;
    const half = this.view.width / 2;
    const right = (HATCH.right + 1) * TILE - half;
    const left = HATCH.left * TILE + half;
    return Math.min(Math.max(middle, right), left) - middle;
  }

  private sendCaptain(place: Place): void {
    const target = this.getWaitingPlace(place);
    if (!this.captain) {
      this.captain = new Captain(target);
      this.addChild(this.captain, DEPTH.captain);
    } else if (this.camera && !wantsNoMotion()) {
      this.captain.walkTo(target);
    } else {
      this.captain.placeAt(target);
    }
  }

  /** What the screen shows of the scene. It can be more than the focus. */
  public set visibleArea(area: Rect) {
    this.screen = area;
    this.hush();
  }

  private hush(): void {
    if (this.balloon instanceof Balloon) {
      this.balloon.remove();
    }
    this.balloon = undefined;
  }

  /** The captain only speaks where that covers nothing */
  private speak(line: string): void {
    this.balloon = 'none';
    // On phones there is no space, or the balloon would be too far to the side
    if (!this.screen || this.kind !== 'computer') return;

    const { edge, captainOn, ground } = PLACES[this.place!];
    const start = this.screen.x + this.target.x - this.frame.x;
    const end = start + this.screen.width;
    const isRight = captainOn === 'right';
    const left = (isRight ? edge : start) + BALLOON_MARGIN;
    const right = (isRight ? end : edge) - BALLOON_MARGIN;

    const maxWidth = Math.min(right - left, BALLOON_MAX_WIDTH);
    const balloon = new Balloon(new Vector(), line, { maxWidth });
    const { width, height, lines } = balloon;
    if (width > maxWidth || lines.length > BALLOON_MAX_LINES) return;

    // Beside him if possible, and always completely visible
    const side = isRight ? 1 : -1;
    const tip = this.captain!.ownPosition.x + side * BALLOON_DISTANCE;
    const beside = isRight ? tip - 8 : tip + 9 - width;
    const x = Math.floor(Math.min(Math.max(beside, left), right - width));
    balloon.position = new Vector(x, HEIGHTS[ground] - BALLOON_HEIGHT - height);
    balloon.pointTo(tip - x);
    this.addChild(balloon, DEPTH.balloon);
    this.balloon = balloon;
  }

  /** For those who do not want to watch */
  private finishWay(): void {
    if (this.glide) {
      this.arrive();
    }
    this.captain?.finish();
  }

  /** Before something else is shown. Coming back starts without a glide. */
  public leave(): void {
    this.sign?.remove();
    this.sign = undefined;
    this.place = undefined;
    this.camera = undefined;
    this.forgetLeavingSign();
    this.hush();
    this.line = undefined;
  }

  private forgetLeavingSign(): void {
    this.leavingSign?.forget();
    this.leavingSign = undefined;
    this.leavingPosts?.remove();
    this.leavingPosts = undefined;
  }

  /** Leaves only the sign, in front of nothing. It stays where it is. */
  public hideScenery(): void {
    this.arrive();
    this.isSceneryHidden = true;
    this.hush();
    [
      this.outdoors?.scenery,
      this.closedSigns,
      this.posts,
      this.characters,
      this.shelves,
      this.captain,
    ].forEach(part => part?.remove());
  }

  /** For the light. Without the scenery there is none. */
  get litThings(): LitThings {
    const { outdoors, captain, balloon, sign, leavingSign, shelves } = this;
    const lights = this.isSceneryHidden ? [] : (outdoors?.lights ?? []);
    const isThere = (node: Node2D | undefined) => node !== undefined;
    return {
      lights,
      isStill: outdoors?.isStill,
      shift: this.translation,
      skies: outdoors ? [outdoors.sky] : [],
      still: [],
      drawStill: outdoors?.drawStill,
      moving: [
        ...lights.flatMap(({ solid }) => solid),
        ...[this.chest, this.characters, captain?.figure].filter(isThere),
      ],
      // They have words on them, too
      tags: [
        this.closedSigns,
        this.posts,
        ...[this.leavingPosts, shelves].filter(isThere),
      ],
      effects: captain?.effects ?? [],
      controls: [
        sign,
        leavingSign,
        balloon instanceof Balloon ? balloon : undefined,
      ].filter(isThere),
    };
  }

  /** What the screen has to show */
  get focus(): Rect {
    const { width, height } = this.view;
    const { x, y } = this.frame;
    return { x: x - width / 2, y: y - height / 2, width, height };
  }

  private get layout(): Layout {
    return LAYOUTS[this.kind];
  }

  /** Where a sign of a size stands */
  private getSignPlace(place: Place, width: number, height: number): Rect {
    const { edge, captainOn } = PLACES[place];
    return {
      x: captainOn === 'right' ? edge - width : edge,
      y: getHeight(place) - this.layout.gap - height,
      width,
      height,
    };
  }

  private getUsualSign(place: Place): Rect {
    return this.getSignPlace(place, ...this.layout.signs[place]);
  }

  private get target(): Vector {
    const { x, y, width, height } = this.view;
    return new Vector(x + width / 2, y + height / 2);
  }

  /** @param size Of the screen, if it is already fitted to the sign */
  private getView(size?: { width: number; height: number }): Rect {
    const { layout, sign } = this;
    const place = this.place!;
    const { captainOn } = PLACES[place];
    const { margin, beside } = layout;

    // Usually in the middle: the sign, the captain and a bit of the ground
    const usual = this.getUsualSign(place);
    const hasShelvesAbove = this.kind === 'upright' && place === 'profile';
    const top =
      usual.y -
      margin -
      (hasShelvesAbove ? this.shelves!.height + SHELF_DISTANCE : 0);
    const bottom = getHeight(place) + GROUND_HEIGHT;
    const middleX =
      usual.x + (usual.width + (captainOn === 'right' ? beside : -beside)) / 2;

    // The whole sign is what matters, also when it is bigger than usual
    const actual = this.getSignPlace(place, sign!.width, sign!.height);
    const left = actual.x - margin;
    const above = actual.y - margin;
    const width =
      size?.width ?? Math.max(layout.view[0], actual.width + 2 * margin);
    const height =
      size?.height ?? Math.max(layout.view[1], actual.height + 2 * margin);
    // Where it is too big, the start with the title matters more
    const move = (start: number, size: number, from: number, to: number) =>
      Math.round(Math.min(Math.max(start, to - size), from));
    return {
      x: move(
        middleX - width / 2,
        width,
        left,
        actual.x + actual.width + margin
      ),
      y: move(
        (top + bottom - height) / 2,
        height,
        above,
        actual.y + actual.height + margin
      ),
      width,
      height,
    };
  }

  private placeSign(): void {
    const { sign } = this;
    const place = this.place!;
    const area = this.getSignPlace(place, sign!.width, sign!.height);
    sign!.position = new Vector(area.x, area.y);
    this.signHeight = area.height;

    if (this.isSceneryHidden) return;
    this.posts.remove();
    this.posts = createPosts(area, getHeight(place));
    this.addChild(this.posts, DEPTH.signs);
  }

  /** The old sign can still be seen while the view leaves it */
  private closeSign(nextPlace: Place): void {
    const { sign, place, camera } = this;
    this.forgetLeavingSign();
    if (!sign) return;

    sign.remove();
    // A picture has no words in the crisp font, because those are page elements
    const isReadable = DeviceSettings.getInstance().font === 'pixel';
    if (place !== nextPlace && camera && isReadable && !wantsNoMotion()) {
      this.leavingSign = new Still(sign.ownPosition, sign);
      this.addChild(this.leavingSign, DEPTH.openSign);
      // They stay with their sign, and the next one gets others
      this.leavingPosts = this.posts;
      this.posts = new Node2D();
      this.addChild(this.posts, DEPTH.signs);
    }
  }

  /** @param leavingPlace Where the old sign still stands */
  private updateClosedSigns(leavingPlace?: Place): void {
    this.closedSigns.removeAllChildren();
    for (const place of PLACE_NAMES) {
      if (place === this.place || place === leavingPlace) continue;
      const area = this.getUsualSign(place);
      this.closedSigns.addChild(createPosts(area, getHeight(place)));
      this.closedSigns.addChild(createClosedSign(area, PLACES[place]));
    }
  }

  /** All but the captain */
  private placeCharacters(): void {
    this.characters.removeAllChildren();

    const chosen =
      CharacterSelectionManager.getInstance().getSelectedCharacterType();
    const beach = this.getUsualSign('beach');
    const player = createCharacter(
      CHARACTER_ASSET_MAP[chosen],
      beach.x - PLAYER_DISTANCE,
      getHeight('beach')
    );
    player.flipH = true;
    this.characters.addChild(player);

    AVAILABLE_CHARACTERS.filter(({ type }) => type !== chosen).forEach(
      ({ type }, i) => {
        const { place, x } = OTHERS_LIVE[i];
        // Some signs are so big that nobody has space beside them
        const sign = this.getUsualSign(place);
        if (x - CHARACTER_WIDTH > sign.x + sign.width) {
          this.characters.addChild(
            createCharacter(CHARACTER_ASSET_MAP[type], x, getHeight(place))
          );
        }
      }
    );
  }

  /** The treasure is beside the profile, or above it on upright phones */
  private placeShelves(): void {
    this.shelves?.remove();
    const shelves = createShelves(this.finished);
    const { width, height } = shelves;
    const sign = this.getUsualSign('profile');
    if (this.kind === 'upright') {
      // A sign with more on it than usual needs the space itself
      const isCovered =
        this.place === 'profile' && this.sign!.height > sign.height;
      shelves.isVisible = !isCovered;
      shelves.position = new Vector(
        Math.round(sign.x + (sign.width - width) / 2),
        sign.y - SHELF_DISTANCE - height
      );
    } else {
      shelves.position = new Vector(
        sign.x - SHELF_DISTANCE - width,
        getHeight('profile') - SHELF_HEIGHT - height
      );
    }
    this.shelves = shelves;
    this.addChild(shelves, DEPTH.shelves);
  }

  private getWaitingPlace(place: Place): WaitingPlace {
    const { edge, captainOn, ground } = PLACES[place];
    const sign = this.getUsualSign(place);
    const isBelow = this.kind === 'upright';
    const side = captainOn === 'right' ? 1 : -1;
    return {
      ground,
      x: isBelow
        ? Math.round(sign.x + sign.width / 2)
        : edge + side * CAPTAIN_DISTANCE,
      // He looks at the sign
      isLookingLeft: !isBelow && captainOn === 'right',
    };
  }

  private update(now: number): void {
    // Forms grow when they show an error
    if (this.sign && this.sign.height !== this.signHeight) {
      this.placeSign();
      this.view = this.getView(this.view);
      // A view that is on its way just goes to the new place
      if (!this.glide) this.moveView();
    }
    if (!this.glide) {
      const isThere = !this.isSceneryHidden && !this.captain?.isWalking;
      if (isThere && this.line && !this.balloon) {
        this.speak(this.line);
      }
      return;
    }

    this.glide.start ??= now;
    const t = Math.min(1, (now - this.glide.start) / GLIDE_MS);
    if (t === 1) {
      this.arrive();
      return;
    }
    const { from, sunFrom, swing } = this.glide;
    const done = t * t * (3 - 2 * t);
    const aside = new Vector(swing * 4 * done * (1 - done), 0);
    this.look(mix(from, this.target, done).add(aside));
    this.outdoors!.sun.x = sunFrom + (this.sunX - sunFrom) * done;
  }

  private arrive(): void {
    this.glide = undefined;
    this.forgetLeavingSign();
    if (this.place) {
      if (!this.isSceneryHidden) this.updateClosedSigns();
      this.look(this.target);
      if (this.outdoors) this.outdoors.sun.x = this.sunX;
    }
  }

  /** Beside the sign that is open. It goes along with the view, slower. */
  private get sunX(): number {
    const place = this.place!;
    const sun = this.layout.sun;
    const isOnHill = place === 'hill' || place === 'profile';
    return sun[place === 'jetty' ? 'jetty' : isOnHill ? 'hill' : 'beach'];
  }

  /** Everything is moved, instead of what the renderer shows of the scene */
  private look(camera: Vector): void {
    this.camera = camera;
    const { x, y } = this.frame.sub(camera);
    this.translation = new Vector(Math.round(x), Math.round(y));
  }

  private onMouse({ action, button, point }: MouseInputEvent): void {
    const isPress =
      action === MouseButtonAction.DOWN && button === MouseButton.LEFT;
    if (!isPress || this.isSceneryHidden) return;
    // Nobody can aim at a sign that moves
    if (this.glide) {
      this.finishWay();
      return;
    }

    const spot = point.sub(this.translation);
    if (this.chest?.isAt(spot)) {
      this.chest.toggle();
      return;
    }
    const place = PLACE_NAMES.find(
      name => name !== this.place && isIn(this.getUsualSign(name), spot)
    );
    if (place) {
      this.onVisit(place);
    } else {
      this.finishWay();
    }
  }
}
