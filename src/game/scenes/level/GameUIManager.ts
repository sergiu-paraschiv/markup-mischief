import { GlobalContext, Scene, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { HtmlPreview, FixedSizeLayoutFlex } from '@game/entities';
import { isUprightPhone } from '@game/screen';
import { DeviceSettings } from '@game/settings';
import {
  getTreasure,
  LEVELS_PER_TREASURE,
  type Treasure,
} from '@game/treasure';
import {
  createIconWordButton,
  Magnifier,
  RibbonTabs,
  Sign,
  StepTrail,
  Text,
  type IconName,
  type SpriteButton,
} from '@gui';
import PlayerSwitchButton from './PlayerSwitchButton';

import type { LevelData } from './LevelData';
import LEVELS from './levels.json';
import type { LevelOptions } from '../GameLevelScene';
import { MENU_DEPTH, TRAIL_DEPTH } from './constants';
import SolutionBoard from './SolutionBoard';
import Menu, {
  type MenuItem,
  type MenuOptions,
  type SingleItem,
} from '../menu/Menu';
import { createSettings } from '../menu/settingsItems';

/** In the rock below the floor, where no tag and no character can be */
const TRAIL_X = 44;
/** Its middle */
const TRAIL_Y = 498;
/** The name of the level is next to it */
const TRAIL_WIDTH = 500;
const SIGN_TRAIL_WIDTH = 170;
/** So that everybody sees the trail on the sign grow */
const GROW_DELAY = 350;

/**
 * The whole level has to fit on the screen, so everything in it is small. With
 * this, menus and buttons are about as big as in the menus outside.
 */
const SCALE = 2;
/** An upright phone shows the whole level even smaller */
const MENU_SCALE_UPRIGHT = 3;

type MenuParts = { items: MenuItem[] } & Pick<MenuOptions, 'second'>;
interface Choice {
  label: string;
  detail?: string;
  icon: IconName;
  action?: () => void;
}

/**
 * One big button, with a paper above it and the others on a second board. An
 * upright phone shows it even bigger, so there it is all on one board.
 */
function arrangeButtons(
  news: MenuItem[],
  choice: Choice,
  otherChoices: Choice[]
): MenuParts {
  const main: SingleItem = {
    type: 'button',
    ...choice,
    look: 'main',
    autofocus: true,
  };
  const others = otherChoices.map(
    (other): SingleItem => ({
      type: 'button',
      ...other,
      look: 'tile',
      variant: 'secondary',
    })
  );
  const items: MenuItem[] =
    news.length > 0 ? [{ type: 'card', items: news }] : [];
  if (others.length === 0) {
    return { items: [...items, main] };
  }
  if (isUprightPhone()) {
    const column: SingleItem = { type: 'column', items: others };
    return { items: [...items, { type: 'row', items: [main, column] }] };
  }
  return {
    items: [...items, main],
    second: { items: others, place: 'right' },
  };
}

const describeWay = ({ name }: Treasure, left: number) =>
  left === 0
    ? `You found the ${name}!`
    : `${left} more level${left === 1 ? '' : 's'} to the ${name}`;

/**
 * Manages all UI elements for the game level
 */
export class GameUIManager {
  private scene: Scene;
  private levelData: LevelData;
  private viewport: Vector;

  // UI Elements
  private uiLayout?: FixedSizeLayoutFlex;
  private menuButton?: SpriteButton;
  private htmlPreview?: HtmlPreview;
  private targetLayout?: FixedSizeLayoutFlex;
  private solutionTabs?: RibbonTabs<'solution' | 'result'>;
  private pauseMenu?: FixedSizeLayoutFlex;
  private winMenu?: Node2D;
  private trail?: StepTrail;
  private playerSwitchButton?: PlayerSwitchButton;

  // State
  private isPaused = false;
  private isInSettings = false;
  private isCssMode: boolean;
  /** Finished before, and now played again */
  private readonly isReplay: boolean;
  /** At the end of the trail. Only in story mode. */
  private readonly treasure: Treasure | undefined;

  // Callbacks
  private onCharacterChange?: () => void;
  private onPlayerSwitch?: () => void;
  private onPauseChange?: (paused: boolean) => void;

  constructor(
    scene: Scene,
    levelData: LevelData,
    private readonly options: LevelOptions = {},
    onCharacterChange?: () => void,
    isCssMode = false,
    onPlayerSwitch?: () => void,
    onPauseChange?: (paused: boolean) => void
  ) {
    this.scene = scene;
    this.levelData = levelData;
    this.onCharacterChange = onCharacterChange;
    this.isCssMode = isCssMode;
    this.onPlayerSwitch = onPlayerSwitch;
    this.onPauseChange = onPauseChange;
    this.viewport = GlobalContext.get<Vector>('viewport');
    this.isReplay = levelData.id <= this.finished;
    if (DeviceSettings.getInstance().playStyle === 'story') {
      this.treasure = getTreasure(isCssMode ? 'css' : 'html', levelData.id);
    }
  }

  initialize(): void {
    this.createBottomRightUI();
    this.createTopRightUI();
    this.createTrail();
    if (this.isCssMode) {
      this.createPlayerSwitchButtons();
    }
  }

  private get finished(): number {
    return this.options.finished ?? this.levelData.id - 1;
  }

  /** Which of the levels on the way to the next piece of treasure this is */
  private get step(): number {
    return ((this.levelData.id - 1) % LEVELS_PER_TREASURE) + 1;
  }

  /** Shows how far it is to the next piece of treasure */
  private createTrail(): void {
    if (!this.treasure) return;

    this.trail = new StepTrail(new Vector(), {
      label: `Levels to the ${this.treasure.name}`,
      width: TRAIL_WIDTH / SCALE,
      prize: this.treasure.picture,
      done: this.doneSteps,
      here: this.step,
      on: 'rock',
    });
    const magnifier = new Magnifier(this.trail, SCALE);
    magnifier.position = new Vector(TRAIL_X, TRAIL_Y - magnifier.height / 2);
    this.scene.addChild(magnifier, TRAIL_DEPTH);
  }

  /**
   * Creates the UI layout in bottom-right corner (menu button, level name)
   */
  private createBottomRightUI(): void {
    const levelName = new Sign(new Vector(), `LEVEL ${this.levelData.id}`);
    this.menuButton = createIconWordButton(new Vector(), 'pause', {
      label: 'Menu',
      variant: 'primary',
      onClick: () => this.showPauseMenu(),
    });

    this.uiLayout = new FixedSizeLayoutFlex(
      new Vector(0, 0),
      new Vector(this.viewport.width / SCALE, 60)
    );
    this.uiLayout.flexDirection = 'column';
    this.uiLayout.justifyContent = 'flex-end';
    this.uiLayout.alignItems = 'flex-end';
    this.uiLayout.padding = { top: 0, right: 10, bottom: 4, left: 0 };
    this.uiLayout.gap = 3;

    // Add elements to layout
    this.uiLayout.addChild(this.menuButton);
    this.uiLayout.addChild(levelName);

    const magnifier = new Magnifier(this.uiLayout, SCALE);
    magnifier.position = new Vector(0, this.viewport.height - magnifier.height);
    this.scene.addChild(magnifier);
  }

  /**
   * Creates the player switch buttons
   */
  private createPlayerSwitchButtons(): void {
    const buttonText = new Text('Switch');
    this.playerSwitchButton = new PlayerSwitchButton(
      new Vector(34, 260),
      new Vector(320, 220),
      buttonText
    );
    this.playerSwitchButton.action = () => {
      if (this.onPlayerSwitch) {
        this.onPlayerSwitch();
      }
    };

    this.scene.addChild(this.playerSwitchButton);
    this.setActivePlayer('player1');
  }

  public setActivePlayer(activePlayer: 'player1' | 'player2') {
    if (!this.playerSwitchButton) {
      return;
    }
    if (activePlayer === 'player1') {
      this.playerSwitchButton.position = new Vector(384, 260);
    } else {
      this.playerSwitchButton.position = new Vector(34, 260);
    }

    this.playerSwitchButton.blur();
  }

  /**
   * Creates the UI layout in top-right corner (HTML preview, solution toggle)
   */
  private createTopRightUI(): void {
    this.htmlPreview = new HtmlPreview(
      new Vector(0, 0),
      new Vector(300, 260),
      ''
    );

    const solutionBoard = new SolutionBoard(new Vector(0, 0), this.htmlPreview);

    this.solutionTabs = new RibbonTabs(
      new Vector(),
      [
        { value: 'solution', label: 'Solution' },
        { value: 'result', label: 'Result', description: 'Current result' },
      ],
      'solution',
      () => undefined,
      // Else the space that grabs a tag would also press the button
      false
    );
    // Below the board it would cover tags. Beside it is only sky.
    const tabs = new Magnifier(this.solutionTabs, SCALE);
    tabs.translation = new Vector(
      -solutionBoard.width - 8,
      8 - solutionBoard.height
    );

    this.targetLayout = new FixedSizeLayoutFlex(
      new Vector(0, 0),
      this.viewport
    );
    this.targetLayout.flexDirection = 'column';
    this.targetLayout.justifyContent = 'flex-start';
    this.targetLayout.alignItems = 'flex-end';
    this.targetLayout.padding = { top: 0, right: 20, bottom: 20, left: 20 };
    this.targetLayout.gap = 4;

    this.targetLayout.addChild(solutionBoard);
    this.targetLayout.addChild(tabs);

    this.scene.addChild(this.targetLayout);
  }

  /**
   * Updates the HTML preview with current or solution HTML (and optionally CSS)
   */
  updateHtmlPreview(
    currentHtml: string,
    solutionHtml: string,
    currentCss?: string,
    solutionCss?: string
  ): void {
    if (!this.htmlPreview) return;

    let displayHtml: string;
    let displayCss = '';

    if (this.solutionTabs?.selected === 'solution') {
      displayHtml = solutionHtml;
      displayCss = solutionCss || '';
    } else {
      displayHtml = currentHtml;
      displayCss = currentCss || '';
    }

    // Pass both HTML and CSS to the preview component
    // The CSS will be injected into the style tag and applied to the HTML
    this.htmlPreview.setHtml(displayHtml, displayCss);
  }

  /** The Ctrl key switches between the solution and the current result */
  setCtrlPressed(): void {
    const { solutionTabs: tabs } = this;
    if (tabs) {
      tabs.selected = tabs.selected === 'solution' ? 'result' : 'solution';
    }
  }

  /**
   * Shows the pause menu
   */
  showPauseMenu(): void {
    if (this.isPaused || this.winMenu) return;

    this.isPaused = true;
    this.onPauseChange?.(true);

    if (this.menuButton) {
      this.menuButton.isVisible = false;
    }

    this.openPauseMenu();
  }

  private openPauseMenu(): void {
    this.isInSettings = false;
    const { items, second } = arrangeButtons(
      // Where the menu is that much bigger, there is no space for more
      isUprightPhone() ? [] : this.createStatus(),
      {
        label: 'Continue',
        detail: `${this.modeName} level ${this.levelData.id}`,
        icon: 'play',
        action: () => this.hidePauseMenu(),
      },
      [
        {
          label: 'Settings',
          icon: 'settings',
          action: () => this.openSettings(),
        },
      ]
    );
    this.replacePauseMenu(items, {
      title: 'Pause',
      paper: 'none',
      second,
      // The only way out of the level, so that nobody leaves it by accident
      ways: [
        {
          label: 'Exit',
          action: () => {
            this.hidePauseMenu();
            this.options.onExit?.();
          },
        },
      ],
    });
  }

  /** How far the player is, before this level is won */
  private createStatus(): MenuItem[] {
    const { treasure, doneSteps } = this;
    if (!treasure) {
      return [
        { type: 'text', text: `${this.finished} of ${this.levelCount} done` },
      ];
    }
    const element = new StepTrail(new Vector(), {
      label: `Levels to the ${treasure.name}`,
      width: SIGN_TRAIL_WIDTH,
      prize: treasure.picture,
      done: doneSteps,
      here: this.step,
    });
    const text = describeWay(treasure, LEVELS_PER_TREASURE - doneSteps);
    return [
      { type: 'custom', element },
      { type: 'text', text },
    ];
  }

  private get modeName(): string {
    return this.isCssMode ? 'CSS' : 'HTML';
  }

  private get levelCount(): number {
    return (this.isCssMode ? LEVELS.cssLevels : LEVELS.htmlLevels).length;
  }

  /** Finished levels on the way to this piece of treasure */
  private get doneSteps(): number {
    const before = this.levelData.id - this.step;
    return Math.min(LEVELS_PER_TREASURE, this.finished - before);
  }

  /** As big as it should be on this device, if it fits into the level */
  private magnify(menu: Menu): Magnifier {
    const { width, height } = this.viewport;
    const fitting = Math.min(width / menu.width, height / menu.height);
    const wanted = isUprightPhone() ? MENU_SCALE_UPRIGHT : SCALE;
    const scale = Math.max(1, Math.min(wanted, Math.floor(fitting)));
    return new Magnifier(menu, scale);
  }

  private openSettings(): void {
    this.isInSettings = true;
    const { items, second } = createSettings({
      isInLevel: true,
      onCharacterChange: () => this.onCharacterChange?.(),
    });
    this.replacePauseMenu(items, {
      title: 'Settings',
      style: 'yellow',
      paper: 'none',
      second,
      onBack: () => this.openPauseMenu(),
    });
  }

  private replacePauseMenu(items: MenuItem[], options: MenuOptions): void {
    if (this.pauseMenu) {
      this.scene.removeChild(this.pauseMenu);
    }
    this.pauseMenu = this.addMenu(items, options);
  }

  private addMenu(
    items: MenuItem[],
    options: MenuOptions
  ): FixedSizeLayoutFlex {
    // The level is as wide on every screen, so there is no need to be narrow
    const menu = new Menu(new Vector(), items, { isNarrow: false, ...options });
    const layout = new FixedSizeLayoutFlex(new Vector(0, 0), this.viewport);
    layout.justifyContent = 'center';
    layout.alignItems = 'center';
    layout.addChild(this.magnify(menu));
    this.scene.addChild(layout, MENU_DEPTH);

    // Only works after the menu is added to the scene
    menu.triggerAutofocus();
    return layout;
  }

  /**
   * Hides the pause menu
   */
  hidePauseMenu(): void {
    if (!this.isPaused || !this.pauseMenu) return;

    this.isPaused = false;
    this.onPauseChange?.(false);
    this.scene.removeChild(this.pauseMenu);
    this.pauseMenu = undefined;

    if (this.menuButton) {
      this.menuButton.isVisible = true;
    }
  }

  /**
   * Shows the win menu
   */
  showWinMenu(): void {
    if (this.winMenu) return;

    if (this.menuButton) {
      this.menuButton.isVisible = false;
    }

    if (this.trail && !this.isReplay) {
      this.trail.here = undefined;
      this.trail.done = this.step;
    }
    const { items, second } = this.createWinItems();
    this.winMenu = this.addMenu(items, {
      title: `${this.modeName} ${this.levelData.id} done`,
      paper: 'none',
      second,
    });
  }

  private createWinItems(): MenuParts {
    const { onNext, onMap } = this.options;
    const { isReplay, treasure } = this;
    const { id } = this.levelData;
    const left = LEVELS_PER_TREASURE - this.step;
    const isFound = treasure !== undefined && left === 0 && !isReplay;

    const news: MenuItem[] = [];
    let words: string;
    if (isReplay) {
      words = 'You finished this one before.';
    } else if (treasure) {
      news.push({
        type: 'custom',
        element: this.createGrowingTrail(treasure),
      });
      words = describeWay(treasure, left);
    } else {
      words = onNext
        ? `${id} of ${this.levelCount}`
        : `All ${this.modeName} levels finished!`;
    }
    news.push({ type: 'text', text: words });

    // The big button is the one for Enter
    const next: Choice = {
      label: 'Next level',
      icon: 'next',
      action: onNext,
    };
    const map: Choice = { label: 'Map', icon: 'levels', action: onMap };
    const [main, ...others] =
      isFound || !onNext
        ? [{ ...map, label: 'Show the map' }]
        : isReplay
          ? [map, next]
          : [next, map];
    return arrangeButtons(news, main, others);
  }

  /** Gets one more mark while the player looks at it */
  private createGrowingTrail({ name, picture }: Treasure): StepTrail {
    const trail = new StepTrail(new Vector(), {
      label: `Levels to the ${name}`,
      width: SIGN_TRAIL_WIDTH,
      prize: picture,
      done: this.step - 1,
    });
    setTimeout(() => (trail.done = this.step), GROW_DELAY);
    return trail;
  }

  isPauseMenuShown(): boolean {
    return this.isPaused;
  }

  /** Escape goes back one step, or opens the menu */
  goBack(): void {
    if (this.isInSettings) {
      this.openPauseMenu();
    } else if (this.isPaused) {
      this.hidePauseMenu();
    } else {
      this.showPauseMenu();
    }
  }
}
