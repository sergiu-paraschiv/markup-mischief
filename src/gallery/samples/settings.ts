import { Vector } from '@engine/core';
import {
  Checkbox,
  IconButton,
  OutlineGroup,
  Panel,
  Sign,
  Slider,
  Text,
} from '@gui';
import { SAMPLE_SIZE, type Sample } from '../Page';

export const settingsSample: Sample = {
  id: 'sample-settings',
  name: 'Settings',
  about:
    'Checkboxes that show a cross when they are off, signs on two kinds of paper, and a slider. The second board is as low as a board can be.',
  original: 'https://img.itch.zone/aW1nLzQyMDQwMDkucG5n/original/HO%2F5jQ.png',
  build: log => {
    const paper = new Panel(new Vector(42, 24), new Vector(70, 34), 'paper');
    const checkboxes = ['MUSIC', 'SFX'].map((name, i) => {
      // Is the label of the checkbox, which says it aloud
      const label = new Text(name, 1, 'caps');
      label.isReadAloud = false;
      label.position = new Vector(10, 6 + 15 * i);
      paper.addChild(label);
      return new Checkbox(new Vector(93, 26 + 15 * i), {
        label: name,
        hideLabel: true,
        isChecked: i === 0,
        offIcon: 'close',
        onChange: isOn => log(`${name} is ${isOn ? 'on' : 'off'}`),
      });
    });

    return new OutlineGroup(
      new Vector(0, 0),
      new Vector(SAMPLE_SIZE, SAMPLE_SIZE),
      [
        new Panel(new Vector(30, 12), new Vector(94, 90), 'green'),
        new Panel(new Vector(30, 105), new Vector(94, 32), 'green'),
        paper,
        ...checkboxes,
        new Sign(new Vector(42, 61), 'VOLUME', { width: 70 }),
        new Slider(new Vector(56, 77), {
          label: 'Volume',
          value: 70,
          length: 40,
          onChange: volume => log(`Volume: ${volume}`),
        }),
        new Sign(new Vector(42, 114), 'SETTINGS', { width: 70, style: 'map' }),
        new IconButton(new Vector(29, 11), 'left', {
          label: 'Back',
          onClick: () => log('Back'),
        }),
      ]
    );
  },
};
