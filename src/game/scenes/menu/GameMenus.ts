import { Vector, type Scene } from '@engine/core';
import { TickEvent } from '@engine/renderer';
import { LevelProgressionManager, type GameMode } from '@game/progression';
import { AuthStateManager, SettingsService } from '@game/services';
import { DeviceSettings } from '@game/settings';
import { isUprightPhone } from '@game/screen';
import { LEVELS_PER_TREASURE } from '@game/treasure';
import {
  Group,
  ProgressBar,
  RibbonTabs,
  Text,
  type IconName,
  type Tab,
} from '@gui';
import CharacterSelectionManager from '../../CharacterSelectionManager';
import { SETTING_KEYS } from '../../services/appwrite/SettingsService';
import LoginScene from '../auth/LoginScene';
import RegisterScene from '../auth/RegisterScene';
import GameLevelScene, { type LevelState } from '../GameLevelScene';
import LEVELS from '../level/levels.json';
import MenuScene from '../MenuScene';
import type SignScene from '../SignScene';
import { getStory, StoryScene } from '../story';
import { CAPTAIN_LINES } from './captainLines';
import { Island, SpeedCheck, type Place } from './island';
import LevelMap from './LevelMap';
import type { MenuItem, MenuOptions, SingleItem } from './Menu';
import { createCharacterPicture, createSettings } from './settingsItems';

const MODES: GameMode[] = ['html', 'css'];
const NAMES: Record<GameMode, string> = { html: 'HTML', css: 'CSS' };
const LEVELS_OF = { html: LEVELS.htmlLevels, css: LEVELS.cssLevels };
const ALL_LEVELS = MODES.reduce((sum, m) => sum + LEVELS_OF[m].length, 0);

/** Where a level was started, and where leaving it leads to */
type Origin = 'main' | 'map';

const MAX_EMAIL_LENGTH = 40;
/** So that the menu can be shown big on upright phones */
const MAX_EMAIL_LENGTH_ON_PHONES = 22;

/** Email addresses can be longer than a menu is wide */
function shorten(text: string): string {
  const max = isUprightPhone() ? MAX_EMAIL_LENGTH_ON_PHONES : MAX_EMAIL_LENGTH;
  return text.length > max ? `${text.slice(0, max - 3)}...` : text;
}

const countLevels = (count: number, name = '') =>
  `${count} ${name}level${count === 1 ? '' : 's'}`;

const text = (words: string): MenuItem => ({ type: 'text', text: words });
/** Words on a piece of paper */
const note = (...lines: string[]): MenuItem => ({
  type: 'card',
  items: lines.map(text),
});

/** Why no level can be played */
const getClosedText = () =>
  SettingsService.isLoaded
    ? 'The levels are closed right now.'
    : 'Could not reach the server.';

const COLUMN_GAP = 7;

/** A bar for each mode, with everything in columns */
function createProgressTable(done: Record<GameMode, number>): Group {
  const rows = MODES.map(mode => {
    const max = LEVELS_OF[mode].length;
    const name = new Text(NAMES[mode]);
    const count = new Text(`${done[mode]} of ${max}`);
    name.isReadAloud = true;
    count.isReadAloud = true;
    const bar = new ProgressBar(new Vector(), {
      label: `${NAMES[mode]} levels finished`,
      value: done[mode],
      max,
      length: 52,
      color: 'green',
    });
    return { name, bar, count };
  });

  const nameWidth = Math.max(...rows.map(({ name }) => name.width));
  const countWidth = Math.max(...rows.map(({ count }) => count.width));
  const rowHeight = rows[0].name.height + 6;
  const table = new Group(new Vector(), new Vector());
  rows.forEach(({ name, bar, count }, row) => {
    const y = row * rowHeight;
    const barX = nameWidth + COLUMN_GAP;
    name.position = new Vector(nameWidth - name.width, y);
    bar.position = new Vector(
      barX,
      y + Math.round(name.middle - bar.height / 2)
    );
    count.position = new Vector(barX + bar.width + COLUMN_GAP, y);
    [name, bar, count].forEach(element => table.addChild(element));
  });
  table.setSize(
    new Vector(
      nameWidth + rows[0].bar.width + countWidth + 2 * COLUMN_GAP,
      rowHeight * (rows.length - 1) + rows[0].name.height
    )
  );
  return table;
}

