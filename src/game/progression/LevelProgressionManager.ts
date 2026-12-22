/**
 * Manages level progression using AppWrite database
 * Tracks the furthest level the player has reached for each game mode
 */

import {
  DatabaseService,
  AuthStateManager,
  type LevelProgressionRecord,
} from '@game/services';

export type GameMode = 'html' | 'css';

interface ModeProgress {
  currentLevel: number;
}

interface ProgressionData {
  html: ModeProgress;
  css: ModeProgress;
}

type CompletedLevel = Omit<
  LevelProgressionRecord,
  '$id' | '$createdAt' | '$updatedAt' | 'userEmail'
>;

/** What this browser remembers, for when the database cannot be reached */
interface LocalProgress {
  levels: Record<GameMode, number>;
  /** The mode that was played last */
  mode?: GameMode;
  unsaved: CompletedLevel[];
}

const MODES: GameMode[] = ['html', 'css'];
const STORAGE_KEY_PREFIX = 'markup-mischief:progress:';

export class LevelProgressionManager {
  private static instance: LevelProgressionManager;
  private data: ProgressionData;
  private currentMode: GameMode = 'html'; // Default mode
  private currentLevelStartTime: Date | null = null;
  private unsaved: CompletedLevel[] = [];
  private _unsavedCount = 0;
  private _isLoaded = false;
  /** Whose progress this is */
  private userId: string | undefined;
  private lastChange: Promise<unknown> = Promise.resolve();

  private constructor() {
    this.data = {
      html: { currentLevel: 1 },
      css: { currentLevel: 1 },
    };
    // Data will be loaded asynchronously via initialize()
  }

  /**
   * Get the singleton instance
   */
  public static getInstance(): LevelProgressionManager {
    if (!LevelProgressionManager.instance) {
      LevelProgressionManager.instance = new LevelProgressionManager();
    }
    return LevelProgressionManager.instance;
  }

  /**
   * Initialize progression data from database
   * Must be called after authentication
   */
  public async initialize(): Promise<void> {
    if (!AuthStateManager.isAuthenticated || !AuthStateManager.userEmail) {
      console.warn('Cannot initialize progression: user not authenticated');
      return;
    }

    const userEmail = AuthStateManager.userEmail;
    const local = this.readLocal();
    this.unsaved = local?.unsaved ?? [];
    this._unsavedCount = 0; // Not tried yet for this player
    this._isLoaded = false;
    this.userId = AuthStateManager.currentUser?.$id;
    this.currentMode = MODES.find(mode => mode === local?.mode) ?? 'html';
    this.data = {
      html: { currentLevel: local?.levels.html ?? 1 },
      css: { currentLevel: local?.levels.css ?? 1 },
    };

    try {
      await this.inOrder(() => this.saveUnsaved(userEmail));

      for (const mode of MODES) {
        const saved = await DatabaseService.getHighestLevelForMode(
          userEmail,
          mode
        );
        const unsaved = this.unsaved
          .filter(record => record.mode === mode)
          .map(record => record.level);
        this.data[mode].currentLevel = Math.max(saved, ...unsaved) + 1;
      }
      this._isLoaded = true;
      this.writeLocal();
    } catch (error) {
      console.error('Failed to initialize progression data:', error);
    }
  }

  /** Saves and resets run one after another, never at the same time */
  private inOrder<T>(change: () => Promise<T>): Promise<T> {
    const result = this.lastChange.then(change);
    this.lastChange = result.catch(() => undefined);
    return result;
  }

  /** Tries to save every completed level that is not in the database yet */
  private async saveUnsaved(userEmail: string): Promise<void> {
    for (const record of [...this.unsaved]) {
      try {
        await DatabaseService.createLevelRecord({ ...record, userEmail });
        this.unsaved = this.unsaved.filter(other => other !== record);
        this.writeLocal();
      } catch (error) {
        console.error('Failed to save progress, will try again later:', error);
      }
    }
    this._unsavedCount = this.unsaved.length;
  }

  /** Whether the progress is from the database, not only from this browser */
  public get isLoaded(): boolean {
    return this._isLoaded;
  }

  /** How many completed levels could not be saved when it was last tried */
  public get unsavedCount(): number {
    return this._unsavedCount;
  }

  /** Waits for levels that are being saved, and tries again what failed */
  public async saveAgain(): Promise<void> {
    const { userEmail } = AuthStateManager;
    if (userEmail && this.unsaved.length > 0) {
      await this.inOrder(() => this.saveUnsaved(userEmail));
    }
  }

