import { Scene, Event, Query, Vector } from '@engine/core';
import type { Node2D } from '@engine/elements';
import { CharacterGrabEvent, Character, Player1 } from '@game/entities';
import { TickEvent } from '@engine/renderer';
import {
  KeyboardInputEvent,
  KeyAction,
  MouseButton,
  MouseButtonAction,
  MouseInputEvent,
} from '@engine/input';
import type { PlaceLight } from '@game/light';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { getScreenKind, startsWithTouch, type Rect } from '@game/screen';
import { DeviceSettings } from '@game/settings';
import { CharacterSelectionManager } from '@game';
import { LevelData, LevelsData } from './level/LevelData';
import LEVELS_DATA from './level/levels.json';
import { LevelBuilder, type StartRows } from './level/LevelBuilder';
import { WinConditionChecker } from './level/WinConditionChecker';
import { PlayerTagInteraction } from './level/PlayerTagInteraction';
import { GameUIManager } from './level/GameUIManager';
import { GUIDE_DEPTH } from './level/constants';
import { getGuide, GUIDE_LINES } from './level/guideLines';
import LevelGuide from './level/LevelGuide';
import { createPlace, type LevelPlace } from './level/places';
import { Toy } from './level/places/toys';

/** How far the player is in a level, to go on in another place */
export interface LevelState {
  rows: StartRows;
  /** With CSS, the one of the two they play right now */
  activePlayer: 'player1' | 'player2';
}

export interface LevelOptions {
  /**
   * How many levels of this mode are finished already. If this one is among
   * them, it is played again and nothing can be gained.
   */
  finished?: number;
  /** Leaves the level without winning it */
  onExit?: () => void;
  /** Only if there is another level */
  onNext?: () => void;
  onMap?: () => void;
  /**
   * The player wants story mode or minimal mode instead. The platforms are not
   * the same there, so it needs a new scene. Without it there is no such choice.
   */
  onPlayStyleChange?: (state: LevelState) => void;
  /** Goes on from there, instead of from the start */
  state?: LevelState;
}

const getSelectedCharacter = () =>
  CharacterSelectionManager.getInstance().getSelectedCharacterType();

/**
 * Base class for game level scenes
 * Handles common functionality for both HTML and CSS game modes
 */
export default class GameLevelScene extends Scene {
  private readonly place: LevelPlace;
  private cssSide: Node2D[] = [];
  /** How far it is from where it was built */
  private cssShift = new Vector();
  private kind = getScreenKind();
  private currentLevel: LevelData;
  private mode: GameMode;
  private hasWon = false;

  private player1: Character | undefined;
  private player2: Character | undefined;
  private activePlayer: Character | undefined;
  private uiManager: GameUIManager | undefined;
  /** Not in every place */
  private guide: LevelGuide | undefined;
  private winChecker: WinConditionChecker | undefined;
  private tagInteraction: PlayerTagInteraction | undefined;
  /** What is there on this kind of screen */
  private toys: readonly Toy[] = [];
  private readonly noticedToys = new Set<Toy>();

  constructor(
    mode: GameMode,
    levelId = 1,
    private readonly options: LevelOptions = {}
  ) {
    super();

    this.mode = mode;

    const levelsData = LEVELS_DATA as LevelsData;
    const levels =
      mode === 'html' ? levelsData.htmlLevels : levelsData.cssLevels;
    const level = levels.find(l => l.id === levelId);

    if (!level) {
      throw new Error(`Level with id ${levelId} not found`);
    }

    this.currentLevel = level;
    const { playStyle } = DeviceSettings.getInstance();
    this.place = createPlace(mode, levelId, playStyle);

    this.run();
  }

  /** What must be visible */
  get focus(): Rect {
    return this.place.arrangements[this.kind].focus;
  }

  /** Not in every place */
  get light(): PlaceLight | undefined {
    return this.place.light;
  }

  /** After choosing another style there, to choose again */
  public openSettings(): void {
    this.uiManager?.reopenSettings();
  }

  /** Somebody can draw it here, so there is a setting for it */
  public offerLight(): void {
    if (this.uiManager) this.uiManager.hasLightSetting = true;
  }

