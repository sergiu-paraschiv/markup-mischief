# Level layouts

Ten places for the levels, a new one every ten levels, **only in story mode**. Minimal mode has [one plain room](#the-plain-room-of-minimal-mode) for all levels. All of them use the art the game already has.

**All ten are built.** They are in `src/game/scenes/level/places/`. The pictures here are from the prototype, so the game differs in details.

![All ten places, HTML on the left and CSS on the right](level-layouts/overview.png)

## The idea

Today all 100 levels share one place, with a solution board of 300 × 260 pixels. The first levels need far less than that, so they are small for no reason. Here every place is only as big as its ten levels need, and the game zooms in.

The places tell a journey: from the jetty over the island for HTML, then across the sea and through the ship to the treasure for CSS.

| Levels     | Place                                           | Platforms                          | Board                 | Bigger than today |
| ---------- | ----------------------------------------------- | ---------------------------------- | --------------------- | ----------------- |
| HTML 1–10  | [The jetty](level-layouts/html-1.png)           | 3 rows, like stairs                | Small, right          | 59%               |
| HTML 11–20 | [The beach](level-layouts/html-2.png)           | 4 rows, a pyramid                  | Left                  | 49%               |
| HTML 21–30 | [The cave](level-layouts/html-3.png)            | 5 rows on chains, some with a gap  | Tall, right           | 39%               |
| HTML 31–40 | [The lookout](level-layouts/html-4.png)         | 5 rows, zigzag, high above the sea | Wide, right           | 32%               |
| HTML 41–50 | [The temple](level-layouts/html-5.png)          | 6 long rows between two pillars    | Large, right, at dusk | 26%               |
| CSS 1–10   | [Two sandbanks](level-layouts/css-1.png)        | 3 rows on each side                | Wide, in the middle   | 39%               |
| CSS 11–20  | [On deck](level-layouts/css-2.png)              | 4 rows on each side of the mast    | It is the sail        | 25%               |
| CSS 21–30  | [The hold](level-layouts/css-3.png)             | HTML upstairs, CSS downstairs      | Right                 | 20%               |
| CSS 31–40  | [The gun deck](level-layouts/css-4.png)         | Two floors with 4 rows each        | Left                  | 12%               |
| CSS 41–50  | [The treasure chamber](level-layouts/css-5.png) | 8 rows on each side                | Large, in the middle  | 14%               |

"Bigger" is the size of tags and characters on a screen of 1366 × 768. The first and the last place, today and new:

![Today on the left, new on the right](level-layouts/compare.png)

## Rules for all of them

- The solution board is always on screen, fully visible, and never covers a tag.
- **The Solution and Result tabs are always right below the solution board**, in every place and on every screen. `belowBoard()` puts them there, and a test checks it.
- The Menu button, the tabs, the sign and the trail stay equally big on a computer, whatever the zoom is.
- Rows are one tile apart. The characters can't jump much higher.
- The scenery goes on outside the picture, so wide screens show more of it instead of black sides.

## What was checked

- **Space:** the tags of all 100 levels fit, both mixed up and in the right order. On phones they are 1.5 times as big, and a test plays the levels with the least room that way.
- **Jumps:** every row can be reached from the one below, tried with the real physics of the game (70 jumps).
- **All ten places, in the game:** a whole level played by a test, turning a phone, and a WebKit from January 2021.
- **Not checked:** a real phone.

## Phones

Upright, the board moves above the platforms, and everything is up to twice as big as today. The treasure chamber gains 44%: it has the most rows, and there the side of the CSS is below the other one. These are three of the places:

![Three places on an upright phone](level-layouts/phones-upright.png)

On its side, a phone gains up to 36% in the first places. The last two CSS places are not bigger than today (2 to 4% smaller), and the buttons get crowded in some places.

![Four places on a phone on its side](level-layouts/phones-sideways.png)

Tags are 1.5 times as big on phones, see `tagSize.ts`. They can't be bigger: a held tag is lifted by its own height, so that it lands on top of a tag on the same floor. More would be above the next platform, 32 pixels up. In minimal mode, some levels also have no room for tags 1.7 times as big.

## What moves

Everything here is behind the tags, and small, slow or rare, so that it doesn't distract. Most of it is in `life.ts`. Minimal mode has none of it.

| Place                                  | What moves there                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------- |
| All places with a view                 | Clouds, ships on the horizon, light on the sea                                              |
| Jetty, beach, lookout, sandbanks, deck | Gulls                                                                                       |
| Jetty, sandbanks                       | Waves, and light in the near water                                                          |
| Beach, cave                            | A shell opens now and then                                                                  |
| Cave                                   | Water drips from the ceiling, and diamonds turn                                             |
| Temple                                 | Fireflies                                                                                   |
| Deck                                   | The ship sails: the light on the sea passes by, and the helm turns                          |
| Hold, gun deck                         | Chains swing, and dust floats in the light of the portholes. Lanterns sway on their chains. |
| Treasure chamber                       | Gold sparkles, and water drips                                                              |

It costs less than 0.1 ms per frame, and a WebKit from January 2021 shows as many frames as before.

## Light

All ten places and the island behind the menus have it, but not minimal mode. It is all in `src/game/light`.

**Places with a view** have a sun behind the clouds, beams between the clouds, bright edges on what looks at the sun, and a path of glitter below it. The jetty and the sandbanks also have livelier near water. In the temple it is dusk: the sun is pink, and the rest is darker.

**Rooms and caves** are dark, with warm light around lanterns and candles. In the ship, day falls in through the portholes. The hanging lanterns sway a few pixels, back and forth in 6 seconds, and their light moves with them. The two caves are brighter than the ship, and their light is warmer.

![All ten places with their light](level-layouts/light.png)

**On the island** the sun shines on the jetty, the beach and the hill, and the ship below has windows, candles and lanterns. The sun moves along when one walks to another sign, so that it is always next to it. On the way down into the ship, both kinds of light can be seen at once.

![The menus with their light](level-layouts/light-menus.png)

- The game draws itself as always. `GameLight` puts a see-through canvas over it, which the graphics card draws (`ShaderOverlay`). One of its pixels is one pixel of the art. It is WebGL 1, because Safari 14 has no other.
- `LightMask` makes a small picture of what is where, and only that goes to the graphics card. A shader draws what the light adds: `sunShader.ts` or `lampShader.ts`. What both need is in `shaderParts.ts`.
- Nothing casts a shadow. That was tried and looked wrong: the sea is far behind everything, and even dust had one.
- Away from the sun the sea has only a few glints. Each comes and goes slowly in its place. Many quick ones looked like lines that dance about.
- Dust and small bubbles get no light, and dark outlines stay dark: the bright edge is right behind them.
- No light falls on the solution board, the buttons, balloons, signs and menus, and only a bright edge on the tags, so everything is as easy to read as before. In a dark room the tags get a little darker, but much less than the wall behind them.
- Without a graphics card there are only the suns, which are part of `Sky`, and the lanterns: everything is as bright as ever.
- Where most frames take longer than 1/45 of a second for four seconds, the light goes off by itself. The game remembers that for a week. Levels and menus are measured apart, but it goes off in both. As long as there is light, the island itself is not measured, because the light could be what is slow.
- On the island the light stands still, like the clouds and the ships, for players whose computer is set to show less motion.
- "Light" switches it, in the settings of a level and of the main menu. Who turns it on keeps it, however slow it is. The setting is only there where it does something.
- A place gets light with `light` in its `LevelPlace`. There are two kinds, see `types.ts`. `sun` needs a sky: where the sun is, what it falls on, where the sea ends, and where the near water is. `lamps` is for dark rooms: up to eight lamps, four portholes, and where the room ends. `createRoomLight()` in `parts.ts` makes it from the lamps on each screen. `lantern.ts` has the lanterns, which the art doesn't.
- The sun has to be in a free piece of sky on every screen, not behind the board or a rock. A test checks that for the levels.
- Other scenes can have light too: `getLitPlace()` in `LitScene.ts` tells what is in them. The island does it with `litThings`.

How fast it is, and a page to try it without the menus: see the [prototype](../prototypes/light/README.md).

## Things to play with

Only in story mode, and nothing of it changes anything for the tags. See `places/toys.ts`, and `places/totems.ts` for the heads in the temple.

| Thing  | Where                            | What it does                                                                                                      |
| ------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Chest  | Jetty, beach, chamber            | Opens and closes. A coin jumps when it opens.                                                                     |
| Flag   | Lookout, deck                    | Goes down to the crow's nest and up again                                                                         |
| Cannon | Lookout, deck, gun deck          | Fires a ball into the sea, or at the wall on upright phones. The one that points at the teacher only makes smoke. |
| Shell  | Sandbanks, beach, cave           | Throws its pearl up, catches it and shuts. It still opens by itself now and then.                                 |
| Wheel  | Deck                             | Spins, slower and slower, and the light on the sea passes by as the ship turns. The next time, it turns back.     |
| Door   | Hold, one on each floor          | Opens and closes. In the dark, somebody looks around.                                                             |
| Eagle  | Temple, except on upright phones | Takes off from its pole, flaps its wings and lands again                                                          |
| Face   | Temple                           | Breathes out a swarm of fireflies                                                                                 |
| Tube   | Temple on upright phones         | Shoots a wooden peg over the top row. The face catches it in its mouth and chews.                                 |

- A click or a tap on it is enough, also where nobody can walk to.
- Next to it, the key that picks up tags works too, but tags always come first.
- The first time somebody comes next to one, a "!" appears above the head.
- Everything is behind the tags, and nothing works while a menu is open.

## The guide

In story mode somebody guides the player through all levels. In the HTML levels it is the captain:

| Place   | On a computer or a phone on its side | On an upright phone               |
| ------- | ------------------------------------ | --------------------------------- |
| Jetty   | On the land beside it                | On top of the board               |
| Beach   | On the sand below the board          | On top of the board               |
| Cave    | On the ground beside the platforms   | On a ledge of rock near the board |
| Lookout | In the crow's nest below the flag    | On top of the board               |
| Temple  | On the right pillar                  | On top of the board               |

In the CSS levels the captain is the second character, so somebody else has to guide. The story is that the captain goes to school: Crabby teaches CSS to him and to the player, or Pink Star if the player is Crabby. When the player becomes the teacher in the settings of a level, the two swap. The captain is clumsy on the sandbanks, gets better on the ship, and in the treasure chamber the teacher calls him "Captain" again.

| Place            | On a computer or a phone on its side | On an upright phone |
| ---------------- | ------------------------------------ | ------------------- |
| Sandbanks        | On a high plank beside the board     | On top of the board |
| Deck             | On the lower yard, beside the sail   | On the upper yard   |
| Hold             | On the floor below the board         | On top of the board |
| Gun deck         | Among the guns below the board       | On top of the board |
| Treasure chamber | On a ledge above the short rows      | On top of the board |

The player has to find the solution: the guide says what a new tag does, asks a question or reminds of a general rule, but never which tag goes where, or who gets which style. Only HTML level 1 is a lesson. All lines are in `guideLines.ts`, and `LevelGuide.ts` decides when he says them:

- In HTML level 1 he explains walking, picking up and letting go, each when the player gets there. He says "space" or "GRAB", depending on the device.
- At the start of the other levels he gives a tip.
- A press on him repeats the tip, and another press gives the next one. He also gives the next one after 75 seconds without winning, or 25 without a key.
- When nobody plays he tells up to three jokes, then he is silent until somebody does.
- He is silent behind menus, and his balloons never cover anything. A test checks that every line fits on every kind of screen.

Another place needs `guide` in its arrangements, and its levels need lines. If there is no room above him, his balloon can be beside him: then its tail is at that side.

## The grey map

This is why the captain goes to school. Every ten HTML levels the player finds a piece of a map, and after level 50 the whole one. All of it is grey.

- "Show the map" after HTML level 50 opens a short scene on the ship: the four pieces fly together, the map unfolds, and the captain asks why it is grey. It only has HTML, which says what is there, and how it looks is CSS. So he wants to learn it, and the ship sails to the sandbanks, where the CSS levels start.
- After CSS levels 10, 20, 30 and 40 a quarter of the map gets its color back, and after level 50 the red cross appears. The CSS levels also have the diamonds and the golden skull.
- Both modes are open from the start. Who has done some CSS before HTML level 50 gets a map with these colors, and other lines. Without the whole map nothing happens after the CSS levels.
- "Next", Enter or a press anywhere goes on, and "Skip" or Escape ends it. For those who do not like motion nothing flies or sails.
- The ribbon "Story" on the map shows the last scene of a mode again. The one of HTML is always the first, grey one, and before CSS level 10 it is on both maps.
- Minimal mode and computers that are too slow for the island do not have it.

The lines are in `storyLines.ts`, in `src/game/scenes/story`. A test checks that they fit on every kind of screen. The colors are computed once from the art, see `src/game/treasure`.

![The grey map](level-layouts/grey-map.png)

## Several right orders

Sometimes the same tags in another order are also correct HTML and look exactly the same, for example a link around a leaning word, or a leaning word around a link. All such orders win. They are the `alternativeSolutions` in `levels.json`, and a test compares their pictures pixel by pixel. What does not win although it looks the same is HTML that is wrong or makes no sense: empty paragraphs, a paragraph inside `<strong>`, or a list item directly inside another one.

## The plain room of minimal mode

One room for all 100 levels, see `plain.ts`. It is for concentrating, for example in the course:

- A flat wall, a floor and six equally wide platforms. No sky, sea, light, guide, trail or treasure.
- Everything is in the same spot in all levels and on all screens. Levels with CSS only add a wall in the middle, and the platforms on the other side of it.
- Nothing moves by itself but the character one plays. The other one stands still until it is their turn (`isCalm` in `LevelPlace`).

One can also choose story or minimal mode in the settings of a level. The platforms are not the same, so the level is built again in the other place. The tags keep their order (`placeTagRows()`), and the active character and the time stay as they were.

## Building them

- A level reads its place from data: `LevelPlace` has the platforms, the size of the solution page, the scenery, and where everything is on a computer, on a phone on its side and on an upright phone. `createPlace()` chooses the place, `plain.ts` is the room of minimal mode, the others are for story mode. What they share is in `parts.ts`.
- Two platforms in the same row are two entries in `platforms`. Tags are still read from left to right, across the gap.
- A place whose scenery is not the same on an upright phone changes it in `adapt()`, see `createVariants()`. In the cave, the board hangs in a shaft above the platforms there. On the lookout, the gorge is further right, so that the trail is on solid rock.
- `createLight()` puts a see-through colour over the sky, for another time of day. The temple uses it for dusk.
- The places for CSS need two groups of platforms, `css` in `LevelPlace`, and `sides`: the areas one can press to switch to the other character. See `sandbanks.ts`.
- `createGround()` draws the planks of the ship instead of rock where its second test says so, and `createMast()` makes a thick post. See `deck.ts`.
- Rooms in the ship have `createShipWall()` behind them. With the two characters on different floors, the floor between them has to be a solid wall, because one can drop through platforms. `createWallsOfFloors()` makes it. See `hold.ts` and `gunDeck.ts`.
- In the treasure chamber the two sides are next to each other, but on an upright phone one is below the other. `cssShift` in the arrangement moves the platforms, tags and character of the CSS there, together with their walls (`cssWalls`). Turning the phone in the middle of a level keeps every tag where it is on its platform.
- An area in `sides` can have several parts. In the chamber the board covers a corner of each side, and in the deck the tabs are between them. No part may be below a tab.
- `createCaveRock()` draws rock without grass. The cave and the chamber use it.
- A new place has to be in `STORY_PLACES` in `index.ts` and in `PLACES` in `tests/game/level/places.spec.ts`.

To walk around in the places, see the [prototype](../prototypes/level-layouts/README.md).
