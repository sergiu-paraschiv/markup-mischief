import {
  Component,
  AfterViewInit,
  ViewChild,
  ElementRef,
  OnDestroy,
} from '@angular/core';
import { Engine, SceneLoadedEvent } from '@engine';
import { GlobalContext, Scene, Vector } from '@engine/core';
import { Keyboard, Mouse, TouchButton } from '@engine/input';
import { CanvasRenderer } from '@engine/renderer';
import { PhysicsSimulation } from '@engine/physics';
import { DeviceDetection } from '@engine/utils';
// import { Debugger } from '@debugger';
import {
  LoadingScene,
  MainMenuScene,
  GameLevelScene,
  LEVELS,
  type MenuItem,
  LoginScene,
  RegisterScene,
  SettingsMenus,
  createResetScene,
} from '@game/scenes';
import { LevelProgressionManager, GameMode } from '@game/progression';
import { AuthStateManager, SettingsService } from '@game/services';
import { fitScreen, getFocus } from '@game/screen';
import { TouchControlsComponent } from './touch-controls.component';

import ASSETS from '../assets.json';
import InputDevice from '../engine/input/InputDevice';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [TouchControlsComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements AfterViewInit, OnDestroy {
  @ViewChild('game') gameElement: ElementRef<HTMLElement> | undefined;
  @ViewChild('canvas') canvasElement: ElementRef<HTMLCanvasElement> | undefined;
  @ViewChild('touchControls') touchControlsComponent:
    | TouchControlsComponent
    | undefined;

  private renderer?: CanvasRenderer;
  private viewport = new Vector(768, 512);
  private scene?: Scene;
  /** Also becomes true when someone touches the screen of a laptop */
  private usesTouch = false;
  private readonly onResize = () => this.fitToScreen();
  private readonly onTouch = () => {
    if (!this.usesTouch) {
      this.usesTouch = true;
      this.fitToScreen();
    }
  };

  constructor() {
    GlobalContext.set('viewport', this.viewport);

    // Detect and store device information
    const deviceInfo = DeviceDetection.getDeviceInfo();
    GlobalContext.set('deviceInfo', deviceInfo);

    console.log('Device detection:', {
      isMobile: deviceInfo.isMobile,
      isTablet: deviceInfo.isTablet,
      isDesktop: deviceInfo.isDesktop,
      hasTouch: deviceInfo.hasTouch,
      orientation: DeviceDetection.getOrientation(),
      isPWA: DeviceDetection.isPWA(),
    });
  }

  async ngAfterViewInit(): Promise<void> {
    const gameElement = this.gameElement?.nativeElement;
    const canvasElement = this.canvasElement?.nativeElement;
    if (!gameElement) {
      throw new Error('Game element not found!');
    }
    if (!canvasElement) {
      throw new Error('Game canvas not found!');
    }

    this.renderer = new CanvasRenderer(canvasElement, gameElement, 1);

    const touchButton = new TouchButton();
    this.touchControlsComponent?.setCallback((key, pressed) => {
      if (pressed) {
        touchButton.pressKey(key);
      } else {
        touchButton.releaseKey(key);
      }
    });

    const inputDevices: InputDevice[] = [
      touchButton,
      new Keyboard(document.documentElement),
      new Mouse(
        canvasElement,
        this.renderer.globalToLocalPoint.bind(this.renderer)
      ),
    ];

    const engine = new Engine(
      this.viewport,
      this.renderer,
      new PhysicsSimulation(),
      inputDevices
    );

    // const dbgr = new Debugger(gameElement);
    // dbgr.attachTo(engine);
    // dbgr.enableGridLines = true;
    // dbgr.enablePhysicsDebugLines = true;
    // dbgr.enableHoverHighlight = true;
    // dbgr.enableFlexDebugLines = true;
    // dbgr.enableRenderGraph = true;

    this.usesTouch =
      DeviceDetection.isMobilePhone() ||
      DeviceDetection.isTablet() ||
      window.matchMedia('(pointer: coarse)').matches;

    engine.on(SceneLoadedEvent, event => {
      if (event instanceof SceneLoadedEvent) {
        this.scene = event.scene;
        this.fitToScreen();
      }
    });
    window.addEventListener('resize', this.onResize);
    window.addEventListener('touchstart', this.onTouch, { passive: true });
    this.fitToScreen();

    engine.start(60, 60);

    const loadingScene = new LoadingScene(ASSETS.loading);
    engine.loadScene(loadingScene);

    await loadingScene.run();
    await loadingScene.loadAssets(ASSETS.dynamic, ASSETS.chars);

    // Get progression manager
    const progression = LevelProgressionManager.getInstance();

    // Create level selection menu with Continue/New Game for a specific mode
    const createLevelsMenu = (mode: GameMode, message?: string) => {
      // Set the mode in progression manager
      progression.setMode(mode);

      const levelMenuItems: MenuItem[] = [];
      if (message) {
        levelMenuItems.push({ type: 'text', text: message });
      }
      const currentLevel = progression.getCurrentLevel();
      const levels = mode === 'html' ? LEVELS.htmlLevels : LEVELS.cssLevels;
      const totalLevels = levels.length;
      const allLevelsComplete = currentLevel > totalLevels;

      // Show "All Levels Complete" or "Continue" based on progress
      if (allLevelsComplete) {
        levelMenuItems.push({
          type: 'text',
          text: 'All Levels Complete!',
        });
      } else if (progression.hasSavedProgress()) {
        levelMenuItems.push({
          type: 'button',
          label: `Continue - Level ${currentLevel}`,
          autofocus: true,
          action: () => {
            loadLevel(currentLevel, mode);
          },
        });
      }

      // Always show "New Game" (or "Start Game" if no progress)
      levelMenuItems.push({
        type: 'button',
        autofocus: !progression.hasSavedProgress(),
        label: progression.hasSavedProgress() ? 'New Game' : 'Start Game',
        action: () => {
          if (!progression.hasSavedProgress()) {
            loadLevel(1, mode);
            return;
          }
          engine.loadScene(
            createResetScene(
              mode,
              'New Game',
              async () => {
                if (await progression.resetProgress()) {
                  loadLevel(1, mode);
                } else {
                  engine.loadScene(
                    createLevelsMenu(mode, 'Could not reset. Please try again')
                  );
                }
              },
              () => engine.loadScene(createLevelsMenu(mode))
            )
          );
        },
      });

      return new MainMenuScene(levelMenuItems, async () => {
        engine.loadScene(await createMainMenu());
      });
    };

    // Helper function to load a level with proper callbacks
    const loadLevel = (levelId: number, mode: GameMode) => {
      const levels = mode === 'html' ? LEVELS.htmlLevels : LEVELS.cssLevels;
      const currentLevelIndex = levels.findIndex(l => l.id === levelId);
      const hasNextLevel = currentLevelIndex < levels.length - 1;

      engine.loadScene(
        new GameLevelScene(
          mode,
          levelId,
          async () => {
            // onExit: return to main menu
            engine.loadScene(await createMainMenu());
          },
          () => {
            if (hasNextLevel) {
              const nextLevel = levels[currentLevelIndex + 1];
              loadLevel(nextLevel.id, mode);
            } else {
              // Last level completed, return to menu
              engine.loadScene(createLevelsMenu(mode));
            }
          },
          hasNextLevel
        ),
        true
      );
    };

    // Create register scene
    const registerScene = new RegisterScene({
      onRegisterSuccess: async () => {
        console.log('Registration successful!');
        // Initialize progression after successful registration
        await progression.initialize();
        // Recreate main menu to show logout button
        engine.loadScene(await createMainMenu());
      },
      onLoginRequest: () => {
        console.log('Login requested from register');
        engine.loadScene(loginScene);
      },
      onBack: async () => {
        console.log('Back from register');
        engine.loadScene(await createMainMenu());
      },
    });

    // Create login scene
    const loginScene = new LoginScene({
      onLoginSuccess: async () => {
        console.log('Login successful!');
        // Initialize progression after successful login
        await progression.initialize();
        // Recreate main menu to show logout button
        engine.loadScene(await createMainMenu());
      },
      onRegisterRequest: () => {
        console.log('Register requested from login');
        engine.loadScene(registerScene);
      },
      onBack: async () => {
        console.log('Back from login');
        engine.loadScene(await createMainMenu());
      },
    });

    // Helper function to create main menu with dynamic auth buttons
    const createMainMenu = async () => {
      const menuItems: MenuItem[] = [];

      if (AuthStateManager.isAuthenticated) {
        const isPlayEnabled = await SettingsService.isPlayEnabled();

        if (isPlayEnabled) {
          menuItems.push({
            type: 'button',
            label: 'HTML Mode',
            autofocus: true,
            action: () => {
              // Recreate levels menu each time to show current progression state
              engine.loadScene(createLevelsMenu('html'));
            },
          });
          menuItems.push({
            type: 'button',
            label: 'CSS Mode',
            action: () => {
              // Recreate levels menu each time to show current progression state
              engine.loadScene(createLevelsMenu('css'));
            },
          });
        }
      } else {
        // User is not logged in - show login and register buttons
        menuItems.push({
          type: 'button',
          label: 'Login',
          variant: 'primary',
          autofocus: true,
          action: () => {
            engine.loadScene(loginScene);
          },
        });

        // Only show Register button if registration is enabled
        const isRegistrationEnabled =
          await SettingsService.isRegistrationEnabled();
        if (isRegistrationEnabled) {
          menuItems.push({
            type: 'button',
            label: 'Register',
            variant: 'primary',
            action: () => {
              engine.loadScene(registerScene);
            },
          });
        }
      }

      menuItems.push({
        type: 'button',
        label: 'Settings',
        variant: 'secondary',
        action: () => settingsMenus.open(),
      });

      return new MainMenuScene(menuItems, undefined);
    };

    const settingsMenus = new SettingsMenus(
      scene => engine.loadScene(scene),
      async () => engine.loadScene(await createMainMenu())
    );

    // Initialize settings from database
    await SettingsService.initialize();

    // Initialize authentication state (check for existing session)
    await AuthStateManager.initialize();

    // Initialize level progression after authentication
    if (AuthStateManager.isAuthenticated) {
      await progression.initialize();
      console.log(
        'User already logged in:',
        AuthStateManager.currentUser?.email
      );
    } else {
      console.log('No active session');
    }

    // Create and load main menu scene
    // The menu will show logout if authenticated, or login/register if not
    const mainMenuScene = await createMainMenu();

    engine.loadScene(mainMenuScene);
  }

  ngOnDestroy(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('touchstart', this.onTouch);
  }

  /** Runs for every new scene and every change of the window */
  private fitToScreen(): void {
    const gameElement = this.gameElement?.nativeElement;
    const canvasElement = this.canvasElement?.nativeElement;
    if (!this.renderer || !gameElement || !canvasElement) return;

    const { clientWidth: width, clientHeight: height } = gameElement;
    if (width === 0 || height === 0) return;

    const isLevel = this.scene instanceof GameLevelScene;
    const { canvas, view, zoom, touchButtons } = fitScreen(
      { width, height },
      getFocus(this.scene, this.viewport),
      {
        touch: isLevel && this.usesTouch,
        maxZoom: isLevel ? undefined : 3,
        wholePixels: !isLevel,
        devicePixelRatio: window.devicePixelRatio,
      }
    );

    this.renderer.setZoom(zoom);
    this.renderer.setViewport(
      new Vector(view.width, view.height),
      new Vector(view.x, view.y)
    );
    canvasElement.style.left = `${canvas.x}px`;
    canvasElement.style.top = `${canvas.y}px`;

    const isTooSmall = touchButtons.length > 0 && height > width && zoom < 0.7;
    this.touchControlsComponent?.show(touchButtons, isTooSmall);
  }
}
