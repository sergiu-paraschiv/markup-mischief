import { Vector } from '@engine/core';
import {
  ArrowButton,
  IconButton,
  OutlineGroup,
  Ribbon,
  Sign,
  SlotGrid,
} from '@gui';
import { SAMPLE_SIZE, type Sample } from '../Page';
import { getTreasure } from '../treasure';

export const itemsSample: Sample = {
  id: 'sample-items',
  name: 'Items',
  about:
    'A banner, slots with things that can be selected, arrows, and a sign that shows the name of what is selected.',
  original: 'https://img.itch.zone/aW1nLzQyMDQwMTEucG5n/original/0hD3N1.png',
  build: log => {
    const items = getTreasure();
    const sign = new Sign(new Vector(43, 115), 'MANA POTION', { width: 72 });
    const slots = new SlotGrid(new Vector(34, 44), {
      columns: 3,
      rows: 2,
      items,
      onSelect: (_, item) => {
        const name = item?.name ?? 'Empty';
        sign.setText(name.toUpperCase());
        log(`${name} selected`);
      },
    });

    return new OutlineGroup(
      new Vector(0, 0),
      new Vector(SAMPLE_SIZE, SAMPLE_SIZE),
      [
        new Ribbon(new Vector(39, 18), [{ text: 'ITEMS', width: 60 }]),
        slots,
        new IconButton(new Vector(109, 40), 'close', {
          variant: 'secondary',
          onClick: () => log('Close'),
        }),
        new ArrowButton(new Vector(24, 69), 'left', {
          onClick: () => log('Previous page'),
        }),
        new ArrowButton(new Vector(122, 69), 'right', {
          onClick: () => log('Next page'),
        }),
        sign,
      ]
    );
  },
};
