import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { drawHTML } from 'rasterizehtml';
import { Vector } from '@engine/core';
import { HtmlPreview } from '@game/entities';
import { LEVELS } from '@game/scenes';
import type { LevelData } from '@src/game/scenes/level/LevelData';
import { createPlace } from '@src/game/scenes/level/places';
import { loadGameAssets } from '@tests/helpers/gameAssets';
import { pixelAt } from '@tests/helpers/pixels';

// Real rasterizeHTML by default; single tests replace it to look at the input.
vi.mock('rasterizehtml', { spy: true });
const draw = vi.mocked(drawHTML);
const v = (x: number, y: number) => new Vector(x, y);
const lastHtml = () => draw.mock.lastCall![0];
const result = (image = new Image(), errors: unknown[] = []) =>
  ({ image, errors }) as never;
const stub = () => draw.mockResolvedValue(result());

type Color = [number, number, number];
const RED: Color = [255, 0, 0];
const BLUE: Color = [0, 0, 255];
const MAGENTA: Color = [255, 0, 255];
const WHITE: Color = [255, 255, 255];

/** A drawn page for a preview of 10 by 10, with the mark below what is shown */
function fakePage(color: Color, mark: Color) {
  const canvas = document.createElement('canvas');
  canvas.width = 40;
  canvas.height = 44;
  const paint = (color: Color, mark: Color) => {
    const context = canvas.getContext('2d')!;
    context.fillStyle = `rgb(${color.join()})`;
    context.fillRect(0, 0, 40, 40);
    context.fillStyle = `rgb(${mark.join()})`;
    context.fillRect(0, 40, 4, 4);
  };
  paint(color, mark);
  return { image: canvas as unknown as HTMLImageElement, paint };
}

const useWebKit = () =>
  vi.spyOn(navigator, 'vendor', 'get').mockReturnValue('Apple Computer, Inc.');
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const shown = (preview: HtmlPreview) =>
  pixelAt(preview.attachedDOM as HTMLCanvasElement, 5, 5);

afterEach(() => draw.mockReset());

