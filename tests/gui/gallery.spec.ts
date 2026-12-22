import { beforeEach, describe, expect, it } from 'vitest';
import { Scene } from '@engine/core';
import { arrange, PAGES, SAMPLE_SIZE, SAMPLES } from '@src/gallery';
import { expectGolden } from '@tests/helpers/golden';
import { setUpGui, useDevice } from '@tests/helpers/gui';
import { isOldBrowser } from '@tests/helpers/oldBrowser';
import { Stage } from '@tests/helpers/stage';

const nothing = () => undefined;

describe('the gallery', () => {
  beforeEach(() => setUpGui());

  it('has a name of its own for each page', () => {
    const ids = [...PAGES, ...SAMPLES].map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // Every control in every state
  describe.each([
    { device: 'computer', width: 400 },
    { device: 'phone', width: 390 },
  ] as const)('on a $device', ({ device, width }) => {
    it.each(PAGES)('shows "$name"', async ({ id, build }) => {
      useDevice(device);
      const { page, height } = arrange(build(nothing), width);
      const stage = new Stage(width, height, { scene: new Scene([page]) });
      stage.render(2);
      // Inputs are 67.2 pixels high on phones, as in the game. That fraction
      // is blended a little differently without OffscreenCanvas.
      const isBlended = id === 'text-inputs' && device === 'phone';
      if (!(isOldBrowser && isBlended)) {
        await expectGolden(stage.canvas, `gui/${id}-${device}`);
      }
    });
  });

  it.each(SAMPLES)('rebuilds the screenshot "$name"', async sample => {
    useDevice('computer');
    const stage = new Stage(SAMPLE_SIZE, SAMPLE_SIZE, {
      scene: new Scene([sample.build(nothing)]),
    });
    stage.render(2);
    await expectGolden(stage.canvas, `gui/${sample.id}`);
  });

  it.each([...PAGES, ...SAMPLES])(
    'also shows "$name" with the crisp font',
    async ({ build }) => {
      await setUpGui('crisp');
      useDevice('computer');
      const built = build(nothing);
      const nodes = Array.isArray(built)
        ? built.map(({ node }) => node)
        : built;
      const page = Array.isArray(built)
        ? arrange(built, 400).page
        : (nodes as Exclude<typeof nodes, unknown[]>);
      const stage = new Stage(400, 400, { scene: new Scene([page]) });
      stage.render(2);
      // Letters of the browser never cover what can be pressed
      stage.root.querySelectorAll('div').forEach(element => {
        if (element.style.fontFamily) {
          expect(element.style.pointerEvents).toBe('none');
        }
      });
    }
  );
});
