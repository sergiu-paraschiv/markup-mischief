import { Scene, Vector } from '@engine/core';
import type { Node2D } from '@engine/elements';
import {
  Character,
  CaptainClownNose,
  Tag,
  getTagSize,
  Platform,
  type PlatformLook,
} from '@game/entities';
import {
  type CodeSection,
  LevelData,
  gridToPixel,
  generateRandomTagPositions,
  PlatformConfig,
  PositionData,
} from './LevelData';
import { sortInReadingOrder } from './readingOrder';
import { ABOVE_PLATFORM, placeTagRows, type TagRows } from './tagRows';
import { createPlainRoom, type LevelPlace } from './places';
import { PLAYER_DEPTH, TAG_DEPTH, PLAYER_OUTLINE_DEPTH } from './constants';
import CharacterSelectionManager from '../../CharacterSelectionManager';

type LevelMode = 'html' | 'css';
/** How the tags of each side start, instead of in a random order */
export type StartRows = Partial<Record<LevelMode, TagRows>>;

/**
 * Builds and populates a level from level data.
 *
 * The scenery and the platforms come from the place, the tags get random
 * positions on them.
 */
export class LevelBuilder {
  private scene: Scene;
  private levelData: LevelData;
  private htmlPlatformConfig: PlatformConfig;
  private cssPlatformConfig: PlatformConfig | undefined;
  /** Everything the second character can touch, and that character */
  private readonly cssSide: Node2D[] = [];

  constructor(
    scene: Scene,
    levelData: LevelData,
    mode: LevelMode,
    private readonly place: LevelPlace = createPlainRoom(mode),
    private readonly startRows: StartRows = {}
  ) {
    this.scene = scene;
    this.levelData = levelData;
    this.htmlPlatformConfig = place.html;
    this.cssPlatformConfig = place.css;
  }

  /**
   * Builds the complete level including background, walls, platforms, tags, and player(s)
   */
  build(): { player1: Character; player2?: Character; cssSide: Node2D[] } {
    this.place.build(this.scene);
    this.place.cssWalls?.forEach(wall => this.addToCssSide(wall));
    this.buildPlatforms();
    this.buildTags();

    return { ...this.buildPlayers(), cssSide: this.cssSide };
  }

  private addToCssSide(node: Node2D, depth?: number): void {
    this.cssSide.push(node);
    this.scene.addChild(node, depth);
  }

  private buildPlatforms(): void {
    // Build HTML/left side platforms
    this.htmlPlatformConfig.platforms.forEach(platform => {
      this.scene.addChild(
        makePlatformWall(
          new Vector(32 * platform.x, 32 * platform.y),
          new Vector(32 * platform.width, 1),
          this.place.platformLook
        )
      );
    });

    // Build CSS/right side platforms if in CSS mode
    if (this.cssPlatformConfig) {
      this.cssPlatformConfig.platforms.forEach(platform => {
        this.addToCssSide(
          makePlatformWall(
            new Vector(32 * platform.x, 32 * platform.y),
            new Vector(32 * platform.width, 1),
            this.place.platformLook
          )
        );
      });
    }
  }

  private buildPlayers(): { player1: Character; player2?: Character } {
    const characterManager = CharacterSelectionManager.getInstance();

    const player1 = characterManager.createSelectedCharacter(
      gridToPixel(
        this.htmlPlatformConfig.playerStartGrid,
        this.htmlPlatformConfig
      )
    );
    const { isCalm = false } = this.place;
    player1.isCalm = isCalm;
    this.scene.addChild(player1, PLAYER_DEPTH);
    // Add ghost at a higher depth so it renders on top of tags
    this.scene.addChild(player1.ghost, PLAYER_OUTLINE_DEPTH);

    // In CSS mode, add the second character (always Captain Clown Nose for player 2)
    if (this.cssPlatformConfig && this.levelData.css) {
      const player2 = new CaptainClownNose(
        gridToPixel(
          this.cssPlatformConfig.playerStartGrid,
          this.cssPlatformConfig
        )
      );
      player2.isCalm = isCalm;
      this.addToCssSide(player2, PLAYER_DEPTH);
      this.scene.addChild(player2.ghost, PLAYER_OUTLINE_DEPTH);

      return { player1, player2 };
    }

    return { player1 };
  }

  private buildTags(): void {
    this.placeTags(
      this.levelData.html,
      this.htmlPlatformConfig,
      this.startRows.html
    ).forEach(({ text, position }) =>
      this.scene.addChild(makeTagTile(position, text, 'html'), TAG_DEPTH)
    );

    // Add CSS tags (only in CSS mode)
    if (this.cssPlatformConfig && this.levelData.css) {
      this.placeTags(
        this.levelData.css,
        this.cssPlatformConfig,
        this.startRows.css
      ).forEach(({ text, position }) =>
        this.addToCssSide(makeTagTile(position, text, 'css'), TAG_DEPTH)
      );
    }
  }

