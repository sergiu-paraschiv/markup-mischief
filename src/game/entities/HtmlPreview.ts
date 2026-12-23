import { drawHTML } from 'rasterizehtml';
import { Vector } from '@engine/core';
import { Node2D } from '@engine/elements';

const PICTURE = '/sample-img.png';

/**
 * WebKit of 2020 says that a page is ready to be drawn when the pictures in it
 * may still be missing, and nothing tells when they arrive. So pages with a
 * picture have a second, tiny one below the part that is shown. All of them
 * arrive together, and until then this one is magenta, which has no green.
 * It costs some milliseconds, so other browsers go without.
 */
const picturesMayArriveLate = () => navigator.vendor.startsWith('Apple');
const MARK_SIZE = 4;
const MARK_CSS = (top: number) => `
            html::after {
              content: '';
              position: absolute;
              left: 0;
              top: ${top}px;
              width: ${MARK_SIZE}px;
              height: ${MARK_SIZE}px;
              z-index: 2147483647;
              background: #ff00ff url("${PICTURE}");
            }`;
const WAIT_MS = 20;
const MAX_WAITS = 100;

export default class HtmlPreview extends Node2D {
  private _size: Vector;
  private htmlContent: string;
  private cssContent: string;
  private previewCanvas: HTMLCanvasElement;
  private context: CanvasRenderingContext2D;
  /** Counts up, so that a drawing knows when a newer one has replaced it */
  private drawing = 0;

  constructor(position: Vector, size: Vector, html: string, css = '') {
    super();
    this._size = size;
    this.position = position;
    this.htmlContent = html;
    this.cssContent = css;

    this.previewCanvas = document.createElement('canvas');

    // Set internal canvas resolution (4x for high-res rendering)
    this.previewCanvas.width = this.width * 4;
    this.previewCanvas.height = this.height * 4;

    // Set display size to match Node2D dimensions
    this.previewCanvas.style.width = this.width + 'px';
    this.previewCanvas.style.height = this.height + 'px';

    // Make canvas transparent and remove borders
    this.previewCanvas.style.background = 'transparent';
    this.previewCanvas.style.border = 'none';

    this.previewCanvas.style.pointerEvents = 'none';
    this.previewCanvas.style.imageRendering = 'crisp-edges';

    const context = this.previewCanvas.getContext('2d');
    if (!context) {
      throw new Error('Could not obtain off-screen canvas context');
    }
    this.context = context;
    this.attachedDOM = this.previewCanvas;

    // Trigger initial render
    this.renderHtml();
  }

  public async renderHtml(): Promise<void> {
    const drawing = ++this.drawing;
    const { width, height } = this.previewCanvas;

    const finalHTML = this.htmlContent.replace(
      /<img\/>/g,
      `<img src="${PICTURE}" />`
    );
    const hasMark = finalHTML.includes(PICTURE) && picturesMayArriveLate();

    // Wrap HTML in a minimal document with basic styling
    // Scale all dimensions by 4x to match internal canvas resolution
    const scale = 4;

    const scaledCSS = this.cssContent
      .replace(/: 50px;/g, ': 61px;')
      .replace(/: 40px;/g, ': 51px;')
      .replace(/: 30px;/g, ': 41px;')
      .replace(/: 20px;/g, ': 31px;')
      .replace(/: 10px;/g, ': 21px;');

    const wrappedHtml = `
      <!DOCTYPE html>
      <html>
        <head>
          <style>
            body {
              margin: ${16 * scale}px;
              font-family: Arial, sans-serif;
              font-size: ${20 * scale}px;
              line-height: 1.4;
              height: 700px;
            }

            img {
              width: ${50 * scale}px;
              height: ${50 * scale}px;
              border: ${2 * scale}px solid #000000;
            }

            ul, ol {
              padding-left: ${40 * scale}px;
            }

            a {
              color: blue;
              text-decoration: underline;
            }
            
            a img {
             border-color: blue;
            }
            
            button {
              font-size: ${20 * scale}px;
              line-height: 1.4;
            }

            /* Thinner lines can vanish when the page is shown smaller */
            hr, button {
              border-width: ${scale}px;
            }

            ${hasMark ? MARK_CSS(height) : ''}

            /* User-provided CSS. Last, because it may lack closing braces. */
            ${scaledCSS}
          </style>
        </head>
        <body>${finalHTML}</body>
      </html>
    `;

    let image: HTMLImageElement | undefined;
    try {
      // Not drawn on the preview itself: it may not be ready, or outdated
      const probe = document.createElement('canvas');
      probe.width = probe.height = 1;
      const result = await drawHTML(wrappedHtml, probe, {
        width,
        height: hasMark ? height + MARK_SIZE : height,
        executeJs: false,
      });
      image = result.image;

      // A picture that could not be loaded never arrives
      if (hasMark && result.errors.length === 0) {
        for (let i = 0; i < MAX_WAITS; i++) {
          if (drawing !== this.drawing || this.hasArrived(image, probe)) break;
          await new Promise(resolve => setTimeout(resolve, WAIT_MS));
        }
      }
    } catch (error) {
      console.error('Error rendering HTML with rasterizehtml:', error);
    }

    if (drawing !== this.drawing) return;
    // The old content stays until here, so nothing flickers
    this.context.clearRect(0, 0, width, height);
    if (image) {
      this.context.drawImage(image, 0, 0);
    }
  }

  /** Whether the pictures in the page are there, see MARK_CSS */
  private hasArrived(page: HTMLImageElement, probe: HTMLCanvasElement) {
    const context = probe.getContext('2d')!;
    context.clearRect(0, 0, 1, 1);
    context.drawImage(page, 0, -this.previewCanvas.height);
    try {
      return context.getImageData(0, 0, 1, 1).data[1] > 0;
    } catch {
      return true; // This browser does not let us look
    }
  }

  public setHtml(html: string, css = ''): void {
    if (this.htmlContent !== html || this.cssContent !== css) {
      this.htmlContent = html;
      this.cssContent = css;
      this.renderHtml();
    }
  }

  override get width() {
    return this._size.width;
  }

  override get height() {
    return this._size.height;
  }
}
