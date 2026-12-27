import type { GameMode } from '@game/progression';

export interface StoryLine {
  who: 'captain' | 'teacher';
  text: string;
}

/** What happens between two levels, on the way to the sandbanks */
export interface Story {
  /** The four pieces come together first. Else the map is open already. */
  isNew: boolean;
  /** How much color the map has: a quarter each, and the cross is the fifth */
  colors: number;
  /** One more comes while they look at it */
  getsColor: boolean;
  /** Where the ship is */
  place: 'home' | 'sandbanks' | 'sea';
  /** At the end they go to school, on the sandbanks */
  sails: boolean;
  lines: StoryLine[];
}

/** For each piece of color, and at last the cross */
export const COLORS = 5;

const captain = (text: string): StoryLine => ({ who: 'captain', text });
const teacher = (text: string): StoryLine => ({ who: 'teacher', text });

const WHOLE = captain('The whole map! At last!');
const NO_CSS = [
  teacher('No, it only has HTML. It says what is there.'),
  teacher('How it looks, that is CSS.'),
];

/** After the last HTML level. Many play some CSS before it. */
function getMapLines(colors: number): StoryLine[] {
  if (colors === 0) {
    return [
      WHOLE,
      captain('But why is it all grey? Is it broken?'),
      ...NO_CSS,
      captain('Then I have to learn it. Do you know a teacher?'),
      teacher("School starts on the sandbanks. Don't be late!"),
    ];
  }
  if (colors < COLORS) {
    return [
      WHOLE,
      captain('But some of it is grey. Is it broken?'),
      ...NO_CSS,
      captain('Then I still have to learn some more.'),
      teacher('So back to school. All aboard!'),
    ];
  }
  return [
    WHOLE,
    captain('And look at all the colors!'),
    teacher('That is your CSS. You learned it first.'),
    captain('HTML and CSS! Now I can read every map.'),
  ];
}

/** After every tenth CSS level, for those who have the whole map */
const COLOR_LINES: StoryLine[][] = [
  [
    captain('Look! Some color is back!'),
    teacher('That was your CSS. Keep going!'),
  ],
  [
    captain('Half of the map has its colors!'),
    teacher('And half is still grey.'),
  ],
  [
    captain('It looks better every time.'),
    teacher('The words are the same. Only the CSS is new.'),
  ],
  [
    captain('All the paper has its color!'),
    captain('But where is the treasure?'),
    teacher('One more color is missing. The last one!'),
  ],
  [
    captain('A red cross! That is where the skull was!'),
    teacher('HTML says what is there. CSS makes it shine.'),
    captain('Now I can make my own maps!'),
    teacher('School is over, captain. Well done!'),
  ],
];

/**
 * @param mode Which levels the player has played
 * @param colors How many tens of CSS levels are finished
 */
export function getStory(mode: GameMode, colors: number): Story {
  if (mode === 'html') {
    return {
      isNew: true,
      colors,
      getsColor: false,
      place: 'home',
      sails: colors < COLORS,
      lines: getMapLines(colors),
    };
  }
  return {
    isNew: false,
    colors: colors - 1,
    getsColor: true,
    // The first CSS levels are there, and then the journey goes on
    place: colors === 1 ? 'sandbanks' : 'sea',
    sails: false,
    lines: COLOR_LINES[colors - 1],
  };
}