describe('HtmlPreview', () => {
  it('draws at four times its size, shrunk to fit', () => {
    stub();
    const preview = new HtmlPreview(v(1, 2), v(300, 260), '');
    const canvas = preview.attachedDOM as HTMLCanvasElement;
    expect([canvas.width, canvas.height]).toEqual([1200, 1040]);
    expect([canvas.style.width, canvas.style.height]).toEqual([
      '300px',
      '260px',
    ]);
    expect(preview.position).toEqual(v(1, 2));
    expect(preview.size).toEqual(v(300, 260));
    expect(draw.mock.lastCall![2]).toEqual({
      width: 1200,
      height: 1040,
      executeJs: false,
    });
  });

  it('puts the HTML in the body, with a real picture for <img/>', () => {
    stub();
    new HtmlPreview(v(0, 0), v(10, 10), '<p> <img/> </p> <img/>');
    expect(lastHtml()).toContain(
      '<body><p> <img src="/sample-img.png" /> </p> <img src="/sample-img.png" /></body>'
    );
  });

  it('has room for the solution of every level', async () => {
    stub();
    const page = document.createElement('iframe');
    document.body.appendChild(page);
    await loadGameAssets();
    const levels = [...LEVELS.htmlLevels, ...LEVELS.cssLevels];
    const tooBig: string[] = [];
    expect(levels).toHaveLength(100);

    for (const level of levels) {
      const css = (level as LevelData).css?.tags.join(' ') ?? '';
      // It is drawn four times as big
      const { page: size } = createPlace(
        css ? 'css' : 'html',
        level.id,
        'story'
      );
      const [width, height] = [4 * size.width, 4 * size.height];
      page.style.cssText = `width: ${width}px; height: ${height}px; border: 0`;
      new HtmlPreview(v(0, 0), size, level.html.tags.join(' '), css);
      const doc = page.contentDocument!;
      doc.open();
      doc.write(lastHtml());
      doc.close();

      const boxes: { left: number; right: number; bottom: number }[] = [];
      const range = doc.createRange();
      const texts = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        if (texts.currentNode.textContent!.trim()) {
          range.selectNodeContents(texts.currentNode);
          boxes.push(...range.getClientRects());
        }
      }
      doc
        .querySelectorAll('img, button')
        .forEach(e => boxes.push(...e.getClientRects()));
      doc.querySelectorAll('li').forEach(li => {
        // The number or bullet is left of the box
        const { left, right, bottom } = li.getBoundingClientRect();
        const { fontSize } = page.contentWindow!.getComputedStyle(li);
        boxes.push({ left: left - 1.5 * parseFloat(fontSize), right, bottom });
      });

      const fits = boxes.every(
        ({ left, right, bottom }) =>
          left > 0 && right < width && bottom < height
      );
      if (boxes.length === 0 || !fits) {
        tooBig.push(`${css && 'CSS '}${level.id} ${level.name}`);
      }
    }
    expect(tooBig).toEqual([]);
  });

  it('has lines that are still there when it is shrunk', () => {
    stub();
    const page = document.createElement('iframe');
    document.body.appendChild(page);
    new HtmlPreview(v(0, 0), v(300, 200), '<hr/> <button> text </button>');
    const doc = page.contentDocument!;
    doc.open();
    doc.write(lastHtml());
    doc.close();
    for (const element of doc.querySelectorAll('hr, button')) {
      const style = page.contentWindow!.getComputedStyle(element);
      // One pixel of the scene: it is drawn four times as big
      expect(style.borderTopWidth).toBe('4px');
      expect(style.borderRightWidth).toBe('4px');
      expect(style.borderTopStyle).not.toBe('none');
    }
    expect(doc.querySelectorAll('hr, button')).toHaveLength(2);
  });

  it('enlarges pixel sizes in the CSS', () => {
    stub();
    new HtmlPreview(
      v(0, 0),
      v(10, 10),
      '',
      'p{ margin: 10px; font-size: 40px; color: red; }'
    );
    expect(lastHtml()).toContain(
      'p{ margin: 21px; font-size: 51px; color: red; }'
    );
  });

  it('draws again only when something changed', () => {
    stub();
    const preview = new HtmlPreview(v(0, 0), v(10, 10), 'a', 'b');
    preview.setHtml('a', 'b');
    expect(draw).toHaveBeenCalledTimes(1);
    preview.setHtml('a', 'c');
    preview.setHtml('d', 'c');
    preview.setHtml('d');
    expect(draw).toHaveBeenCalledTimes(4);
  });

  it('logs drawing errors instead of failing', async () => {
    draw.mockRejectedValue(new Error('broken'));
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    new HtmlPreview(v(0, 0), v(10, 10), '');
    await vi.waitFor(() => expect(error).toHaveBeenCalled());
  });

  it('really renders HTML and CSS to pixels', async () => {
    const preview = new HtmlPreview(
      v(0, 0),
      v(100, 100),
      '<div>x</div>',
      'div{ background: rgb(255, 0, 0); height: 50%; }'
    );
    const canvas = preview.attachedDOM as HTMLCanvasElement;
    await vi.waitFor(
      () => expect(pixelAt(canvas, 300, 80)).toEqual([255, 0, 0, 255]),
      10_000
    );
    expect(pixelAt(canvas, 10, 10)[3]).toBe(0); // the page margin
  });

  it.each(['Google Inc.', 'Apple Computer, Inc.'])(
    'shows the picture, and nothing else, in browsers by %s',
    async vendor => {
      vi.spyOn(navigator, 'vendor', 'get').mockReturnValue(vendor);
      const preview = new HtmlPreview(v(0, 0), v(100, 100), '<img/>');
      const canvas = preview.attachedDOM as HTMLCanvasElement;
      // The bright corner of the picture, inside of its black border. Browsers
      // shrink it a bit differently.
      const corner = [245, 241, 222, 255];
      await vi.waitFor(
        () =>
          pixelAt(canvas, 74, 74).forEach((value, i) =>
            expect(Math.abs(value - corner[i])).toBeLessThan(4)
          ),
        10_000
      );
      expect(pixelAt(canvas, 2, 398)[3]).toBe(0);
      // One more in WebKit. They only arrive together if their address is the same.
      const { svg } = await draw.mock.results[0].value;
      const pictures = String(svg).match(/data:image\/png;base64,[\w+/=]+/g)!;
      expect(pictures).toHaveLength(vendor.startsWith('Apple') ? 2 : 1);
      expect(new Set(pictures).size).toBe(1);
    }
  );

  describe('in WebKit of 2020, where pictures arrive after the page', () => {
    beforeEach(() => void useWebKit());

    it('waits for them, and then shows everything at once', async () => {
      const page = fakePage(BLUE, MAGENTA);
      draw.mockResolvedValue(result(page.image));
      const preview = new HtmlPreview(v(0, 0), v(10, 10), '<img/>');
      await wait(100);
      expect(shown(preview)[3]).toBe(0);
      page.paint(RED, WHITE);
      await vi.waitFor(() => expect(shown(preview)).toEqual([...RED, 255]));
    });

    it('sees them arrive even if the CSS is not complete yet', async () => {
      const css = 'b{ color: red; } a{ color: ';
      const preview = new HtmlPreview(v(0, 0), v(50, 50), '<img/>', css);
      const look = vi.spyOn(CanvasRenderingContext2D.prototype, 'getImageData');
      await vi.waitFor(() => expect(look).toHaveBeenCalled(), 10_000);
      await wait(100);
      // It would look every 20 milliseconds if it was still waiting
      const looks = look.mock.calls.length;
      await wait(100);
      expect(look).toHaveBeenCalledTimes(looks);
      expect(
        pixelAt(preview.attachedDOM as HTMLCanvasElement, 100, 100)[3]
      ).toBe(255);
    });

    it('keeps the old content until then', async () => {
      draw.mockResolvedValueOnce(result(fakePage(RED, WHITE).image));
      const preview = new HtmlPreview(v(0, 0), v(10, 10), '');
      await vi.waitFor(() => expect(shown(preview)).toEqual([...RED, 255]));
      const page = fakePage(BLUE, MAGENTA);
      draw.mockResolvedValueOnce(result(page.image));
      preview.setHtml('<img/>');
      await wait(100);
      expect(shown(preview)).toEqual([...RED, 255]);
      page.paint(BLUE, WHITE);
      await vi.waitFor(() => expect(shown(preview)).toEqual([...BLUE, 255]));
    });

    it('stops waiting when there is something newer to show', async () => {
      const old = fakePage(BLUE, MAGENTA);
      draw.mockResolvedValueOnce(result(old.image));
      const preview = new HtmlPreview(v(0, 0), v(10, 10), '<img/>');
      await wait(50);
      draw.mockResolvedValueOnce(result(fakePage(RED, WHITE).image));
      preview.setHtml('<b><img/></b>');
      old.paint(BLUE, WHITE);
      await wait(100);
      expect(shown(preview)).toEqual([...RED, 255]);
    });

    it('shows the rest if they never arrive', async () => {
      vi.useFakeTimers();
      draw.mockResolvedValue(result(fakePage(RED, MAGENTA).image));
      const preview = new HtmlPreview(v(0, 0), v(10, 10), '<img/>');
      await vi.advanceTimersByTimeAsync(1_900);
      expect(shown(preview)[3]).toBe(0);
      await vi.advanceTimersByTimeAsync(200);
      expect(shown(preview)).toEqual([...RED, 255]);
    });
  });

  it.each([
    ['there is no picture', '<p>x</p>', [], 'Apple Computer, Inc.'],
    ['the picture failed', '<img/>', [{}], 'Apple Computer, Inc.'],
    ['the browser is not WebKit', '<img/>', [], 'Google Inc.'],
  ])('does not wait when %s', async (_, html, errors, vendor) => {
    vi.spyOn(navigator, 'vendor', 'get').mockReturnValue(vendor);
    draw.mockResolvedValue(result(fakePage(RED, MAGENTA).image, errors));
    const preview = new HtmlPreview(v(0, 0), v(10, 10), html);
    await wait(0);
    expect(shown(preview)).toEqual([...RED, 255]);
  });

  it('does not wait when the browser forbids to look at the page', async () => {
    useWebKit();
    draw.mockResolvedValue(result(fakePage(RED, MAGENTA).image));
    const look = vi
      .spyOn(CanvasRenderingContext2D.prototype, 'getImageData')
      .mockImplementation(() => {
        throw new DOMException('tainted', 'SecurityError');
      });
    const preview = new HtmlPreview(v(0, 0), v(10, 10), '<img/>');
    await wait(0);
    expect(look).toHaveBeenCalledTimes(1);
    look.mockRestore();
    expect(shown(preview)).toEqual([...RED, 255]);
  });

  it('shows the newest content, even if older content is drawn later', async () => {
    let finishOld!: (result: never) => void;
    draw.mockReturnValueOnce(new Promise(resolve => (finishOld = resolve)));
    const preview = new HtmlPreview(v(0, 0), v(10, 10), 'old');
    draw.mockResolvedValueOnce(result(fakePage(RED, WHITE).image));
    preview.setHtml('new');
    await wait(0);
    finishOld(result(fakePage(BLUE, WHITE).image));
    await wait(0);
    expect(shown(preview)).toEqual([...RED, 255]);
  });
});

describe('Solutions of the same level', () => {
  beforeEach(async () => {
    await loadGameAssets();
  });

  const levels = [...LEVELS.htmlLevels, ...LEVELS.cssLevels] as LevelData[];
  const several = levels
    .filter(({ html }) => html.alternativeSolutions)
    .map(level => ({ ...level, mode: level.css ? 'css' : 'html' }) as const);

  it.each(several)('look the same ($mode $id)', async level => {
    const { mode, id, html, css } = level;
    for (const style of ['story', 'minimal'] as const) {
      const { page } = createPlace(mode, id, style);
      const look = async (tags: string[]) => {
        const text = css?.tags.join(' ');
        const preview = new HtmlPreview(v(0, 0), page, tags.join(' '), text);
        await preview.renderHtml();
        return (preview.attachedDOM as HTMLCanvasElement).toDataURL();
      };
      const solution = await look(html.tags);
      expect(solution).not.toBe(await look(['text']));
      for (const other of html.alternativeSolutions!) {
        expect((await look(other)) === solution, other.join(' ')).toBe(true);
      }
    }
  });
});
