import type { GameMode } from '@game/progression';

/**
 * Everything the captain says in the levels. Keep it short: a balloon has room
 * for two or three lines of about 20 letters, which a test checks on all kinds
 * of screens.
 *
 * The player has to find the solution. So he says what a new tag does, asks a
 * question, or reminds of a general rule, but never which tag goes where. Only
 * the first level is a lesson.
 */
export interface LevelLines {
  /** Said one after the other the first time that somebody needs it */
  lesson?: Lesson;
  /**
   * The first one is said at the start. The others are for those who ask him,
   * or who take long, so each may point a bit more clearly.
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
        'Every tag has a partner. You know how that works.',
        'Press RESULT to see what you have built.',
      ],
    },
    3: {
      tips: [
        'Bold as a pirate! That is <strong>.',
        'A slash says: this is where it ends.',
      ],
    },
    4: {
      tips: [
        'A link that leans! One word can have two tags.',
        'Tags are like boxes. One can sit in another.',
        'What you open last, you close first.',
      ],
    },
    5: {
      tips: [
        'A bold link. Does that look familiar?',
        'Boxes never cross. One sits in the other.',
      ],
    },
    6: {
      tips: [
        'Bold and leaning, like my ship in a storm!',
        'Does it matter which box is the big one? Try it!',
      ],
    },
    7: {
      tips: [
        'Two words, and each one is different.',
        'Shut one box, then open the next.',
      ],
    },
    8: {
      tips: [
        'Read the board from the left, like a map.',
        'Is there a word with two tags here?',
      ],
    },
    9: {
      tips: [
        'What do both words have in common?',
        'And what does only one of them have?',
      ],
    },
    10: {
      tips: [
        'I smell treasure! What is the same, what is not?',
        'One box can hold more than one word.',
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
        'Do not count the lines. Count the breaks!',
      ],
    },
    13: {
      tips: [
        'Only one of the lines leads somewhere.',
        'Where does the link end? Look closely.',
      ],
    },
    14: {
      tips: [
        'Something leans, like a palm in the wind.',
        'Build it as you read it, line by line.',
      ],
    },
    15: {
      tips: [
        'Two bold lines! How many <strong> do you have?',
        'A box can be taller than one line.',
      ],
    },
    16: {
      tips: [
        '<p> is a paragraph. It likes some room around it.',
        'Not every word needs a box.',
      ],
    },
    17: {
      tips: [
        'See the gaps? Somebody likes some room.',
        'Which word has room above and below?',
      ],
    },
    18: {
      tips: [
        'Two words sit close together. Why is that?',
        'A paragraph starts a new line all by itself.',
      ],
    },
    19: {
      tips: [
        'A bold paragraph! Who is in, and who is out?',
        'Count the bold words.',
        'What you open last, you close first.',
      ],
    },
    20: {
      tips: [
        'More treasure ahead! Find the big gap.',
        'A gap and a new line are not the same.',
        'A paragraph can have more than one line.',
      ],
    },

    // The cave
    21: {
      tips: [
        'Dark in here! <img/> hangs up a picture.',
        '<img/> needs no partner, just like <br/>.',
        'Two words are close together. You know why.',
      ],
    },
    22: {
      tips: [
        'A picture, and two lines below it.',
        'Is that a gap, or only a new line?',
      ],
    },
    23: {
      tips: [
        'Mind your head! And what can you click here?',
        'A picture gets a blue frame when it is a link.',
      ],
    },
    24: {
      tips: [
        'See the blue frame? What does it tell you?',
        'A link can hold more than words.',
      ],
    },
    25: {
      tips: [
        'Two pictures! Or is that an echo... echo...',
        'Not a real echo: one of them has more room.',
      ],
    },
    26: {
      tips: [
        '<h1> is a heading, as big as my hat!',
        'Small words need no hat.',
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
        'A heading that leans, like my ship.',
        'One word, two tags. You did that before.',
      ],
    },
    29: {
      tips: [
        'A picture in the middle of a story!',
        'A heading starts a new line all by itself.',
        'Which word has some room around it?',
      ],
    },
    30: {
      tips: [
        'I see gold in the dark! And a very big link.',
        'A heading can hold other tags.',
        'Does the bold word belong to the heading?',
      ],
    },

    // The lookout
    31: {
      tips: [
        'What a view! <hr/> draws a line, like the horizon.',
        '<hr/> stands alone, just like my lookout.',
      ],
    },
    32: {
      tips: [
        'Two ways to part words. One you can see.',
        '<hr/> draws a line. <br/> only starts a new one.',
      ],
    },
    33: {
      tips: [
        'A picture with room around it. How fancy!',
        'Which tag likes some room? You know it.',
      ],
    },
    34: {
      tips: [
        'A picture between two horizons. I feel dizzy.',
        'Go from the top to the bottom, piece by piece.',
        'Why is there a gap between the words?',
      ],
    },
    35: {
      tips: [
        'A blue frame again! What does that tell you?',
        'What can you click here, and what not?',
      ],
    },
    36: {
      tips: [
        'A <button>! Do not press it. Well... maybe once.',
        'What is on the button, and what is not?',
      ],
    },
    37: {
      tips: ['A bold button for a bold crew!', 'Which one holds the other?'],
    },
    38: {
      tips: [
        'Two buttons, and one is as tall as a mast!',
        'What could make a button so tall?',
        'You know a tag that likes some room.',
      ],
    },
    39: {
      tips: [
        'A picture on a button? Now I must press it!',
        'A button can hold a whole crew.',
        'Who leans here, and who does not?',
      ],
    },
    40: {
      tips: [
        'A list for my loot! <ul> is the list, <li> an item.',
        'Which one is the chest, which one the loot?',
      ],
    },

    // The temple
    41: {
      tips: [
        'Two items, one list. This temple likes order.',
        'Every item has a box of its own.',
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
        'You did this with dots. Numbers are as easy.',
      ],
    },
    44: {
      tips: [
        'One item is a link. Does it lead to treasure?',
        'An item can hold more than a word.',
      ],
    },
    45: {
      tips: [
        'Dots again! And one item is showing off.',
        'Build the plain list in your head, then add to it.',
      ],
    },
    46: {
      tips: [
        'Three items! I need more fingers for this.',
        'The same again and again, like waves.',
      ],
    },
    47: {
      tips: [
        'So many tags! Take it piece by piece.',
        'Find the list. What is above it, what is below?',
        'Not every word needs a tag.',
      ],
    },
    48: {
      tips: [
        'A whole list that leans! Is it a storm?',
        'One tag can lean everything it holds.',
        'The heading stands straight. What else does?',
      ],
    },
    49: {
      tips: [
        'A big one! Take it item by item.',
        'One word here has two tags. You did that before.',
        'Where does the leaning start? Where does it end?',
      ],
    },
    50: {
      tips: [
        'The last one, then we set sail! A list in a list.',
        'Which item do the dots belong to?',
        'A box shuts when everything is in it.',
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
