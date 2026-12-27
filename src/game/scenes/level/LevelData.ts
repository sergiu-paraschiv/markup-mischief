import { Vector } from '@engine/core';
import { getTagSize } from '@game/entities';

/**
 * Grid-based position using logical coordinates.
 * Grid dimensions are determined by the platform configuration.
 */
export interface PositionData {
  x: number;
  y: number;
}

/**
 * Defines a single platform in the level.
 */
export interface PlatformDefinition {
  x: number; // X position in tiles
  y: number; // Y position in tiles
  width: number; // Width in tiles
}

/**
 * Configuration for platform layout in a game mode.
 */
export interface PlatformConfig {
  /** From the lowest to the highest. There can be several in a row. */
  platforms: PlatformDefinition[];
  gridConfig: {
    xMin: number; // Minimum X grid coordinate
    xMax: number; // Maximum X grid coordinate (inclusive)
    yMin: number; // Index of the first platform with tags
    yMax: number; // Index of the last platform with tags
    sectionWidth: number; // Width of each grid section in pixels
    verticalSpacing: number; // Vertical spacing between platforms in pixels
  };
  playerStartGrid: PositionData; // Player start position in grid coordinates
}

export interface CodeSection {
  tags: string[]; // Array of tag text (positions generated randomly, solution is tags.join(' '))
  /**
   * Other orders that win, too. For HTML these are all that are valid and look
   * exactly like the solution.
   */
  alternativeSolutions?: string[][];
}

export interface LevelData {
  id: number;
  name: string;
  html: CodeSection; // Always present
  css?: CodeSection; // Optional, only for CSS mode levels
}

export interface LevelsData {
  htmlLevels: LevelData[];
  cssLevels: LevelData[];
}

// Level constants
const GRID_SIZE = 32;
/** Spawn slightly above the platform: this is how high the thing is, and more */
const SPAWN_OFFSET = 20;

/**
 * Platform configuration for HTML mode
 */