/** All menus outside of the levels, and the ways between them */
export class GameMenus {
  private readonly progression = LevelProgressionManager.getInstance();
  /** Counts what was shown, to notice when the player has moved on */
  private page = 0;
  /** Behind the menus in story mode, if the computer is fast enough */
  private island: Island | undefined;
  private speedCheck = this.createSpeedCheck();

  /**
   * @param load Shows a scene. Only levels need physics.
   * @param canHaveLight Whether this computer can show it, on the island
   */
  constructor(
    private readonly load: (scene: Scene, enablePhysics?: boolean) => void,
    private readonly canHaveLight = () => false
  ) {}

  /** Finds out who is here and what the server allows, and shows the start */
  public async start(): Promise<void> {
    await SettingsService.initialize();
    if (SettingsService.isLoaded) {
      DeviceSettings.getInstance().setDefaultPlayStyle(
        await SettingsService.getSetting(SETTING_KEYS.DEFAULT_MODE)
      );
    }
    await AuthStateManager.initialize();
    await this.enter();
  }

  /** The main menu, or the login for those who have to log in first */
  private async enter(): Promise<void> {
    if (AuthStateManager.isAuthenticated) {
      const page = this.page;
      await this.progression.initialize();
      if (page === this.page) {
        await this.openMain();
      }
    } else {
      await this.openLogin();
    }
  }

  private countFinished(): Record<GameMode, number> {
    // Before logging in, nobody knows who it is
    const count = (mode: GameMode) =>
      AuthStateManager.isAuthenticated ? this.nextLevel(mode) - 1 : 0;
    return { html: count('html'), css: count('css') };
  }

  /** In story mode, unless the computer is too slow */
  private get hasScenery(): boolean {
    const { playStyle, isSceneryTooSlow } = DeviceSettings.getInstance();
    return playStyle === 'story' && !isSceneryTooSlow;
  }

  /** @param line What the captain says next to it */
  private show(scene: SignScene, place: Place, line: string): void {
    if (this.hasScenery) {
      this.island ??= this.createIsland();
      this.island.finished = this.countFinished();
      scene.standOn(this.island, place, line);
    } else {
      this.leaveIsland();
    }
    this.page += 1;
    this.load(scene, false);
  }

  private showMenu(
    place: Place,
    line: string,
    items: MenuItem[],
    options: MenuOptions = {}
  ): void {
    this.show(new MenuScene(items, options), place, line);
  }

  private createIsland(): Island {
    const island = new Island(place => this.visit(place));
    island.on(TickEvent, ({ currentTime }) => {
      // Only the light may be slow. It has its own check, and when that turns
      // it off, the island is measured without it.
      if (this.canHaveLight() && DeviceSettings.getInstance().hasLight) {
        this.speedCheck.pause();
      } else {
        this.speedCheck.onFrame(currentTime);
      }
    });
    return island;
  }

  private createSpeedCheck(): SpeedCheck {
    return new SpeedCheck(() => {
      DeviceSettings.getInstance().isSceneryTooSlow = true;
      // The menu stays as it is. The next one has a plain background.
      this.island?.hideScenery();
      this.island = undefined;
    });
  }

  private leaveIsland(): void {
    this.island?.leave();
    this.speedCheck.pause();
  }

  /** A click on a sign that can be seen from another one */
  private visit(place: Place): void {
    if (!AuthStateManager.isAuthenticated) return;
    const actions: Partial<Record<Place, () => void>> = {
      beach: () => void this.openMain(),
      hill: () => void this.openMap(),
      settings: () => this.openSettings(() => void this.openMain()),
      profile: () => this.openProfile(),
    };
    actions[place]?.();
  }

  private async openLogin(email = ''): Promise<void> {
    const canRegister = await SettingsService.isRegistrationEnabled();
    const scene: LoginScene = new LoginScene({
      email,
      onLoginSuccess: () => this.enter(),
      onRegisterRequest: canRegister
        ? () => this.openRegister(scene.email)
        : undefined,
      onSettings: () =>
        this.openSettings(() => void this.openLogin(scene.email)),
    });
    this.show(scene, 'jetty', CAPTAIN_LINES.login);
  }

  private openRegister(email: string): void {
    const goBack = () => void this.openLogin(scene.email);
    const scene: RegisterScene = new RegisterScene({
      email,
      onRegisterSuccess: () => this.enter(),
      onLoginRequest: goBack,
    });
    this.show(scene, 'jetty', CAPTAIN_LINES.register);
  }