  private get storageKey(): string {
    return STORAGE_KEY_PREFIX + AuthStateManager.currentUser?.$id;
  }

  private readLocal(): LocalProgress | undefined {
    try {
      const stored = localStorage.getItem(this.storageKey);
      return stored ? (JSON.parse(stored) as LocalProgress) : undefined;
    } catch {
      return undefined;
    }
  }

  private writeLocal(): void {
    const progress: LocalProgress = {
      levels: {
        html: this.data.html.currentLevel,
        css: this.data.css.currentLevel,
      },
      mode: this.currentMode,
      unsaved: this.unsaved,
    };
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(progress));
    } catch {
      // Storage can be full or turned off; the database still has the progress
    }
  }

  /**
   * Set the current game mode (html or css)
   */
  public setMode(mode: GameMode): void {
    this.currentMode = mode;
    // Before the progress is there, this would replace it with nothing
    if (this.userId && this.userId === AuthStateManager.currentUser?.$id) {
      this.writeLocal();
    }
  }

  /**
   * Get the current game mode
   */
  public getMode(): GameMode {
    return this.currentMode;
  }

  /**
   * Get the current level (furthest reached) for the active mode
   */
  public getCurrentLevel(): number {
    return this.data[this.currentMode].currentLevel;
  }

  /**
   * Get the current level for a specific mode
   */
  public getCurrentLevelForMode(mode: GameMode): number {
    return this.data[mode].currentLevel;
  }

  /**
   * Check if the player has any saved progress for the active mode
   */
  public hasSavedProgress(): boolean {
    return this.data[this.currentMode].currentLevel > 1;
  }

  /**
   * Check if the player has any saved progress for a specific mode
   */
  public hasSavedProgressForMode(mode: GameMode): boolean {
    return this.data[mode].currentLevel > 1;
  }

  /**
   * Start tracking a level (call when level begins)
   */
  public startLevel(): void {
    this.currentLevelStartTime = new Date();
  }

  /**
   * Advance to the next level (called when a level is completed)
   * Creates a database record for the completed level. If that fails the
   * player still advances, and the record is saved together with the next one.
   * Winning an old level again changes nothing and is not recorded.
   */
  public async advanceToNextLevel(
    completedLevel = this.getCurrentLevel()
  ): Promise<void> {
    if (!AuthStateManager.isAuthenticated || !AuthStateManager.userEmail) {
      console.warn('Cannot advance level: user not authenticated');
      return;
    }

    const userEmail = AuthStateManager.userEmail;
    const finishTime = new Date();
    const startTime = this.currentLevelStartTime || finishTime;
    this.currentLevelStartTime = null;

    if (completedLevel >= this.getCurrentLevel()) {
      this.unsaved.push({
        mode: this.currentMode,
        level: completedLevel,
        startTime: startTime.toISOString(),
        finishTime: finishTime.toISOString(),
        isLatestRun: true,
      });
      this.data[this.currentMode].currentLevel = completedLevel + 1;
      this.writeLocal();
    }

    await this.inOrder(() => this.saveUnsaved(userEmail));
  }

  /**
   * Reset progress back to level 1 for the active mode (New Game)
   * Marks all existing records as old (not latest run)
   */
  public async resetProgress(): Promise<boolean> {
    return this.resetProgressForMode(this.currentMode);
  }

  /**
   * Reset progress for a specific mode
   * Marks all existing records as old (not latest run)
   * @returns Whether it worked. If not, the progress is still there.
   */
  public async resetProgressForMode(mode: GameMode): Promise<boolean> {
    if (!AuthStateManager.isAuthenticated || !AuthStateManager.userEmail) {
      console.warn('Cannot reset progress: user not authenticated');
      return false;
    }

    const userEmail = AuthStateManager.userEmail;
    try {
      await this.inOrder(async () => {
        await DatabaseService.markAllRecordsAsOld(userEmail, mode);
        this.unsaved = this.unsaved.filter(record => record.mode !== mode);
        this._unsavedCount = this.unsaved.length;
        this.data[mode] = { currentLevel: 1 };
        this.writeLocal();
      });

      // Reset start time if resetting current mode
      if (mode === this.currentMode) {
        this.currentLevelStartTime = null;
      }
      return true;
    } catch (error) {
      console.error('Failed to reset progress:', error);
      return false;
    }
  }

  /**
   * Set current level directly (useful for testing or skipping)
   */
  public setCurrentLevel(level: number): void {
    if (level < 1) {
      throw new Error('Level must be at least 1');
    }
    this.data[this.currentMode].currentLevel = level;
  }
}
