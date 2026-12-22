import {
  AfterViewInit,
  Component,
  ElementRef,
  HostListener,
  signal,
  ViewChild,
} from '@angular/core';
import { GlobalContext, Scene, Vector } from '@engine/core';
import { AssetsLoader } from '@engine/loaders';
import { CanvasRenderer } from '@engine/renderer';
import { DeviceDetection } from '@engine/utils';
import { getUiScale, Magnifier } from '@gui';
import { DeviceSettings, type FontStyle } from '@game/settings';
import {
  arrange,
  PAGES,
  SAMPLE_SIZE,
  SAMPLES,
  type Page,
  type Sample,
} from '../gallery';

import ASSETS from '../assets.json';

type Device = 'computer' | 'phone';

const FPS = 60;
/** How wide the screen of each device is */
const WIDTHS: Record<Device, number> = { computer: 400, phone: 390 };
const SAMPLE_ZOOM = 3;

/** Shows the controls of the GUI library, one page at a time */
@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements AfterViewInit {
  @ViewChild('stage') stage!: ElementRef<HTMLElement>;
  @ViewChild('canvas') canvas!: ElementRef<HTMLCanvasElement>;

  protected readonly pages = PAGES;
  protected readonly samples = SAMPLES;
  protected readonly fonts: FontStyle[] = ['pixel', 'crisp'];
  protected readonly devices: Device[] = ['computer', 'phone'];
  protected readonly zooms = [1, 2, 3];

  protected readonly page = signal<Page>(PAGES[0]);
  protected readonly sample = signal<Sample | undefined>(undefined);
  protected readonly font = signal(DeviceSettings.getInstance().font);
  protected readonly device = signal<Device>('computer');
  protected readonly zoom = signal(2);
  protected readonly message = signal('');
  protected readonly isLoading = signal(true);
  protected readonly showsOriginal = signal(false);
  protected readonly sampleSize = SAMPLE_SIZE * SAMPLE_ZOOM;

  private renderer?: CanvasRenderer;

  async ngAfterViewInit(): Promise<void> {
    this.renderer = new CanvasRenderer(
      this.canvas.nativeElement,
      this.stage.nativeElement,
      1
    );
    const loader = new AssetsLoader();
    await loader.init(ASSETS.dynamic, ASSETS.chars);
    GlobalContext.set('assets', loader.assets);
    GlobalContext.set('chars', loader.chars);
    this.isLoading.set(false);
    this.openFromAddress();
    this.renderer.start(FPS);
  }

  /** The address names the page, so that it can be reloaded and linked to */
  @HostListener('window:hashchange')
  protected openFromAddress(): void {
    const id = location.hash.slice(1);
    this.sample.set(SAMPLES.find(sample => sample.id === id));
    this.page.set(PAGES.find(page => page.id === id) ?? PAGES[0]);
    this.message.set('');
    this.show();
  }

  protected get openId(): string {
    return (this.sample() ?? this.page()).id;
  }

  protected setFont(font: FontStyle): void {
    DeviceSettings.getInstance().font = font;
    this.font.set(font);
    this.show();
  }

  protected setDevice(device: Device): void {
    this.device.set(device);
    this.zoom.set(device === 'phone' ? 1 : 2);
    this.show();
  }

  protected setZoom(zoom: number): void {
    this.zoom.set(zoom);
    this.show();
  }

  private show(): void {
    if (!this.renderer || this.isLoading()) {
      return;
    }
    const sample = this.sample();
    const log = (message: string) => this.message.set(message);
    // The samples only make sense at the size of the screenshots
    const isPhone = this.device() === 'phone' && !sample;
    GlobalContext.set('deviceInfo', {
      ...DeviceDetection.getDeviceInfo(),
      isMobile: isPhone,
    });

    const zoom = sample ? SAMPLE_ZOOM : this.zoom();
    this.renderer.setZoom(zoom);
    if (sample) {
      this.renderer.setViewport(new Vector(SAMPLE_SIZE, SAMPLE_SIZE));
      this.renderer.setRootElement(new Scene([sample.build(log)]));
      return;
    }
    const width = WIDTHS[this.device()];
    const scale = getUiScale();
    const { page, height } = arrange(this.page().build(log), width / scale);
    this.renderer.setViewport(new Vector(width, height * scale));
    this.renderer.setRootElement(new Scene([new Magnifier(page, scale)]));
  }
}