  /** @param rows By default they are at random places, never solved */
  private placeTags(
    section: CodeSection,
    config: PlatformConfig,
    rows?: TagRows
  ): { text: string; position: Vector }[] {
    const placed = rows && placeTagRows(rows, config);
    if (placed) return placed;
    const { tags, positions } = this.generateNonWinningTagLayout(
      section,
      config
    );
    return tags.map((text, i) => ({
      text,
      position: getTagStart(positions[i], config, text),
    }));
  }

  /**
   * Generates tag layout (shuffled tags + random positions) that doesn't result in winning state.
   * Keeps trying until the spatial arrangement differs from all solutions.
   */
  private generateNonWinningTagLayout(
    { tags: solutionTags, alternativeSolutions = [] }: CodeSection,
    config: PlatformConfig
  ): { tags: string[]; positions: PositionData[] } {
    const solutions = [solutionTags, ...alternativeSolutions];
    const maxAttempts = 100;
    let attempts = 0;

    while (attempts < maxAttempts) {
      attempts++;

      // Shuffle tags
      const shuffledTags = this.shuffleArray([...solutionTags]);

      // Generate random positions
      const positions = generateRandomTagPositions(
        shuffledTags.length,
        config,
        shuffledTags
      );

      // Sort positions spatially (same logic as WinConditionChecker)
      const sortedIndices = this.getSpatialSortOrder(positions, config);

      // Create the spatially sorted tag sequence
      const spatialSequence = sortedIndices.map(idx => shuffledTags[idx]);

      // Check if spatial sequence matches a solution
      if (!solutions.some(tags => this.arraysEqual(spatialSequence, tags))) {
        return { tags: shuffledTags, positions };
      }
    }

    // Fallback: if we can't find a non-winning layout after many attempts,
    // just return a shuffled version (very unlikely for this to match spatially)
    console.warn(
      'Could not generate non-winning layout after max attempts, using shuffled fallback'
    );
    const shuffledTags = this.shuffleArray([...solutionTags]);
    const positions = generateRandomTagPositions(
      shuffledTags.length,
      config,
      shuffledTags
    );
    return { tags: shuffledTags, positions };
  }

  /**
   * Returns indices sorted by spatial position, like WinConditionChecker does
   */
  private getSpatialSortOrder(
    positions: PositionData[],
    config: PlatformConfig
  ): number[] {
    const pixelPositions = positions.map(pos => gridToPixel(pos, config));
    const indices = positions.map((_, idx) => idx);
    return sortInReadingOrder(indices, idx => pixelPositions[idx]);
  }

  /**
   * Shuffles an array using Fisher-Yates algorithm
   * Ensures the shuffled array is different from the original
   */
  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    let attempts = 0;
    const maxAttempts = 100;

    // Keep shuffling until we get a different order
    do {
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      attempts++;
    } while (this.arraysEqual(shuffled, array) && attempts < maxAttempts);

    return shuffled;
  }

  /**
   * Checks if two arrays are equal
   */
  private arraysEqual<T>(arr1: T[], arr2: T[]): boolean {
    if (arr1.length !== arr2.length) return false;
    for (let i = 0; i < arr1.length; i++) {
      if (arr1[i] !== arr2[i]) return false;
    }
    return true;
  }
}

/**
 * Factory function to create one-way platform walls
 * Characters can drop through and jump through from below
 */
export function makePlatformWall(
  position: Vector,
  size: Vector,
  look?: PlatformLook
) {
  const platform = new Platform(position, size, look);

  platform.filterCollisionFn = ({ collider, velocity }) => {
    // Check if the specific character is dropping, not a shared flag
    if (collider instanceof Character && collider.isDropping) {
      return false;
    }

    if (collider instanceof Character && velocity.y <= 0) {
      return false;
    }

    return true;
  };

  return platform;
}

const getTagStart = (
  position: PositionData,
  config: PlatformConfig,
  text: string
): Vector =>
  gridToPixel(position, config, getTagSize(text).height + ABOVE_PLATFORM);

/**
 * Factory function to create tag blocks
 * Tags behave like one-way platforms for the character
 */
export function makeTagTile(
  position: Vector,
  text: string,
  tagType: 'html' | 'css'
): Tag {
  const tag = new Tag(position, text, tagType);

  tag.filterCollisionFn = ({ collider, velocity }) => {
    // Check if the specific character is dropping, not a shared flag
    if (collider instanceof Character && collider.isDropping) {
      return false;
    }

    if (collider instanceof Character && velocity.y <= 0) {
      return false;
    }

    return true;
  };

  return tag;
}
