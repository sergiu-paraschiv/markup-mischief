import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawHTML } from 'rasterizehtml';
import { Vector } from '@engine/core';
import { HtmlPreview } from '@game/entities';
import { LEVELS } from '@game/scenes';
import type { LevelData } from '@src/game/scenes/level/LevelData';
import { pixelAt } from '@tests/helpers/pixels';

// Real rasterizeHTML by default; single tests replace it to look at the input.
vi.mock('rasterizehtml', { spy: true });
const draw = vi.mocked(drawHTML);
const v = (x: number, y: number) => new Vector(x, y);
const lastHtml = () => draw.mock.lastCall![0];
const stub = () => draw.mockResolvedValue({} as never);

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
    expect(draw.mock.lastCall!.slice(1)).toEqual([
      canvas,
      { width: 1200, height: 1040, executeJs: false },
    ]);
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
    page.style.cssText = 'width: 1200px; height: 1040px; border: 0';
    document.body.appendChild(page);
    const levels = [...LEVELS.htmlLevels, ...LEVELS.cssLevels];
    const tooBig: string[] = [];
    expect(levels).toHaveLength(100);

    for (const level of levels) {
      const css = (level as LevelData).css?.tags.join(' ') ?? '';
      new HtmlPreview(v(0, 0), v(300, 260), level.html.tags.join(' '), css);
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
        ({ left, right, bottom }) => left > 0 && right < 1200 && bottom < 1040
      );
      if (boxes.length === 0 || !fits) {
        tooBig.push(`${css && 'CSS '}${level.id} ${level.name}`);
      }
    }
    expect(tooBig).toEqual([]);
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
});
