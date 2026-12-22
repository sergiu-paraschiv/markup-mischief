import { Vector } from '@engine/core';
import {
  ArrowButton,
  Button,
  createIconWordButton,
  createMainButton,
  createTileButton,
  IconButton,
  Icon,
  PictureButton,
  Text,
  type ButtonVariant,
} from '@gui';
import type { Example, Log, Page } from '../Page';
import { freeze, STATES } from '../states';

const here = () => new Vector();

const withAction = <T extends { action: unknown }>(
  button: T,
  action: unknown
) => Object.assign(button, { action });

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'text'];

function buildFittingButtons(log: Log): Example[] {
  const fitting = VARIANTS.flatMap(variant => [
    {
      caption: `${variant}: try it`,
      isFirst: true,
      node: withAction(new Button(here(), new Text('Start'), variant), () =>
        log(`${variant} button pressed`)
      ),
    },
    ...STATES.map(state => ({
      caption: state,
      node: freeze(new Button(here(), new Text('Start'), variant), state),
    })),
  ]);
  return [
    ...fitting,
    {
      caption: 'large',
      isFirst: true,
      node: withAction(
        new Button(here(), new Text('Start'), 'primary', { isLarge: true }),
        () => log('large button pressed')
      ),
    },
  ];
}

export const buttonsPage: Page = {
  id: 'buttons',
  name: 'Buttons',
  about:
    'Buttons that are as big as their text needs, like in the menus of the game. They look the same while they are pressed and while the mouse is over them, because the game has them like that.',
  code: `const button = new Button(position, new Text('Start'), 'primary')
button.action = () => start()
// For what most players want
new Button(position, new Text('Start'), 'primary', { isLarge: true })
button.setDisabled(true)`,
  build: buildFittingButtons,
};

const DEMO_SIZE = new Vector(44, 34);

export const pictureButtonsPage: Page = {
  id: 'picture-buttons',
  name: 'Picture buttons',
  about:
    'Buttons with anything on them, like the characters in the settings. An icon with a word is as high as a button with only a word. The main button is for what most players want, and tiles are for a few choices next to it.',
  code: `new PictureButton(position, picture, new Vector(64, 42), {
  label: 'Crabby',     // for screen readers
  onClick: () => choose(),
})
createIconWordButton(position, 'settings', {
  label: 'Settings',
  onClick: () => open(),
})
createTileButton(position, 'levels', new Vector(52, 32), { label: 'Map' })
createMainButton(position, new Vector(150, 42), {
  icon: 'play', label: 'Continue', detail: 'HTML level 23',
})`,
  build: log => [
    ...(['primary', 'secondary'] as const).flatMap(variant => [
      {
        caption: 'try it',
        isFirst: true,
        node: createIconWordButton(here(), 'settings', {
          label: 'Settings',
          variant,
          onClick: () => log('Settings pressed'),
        }),
      },
      ...STATES.map(state => ({
        caption: state,
        node: freeze(
          createIconWordButton(here(), 'settings', {
            label: 'Settings',
            variant,
          }),
          state
        ),
      })),
      {
        caption: 'try it',
        isFirst: true,
        node: new PictureButton(here(), new Icon('skull'), DEMO_SIZE, {
          label: 'Skull',
          variant,
          onClick: () => log('Skull pressed'),
        }),
      },
      ...STATES.map(state => ({
        caption: state,
        node: freeze(
          new PictureButton(here(), new Icon('skull'), DEMO_SIZE, {
            label: 'Skull',
            variant,
          }),
          state
        ),
      })),
    ]),
    {
      caption: 'main button',
      isFirst: true,
      node: createMainButton(here(), new Vector(150, 42), {
        icon: 'play',
        label: 'Continue',
        detail: 'HTML level 23',
        variant: 'primary',
        onClick: () => log('Continue pressed'),
      }),
    },
    {
      caption: 'tile',
      node: createTileButton(here(), 'levels', new Vector(52, 32), {
        label: 'Map',
        onClick: () => log('Map pressed'),
      }),
    },
  ],
};

const caps = (text: string) => new Text(text, 1, 'caps');

export const smallButtonsPage: Page = {
  id: 'small-buttons',
  name: 'Icon and sized buttons',
  about:
    'Buttons of exactly the size you ask for, from 14 by 14 pixels of the art, without a shadow. They also show when they are pressed. Fingers can hit an area that is bigger than the picture.',
  code: `new IconButton(position, 'settings', { onClick: () => open() })
new Button(position, new Text('PLAY', 1, 'caps'), 'primary', {
  size: new Vector(28, 28),
})
new ArrowButton(position, 'left', { onClick: () => turnPage(-1) })`,
  build: log => [
    ...(['primary', 'secondary'] as const).flatMap(variant => [
      {
        caption: 'try it',
        isFirst: true,
        node: new IconButton(here(), 'settings', {
          variant,
          onClick: () => log(`${variant} icon button pressed`),
        }),
      },
      ...STATES.map(state => ({
        caption: state,
        node: freeze(new IconButton(here(), 'settings', { variant }), state),
      })),
    ]),
    {
      caption: 'sizes',
      isFirst: true,
      node: withAction(
        new Button(here(), caps('PLAY'), 'primary', {
          size: new Vector(28, 28),
        }),
        () => log('PLAY pressed')
      ),
    },
    {
      caption: '',
      node: withAction(
        new Button(here(), caps('OK'), 'secondary', {
          size: new Vector(40, 14),
        }),
        () => log('OK pressed')
      ),
    },
    {
      caption: '',
      node: withAction(
        new Button(here(), new Icon('play'), 'secondary', {
          size: new Vector(20, 40),
        }),
        () => log('Play pressed')
      ),
    },
    {
      caption: 'locked',
      node: new Button(here(), new Text('12'), 'primary', {
        size: new Vector(24, 21),
        isLocked: true,
      }),
    },
    {
      caption: '',
      node: new Button(here(), new Text('13'), 'secondary', {
        size: new Vector(24, 21),
        isLocked: true,
      }),
    },
    {
      caption: 'arrows',
      isFirst: true,
      node: new ArrowButton(here(), 'left', {
        onClick: () => log('Previous page'),
      }),
    },
    {
      caption: '',
      node: new ArrowButton(here(), 'right', {
        onClick: () => log('Next page'),
      }),
    },
    ...STATES.map(state => ({
      caption: state,
      node: freeze(new ArrowButton(here(), 'right'), state),
    })),
  ],
};
