import { Query, type Scene } from '@engine/core';
import type { Node2D } from '@engine/elements';
import { Character, Platform, Tag } from '@game/entities';
import { Magnifier } from '@gui';
import GameLevelScene from '../scenes/GameLevelScene';
import LevelGuide from '../scenes/level/LevelGuide';
import SolutionBoard from '../scenes/level/SolutionBoard';
import Sky from '../scenes/menu/island/Sky';
import SignScene from '../scenes/SignScene';
import type { PlaceLight, Point } from './types';

/** What there is in a place with light, sorted by what the light does to it */
export interface LitThings {
  lights: readonly PlaceLight[];
  /** For players who do not want things to move */
  isStill?: boolean;
  /** How far everything is moved. The lights are given without that. */
  shift: Point;
  skies: readonly Sky[];
  /** They never change, so they are only drawn once for each view */
  still: readonly Node2D[];
  /** More of that, in positions without the shift. It is in no scene. */
  drawStill?: (context: CanvasRenderingContext2D) => void;
  moving: readonly Node2D[];
  /** With words on them. They stay as they are, except for their edges. */
  tags: readonly Node2D[];
  /** Dust and small bubbles */
  effects: readonly Node2D[];
  /** Boards, buttons, balloons and menus */
  controls: readonly Node2D[];
}

/** Something that stays the same while the scenes with it change */
export interface LitPlace {
  readonly litThings: LitThings;
}

const isPicture = (node: Node2D) => 'texture' in node;

/** A level. What is in it changes all the time. */
class LitLevel implements LitPlace {
  constructor(
    private readonly scene: GameLevelScene,
    private readonly light: PlaceLight
  ) {}

  get litThings(): LitThings {
    const { scene, light } = this;
    const { solid } = light;
    const characters = Query.childrenByType(Character, scene);
    return {
      lights: [light],
      shift: { x: 0, y: 0 },
      skies: Query.childrenByType(Sky, scene),
      still: [
        ...solid.filter(isPicture),
        ...Query.childrenByType(Platform, scene),
      ],
      moving: [
        ...solid.filter(node => !isPicture(node)),
        ...characters.map(({ figure }) => figure),
        ...Query.childrenByType(LevelGuide, scene).map(({ figure }) => figure),
      ],
      tags: Query.childrenByType(Tag, scene),
      effects: characters.flatMap(({ effects }) => effects),
      controls: [
        ...Query.childrenByType(Magnifier, scene),
        ...Query.childrenByType(SolutionBoard, scene),
      ],
    };
  }
}

/** The place of a scene, if it has some light */
export function getLitPlace(scene: Scene): LitPlace | undefined {
  if (scene instanceof SignScene) return scene.litPlace;
  return scene instanceof GameLevelScene && scene.light
    ? new LitLevel(scene, scene.light)
    : undefined;
}