  private nextLevel(mode: GameMode): number {
    return this.progression.getCurrentLevelForMode(mode);
  }

  private canPlay(mode: GameMode): boolean {
    return this.nextLevel(mode) <= LEVELS_OF[mode].length;
  }

  /** @param message Something that just happened */
  private async openMain(message?: string): Promise<void> {
    const { progression } = this;
    const { unsavedCount } = progression;
    const isOpen = await SettingsService.isPlayEnabled();

    const items: MenuItem[] = message ? [note(message)] : [];
    if (isOpen) {
      items.push(...this.createPlayItems());
    } else {
      items.push(note(getClosedText()), {
        type: 'button',
        label: SettingsService.isLoaded ? 'Check again' : 'Try again',
        icon: 'hourglass',
        look: 'main',
        autofocus: true,
        action: () => void this.retry(() => SettingsService.refreshAll()),
      });
    }
    items.push(note(shorten(AuthStateManager.userEmail ?? '')));

    const canPlay = MODES.some(mode => this.canPlay(mode));
    const tile = (
      label: string,
      icon: IconName,
      action: () => void,
      autofocus = false
    ) =>
      ({
        type: 'button',
        look: 'tile',
        variant: 'secondary',
        label,
        icon,
        action,
        autofocus,
      }) as const;
    const tiles = [
      tile('Map', 'levels', () => void this.openMap(), isOpen && !canPlay),
      tile('Settings', 'settings', () =>
        this.openSettings(() => void this.openMain())
      ),
      tile('Profile', 'trophy', () => this.openProfile()),
    ];
    this.showMenu('beach', this.chooseLine(isOpen, canPlay, 'main'), items, {
      paper: 'none',
      second: isUprightPhone()
        ? { items: [{ type: 'row', items: tiles }], place: 'below' }
        : { items: tiles, place: 'right' },
      ways: [
        {
          label: 'Log out',
          action: () =>
            void this.logOut('beach', error => this.openMain(error)),
        },
      ],
    });

    // Only now it is certain whether the last win could be saved
    await this.retry(() => progression.saveAgain(), unsavedCount);
  }

  private chooseLine(
    isOpen: boolean,
    canPlay: boolean,
    usual: 'main' | 'map'
  ): string {
    const line = !isOpen ? 'closed' : canPlay ? usual : 'finished';
    return CAPTAIN_LINES[line];
  }

  /**
   * Does something slow and then shows the main menu again, unless the player
   * has opened something else meanwhile.
   * @param shownCount Only if another number of levels is not saved now
   */
  private async retry(
    action: () => Promise<void>,
    shownCount?: number
  ): Promise<void> {
    const page = this.page;
    await action();
    if (page === this.page && this.progression.unsavedCount !== shownCount) {
      await this.openMain();
    }
  }

  private createPlayItems(): MenuItem[] {
    const { progression } = this;
    const last = progression.getMode();
    // A finished mode has nothing to continue
    const modes = [...MODES]
      .sort((a, b) => Number(b === last) - Number(a === last))
      .filter(mode => this.canPlay(mode));
    const { isLoaded, unsavedCount } = progression;
    const items: MenuItem[] = [];

    if (!isLoaded) {
      items.push(
        note(
          'Could not load your progress.',
          'This is what this computer remembers:'
        ),
        {
          type: 'button',
          label: 'Try again',
          autofocus: true,
          action: () => void this.retry(() => progression.initialize()),
        }
      );
    } else if (unsavedCount > 0) {
      items.push(
        note(
          `${countLevels(unsavedCount)} ${unsavedCount === 1 ? 'is' : 'are'} not saved yet. Will try again.`
        )
      );
    }
    if (modes.length === 0) {
      items.push(note(`All ${ALL_LEVELS} levels finished!`));
    }

    modes.forEach((mode, i) => {
      const level = this.nextLevel(mode);
      const name = `${NAMES[mode]} level ${level}`;
      const isMain = i === 0 && isLoaded;
      const isStart = level === 1;
      const start = `Start ${NAMES[mode]}`;
      items.push({
        type: 'button',
        ...(isMain
          ? {
              label: isStart ? start : 'Continue',
              detail: isStart ? undefined : name,
              look: 'main',
            }
          : {
              label: isStart ? start : i === 0 ? `Continue - ${name}` : name,
              variant: 'secondary',
            }),
        icon: 'play',
        autofocus: isMain,
        action: () => this.play(mode, level, 'main'),
      });
    });
    return items;
  }

