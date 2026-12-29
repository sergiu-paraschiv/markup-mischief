# Roadmap

Where the game is going. These are ideas and decisions from December 2026. What is built already says "Done".

## Who it's for

The game is used in a university course for an extra point. Students get one hour to get as far as they can through all the levels, HTML and CSS (50 each). So:

- Anything that slows a student down costs them levels: slow computers, extra clicks, waiting.
- Saved progress has to match what they really finished.

## Two modes

The choice is in the settings, and a switch on the server decides how the game starts. Both have the map of levels. Story also has the trail to the next treasure in the levels, and the map after every tenth level.

**Minimal**: distraction-free, for the course.

- Covers both HTML and CSS levels.
- One plain, still room for all levels: everything is always in the same spot, and only the character one plays moves. _Done._
- No story, balloons, jokes or decoration.
- Goes straight from one level to the next.

**Story**: the charming version.

- Can assume full-screen.
- A map of levels shows progress, instead of jumping straight into a level.
- The menus are signs on an island, and the captain runs from one to the next. The island switches itself off on computers that are too slow for it.
- The captain is the guide, on the map and in the levels. He has speech balloons, lines that guide the player in each level, and idle messages and jokes. Done: the menus and all levels, see [docs/level-layouts.md](docs/level-layouts.md).
- In HTML levels the captain only guides. In CSS levels he is the second playable character and goes to school: Crabby or Pink Star teaches him CSS. Done.
- The HTML levels give the player the four pieces of a map, and at last the whole map. But it is grey, because it only has HTML, so the captain wants to learn CSS. Every ten CSS levels bring back some color, and at last the red cross. Done, see [The grey map](docs/level-layouts.md#the-grey-map).

## Menus and settings

- Done: new menus with the GUI library: one click to continue, arrow keys and Escape, and a message for everything that can go wrong. The rest of the design is in `docs/menu-ux.md`.
- Done: menus that look like the samples of the art pack, with boards next to each other, ribbons and one big button. In a level they are as big as outside.
- Done: a settings menu, from the main menu and in the middle of a level, to switch character and font (pixel or crisp).
- Done: a profile page to log out and to reset progress per mode. Resetting asks first.
- Graphics level, for slow computers. On the first run the game detects a low frame rate and lowers it automatically.

## Screen

- Done: menus and levels fit every screen, and the touch buttons have a place of their own.
- Still open: the empty space around the platforms, mostly in HTML mode, where they take 10 of the 22 columns. A narrower board would make everything bigger, but needs new walls and scenery.
- Full-screen mode.
- A better way to show the solution board. It must always be on screen, and fully visible in every level.
- Done: a new place every ten levels, only in story mode, see [docs/level-layouts.md](docs/level-layouts.md).
- Done: a more readable pixel font with small letters (`src/game/entities/pixelFont.ts`). The big font for titles still has capitals only.

## Livelier levels

- Done: ships on the far sea and moving clouds (`Sky.ts`), and in the levels also gulls, light on the water, dripping water, fireflies and more (`places/life.ts`), see [docs/level-layouts.md](docs/level-layouts.md).
- Done: light in all ten places and behind the menus (`src/game/light`): a sun with beams and glitter on the sea, dusk in the temple, and lanterns in the dark rooms and caves. Shadows were tried and looked wrong. It needs a graphics card, and goes off by itself where it is slow, see [docs/level-layouts.md](docs/level-layouts.md).
- Different kinds of platforms. The board keeps its size.
- Objects to play with that don't affect solving the level, like chests that open and close and flags that go up and down. Done: a chest next to the main menu, and in the levels chests, flags, cannons, shells, a ship's wheel, doors and totem heads (`places/toys.ts`, `places/totems.ts`), see [docs/level-layouts.md](docs/level-layouts.md).

This is where GPU rendering and shaders come in. They stay an optional layer: the game must run smoothly without a GPU.

## Performance and reliability

- Done: the late levels are fast. In CSS level 50 physics took about 29 ms per frame, now it is 0.6 ms, and drawing 1 ms (`npm run test:perf`, 22 December 2026). 60 FPS allows 16.7 ms in total.
- Done: a failed save no longer makes later wins count one level too low. Unsaved levels are kept on the computer and saved again later.
- All 100 solutions fit the solution board as of 22 December 2026, measured in Chrome outside the game. The tallest is HTML level 47, at 246 of 260 pixels. A test now checks all of them, with their list numbers.

## Art we already have

From the Treasure Hunters pack in `public/sprites`:

| For | In the pack |
|---|---|
| Level map | Big treasure map that folds and unfolds, four small map pieces, map-patterned paper |
| Ships | Ship with sails that fill and go slack, anchor |
| Clouds and water | One large and three small clouds, wavy water surface, splashes, reflections |
| Light without a GPU | Light beams, window light, flickering candle light |
| Platforms | Ship planks, grassy rock, barrels, crates |
| Objects to play with | Two kinds of chest, key and padlock, door, ship's wheel, clam with a pearl, cannon, totems |
| Rewards | Coins, diamonds, potions, golden skull |
| Settings menu | Sliders, banners, small icons (sound, pause, trophy, home and more) |
| Captain | Idle, run, jump, sword and knocked-out animations, small "!" and "?" bubbles |

Still to draw:

- Done: speech balloons for text, `Balloon` in the GUI library.
- The sun.
- A flag that goes up and down. The pack's flag only waves, fixed to its pole.

The pixel font is drawn in `src/game/entities/pixelFont.ts` and has every character on a keyboard. The title font has only capitals, digits and `-`.

## Suggestions, not decided

- Suggested order: settings menu and the two modes first, because the font, graphics and story features depend on them.