  /** To be called when the screen changes: a phone can be turned */
  public adaptToScreen(): void {
    const kind = getScreenKind();
    if (kind !== this.kind) {
      this.kind = kind;
      this.place.adapt?.(kind);
      this.findToys();
      this.moveCssSide();
      this.uiManager?.arrange(kind);
      const { guide } = this.place.arrangements[kind];
      if (guide) this.guide?.arrange(guide);
    }
  }

  /** On some screens it is somewhere else, with everything in it */
  private moveCssSide(): void {
    const { cssShift = new Vector() } = this.place.arrangements[this.kind];
    const change = cssShift.sub(this.cssShift);
    this.cssShift = cssShift;
    if (change.x === 0 && change.y === 0) return;
    for (const node of this.cssSide) {
      node.position = node.position.add(change);
    }
    this.player2?.updateGhostPosition();
  }

  private async run() {
    const levelBuilder = new LevelBuilder(
      this,
      this.currentLevel,
      this.mode,
      this.place,
      this.options.state?.rows
    );
    const players = levelBuilder.build();
    this.player1 = players.player1;
    this.player2 = players.player2;
    this.cssSide = players.cssSide;
    this.findToys();
    this.moveCssSide();

    // Set the active player (player1 by default)
    this.activePlayer = this.player1;

    // In CSS mode with two players, disable player2 initially
    if (this.player2) {
      this.player2.enabled = false;
    }

    this.uiManager = new GameUIManager(
      this,
      this.currentLevel,
      this.place,
      this.options,
      () => this.changePlayer1Character(),
      this.mode === 'css',
      () => this.switchActivePlayer(),
      paused => this.setPaused(paused),
      () => this.options.onPlayStyleChange?.(this.getState())
    );
    this.uiManager.initialize();
    this.addGuide();

    this.tagInteraction = new PlayerTagInteraction(this, this.activePlayer);

    this.winChecker = new WinConditionChecker(
      this,
      this.currentLevel,
      this.mode
    );

    this.setupEventHandlers();

    const { state } = this.options;
    if (state) {
      if (state.activePlayer === 'player2') this.switchActivePlayer();
    } else {
      // Start tracking level time
      LevelProgressionManager.getInstance().startLevel();
    }
  }

  private getState(): LevelState {
    return {
      rows: {
        html: this.winChecker?.getRows('html'),
        css: this.winChecker?.getRows('css'),
      },
      activePlayer:
        this.player2 && this.activePlayer === this.player2
          ? 'player2'
          : 'player1',
    };
  }

  private findToys(): void {
    this.toys = Query.childrenByType(Toy, this);
  }

  /** The nearest one the player can use from there */
  private get toyInReach(): Toy | undefined {
    if (!this.activePlayer) return undefined;
    const { position, dimensions } = this.activePlayer.collider;
    const { x, y } = position;
    const { width, height } = dimensions;
    const getDistance = ({ reach }: Toy) =>
      Math.abs(reach.x + reach.width / 2 - x - width / 2);
    return this.toys
      .filter(toy => toy.isNextTo({ x, y, width, height }))
      .sort((a, b) => getDistance(a) - getDistance(b))[0];
  }

  /** Tells once that there is something, but never while tags are in reach */
  private noticeToy(): void {
    if (this.tagInteraction?.getGrabbedTag() || this.tagInteraction?.isAtTag) {
      return;
    }
    const toy = this.toyInReach;
    if (toy && !this.noticedToys.has(toy)) {
      this.noticedToys.add(toy);
      this.activePlayer?.showExclamation();
    }
  }

  private handleMouseInput({ action, button, point }: MouseInputEvent): void {
    const isPress =
      action === MouseButtonAction.DOWN && button === MouseButton.LEFT;
    if (!isPress || this.paused || this.hasWon) return;
    this.guide?.noticeInput();
    this.toys.find(toy => toy.isAt(point))?.play();
  }

