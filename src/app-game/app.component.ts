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
import { GameLight } from '@game/light';
import {
  GameLevelScene,
  GameMenus,
  LoadingScene,
  SignScene,
  StoryScene,
} from '@game/scenes';
import {
  fitScreen,
  getFocus,
  getRoomAbove,
  startsWithTouch,
} from '@game/screen';
import { TouchControlsComponent } from './touch-controls.component';

import ASSETS from '../assets.json';
import InputDevice from '../engine/input/InputDevice';

/** With two lines, and the space above it */
const TURN_HINT_HEIGHT = 56;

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
  /**
   * Browsers scroll to what gets the focus, even on the way over the island.
   * On phones that is needed while typing: the keyboard covers half the screen.
   */
  private readonly onScroll = () => {
    const element = this.gameElement?.nativeElement;
    const isTyping =
      this.usesTouch && document.activeElement instanceof HTMLInputElement;
    if (element && !isTyping) {
      element.scrollLeft = 0;
      element.scrollTop = 0;
    }
  };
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

    this.usesTouch = startsWithTouch();

    const light = new GameLight(this.renderer);
    engine.on(SceneLoadedEvent, event => {
      if (event instanceof SceneLoadedEvent) {
        this.scene = event.scene;
        this.fitToScreen();
        light.enter(event.scene);
      }
    });
    window.addEventListener('resize', this.onResize);
    gameElement.addEventListener('scroll', this.onScroll);
    window.addEventListener('touchstart', this.onTouch, { passive: true });
    this.fitToScreen();

    engine.start(60, 60);

    const loadingScene = new LoadingScene(ASSETS.loading);
    engine.loadScene(loadingScene);

    await loadingScene.run();
    await loadingScene.loadAssets(ASSETS.dynamic, ASSETS.chars);

    const menus = new GameMenus(
      (scene, enablePhysics) => engine.loadScene(scene, enablePhysics),
      () => light.isPossible
    );
    await menus.start();
  }

  ngOnDestroy(): void {
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('touchstart', this.onTouch);
    this.gameElement?.nativeElement.removeEventListener(
      'scroll',
      this.onScroll
    );
  }

  /** Runs for every new scene and every change of the window */
  private fitToScreen(): void {
    const gameElement = this.gameElement?.nativeElement;
    const canvasElement = this.canvasElement?.nativeElement;
    if (!this.renderer || !gameElement || !canvasElement) return;

    const { clientWidth: width, clientHeight: height } = gameElement;
    if (width === 0 || height === 0) return;

    const isLevel = this.scene instanceof GameLevelScene;
    if (
      this.scene instanceof GameLevelScene ||
      this.scene instanceof StoryScene
    ) {
      this.scene.adaptToScreen();
    }
    const focus = getFocus(this.scene, this.viewport);
    const fit = fitScreen({ width, height }, focus, {
      touch: isLevel && this.usesTouch,
      maxZoom: isLevel ? undefined : 3,
      wholePixels: !isLevel,
      devicePixelRatio: window.devicePixelRatio,
    });

    const { canvas, view, zoom, touchButtons } = fit;

    this.renderer.setZoom(zoom);
    this.renderer.setDevicePixelRatio(window.devicePixelRatio);
    this.renderer.setViewport(
      new Vector(view.width, view.height),
      new Vector(view.x, view.y)
    );
    if (this.scene instanceof SignScene) {
      this.scene.visibleArea = view;
    }
    canvasElement.style.left = `${canvas.x}px`;
    canvasElement.style.top = `${canvas.y}px`;

    const isTooSmall = touchButtons.length > 0 && height > width && zoom < 0.7;
    // It must not cover the board or a balloon
    const hasRoom = getRoomAbove(fit, focus) >= TURN_HINT_HEIGHT;
    this.touchControlsComponent?.show(touchButtons, isTooSmall && hasRoom);
  }
}
