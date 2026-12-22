import { GlobalContext, Scene, Vector } from '@engine/core';
import { Node2D } from '@engine/elements';
import { Button, HtmlPreview, FixedSizeLayoutFlex, Text } from '@game/entities';
import { getUiScale, isPhone, Magnifier } from '@gui';
import PlayerSwitchButton from './PlayerSwitchButton';

import type { LevelData } from './LevelData';
import LEVELS from './levels.json';
import { MENU_DEPTH } from './constants';
import SolutionBoard from './SolutionBoard';
import Menu, { type MenuItem, type MenuOptions } from '../menu/Menu';
import { createSettingsItems } from '../menu/settingsItems';

/**
 * Manages all UI elements for the game level
 */
export class GameUIManager {
  private scene: Scene;
  private levelData: LevelData;
  private viewport: Vector;

  // UI Elements
  private uiLayout?: FixedSizeLayoutFlex;
  private menuButton?: Button;
  private levelNameText?: Text;
  private htmlPreview?: HtmlPreview;
  private targetLayout?: FixedSizeLayoutFlex;
  private solutionToggleButton?: Button;
  private solutionToggleButtonText?: Text;
  private pauseMenu?: FixedSizeLayoutFlex;
  private winMenu?: Node2D;
  private playerSwitchButton?: PlayerSwitchButton;

  // State
  private isPaused = false;
  private isInSettings = false;
  private showSolutionToggle = true;
  private hasNextLevel: boolean;
  private isCssMode: boolean;

  // Callbacks
  private onExit?: () => void;
  private onWin?: () => void;
  private onCharacterChange?: () => void;
  private onPlayerSwitch?: () => void;
  private onPauseChange?: (paused: boolean) => void;

  constructor(
    scene: Scene,
    levelData: LevelData,
    onExit?: () => void,
    onWin?: () => void,
    hasNextLevel = false,
    onCharacterChange?: () => void,
    isCssMode = false,
    onPlayerSwitch?: () => void,
    onPauseChange?: (paused: boolean) => void
  ) {
    this.scene = scene;
    this.levelData = levelData;
    this.onExit = onExit;
    this.onWin = onWin;
    this.hasNextLevel = hasNextLevel;
    this.onCharacterChange = onCharacterChange;
    this.isCssMode = isCssMode;
    this.onPlayerSwitch = onPlayerSwitch;
    this.onPauseChange = onPauseChange;
    this.viewport = GlobalContext.get<Vector>('viewport');
  }

  initialize(): void {
    this.createBottomRightUI();
    this.createTopRightUI();
    if (this.isCssMode) {
      this.createPlayerSwitchButtons();
    }
  }

