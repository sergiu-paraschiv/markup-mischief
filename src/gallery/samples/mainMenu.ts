import { Vector } from '@engine/core';
import {
  Button,
  Icon,
  IconButton,
  OutlineGroup,
  Panel,
  Ribbon,
  Text,
} from '@gui';
import { SAMPLE_SIZE, type Sample } from '../Page';

export const mainMenuSample: Sample = {
  id: 'sample-main-menu',
  name: 'Main menu',
  about:
    'Two green boards, papers, buttons in two sizes, and a ribbon with two sections that are buttons. One outline goes around all of it.',
  original: 'https://img.itch.zone/aW1nLzQyMDQwMDYucG5n/original/WNVHov.png',
  build: log => {
    const press = (name: string) => () => log(`${name} pressed`);

    const title = new Text('MAIN MENU', 1, 'caps');
    title.isReadAloud = true;
    title.position = new Vector(10, 10);
    const paper = new Panel(new Vector(19, 39), new Vector(70, 34), 'paper');
    paper.addChild(title);

    const play = new Button(
      new Vector(40, 76),
      new Text('PLAY', 1, 'caps'),
      'primary',
      { size: new Vector(28, 28) }
    );
    play.action = press('Play');

    const price = new Panel(new Vector(111, 39), new Vector(14, 14), 'paper');
    const money = new Icon('money').describe();
    money.position = new Vector(4, 4);
    price.addChild(money);

    const icon = (
      x: number,
      y: number,
      name: 'settings' | 'levels' | 'controller' | 'shop'
    ) => {
      const button = new IconButton(new Vector(x, y), name);
      button.action = press(new Icon(name).label);
      return button;
    };

    return new OutlineGroup(
      new Vector(0, 0),
      new Vector(SAMPLE_SIZE, SAMPLE_SIZE),
      [
        new Panel(new Vector(7, 27), new Vector(94, 90), 'green'),
        new Panel(new Vector(102, 27), new Vector(32, 58), 'green'),
        paper,
        icon(22, 75, 'settings'),
        icon(22, 91, 'levels'),
        play,
        icon(72, 75, 'controller'),
        price,
        icon(111, 58, 'shop'),
        new Ribbon(
          new Vector(72, 92),
          [
            { text: 'INFO', width: 33, onClick: press('Info') },
            { text: 'EXIT', width: 31, onClick: press('Exit') },
          ],
          { start: 'torn' }
        ),
      ]
    );
  },
};
