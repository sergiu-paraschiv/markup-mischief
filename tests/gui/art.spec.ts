import { beforeEach, describe, expect, it } from 'vitest';
import { GlobalContext } from '@engine/core';
import { AssetsMap } from '@engine/loaders';
import { createTexture, cut } from '@src/gui/art/sheets';
import { setUpGui } from '@tests/helpers/gui';

/** The pixel of the scroll that is grey by mistake, and the tile it is on */
const SPECK = { x: 472, y: 107 };
const TILE = 124;

const colorOfSpeck = () => {
  const { data } = cut(SPECK.x, SPECK.y, 1, 1);
  const context = document.createElement('canvas').getContext('2d')!;
  context.drawImage(data, 0, 0);
  return [...context.getImageData(0, 0, 1, 1).data];
};

/** As if the tile was painted over in Aseprite */
function paintTile(color: string) {
  const assets = GlobalContext.get<AssetsMap>('assets');
  const sheet = assets['Wood and Paper UI'];
  const tiles = new Map(sheet.tilemaps['Wood and Paper']);
  const painted = createTexture(32, 32, context => {
    context.fillStyle = color;
    context.fillRect(0, 0, 32, 32);
  });
  tiles.set(TILE, painted);
  const changed = { ...sheet, tilemaps: { 'Wood and Paper': tiles } };
  GlobalContext.set('assets', { ...assets, 'Wood and Paper UI': changed });
}

describe('art from the Aseprite files', () => {
  beforeEach(() => setUpGui());

  it('has the mistake in the scroll painted over', () => {
    expect(colorOfSpeck()).toEqual([0xde, 0x99, 0x70, 255]);
  });

  it('changes when the file does', () => {
    paintTile('#0000ff');
    expect(colorOfSpeck()).toEqual([0, 0, 255, 255]);
  });
});