  /** Only where there is a place for him, and something to say */
  private addGuide(): void {
    const { guide: spot } = this.place.arrangements[this.kind];
    const lines = GUIDE_LINES[this.mode][this.currentLevel.id];
    if (spot && lines) {
      const type = getGuide(this.mode, getSelectedCharacter());
      this.guide = new LevelGuide(spot, type, lines, startsWithTouch());
      this.addChild(this.guide, GUIDE_DEPTH);
    }
  }

  private setupEventHandlers(): void {
    this.on(KeyboardInputEvent, this.handleKeyboardInput.bind(this));

    this.on(MouseInputEvent, this.handleMouseInput.bind(this));

    this.on(CharacterGrabEvent, () => {
      // Tags always come first
      if (!this.tagInteraction?.handleGrab()) {
        this.toyInReach?.play();
      }
    });

    this.on(TickEvent, () => {
      if (!this.winChecker) return;

      this.tagInteraction?.update(this.hasWon);
      if (this.activePlayer && this.tagInteraction) {
        this.guide?.watch(
          this.activePlayer.position.x,
          this.tagInteraction.isAtTag,
          this.tagInteraction.getGrabbedTag() !== undefined
        );
      }

      if (!this.hasWon) {
        this.noticeToy();

        // Get current HTML and CSS for preview
        const html = this.winChecker.getCurrentHtml();
        const css = this.winChecker.getCurrentCss();
        this.uiManager?.updateHtmlPreview(
          html,
          this.winChecker.getHtmlSolution(),
          css,
          this.winChecker.getCssSolution()
        );

        // Only check win condition if no tag is currently grabbed
        const isTagGrabbed = this.tagInteraction?.getGrabbedTag() !== undefined;

        if (!isTagGrabbed && this.winChecker.isCorrect()) {
          this.hasWon = true;

          // Advance progression immediately when level is won
          const progression = LevelProgressionManager.getInstance();
          progression.advanceToNextLevel(this.currentLevel.id).catch(error => {
            console.error('Failed to advance level:', error);
          });

          // The arrow keys are for the menu now
          if (this.activePlayer) {
            this.activePlayer.enabled = false;
          }
          this.uiManager?.showWinMenu();
          if (this.guide) this.guide.isQuiet = true;
        }
      }
    });
  }

  private setPaused(paused: boolean): void {
    this.paused = paused;
    if (this.activePlayer) {
      this.activePlayer.enabled = !paused;
    }
    if (this.guide) this.guide.isQuiet = paused;
  }

  private handleKeyboardInput(event: Event): void {
    if (!(event instanceof KeyboardInputEvent)) return;
    this.guide?.noticeInput();

    if (event.action === KeyAction.DOWN && event.key === 'Escape') {
      this.uiManager?.goBack();
    }

    if (this.paused) return;

    if (event.action === KeyAction.DOWN && event.key === 'Control') {
      this.uiManager?.setCtrlPressed();
    }

    // Handle character switching in CSS mode (Shift key)
    if (
      event.action === KeyAction.DOWN &&
      event.key === 'Shift' &&
      this.player2
    ) {
      this.switchActivePlayer();
    }
  }

  private switchActivePlayer(): void {
    if (this.paused || this.hasWon) return;
    if (!this.player1 || !this.player2) return;

    // Toggle between players
    if (this.activePlayer === this.player1) {
      this.player1.enabled = false;
      this.player2.enabled = true;
      this.activePlayer = this.player2;
      this.uiManager?.setActivePlayer('player2');
    } else {
      this.player2.enabled = false;
      this.player1.enabled = true;
      this.activePlayer = this.player1;
      this.uiManager?.setActivePlayer('player1');
    }

    this.activePlayer.showExclamation();

    // Update tag interaction to use the new active player
    if (this.tagInteraction) {
      this.tagInteraction.setPlayer(this.activePlayer);
    }
  }

  public changePlayer1Character(): void {
    if (!this.player1 || !(this.player1 instanceof Player1)) return;

    // Get the selected character type and update the player's asset
    const selectedType = getSelectedCharacter();
    this.player1.setCharacterType(selectedType);
    this.guide?.become(getGuide(this.mode, selectedType));
  }
}
