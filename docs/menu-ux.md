# Better menus: one island, walked by the captain

This is the design of the new menus. Steps 1 to 4 of the [build order](#build-order) are in the game, the walks are not. The pictures come from a rough prototype that uses the real renderer, art and controls. You can walk around in it, see [Try it](#try-it).

You approved the look and answered the open questions, see [Decided](#decided). New in this version: [progress during levels](#progress-during-levels), the [switch for the course](#who-chooses-minimal-mode), and all controls now come from the [GUI library](../src/gui/README.md).

The look follows the samples on the [page of the art pack](https://pixelfrog-assets.itch.io/treasure-hunters): scenes framed by rock, big clouds, palms in groups, a real ship's inside, and signs with ribbons and a white line around them. The menus and the way they work are the same as in the first version.

## The idea

All menus are signs on one small island. When you choose Settings, the captain runs over the beach, drops through a hatch and lands in front of the Settings sign.

**The menu never waits for him.** The new sign works from the first moment. The walk is something nice to look at, not something to sit through.

![The whole world](menu-ux/world.png)

| Place           | What is there                  | What it looks like                                             |
| --------------- | ------------------------------ | -------------------------------------------------------------- |
| **Jetty**       | Login, register                | Wooden jetty, a ship has just arrived                          |
| **Beach**       | Main menu                      | Palms, clouds, and the character you chose                     |
| **Hill**        | Map: progress and level picker | The highest point, with a flag                                 |
| **Hold, left**  | Settings                       | Inside an old ship under the beach: planks, portholes, candles |
| **Hold, right** | Profile                        | The same ship, with shelves for treasure                       |

The picture shows every sign open. In the game only the sign you are using is open. The others are closed and show their name. The two characters you did not choose live elsewhere on the island.

## How the menus lead to each other

![Menu flow](menu-ux/flow.png)

Every place is one step from the main menu, and Back always leads there. If you came to Settings from the login sign, Back leads to the login sign.

### Where today's menus go

| Today                                                          | New place                                                                                           |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Main menu, logged out: Login, Register, Settings               | The login sign, open at once. Register and Settings are on it                                       |
| Main menu, logged in: HTML Mode, CSS Mode                      | Main menu: "Continue - HTML level 23" and "CSS level 5"                                             |
| Mode menu: Continue, Start Game                                | The same two buttons. The extra menu is gone                                                        |
| Mode menu: New Game, which asks first                          | "Reset HTML" / "Reset CSS" in Profile, which ask first. To play an old level again, use the map     |
| Mode menu: "All Levels Complete!"                              | The finished mode loses its button on the main menu. With both finished: "All 100 levels finished!" |
| Login and Register forms, their errors, their Back buttons     | The same forms on the jetty. No Back, because nothing is behind them                                |
| Settings: character, font, Profile                             | Settings has character, font and story/minimal, also in a level. Profile has its own place          |
| Profile: email, progress, reset, log out, and their messages   | Profile. Log out is also on the main menu                                                           |
| "Could not reset", "Could not log out"                         | A line on the sign where it happened                                                                |
| Level: pause menu with Continue, Settings, Exit                | Stays in the level. Exit returns to where the level was started: map or main menu                   |
| Level: win menu with Next level, Exit                          | Stays in the level, and shows the progress. Every tenth level leads to the map                      |
| After the last level of a mode                                 | The map, with everything finished                                                                   |
| Levels switched off by the teacher: the buttons just disappear | "The levels are closed right now." and a "Check again" button                                       |

## The places

### Main menu

![Main menu](menu-ux/main-computer.png)

The big button continues the mode you played last. It is already selected, so Enter is enough.

The main menu also tells the player when something is unusual. Two of these are silent today: levels switched off, and progress that could not be loaded.

| First visit                      | Levels switched off           |
| -------------------------------- | ----------------------------- |
| ![](menu-ux/main-first.png)      | ![](menu-ux/main-closed.png)  |
| **Progress could not be loaded** | **Some levels not saved yet** |
| ![](menu-ux/main-offline.png)    | ![](menu-ux/main-unsaved.png) |

[All finished](menu-ux/main-done.png) has a picture too.

### Login and register

![Login](menu-ux/login-computer.png)

### Map

![Map](menu-ux/map-computer.png)

[The map with every level finished](menu-ux/map-done.png).

### Settings

![Settings](menu-ux/settings-computer.png)

You choose the character by its picture. "Game: Story / Minimal" is new. The graphics level from the roadmap would be one more row.

### Profile

![Profile](menu-ux/profile-computer.png)

Every ten levels put one piece of treasure on the shelf, ten in all. Missing pieces are shadows. [Reset asks first](menu-ux/profile-confirm.png), as today.

The upper shelf has the pieces of the map from the HTML levels. They are grey, and get their colors with the CSS levels. The lower one has the diamonds and the golden skull. See [The grey map](level-layouts.md#the-grey-map).

## Progress during levels

After a win the next level starts without the map in between. So the levels themselves show how far you are.

![Level 23 with the trail](menu-ux/level-computer.png)

**A trail runs through the rock under the floor**, with one mark for each of ten levels. Yellow marks are finished, the one with the white edge is this level, and at the end is the next piece of treasure, as a shadow. No tag and no character can ever be there, so it covers nothing. It stands still, so it does not distract and costs almost no time to draw.

| After a win                   | After every tenth level    |
| ----------------------------- | -------------------------- |
| ![](menu-ux/win-computer.png) | ![](menu-ux/win-tenth.png) |

**After a win the trail grows by one mark**, and the sign says how many levels are left to the treasure. "Next level" is already selected, so Enter goes on at once and nobody has to wait for the mark. After every tenth level the treasure gets its colour, and the button leads to the map, where it now lies.

- **Why ten and not fifty?** "7 more levels" feels close, "27 more levels" does not. How many of the 50 are done is on the map and in Profile.
- **Playing an old level again** shows the marks that are finished, which is all ten once the treasure is found. After the win, the first button is "Map".
- **Minimal mode** has no trail and no treasure. The win sign says "23 of 50".
- **On phones** the trail is twice as big, like the other controls in a level ([sideways](menu-ux/level-sideways.png), [upright](menu-ux/level-upright.png)). The win sign too ([sideways](menu-ux/win-sideways.png), [upright](menu-ux/win-upright.png)).

_Main alternative:_ a bar at the top of the screen. It is easier to notice, but it makes the board smaller or covers a part of it.

_For later:_ the chest in the level could open after every tenth win. The pack has the animation (`Chest`).

## The hard questions

### How long may a walk take, and how do you skip it?

**At most 1.1 seconds. The camera arrives after 0.7.** Any key, or a press next to the buttons, ends the walk at once. You rarely need that, because the new sign already works.

![Main menu to Settings](menu-ux/walk.png)

To make this possible:

- The captain runs at about 480 pixels per second in the menus. I measured about 98 for a character in a level.
- Without a limit, the walks take 0.4 to 2.3 seconds at that speed. Longer ones are sped up to fit.
- His standing places are close to the hatch, even though the signs are far apart.
- There is never a walk before a level starts or after it ends.

_Main alternative:_ the camera follows him, and the menu opens when he arrives. That looks more like a real level, but every visit to Settings costs one or two seconds.

### What if the player clicks something else during a walk?

**He turns around and goes there**, from where he is. If he is in the air, he lands first. Clicks never queue up. The first press while the camera still moves only ends the walk, unless it hits a button, because nobody can aim at a moving sign.

_Main alternative:_ ignore clicks until he arrives. This is simpler, but feels broken.

### Keyboard, mouse, touch

|              |                                                                               |
| ------------ | ----------------------------------------------------------------------------- |
| **Keyboard** | Arrows move between buttons, Enter chooses, Escape goes back. Tab still works |
| **Mouse**    | Click a button. You can also click any other sign you can see                 |
| **Touch**    | The same as the mouse                                                         |

Today only Tab and Enter work in the menus.

_Main alternative:_ the player steers the captain with the arrows and stands in front of a sign to open it. It is charming the first time. But it is slower, needs touch buttons in the menus, and is hard for someone who cannot use a game controller or keyboard well. It could be added later as an extra.

### Phones

| Sideways                       | Upright                       |
| ------------------------------ | ----------------------------- |
| ![](menu-ux/main-sideways.png) | ![](menu-ux/main-upright.png) |
| ![](menu-ux/map-sideways.png)  | ![](menu-ux/map-upright.png)  |

It is the same world and the same signs, only shown bigger. Upright, the signs are narrower, so that they can be shown as big as possible. The captain stands below the sign instead of next to it, and the map has 5 levels per row instead of 10. The level buttons on the map are at least 45 pixels apart on these two screens, which is enough for a finger. On a smaller phone it can be less. Phones leave out the speech balloons.

More pictures: login ([sideways](menu-ux/login-sideways.png), [upright](menu-ux/login-upright.png)), settings ([sideways](menu-ux/settings-sideways.png), [upright](menu-ux/settings-upright.png)), profile ([sideways](menu-ux/profile-sideways.png), [upright](menu-ux/profile-upright.png)).

### The student with one hour

**One click, or just Enter, from opening the page to the next level.** Today it is two. After a win, "Next level" is selected, so Enter goes on. In minimal mode there is never a map in between.

**Minimal mode does not use this world.** It shows the same signs on a plain background, without the captain and without moving. So there is only one set of menus to build and test.

_Main alternative:_ minimal mode uses the world without walks. That is less plain, and loads scenery nobody asked for.

### Who chooses minimal mode?

**A switch on the server decides how the game starts. The player can change it in Settings.**

- The switch is one more entry in the settings the game already loads from the server, next to `playEnabled`: `defaultMode`, with the value `minimal` or `story`. Without it, the game starts in story mode.
- **What the player chooses lasts until they log out.** Then the switch counts again. Otherwise the next student on a shared computer would start with the choice of the one before.
- If the server can't be reached, the game uses the last value this computer has seen.
- A change of the switch counts from the next time the game is opened. Nobody is moved to another mode in the middle of a level.

The prototype has the choice in Settings, but not the switch.

### The map: 100 levels, and playing one again

- HTML and CSS have a tab each, with 50 levels on one page. No scrolling.
- **Green** levels are finished. The **next** one looks different and has a spinning coin. Later ones are faded. Every tenth level has its piece of treasure, as a shadow until you get there.
- **You can choose every finished level and the next one.** Later ones stay locked, so nobody can skip ahead in the course.
- **Playing an old level again never changes the progress, and is not recorded.** After winning it, the first button is "Map".

### Slow computers and reduced motion

**Computers set to reduced motion get no walks:** the camera jumps and the captain is already there. The planned "graphics level" setting should do the same on its lowest step.

I measured the prototype in Chrome without a GPU, at 1366 x 650, on this computer and with its processor slowed down six times:

| Frames per second            | Normal | 6x slower |
| ---------------------------- | ------ | --------- |
| Main menu                    | 60     | 54        |
| Map                          | 60     | 52        |
| Walking all the time         | 59     | 40        |
| For comparison: HTML level 1 | 60     | 35 to 39  |

The menus were measured once, so small differences mean nothing. The level ran at the same speed with and without the trail (three runs each).

An early version of the scenery halved the speed of the main menu. The cure was simple: everything that stands still is drawn as one picture, and only the moving parts on top of it. The real menus must do the same.

I have not tested a really old computer, or Safari 14.

### Log out on shared computers

**On the main menu, next to the email address: one click.** Today it takes three. It is also in Profile. The captain walks back to the jetty, so everybody can see that nobody is logged in.

Two things to know:

- Levels that could not be saved stay on that computer until the same student logs in there again. Log out should warn: "2 levels are not saved yet."
- Character and font are saved per computer, not per student. The next student gets the previous one's choice.

_Main alternative:_ only in Profile. The main menu is calmer, but students forget it.

## What has to be built

### Controls

The [GUI library](../src/gui/README.md) has most of what the menus need. The prototype uses it for everything in the first table.

| In the menus                           | In the library                              |
| -------------------------------------- | ------------------------------------------- |
| Sign with paper, ribbon and back arrow | `Window`                                    |
| White line around it                   | `OutlineGroup`                              |
| Buttons, and the numbers on the map    | `Button`, with a fixed size for the numbers |
| Font, story or minimal, HTML or CSS    | `OptionPicker`                              |
| Bars in Profile                        | `ProgressBar`                               |
| Login and register                     | `FormLayout`, with its own board hidden     |
| Icons, texts, bigger parts in levels   | `Icon`, `Text`, `Magnifier`                 |

Missing in the library when this was designed. Steps 2, 3 and 6 added all of it:

| Missing                                                             | Used for                                                             |
| ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Button with a picture                                               | Characters in Settings                                               |
| Button with an icon and a word                                      | Map, Settings and Profile on the main menu                           |
| Trail of ten steps                                                  | In levels and on the win sign                                        |
| Speech balloon                                                      | The captain                                                          |
| Arrow keys and Escape for a whole sign                              | All menus. Today it is only Tab and Enter                            |
| Form inside a `Window`                                              | Login, so that it looks like the other signs                         |
| Small fix: a `Window` must hide page elements behind its ribbon too | The win sign. Today the solution picture can shine through the title |

### Engine

_Built in step 4: everything except walking._

- **A camera.** Moving the view today also resizes the canvas every time. It needs a way to move the view only.
- **Walking to a place.** A list of steps (run, jump, fall) without physics. The prototype has one, about 200 lines.
- **Unused signs as one picture.** The engine can already do this. It matters, because the store for ready-made pictures holds only 100, and the map alone has 50 numbers.
- **Crisp font on closed signs.** Words in the crisp font are page elements, and those are left out of a ready-made picture. Closed signs need the pixel font, or must not be stored as a picture.
- **Focus without scrolling.** The browser scrolls the page when a button outside the screen gets the focus. Newer browsers can switch this off. Safari 14 can't, so the game has to scroll back there.
- **Loading the inside of the ship.** Its planks and back wall are in `TileSets.aseprite`, on the layer "Background". That layer is a picture, not a tilemap, so `AssetsLoader` leaves it out. The engine can already read it as a frame; what is missing is a way to list it in `assets.json` and cut it into tiles. The prototype does this in about 20 lines.
- **Single frames as scenery.** Barrels, bottles, crates and the light of the portholes are frames of animations. A level background can only hold tiles and whole animations. The prototype turns those frames into tiles.

### Art

All art in the pictures comes from the Aseprite files in `public/sprites/Treasure Hunters`, read by the game's own loader. No PNG is used, and no Aseprite file has to change.

| For                             | File                                              | Tilemap, layer or tag                                                                   |
| ------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Sky, sea, clouds                | `Palm Tree Island (ArtBoard)`                     | Tilemaps "Sky and Water", "Clouds"                                                      |
| Glitter on the water            | `Water Reflect`                                   | "Big", "Medium", "Small"                                                                |
| Ground, rock, grass             | `Palm Tree Island (ArtBoard)`                     | Tilemaps "Terrain", "Grass"                                                             |
| Palms                           | `Palm Tree Island (ArtBoard)`, `Palm Tree`        | Tilemaps "Palm Trees Front", "Palm Trees Back"; tags "P Front", "P Back"                |
| Jetty, hatch, shelves           | `TileSets` (Pirate Ship)                          | Tilemap "Platforms"                                                                     |
| Posts, chest with coins         | `Palm Tree Island (ArtBoard)`                     | Tilemap "Objects", tile 10; tiles 6 and 7                                               |
| Planks and walls of the ship    | `TileSets` (Pirate Ship)                          | Layer "Background", see above                                                           |
| Chains, door, portholes         | `Decorations` (Pirate Ship)                       | "Small", "Big"; "Door"; "Window", "Window Light"                                        |
| Candles                         | `Decorations` (Pirate Ship)                       | "Candle", "Candle Light"                                                                |
| Barrels and bottles in the ship | `Decorations` (Pirate Ship)                       | The six frames of "Other"                                                               |
| Flag                            | `Flag`                                            | "Flag"                                                                                  |
| Ship at the jetty               | `Merchant Ship`                                   | "Ship Idle" with the sail "No Wind"                                                     |
| Clear water in front            | `Merchant Ship`                                   | "Water", "Reflexes 1", "Reflexes 2"                                                     |
| Crate, barrel                   | `Merchant Ship`                                   | The "Idle" tags inside "Box" and "Barrel"                                               |
| Treasure, coin on the map       | `Pirate Treasure`                                 | The coin, diamond, potion, bottle and skull tags; "Small Map 1"; "Idle" is the open map |
| Captain                         | `Captain Clown Nose`                              | "Idle", "Run", "Jump", "Fall"                                                           |
| Dust when he runs               | `Dust Particles`                                  | "Run"                                                                                   |
| Characters                      | `Pink Star`, `Crabby`, `Fierce Tooth`             | "Idle"                                                                                  |
| Signs, buttons                  | `Wood and Paper Boards`, `Wood and Paper Buttons` | Tilemap "Wood and Paper"                                                                |
| Ribbons, bars                   | `Wood and Paper`                                  | Cut out by the GUI library                                                              |
| Icons on buttons                | `Chars`                                           | Tilemap "Chars", tiles 53, 62, 72 and 76                                                |
| Name of the game                | `CharsHero`                                       | The big letters the game already has                                                    |

The captain's file has one more tag, "Ground", for landing. His sword and knocked-out animations are only PNGs. The menus don't need them.

Still to draw:

- **Perhaps a speech balloon for text.** `Dialogue.aseprite` only has the small "!", "?" and "Dead" bubbles. The prototype draws one in their style with a few rectangles. That may be good enough.
- **Perhaps a ladder and a climbing captain.** The pack has neither. Until then he jumps up over two shelves, which looks fine to me.
- **Perhaps a thicker progress bar.** The coloured part of the pack's bar is only one pixel high, which is hard to see in Profile.
- **Better icons.** The font has no person and no map. Profile uses the trophy, and Map uses nine dots.

Useful for later, in the same files: the door can open (`Decorations`), the four small map pieces and a big map that unfolds (`Pirate Treasure`).

Nothing here needs shadows, light or shaders. They can be added later. The light of the candles and portholes is part of the drawings.

## Build order

Each step is useful without the next one.

1. **Fix progress for old levels.** _Done._ Playing one again must not set the player back.
2. **New menus on a plain background.** _Done, see [below](#step-2-as-built)._ With the controls of the GUI library. One-click Continue, log out on the main menu, the messages for unusual situations, Escape and arrow keys. _This is also minimal mode._ The switch on the server belongs here too.
3. **The map**, still on a plain background, and the trail in the levels. _Done, see [below](#step-3-as-built)._
4. **The world, without walking.** _Done, see [below](#step-4-as-built)._ The island behind the signs, and the camera.
5. **The captain walks.** _Done, see [below](#step-5-as-built)._
6. **Extras:** treasure, balloons, more life in the scenery. _Done, see [below](#step-6-as-built)._

After step 3 the course has everything it needs. If the walks turn out to be annoying, you can stop after step 4.

### Step 2 as built

- All menus and the ways between them are in `src/game/scenes/menu/GameMenus.ts`.
- The switch on the server is an entry `defaultMode` in the `settings` collection, `story` or `minimal`. Without it, the game starts with `story`. If the server cannot be reached, the last value counts.

### Step 3 as built

- The map is `src/game/scenes/menu/LevelMap.ts`, the trail is `StepTrail` in the GUI library, and the list of treasure is `src/game/treasure`.
- Exit and "Map" go to the map if the level was started there. Exit goes to the main menu otherwise.
- **Minimal mode has the map too, but without treasure and coin.** It never comes up by itself between levels, only after the last one of a mode.
- While the levels are closed, the map shows the progress and why nothing can be chosen.
- The last treasure for CSS is a small map with a cross. The big open map of the prototype does not fit into the trail.
- In Chrome without a GPU, with all 50 levels finished: 60 frames per second, and 42 to 48 with the processor slowed down six times. HTML level 1 has 28 there.

### Step 4 as built

- Everything is in `src/game/scenes/menu/island`: `Island.ts` (signs, places, view, characters), `scenery.ts` and `terrain.ts` (the picture), `SpeedCheck.ts`. A menu is a `SignScene`, which stands on the island or in front of a plain background.
- **The view does not use a camera of the renderer.** The island moves instead, with `translation`. One `Island` goes along from scene to scene.
- **All places are shown equally big.** The size comes from the map, the biggest sign. If a sign gets bigger, change the table `LAYOUTS` in `Island.ts`; a test compares them.
- **The new menu works at once, while the view still moves.** The old sign is only a picture then. With the crisp font it closes at once, because crisp words cannot be in a picture.
- Glitter on the water moves, so it is drawn over everything that stands still. It must not touch a palm; a test checks that.
- The way back is a red button on the corner of the frame. The pack has no red ones, so it is a green one in other colours.
- With reduced motion the view jumps. It also jumps when coming back from a level.
- Signs of other places can be clicked where a wide screen shows them, after logging in.
- **Slow computers lose the island by themselves.** The game measures for 2 seconds after the start, twice if the first time was slow. Below 25 frames per second the island disappears, and the menu stays where it is. The game remembers that for a week on this computer, then tries again. Choosing "Story" in Settings tries again at once. The limit is not 30, because some devices draw exactly 30 to save their battery.
- In Chrome without a GPU, at 1366 x 768: 60 frames per second. With the processor slowed down six times, the main menu and Settings still have about 60, and the map 57, or 40 while other programs keep the computer busy. Opening the map takes one longer moment there (0.4 to 0.7 seconds), for its 50 buttons. Slowed down twenty times the main menu has 44, or 10 to 20 on a busy computer.
- Not tried on a really old computer, or on a real phone or iPad.

### Step 5 as built

- `route.ts` knows the ways and `Captain.ts` walks them, without physics. Every walk takes at most 1.1 seconds; longer ones are sped up.
- **He can turn around at any time.** In the air he lands first. The two planks in the hatch are places to land too, so he does not have to climb all the way up before he goes back.
- **The view swings past the hatch** on its way into the ship and out of it. The signs are shown bigger than in the pictures above, so the hatch would not be visible otherwise. For the same reason he falls twice as fast as in the prototype: he stays in view. On upright phones only the start of the drop can be seen. Between the login and Settings there is no swing, because he gets to the hatch too late.
- **What ends a walk:** any key, or a press next to the buttons. Enter, Space and Escape don't, because they open something else, and he goes there from where he is.
- No walk with reduced motion, in minimal mode, or after a level.
- If the places of signs or the hatch change, the tests walk all ways, turn around everywhere, and check that he never goes through rock.
- The walks cost almost nothing: with the processor slowed down six times, 54 to 60 frames per second on the way, as before. Only opening the map has less, because of its 50 buttons.

### Step 6 as built

**Speech balloons**

- `Balloon` is part of the GUI library, for everybody who says something. The pack only has the small "!" and "?", so it is drawn in their style.
- What the captain says is in `src/game/scenes/menu/captainLines.ts`. Keep it short, because there is little space.
- He speaks when he has arrived, and stops when he leaves.
- **A balloon never covers a sign and is always completely visible.** The app tells the island how much of it the screen shows. If the space beside the sign is too small, a line gets up to three rows, and after that there is no balloon. A test tries every line next to every sign, in windows of all widths.
- Phones have no balloons, as planned.

**Shelves with treasure**

- `shelves.ts`: one shelf for HTML and one for CSS, with a piece for every ten levels. Missing pieces are shadows.
- **They are on the left, above the captain**, not on the right as in the picture. Since the signs are shown bigger, only half of them would be visible there on a usual laptop.
- **Phones have them too.** Held upright, they are above the sign. If the sign needs that space itself, for a message, they go away.
- Both shelves are one picture, which is drawn again only when there is another piece.

**More life on the island**

- **Clouds drift and ships sail along the horizon.** They need 5 to 15 minutes from one side to the other, so that they don't distract from the menu. With reduced motion they stand still.
- `Sky.ts` draws them behind the one big picture of the island, together with the sky and the sea, which are only a few flat colours. A second big picture would be slow without a GPU.
- The pack has no small ships, so they are drawn (`farShips.ts`), as pale as things far away are.
- **A chest on the beach opens and closes** when you press it, with the mouse or a finger. It is only for fun, so the keyboard skips it. It stays as it is while you look at other menus.

### A second look

The menus worked, but each was one paper with buttons on it, and in a level they were tiny. Now they are put together like the samples in the gallery. The pictures higher up show the older look; the current one is in `tests/goldens/game`.

- **Things lie on the bare wood.** Papers are pinned to it, and only where there is something to read. The map stays one big paper.
- **A second board** in the same outline has what is next to the main thing: Map, Settings and Profile on the main menu, font and mode in Settings. On upright phones it is below.
- **One big button** per menu, in the letters of titles: Continue, Next level, Login.
- **A ribbon over the corner** is the way out: Log out, Exit, Register.
- **A ribbon in two parts** switches between two views: HTML and CSS on the map, the solution and the current result in a level.
- **Settings** has the name of the chosen character on a sign. **Profile** has a picture of them.
- **Resetting** has a red button, because it cannot be undone.
- **In a level everything is twice as big**, on computers too, which makes it about as big as the menus outside. The pause menu also shows how far the treasure is. Exit is its only way out of the level.
- **Arrow keys** go from board to board, also when nothing there is in the same row.

## Decided

By you, on 22 December 2026:

1. **After a win: straight to the next level, and the map after every tenth.** Levels show the progress themselves, with [the trail under the floor](#progress-during-levels).
2. **Minimal mode:** a switch on the server decides how the game starts, and the player can change it in Settings.
3. **Later levels stay locked.**
4. **Playing an old level again is not recorded.**
5. **The look**, as in the pictures here.

## Try it

```powershell
npx vite --config prototypes/menu-world/vite.config.ts
```

Then open <http://localhost:4310>. The panel in the corner changes speed, camera and the player's state. Levels are the real ones, and "Win this level" in the panel saves you from solving them. Any email and password will do. The prototype never talks to the server and is not part of the game.