  /** @param isTabFocused After choosing another mode, to choose again */
  private async openMap(
    mode = this.progression.getMode(),
    isTabFocused = false
  ): Promise<void> {
    const isOpen = await SettingsService.isPlayEnabled();
    const createTab = (value: GameMode): Tab<GameMode> => ({
      value,
      label: `${NAMES[value]} ${this.nextLevel(value) - 1}/${LEVELS_OF[value].length}`,
    });
    const tabs = new RibbonTabs(
      new Vector(),
      [createTab('html'), createTab('css')],
      mode,
      value => void this.openMap(value, true)
    );
    const map = new LevelMap({
      mode,
      levels: LEVELS_OF[mode].length,
      next: this.nextLevel(mode),
      isClosed: !isOpen,
      isPlain: DeviceSettings.getInstance().playStyle === 'minimal',
      onPlay: level => this.play(mode, level, 'map'),
    });
    this.showMenu(
      'hill',
      this.chooseLine(isOpen, this.canPlay(mode), 'map'),
      [
        ...(isOpen ? [] : [text(getClosedText())]),
        {
          type: 'custom',
          element: tabs,
          autofocus: () =>
            isTabFocused || !map.nextButton
              ? tabs.selectedButton
              : map.nextButton,
        },
        { type: 'custom', element: map },
      ],
      {
        title: 'Map',
        paper: 'map',
        onBack: () => void this.openMain(),
        ways: this.hasStory
          ? [{ label: 'Story', action: () => this.tellStoryAgain(mode) }]
          : undefined,
      }
    );
  }

  /** How many pieces of treasure the player has from a mode */
  private countTreasure(mode: GameMode): number {
    return Math.floor(this.countFinished()[mode] / LEVELS_PER_TREASURE);
  }

  /** It is about the map, so nothing happens before all of it is there */
  private get hasStory(): boolean {
    return this.hasScenery && !this.canPlay('html');
  }

  /** The last scene of a mode. Before the first color that is the grey map. */
  private tellStoryAgain(mode: GameMode): void {
    const colors = this.countTreasure('css');
    if (mode === 'html' || colors === 0) {
      // The first time it was grey, for most players
      this.tellStory('html', 0, mode);
    } else {
      this.tellStory('css', colors, mode);
    }
  }

  /** @param nextMode Which levels the map shows after it */
  private tellStory(mode: GameMode, colors: number, nextMode: GameMode): void {
    this.leaveIsland();
    this.page += 1;
    this.load(
      new StoryScene(getStory(mode, colors), () => void this.openMap(nextMode)),
      false
    );
  }

  /** @param isFound The player has just found a piece of treasure */
  private leaveForMap(mode: GameMode, isFound: boolean): void {
    if (!isFound || !this.hasStory) {
      void this.openMap(mode);
      return;
    }
    // Who has the whole map goes to school next
    const nextMode = this.canPlay('css') ? 'css' : mode;
    this.tellStory(mode, this.countTreasure('css'), nextMode);
  }

  /** @param state Only to go on with the same level in another style */
  private play(
    mode: GameMode,
    levelId: number,
    origin: Origin,
    state?: LevelState
  ): void {
    this.progression.setMode(mode);
    const levels = LEVELS_OF[mode];
    const next = levels[levels.findIndex(({ id }) => id === levelId) + 1];
    const finished = this.nextLevel(mode) - 1;
    const isFound = levelId > finished && levelId % LEVELS_PER_TREASURE === 0;
    this.leaveIsland();
    this.page += 1;
    const scene = new GameLevelScene(mode, levelId, {
      state,
      finished,
      onExit: () =>
        void (origin === 'map' ? this.openMap(mode) : this.openMain()),
      onNext: next && (() => this.play(mode, next.id, origin)),
      // The sign of a level that is won leads there
      onMap: () => this.leaveForMap(mode, isFound),
      onPlayStyleChange: now => {
        this.noticePlayStyle();
        this.play(mode, levelId, origin, now);
      },
    });
    this.load(scene, true);
    if (state) scene.openSettings();
  }

  /** Whoever asks for the island gets it, even if it was slow before */
  private noticePlayStyle(): void {
    DeviceSettings.getInstance().isSceneryTooSlow = false;
    this.speedCheck = this.createSpeedCheck();
  }

