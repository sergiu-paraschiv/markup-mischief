import type { GameMode } from '@game/progression';

/**
 * Everything the captain says in the levels. Keep it short: a balloon has room
 * for two or three lines of about 20 letters, which a test checks on all kinds
 * of screens. Never give the whole solution away.
 */
export interface LevelLines {
  /** Said one after the other the first time that somebody needs it */
  lesson?: Lesson;
  /**
   * The first one is said at the start. The others are for those who ask him,
   * or who take long, so each may give away a bit more.
   */
  tips: string[];
}

/** Not everybody has a keyboard */
export type Words = string | { keyboard: string; touch: string };

export interface Lesson {
  start: Words;
  /** At the first tag that could be picked up */
  atTag: Words;
  /** While holding the first one */
  holding: Words;
}

export const CAPTAIN_LEVEL_LINES: Record<
  GameMode,
  Record<number, LevelLines>
> = {
  html: {
    1: {
      lesson: {
        start: 'Ahoy! Walk and jump with the arrows.',
        atTag: {
          keyboard: 'Press space to pick it up.',
          touch: 'Press GRAB to pick it up.',
        },
        holding: {
          keyboard: 'Press space again to let go.',
          touch: 'Press GRAB again to let go.',
        },
      },
      tips: [
        'Now build the page on the board!',
        'A link opens with <a> and closes with </a>.',
        'Tags read like a book, from the top left.',
        'The down arrow drops you one plank.',
      ],
    },
    2: {
      tips: [
        'See how the word leans? <em> does that.',
        'First <em>, then the word, then </em>.',
        'Press RESULT to see what you have built.',
      ],
    },
    3: {
      tips: [
        'Bold as a pirate! That is <strong>.',
        'The tag with the slash always goes last.',
      ],
    },
    4: {
      tips: [
        'A box in a box! The link goes inside <em>.',
        'What you open last, you close first.',
      ],
    },
    5: {
      tips: [
        'Another box in a box. <strong> is the big one.',
        'Open <strong> first and close it last.',
      ],
    },
    6: {
      tips: [
        'Bold and leaning! Put <strong> outside.',
        '<em> opens second, so it closes first.',
      ],
    },
    7: {
      tips: [
        'Two boxes, side by side. Shut one, open the next.',
        'The link comes first. Look at the board!',
      ],
    },
    8: {
      tips: [
        'Read the board from the left: bold, then a link.',
        'No box in a box here. Close <strong> early.',
      ],
    },
    9: {
      tips: [
        'It all leans, but only the end is a link.',
        'Both words go inside <em>.',
      ],
    },
    10: {
      tips: [
        'I smell treasure! It all leans, the end is bold.',
        'Open <em> at the start, close it at the very end.',
      ],
    },
  },
  css: {},
};

/** For when nobody has pressed anything for a while */
export const CAPTAIN_JOKES = [
  'No hurry. The tide can wait.',
  'I forgot an </em> once. The whole ship leaned.',
  'My parrot only speaks HTML.',
  'Arrr! No, that is not a tag. I checked.',
  'A treasure map is just a page with an X.',
  'I close all my tags. And most of my doors.',
];
