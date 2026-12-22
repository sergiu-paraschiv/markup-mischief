import { Vector } from '@engine/core';
import { Badge, Icon, ICON_NAMES, isPhone, Text } from '@gui';
import type { Page } from '../Page';

const coloured = (text: Text, color: string) => {
  text.fillColor = color;
  return text;
};

export const textPage: Page = {
  id: 'text',
  name: 'Text',
  about:
    'Three fonts. Regular is for reading and has small letters. Caps are the small capitals of the art pack, for signs and buttons. Hero is for titles and has only capitals and digits. With the crisp font the browser draws the first two, in the same space.',
  code: `new Text('Regular text')
new Text('CAPS', 1, 'caps')
new Text('Hero', 0, 'hero')
text.isReadAloud = true   // for screen readers
new Badge(position, '3')  // easy to see on everything`,
  build: () => [
    {
      caption: 'Regular',
      node: new Text(
        isPhone()
          ? 'Quick fox, 0123456789 <em>'
          : 'The quick brown fox, 0123456789 <em>'
      ),
    },
    {
      caption: 'Caps',
      node: new Text(
        isPhone()
          ? 'QUICK FOX, 0123456789?!'
          : 'THE QUICK BROWN FOX, 0123456789?!',
        1,
        'caps'
      ),
      isFirst: true,
    },
    { caption: 'Hero', node: new Text('Hero 123', 0, 'hero'), isFirst: true },
    {
      caption: 'Coloured',
      node: coloured(new Text('Something is wrong'), '#96333d'),
      isFirst: true,
    },
    {
      caption: '',
      node: coloured(new Text('GOOD', 1, 'caps'), '#407769'),
    },
    { caption: 'Badges', node: new Badge(new Vector(), '3'), isFirst: true },
    { caption: '', node: new Badge(new Vector(), '42') },
    { caption: '', node: new Badge(new Vector(), 'NEW') },
  ],
};

export const iconsPage: Page = {
  id: 'icons',
  name: 'Icons',
  about:
    'All the icons of the art pack. An icon can be used wherever a text can. On its own it needs describe(), or screen readers do not know about it. The caption is its name.',
  code: `new Icon('trophy').describe('You won')
new Button(position, new Icon('play'))`,
  build: () =>
    ICON_NAMES.map(name => ({
      caption: name,
      node: new Icon(name).describe(),
    })),
};
