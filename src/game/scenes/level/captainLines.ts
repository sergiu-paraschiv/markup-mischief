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
    // The jetty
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

    // The beach
    11: {
      tips: [
        'Sand at last! <br/> starts a new line.',
        '<br/> needs no partner. It works alone.',
      ],
    },
    12: {
      tips: [
        'Three lines, like three waves on the beach.',
        'One <br/> after each line, but not after the last.',
      ],
    },
    13: {
      tips: [
        'The link has the first line for itself.',
        'Close the link before you break the line.',
      ],
    },
    14: {
      tips: [
        'Only the second line leans, like a palm in the wind.',
        'Break the line first, then open <em>.',
      ],
    },
    15: {
      tips: [
        'Two bold lines. One <strong> is enough!',
        'The <br/> can go inside <strong>.',
      ],
    },
    16: {
      tips: [
        '<p> is a paragraph. It likes some room around it.',
        'The first word stays outside <p>.',
      ],
    },
    17: {
      tips: [
        'A paragraph with a word above and a word below.',
        'Only the middle word goes inside <p>.',
      ],
    },
    18: {
      tips: [
        'It leans on top. Below it, two words share a <p>.',
        'Close <em> before you open <p>.',
      ],
    },
    19: {
      tips: [
        'A bold paragraph! Two boxes and three words.',
        'The first word is in no box at all.',
        'Put <p> outside and <strong> inside.',
      ],
    },
    20: {
      tips: [
        'More treasure ahead! This paragraph has two lines.',
        'The first word stays outside <p>.',
        'One <p> can hold a <br/>, too.',
      ],
    },

    // The cave
    21: {
      tips: [
        'Dark in here! <img/> hangs up a picture.',
        '<img/> needs no partner, just like <br/>.',
        'The picture comes first, then the paragraph.',
      ],
    },
    22: {
      tips: [
        'A picture, and two lines below it.',
        'Both words are in the same <p>.',
      ],
    },
    23: {
      tips: [
        'A link on top, a picture below. Mind your head!',
        'The picture is no link, so close <a> early.',
      ],
    },
    24: {
      tips: [
        'See the blue frame? This picture is a link!',
        'Picture, break and word all go inside <a>.',
      ],
    },
    25: {
      tips: [
        'Two pictures! Or is that an echo... echo...',
        'Each picture has a word right behind it.',
        'The first two stay outside <p>.',
      ],
    },
    26: {
      tips: [
        '<h1> is a heading, as big as my hat!',
        'The small word needs no tags at all.',
      ],
    },
    27: {
      tips: [
        '<h1> is the captain. <h2> is the first mate.',
        'The bigger the number, the smaller the heading.',
      ],
    },
    28: {
      tips: [
        'A big heading that leans, and a picture below.',
        '<h1> goes outside, <em> inside.',
      ],
    },
    29: {
      tips: [
        'Heading, picture, paragraph. That is a story!',
        'Close the heading before you hang the picture.',
        'Only the last word goes inside <p>.',
      ],
    },
    30: {
      tips: [
        'I see gold in the dark! This heading is a link.',
        '<h2> goes outside, <a> inside.',
        'Close the heading before you open <strong>.',
      ],
    },

    // The lookout
    31: {
      tips: [
        'What a view! <hr/> draws a line, like the horizon.',
        '<hr/> stands alone. It has nothing to close.',
      ],
    },
    32: {
      tips: [
        '<hr/> draws a line. <br/> only starts a new one.',
        'The horizon comes first, the break later.',
      ],
    },
    33: {
      tips: [
        'A picture in a paragraph? Why not!',
        'Only the picture goes inside <p>.',
      ],
    },
    34: {
      tips: [
        'A picture between two horizons. I feel dizzy.',
        'Line, picture, line. The words come after.',
        'Only the last word goes inside <p>.',
      ],
    },
    35: {
      tips: [
        'A blue frame again! What does that tell you?',
        'The picture is a link, the words are not.',
        'Close the link before you break the line.',
      ],
    },
    36: {
      tips: [
        'A <button>! Do not press it. Well... maybe once.',
        'The picture is below the button, not in it.',
      ],
    },
    37: {
      tips: [
        'A bold button for a bold crew!',
        '<button> goes outside, <strong> inside.',
      ],
    },
    38: {
      tips: [
        'Two buttons, and one is as tall as a mast!',
        'The tall one has a paragraph inside.',
        'Its first word stays outside <p>.',
      ],
    },
    39: {
      tips: [
        'A picture on a button? Now I must press it!',
        'Everything here goes inside <button>.',
        'Only the word leans, so <em> comes late.',
      ],
    },
    40: {
      tips: [
        'A list for my loot! <ul> is the list, <li> an item.',
        'The word goes in the item, the item in the list.',
      ],
    },

    // The temple
    41: {
      tips: [
        'Two items, one list. This temple likes order.',
        'Close the first <li> before you open the next.',
      ],
    },
    42: {
      tips: [
        '<ol> counts for you. I can count too: one!',
        '<ol> makes numbers, <ul> makes dots.',
      ],
    },
    43: {
      tips: [
        'One, two! You add the items, <ol> counts them.',
        'Every item needs an <li> of its own.',
      ],
    },
    44: {
      tips: [
        'Item two is a link. Does it lead to treasure?',
        '<li> goes outside, <a> inside.',
      ],
    },
    45: {
      tips: [
        'Dots again! And the first item is a bold one.',
        '<li> goes outside, <strong> inside.',
      ],
    },
    46: {
      tips: [
        'Three items! I need more fingers for this.',
        'Open, word, close. Do that three times.',
      ],
    },
    47: {
      tips: [
        'So many tags! Start at the top, with the picture.',
        'Close the list before you open <p>.',
        'The very last word needs no tags.',
      ],
    },
    48: {
      tips: [
        'A heading, a leaning list, a line and a word.',
        '<em> goes around the list, and nothing else.',
        'Close the list first, then <em>.',
      ],
    },
    49: {
      tips: [
        'A big one! Take it item by item.',
        'In the bold link, <a> goes outside <strong>.',
        'Item two leans in the middle, over two lines.',
      ],
    },
    50: {
      tips: [
        'The last one, then we set sail! A list in a list.',
        'The dots are inside item two. Close it after them.',
        'The button goes inside item three.',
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
