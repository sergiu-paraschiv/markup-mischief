import { Scene, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { HtmlPreview, FixedSizeLayoutFlex } from '@game/entities';
import { getScreenKind, isUprightPhone, type ScreenKind } from '@game/screen';
import { DeviceSettings, type PlayStyle } from '@game/settings';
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
import {
  anchored,
  type Arrangement,
  type LevelPlace,
  type Spot,
} from './places';
import SolutionBoard from './SolutionBoard';
import Menu, {
  type MenuItem,
  type MenuOptions,
  type SingleItem,
} from '../menu/Menu';
import { createSettings } from '../menu/settingsItems';

const SIGN_TRAIL_WIDTH = 170;
/** So that everybody sees the trail on the sign grow */
const GROW_DELAY = 350;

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
  private arrangement: Arrangement;

  // UI Elements
  private menuButton?: SpriteButton;
  private htmlPreview?: HtmlPreview;
  private solutionBoard?: SolutionBoard;
  private levelName?: Sign;
  private solutionTabs?: RibbonTabs<'solution' | 'result'>;
  private pauseMenu?: FixedSizeLayoutFlex;
  private winMenu?: FixedSizeLayoutFlex;
  private trail?: StepTrail;
  /** One for each part of a side */
  private playerSwitchButtons: PlayerSwitchButton[] = [];
  private activePlayer: 'player1' | 'player2' = 'player1';

  // State
  private isPaused = false;
  private isInSettings = false;
  private isCssMode: boolean;
  /** Finished before, and now played again */
  private readonly isReplay: boolean;
  /** Of this scene, even after the player has chosen another one */
  private readonly playStyle: PlayStyle;
  /** At the end of the trail. Only in story mode. */
  private readonly treasure: Treasure | undefined;
  /** Only where there is light and this device can draw it */
  public hasLightSetting = false;

  // Callbacks
  private onCharacterChange?: () => void;
  private onPlayerSwitch?: () => void;
  private onPauseChange?: (paused: boolean) => void;

  constructor(
    scene: Scene,
    levelData: LevelData,
    private readonly place: LevelPlace,
    private readonly options: LevelOptions = {},
    onCharacterChange?: () => void,
    isCssMode = false,
    onPlayerSwitch?: () => void,
    onPauseChange?: (paused: boolean) => void,
    private readonly onPlayStyleChange?: () => void
  ) {
    this.scene = scene;
    this.levelData = levelData;
    this.onCharacterChange = onCharacterChange;
    this.isCssMode = isCssMode;
    this.onPlayerSwitch = onPlayerSwitch;
    this.onPauseChange = onPauseChange;
    this.arrangement = place.arrangements[getScreenKind()];
    this.isReplay = levelData.id <= this.finished;
    this.playStyle = DeviceSettings.getInstance().playStyle;
    if (this.playStyle === 'story') {
      this.treasure = getTreasure(isCssMode ? 'css' : 'html', levelData.id);
    }
  }

  initialize(): void {
    this.createMenuButton();
    this.createSolutionBoard();
    this.createTrail();
    this.arrangeControls();
    if (this.isCssMode) {
      this.createPlayerSwitchButtons();
    }
  }

  /** Moves everything to where it belongs on another kind of screen */
  public arrange(kind: ScreenKind): void {
    this.arrangement = this.place.arrangements[kind];
    if (this.trail) {
      // It has another width
      const { done, here } = this.trail;
      this.trail.parent?.remove();
      this.createTrail(done, here);
    }
    this.arrangeControls();
    this.setActivePlayer(this.activePlayer);
    for (const menu of [this.pauseMenu, this.winMenu]) {
      if (menu) this.arrangeMenu(menu);
    }
  }

  private arrangeControls(): void {
    const { board, tabs, menuButton, levelName, trail } = this.arrangement;
    if (this.solutionBoard) {
      this.solutionBoard.position = board;
    }
    if (this.place.holder) {
      this.place.holder.position = board;
    }
    this.put(this.solutionTabs, tabs);
    this.put(this.menuButton, menuButton);
    this.put(this.levelName, levelName);
    this.put(this.trail, trail);
  }

  private put(control: Node2D | undefined, spot: Spot): void {
    const magnifier = control?.parent;
    if (!(magnifier instanceof Magnifier)) return;
    magnifier.contentScale = this.arrangement.controlScale;
    const { x, y } = anchored(spot, magnifier);
    magnifier.position = new Vector(x, y);
  }

  private get finished(): number {
    return this.options.finished ?? this.levelData.id - 1;
  }

  /** Which of the levels on the way to the next piece of treasure this is */
  private get step(): number {
    return ((this.levelData.id - 1) % LEVELS_PER_TREASURE) + 1;
  }

  /** Shows how far it is to the next piece of treasure */
  private createTrail(
    done = this.doneSteps,
    here: number | undefined = this.step
  ): void {
    if (!this.treasure) return;
    const { trail, controlScale } = this.arrangement;

    this.trail = new StepTrail(new Vector(), {
      label: `Levels to the ${this.treasure.name}`,
      width: Math.floor(trail.width / controlScale),
      prize: this.treasure.picture,
      done,
      here,
      on: 'rock',
    });
    this.addControl(this.trail, TRAIL_DEPTH);
  }

  /** Its place and size are decided by arrangeControls() */
  private addControl(control: Node2D, depth?: number): void {
    this.scene.addChild(new Magnifier(control, 1), depth);
  }

  private createMenuButton(): void {
    this.levelName = new Sign(new Vector(), `LEVEL ${this.levelData.id}`);
    this.menuButton = createIconWordButton(new Vector(), 'pause', {
      label: 'Menu',
      variant: 'primary',
      onClick: () => this.showPauseMenu(),
    });
    this.addControl(this.menuButton);
    this.addControl(this.levelName);
  }

  /**
   * Creates the player switch buttons
   */
  private createPlayerSwitchButtons(): void {
    this.playerSwitchButtons = (this.place.sides ?? []).map(
      ({ size, css }) => new PlayerSwitchButton(css, size, new Text('Switch'))
    );
    for (const button of this.playerSwitchButtons) {
      button.action = () => this.onPlayerSwitch?.();
      this.scene.addChild(button);
    }
    this.setActivePlayer('player1');
  }

  public setActivePlayer(activePlayer: 'player1' | 'player2') {
    this.activePlayer = activePlayer;
    const { cssShift = new Vector() } = this.arrangement;
    this.playerSwitchButtons.forEach((button, i) => {
      const { html, css } = this.place.sides![i];
      // It is over the other one's side
      button.moveTo(activePlayer === 'player1' ? css.add(cssShift) : html);
    });
  }

  private createSolutionBoard(): void {
    this.htmlPreview = new HtmlPreview(new Vector(), this.place.page, '');
    this.solutionBoard = new SolutionBoard(new Vector(), this.htmlPreview);
    this.scene.addChild(this.solutionBoard);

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
    this.addControl(this.solutionTabs);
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

  /** In the middle, as big as it should be on this device, if it fits */
  private arrangeMenu(layout: FixedSizeLayoutFlex): void {
    const { menuArea, menuScale } = this.arrangement;
    const { x, y, width, height } = menuArea;
    const [magnifier] = layout.children;
    if (magnifier instanceof Magnifier) {
      magnifier.contentScale = 1;
      magnifier.contentScale = Math.min(
        menuScale,
        width / magnifier.width,
        height / magnifier.height
      );
    }
    layout.position = new Vector(x, y);
    layout.setSize(new Vector(width, height));
    layout.layout();
  }

  /** After choosing another style, to choose again */
  reopenSettings(): void {
    this.showPauseMenu();
    this.openSettings(true);
  }

  private openSettings(isPlayStyleFocused = false): void {
    this.isInSettings = true;
    const { items, second } = createSettings({
      hasLight: this.hasLightSetting,
      isPlayStyleFocused,
      onCharacterChange: () => this.onCharacterChange?.(),
      onPlayStyleChange:
        this.options.onPlayStyleChange &&
        (() => {
          const { playStyle } = DeviceSettings.getInstance();
          if (playStyle !== this.playStyle) this.onPlayStyleChange?.();
        }),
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
    const layout = new FixedSizeLayoutFlex(new Vector(), new Vector());
    layout.justifyContent = 'center';
    layout.alignItems = 'center';
    layout.addChild(new Magnifier(menu, 1));
    this.arrangeMenu(layout);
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