  /**
   * Creates the UI layout in bottom-right corner (menu button, level name)
   */
  private createBottomRightUI(): void {
    this.levelNameText = new Text(`Level ${this.levelData.id}`, 0, 'hero');

    const menuButtonText = new Text('Menu');
    this.menuButton = new Button(new Vector(0, 0), menuButtonText);
    this.menuButton.action = () => {
      this.showPauseMenu();
    };

    const scale = getUiScale();
    this.uiLayout = new FixedSizeLayoutFlex(
      new Vector(0, 0),
      new Vector(this.viewport.width / scale, 60)
    );
    this.uiLayout.flexDirection = 'column';
    this.uiLayout.justifyContent = 'flex-end';
    this.uiLayout.alignItems = 'flex-end';
    this.uiLayout.padding = { top: 8, right: 8, bottom: 8, left: 8 };
    this.uiLayout.gap = 6;

    // Add elements to layout
    this.uiLayout.addChild(this.menuButton);
    this.uiLayout.addChild(this.levelNameText);

    const magnifier = new Magnifier(this.uiLayout, scale);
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

    // The button gets the size of its longest text
    this.solutionToggleButtonText = new Text('Current result');
    this.solutionToggleButton = new Button(
      new Vector(0, 0),
      this.solutionToggleButtonText,
      'secondary'
    );
    this.solutionToggleButtonText.setText('Solution');
    // Hangs on the frame like a sign. The big one for phones would cover tags
    // there, so it goes beside the board, where only sky is.
    const sign = new Magnifier(this.solutionToggleButton, getUiScale());
    const { height } = sign;
    sign.translation = isPhone()
      ? new Vector(-solutionBoard.width - 8, -solutionBoard.height)
      : new Vector(-4, -4 - height);
    this.solutionToggleButton.action = () => {
      // Without this, the space that grabs a tag would also press the button
      this.solutionToggleButton?.blur();
      this.showSolutionToggle = !this.showSolutionToggle;
      // Update button text based on toggle state
      if (this.solutionToggleButtonText) {
        this.solutionToggleButtonText.setText(
          this.showSolutionToggle ? 'Solution' : 'Current result'
        );
      }
    };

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
    this.targetLayout.addChild(sign);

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

    if (this.showSolutionToggle) {
      // Show solution when Ctrl is pressed or toggle is on
      displayHtml = solutionHtml;
      displayCss = solutionCss || '';
    } else {
      // Show current output by default
      displayHtml = currentHtml;
      displayCss = currentCss || '';
    }

    // Pass both HTML and CSS to the preview component
    // The CSS will be injected into the style tag and applied to the HTML
    this.htmlPreview.setHtml(displayHtml, displayCss);
  }

  /**
   * Handles Ctrl key
   */
  setCtrlPressed(): void {
    this.showSolutionToggle = !this.showSolutionToggle;

    if (this.solutionToggleButtonText) {
      this.solutionToggleButtonText.setText(
        this.showSolutionToggle ? 'Solution' : 'Current result'
      );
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
    this.replacePauseMenu(
      [
        {
          type: 'button',
          label: 'Continue',
          autofocus: true,
          action: () => this.hidePauseMenu(),
        },
        {
          type: 'button',
          label: 'Settings',
          variant: 'secondary',
          action: () => this.openSettings(),
        },
        {
          type: 'button',
          label: 'Exit',
          action: () => {
            this.hidePauseMenu();
            this.onExit?.();
          },
          variant: 'secondary',
        },
      ],
      { title: 'Pause' }
    );
  }

  /** As big as it should be on this device, if it fits into the level */
  private magnify(menu: Menu): Magnifier {
    const { width, height } = this.viewport;
    const fitting = Math.min(width / menu.width, height / menu.height);
    const scale = Math.max(1, Math.min(getUiScale(), Math.floor(fitting)));
    return new Magnifier(menu, scale);
  }

  private openSettings(): void {
    this.isInSettings = true;
    this.replacePauseMenu(
      createSettingsItems({
        isInLevel: true,
        onCharacterChange: () => this.onCharacterChange?.(),
      }),
      {
        title: 'Settings',
        style: 'yellow',
        onBack: () => this.openPauseMenu(),
      }
    );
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

    const name = this.isCssMode ? 'CSS' : 'HTML';
    const levels = this.isCssMode ? LEVELS.cssLevels : LEVELS.htmlLevels;
    const { id } = this.levelData;
    const buttons: Extract<MenuItem, { type: 'button' }>[] = [];
    if (this.hasNextLevel && this.onWin) {
      buttons.push({
        type: 'button',
        label: 'Next level',
        autofocus: true,
        action: () => this.onWin?.(),
      });
    }
    buttons.push({
      type: 'button',
      label: 'Exit',
      autofocus: buttons.length === 0,
      action: () => this.onExit?.(),
      variant: buttons.length === 0 ? 'primary' : 'secondary',
    });

    this.winMenu = this.addMenu(
      [
        {
          type: 'text',
          text: this.hasNextLevel
            ? `${id} of ${levels.length}`
            : `All ${name} levels finished!`,
        },
        { type: 'row', items: buttons },
      ],
      { title: `${name} ${id} done` }
    );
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