export const HTML_PLATFORM_CONFIG: PlatformConfig = {
  platforms: [
    // 6 platforms from bottom to top (i = 14 down to 9)
    { x: 5, y: 14, width: 10 },
    { x: 5, y: 13, width: 10 },
    { x: 5, y: 12, width: 10 },
    { x: 5, y: 11, width: 10 },
    { x: 5, y: 10, width: 10 },
    { x: 5, y: 9, width: 10 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 9, // 10 sections (0-9) to match platform width
    yMin: 0,
    yMax: 5, // 6 platforms (0-5)
    sectionWidth: 32, // 1 tile per section (same as CSS mode)
    verticalSpacing: 32, // One tile per platform level
  },
  playerStartGrid: { x: 4, y: 0 }, // Center position adjusted for new grid
};

/**
 * Platform configuration for CSS mode (left side - HTML)
 */
export const CSS_LEFT_PLATFORM_CONFIG: PlatformConfig = {
  platforms: [
    { x: 1, y: 14, width: 10 },
    { x: 1, y: 13, width: 10 },
    { x: 1, y: 12, width: 10 },
    { x: 1, y: 11, width: 10 },
    { x: 1, y: 10, width: 10 },
    { x: 1, y: 9, width: 10 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 9, // 10 tiles width (0-9)
    yMin: 0,
    yMax: 5, // 6 platforms (0-5)
    sectionWidth: 32, // 1 tile per section in CSS mode
    verticalSpacing: 32,
  },
  playerStartGrid: { x: 4, y: 0 },
};

/**
 * Platform configuration for CSS mode (right side - CSS)
 */
export const CSS_RIGHT_PLATFORM_CONFIG: PlatformConfig = {
  platforms: [
    // 6 platforms ordered from bottom to top (index 0 = bottom, index 5 = top)
    { x: 12, y: 14, width: 8 },
    { x: 12, y: 13, width: 8 },
    { x: 12, y: 12, width: 10 },
    { x: 12, y: 11, width: 10 },
    { x: 12, y: 10, width: 10 },
    { x: 12, y: 9, width: 10 },
  ],
  gridConfig: {
    xMin: 0,
    xMax: 7, // Up to 8 tiles for shorter platforms, 10 for longer
    yMin: 0,
    yMax: 5, // 6 platforms (0-5)
    sectionWidth: 32, // 1 tile per section in CSS mode
    verticalSpacing: 32,
  },
  playerStartGrid: { x: 4, y: 0 },
};

/**
 * Converts grid coordinates to pixel coordinates based on platform configuration.
 *
 * @param position Grid position (y=0 is ground/bottom, increasing y goes up)
 * @param config Platform configuration
 * @param offset How far above the platform the position is
 * @returns Pixel position as a Vector
 */
export function gridToPixel(
  position: PositionData,
  config: PlatformConfig,
  offset = SPAWN_OFFSET
): Vector {
  const { gridConfig, platforms } = config;

  // Find the platform for this Y level
  // position.y=0 should map to the first platform (bottom), position.y=5 to the last (top)
  const platformIndex = position.y;
  const platform = platforms[platformIndex];

  if (!platform) {
    throw new Error(
      `No platform found for grid position y=${position.y} (platform index ${platformIndex})`
    );
  }

  // Calculate pixel X position
  const pixelX = platform.x * GRID_SIZE + position.x * gridConfig.sectionWidth;

  // Calculate pixel Y position
  const pixelY = platform.y * GRID_SIZE - offset;

  return new Vector(pixelX, pixelY);
}

const MAX_LAYOUT_ATTEMPTS = 20;

/**
 * Generates random grid positions for tags, ensuring no duplicates.
 *
 * @param tagCount Number of tags to place
 * @param config Platform configuration defining valid grid bounds
 * @param tagTexts Tag text strings to determine width requirements
 * @returns Array of random, unique grid positions
 */
export function generateRandomTagPositions(
  tagCount: number,
  config: PlatformConfig,
  tagTexts: string[] = []
): PositionData[] {
  // Unlucky first tags can leave no room for the last one: start over then
  for (let attempt = 1; attempt < MAX_LAYOUT_ATTEMPTS; attempt++) {
    try {
      return tryRandomTagPositions(tagCount, config, tagTexts);
    } catch {
      // Try another layout
    }
  }
  return tryRandomTagPositions(tagCount, config, tagTexts);
}

function tryRandomTagPositions(
  tagCount: number,
  config: PlatformConfig,
  tagTexts: string[]
): PositionData[] {
  const positions: PositionData[] = [];
  const usedPositions = new Set<string>();
  const { gridConfig, platforms } = config;

  const xRange = gridConfig.xMax - gridConfig.xMin + 1;
  const yRange = gridConfig.yMax - gridConfig.yMin + 1;

  if (tagCount > xRange * yRange) {
    throw new Error(
      `Cannot place ${tagCount} tags in a ${xRange}x${yRange} grid (max ${xRange * yRange} positions)`
    );
  }

  // Place each tag
  for (let tagIndex = 0; tagIndex < tagCount; tagIndex++) {
    const tagText = tagTexts[tagIndex] || '';
    // One pixel of overlap is not visible
    const cellsNeeded = Math.max(
      1,
      Math.ceil((getTagSize(tagText).width - 1) / gridConfig.sectionWidth)
    );

    let placed = false;
    let attempts = 0;
    const maxAttempts = 1000;

    while (!placed && attempts < maxAttempts) {
      attempts++;
      const y = Math.floor(Math.random() * yRange) + gridConfig.yMin;
      const x = Math.floor(Math.random() * xRange) + gridConfig.xMin;

      // Some platforms can be narrower than the grid
      const right = (x + cellsNeeded) * gridConfig.sectionWidth;
      if (right > platforms[y].width * GRID_SIZE) continue;

      // Check if this position and the required adjacent cells are available
      let canPlace = true;
      for (let i = 0; i < cellsNeeded; i++) {
        const checkX = x + i;
        if (checkX > gridConfig.xMax) {
          canPlace = false;
          break;
        }
        const key = `${checkX},${y}`;
        if (usedPositions.has(key)) {
          canPlace = false;
          break;
        }
      }

      if (canPlace) {
        // Mark all cells occupied by this tag
        for (let i = 0; i < cellsNeeded; i++) {
          usedPositions.add(`${x + i},${y}`);
        }
        positions.push({ x, y });
        placed = true;
      }
    }

    if (!placed) {
      throw new Error(
        `Could not place tag ${tagIndex + 1} of ${tagCount} (text: "${tagText}") after ${maxAttempts} attempts`
      );
    }
  }

  return positions;
}