  /** @param isPlayStyleFocused After choosing another style, to choose again */
  private openSettings(onBack: () => void, isPlayStyleFocused = false): void {
    const { items, second } = createSettings({
      isNarrow: isUprightPhone(),
      isPlayStyleFocused,
      hasLight: this.hasScenery && this.canHaveLight(),
      onPlayStyleChange: () => {
        this.noticePlayStyle();
        this.openSettings(onBack, true);
      },
    });
    this.showMenu('settings', CAPTAIN_LINES.settings, items, {
      title: 'Settings',
      style: 'yellow',
      paper: 'none',
      second,
      onBack,
    });
  }

  private openProfile(message?: string): void {
    const done = this.countFinished();
    const items: MenuItem[] = message ? [note(message)] : [];
    items.push(note(shorten(AuthStateManager.userEmail ?? '')));

    const table: SingleItem = {
      type: 'card',
      items: [{ type: 'custom', element: createProgressTable(done) }],
    };
    const character =
      CharacterSelectionManager.getInstance().getSelectedCharacterType();
    const portrait: SingleItem = {
      type: 'card',
      items: [{ type: 'custom', element: createCharacterPicture(character) }],
    };
    // Upright phones have no space for it beside the table
    items.push(
      isUprightPhone() ? table : { type: 'row', items: [portrait, table] }
    );

    const started = MODES.filter(mode => done[mode] > 0);
    if (started.length > 0) {
      items.push({
        type: 'row',
        items: started.map(mode => ({
          type: 'button',
          label: `Reset ${NAMES[mode]}`,
          variant: 'secondary',
          action: () => this.askToReset(mode, done[mode]),
        })),
      });
    }

    const line = started.length > 0 ? 'profile' : 'newProfile';
    this.showMenu('profile', CAPTAIN_LINES[line], items, {
      title: 'Profile',
      style: 'yellow',
      paper: 'none',
      onBack: () => void this.openMain(),
      ways: [
        {
          label: 'Log out',
          action: () =>
            void this.logOut('profile', error => this.openProfile(error)),
        },
      ],
    });
  }

  /** Asks before something is lost. The safe answer is the one for Enter. */
  private ask(
    place: Place,
    title: string,
    lines: string[],
    confirmLabel: string,
    onConfirm: () => void,
    onCancel: () => void
  ): void {
    this.showMenu(
      place,
      CAPTAIN_LINES.confirm,
      [
        note(...lines),
        {
          type: 'row',
          items: [
            {
              type: 'button',
              label: 'Cancel',
              icon: 'left',
              autofocus: true,
              action: onCancel,
            },
            {
              type: 'button',
              label: confirmLabel,
              icon: 'close',
              variant: 'danger',
              action: onConfirm,
            },
          ],
        },
      ],
      { title, style: 'yellow', paper: 'none', onBack: onCancel }
    );
  }

  private askToReset(mode: GameMode, done: number): void {
    this.ask(
      'profile',
      'Start over',
      [
        `You finished ${countLevels(done, `${NAMES[mode]} `)}.`,
        'Going back to level 1 cannot be undone.',
      ],
      `Reset ${NAMES[mode]}`,
      () => void this.reset(mode),
      () => this.openProfile()
    );
  }

  private async reset(mode: GameMode): Promise<void> {
    const page = this.page;
    const success = await this.progression.resetProgressForMode(mode);
    if (page === this.page) {
      this.openProfile(
        success
          ? `${NAMES[mode]} starts at level 1 again.`
          : 'Could not reset. Please try again'
      );
    }
  }

  /** @param onStay Shows the menu again, with the reason if there is one */
  private async logOut(
    place: Place,
    onStay: (error?: string) => void
  ): Promise<void> {
    const page = this.page;
    // The last win may still be on its way
    await this.progression.saveAgain();
    if (page !== this.page) {
      return;
    }
    const { unsavedCount } = this.progression;
    if (unsavedCount === 0) {
      await this.endSession(onStay);
      return;
    }
    this.ask(
      place,
      'Log out',
      [
        `${countLevels(unsavedCount)} ${unsavedCount === 1 ? 'is' : 'are'} not saved yet.`,
        'They stay on this computer until you log in.',
      ],
      'Log out',
      () => void this.endSession(onStay),
      () => onStay()
    );
  }

  private async endSession(onStay: (error?: string) => void): Promise<void> {
    const { success } = await AuthStateManager.logout();
    if (!success) {
      onStay('Could not log out. Please try again');
      return;
    }
    DeviceSettings.getInstance().forgetPlayStyle();
    await this.openLogin();
  }
}
