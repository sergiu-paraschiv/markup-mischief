import { Vector } from '@engine/core';
import { Button, IconButton, OutlineGroup, Panel, Ribbon, Text } from '@gui';
import { SAMPLE_SIZE, type Sample } from '../Page';

export const levelsSample: Sample = {
  id: 'sample-levels',
  name: 'Level selection',
  about:
    'Yellow boards, buttons with numbers, and a scroll with two sections. The section "Boss" closes the menu.',
  original: 'https://img.itch.zone/aW1nLzQyMDQwMDgucG5n/original/6FW8jm.png',
  build: log => {
    const levels = [1, 2, 3, 4, 5, 6].map((level, i) => {
      const button = new Button(
        new Vector(27 + 19 * (i % 2), 48 + 19 * Math.floor(i / 2)),
        new Text(`${level}`, 1, 'caps'),
        'secondary',
        { size: new Vector(14, 14), label: `Level ${level}` }
      );
      button.action = () => log(`Level ${level}`);
      return button;
    });

    return new OutlineGroup(
      new Vector(0, 0),
      new Vector(SAMPLE_SIZE, SAMPLE_SIZE),
      [
        new Panel(new Vector(14, 31), new Vector(86, 86), 'yellow'),
        new Panel(new Vector(103, 31), new Vector(28, 86), 'yellow'),
        ...levels,
        new IconButton(new Vector(110, 43), 'skull', {
          variant: 'secondary',
          label: 'Boss level',
          onClick: () => log('Boss level'),
        }),
        new IconButton(new Vector(10, 28), 'left', {
          variant: 'secondary',
          label: 'Back',
          onClick: () => log('Back'),
        }),
        new Ribbon(
          new Vector(66, 54),
          [
            {
              text: 'LEVELS',
              width: 38,
              icon: 'levels',
              onClick: () => log('Levels'),
            },
            {
              text: 'BOSS',
              width: 30,
              icon: 'close',
              onClick: () => log('Boss'),
            },
          ],
          { style: 'scroll', start: 'torn' }
        ),
      ]
    );
  },
};
