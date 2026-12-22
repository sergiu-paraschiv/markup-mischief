# Better menus: one island, walked by the captain

This is a proposal to decide on. Nothing in the game has changed. The pictures come from a rough prototype that uses the real renderer, buttons and art. You can walk around in it, see [Try it](#try-it).

This is the second version of the look. It follows the samples on the [page of the art pack](https://pixelfrog-assets.itch.io/treasure-hunters): scenes framed by rock, big clouds, palms in groups, a real ship's inside, and signs with ribbons and a white line around them. The menus and the way they work are the same as in the first version.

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
| Settings: character, font, Profile                             | Settings has character, font and story/minimal. Profile has its own place                           |
| Profile: email, progress, reset, log out, and their messages   | Profile. Log out is also on the main menu                                                           |
| "Could not reset", "Could not log out"                         | A line on the sign where it happened                                                                |
| Level: pause menu with Continue, Settings, Exit                | Stays in the level. Exit returns to where the level was started: map or main menu                   |
| Level: win menu with Next level, Exit                          | Stays in the level                                                                                  |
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

The treasure is only an idea. The roadmap's four map pieces could hang here instead.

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

It is the same world with bigger text. Upright, the captain stands below the sign instead of next to it, and the map has 5 levels per row instead of 10. The level buttons on the map are 44 pixels apart or more, which is enough for a finger. Phones leave out the speech balloons, and the treasure shelves where there is no space.

More pictures: login ([sideways](menu-ux/login-sideways.png), [upright](menu-ux/login-upright.png)), settings ([sideways](menu-ux/settings-sideways.png), [upright](menu-ux/settings-upright.png)), profile ([sideways](menu-ux/profile-sideways.png), [upright](menu-ux/profile-upright.png)).

### The student with one hour

**One click, or just Enter, from opening the page to the next level.** Today it is two. After a win, "Next level" stays selected, so Enter goes on. No menu, no walk, no map in between.

**Minimal mode does not use this world.** It shows the same signs on a plain background, without the captain and without moving. So there is only one set of menus to build and test.

_Main alternative:_ minimal mode uses the world without walks. That is less plain, and loads scenery nobody asked for.

### The map: 100 levels, and playing one again

- HTML and CSS have a tab each, with 50 levels on one page. No scrolling.
- **Green** levels are finished. The **next** one looks different and has a spinning coin. Later ones are faded. Every tenth level has its piece of treasure, as a shadow until you get there.
- **You can choose every finished level and the next one.** This is as far as a player can get today, so nobody can skip ahead in the course.
- **Playing an old level again never changes the progress.** After winning it, the first button is "Map".

The game can't do the last point yet. Today, winning level 3 again would set the player back to level 4 until the page is reloaded, and store the win as a new record. This has to be fixed before the map exists.

_Main alternative:_ all levels open. Good for teachers who want to show one, but then "how far did you get" needs a new answer.

### Slow computers and reduced motion

**Computers set to reduced motion get no walks:** the camera jumps and the captain is already there. The planned "graphics level" setting should do the same on its lowest step.

I measured the prototype in Chrome without a GPU, at 1366 x 650, on this computer and with its processor slowed down six times:

| Frames per second            | Normal | 6x slower |
| ---------------------------- | ------ | --------- |
| Main menu                    | 60     | 55 to 60  |
| Map                          | 60     | 58 to 59  |
| Walking all the time         | 60     | 41 to 44  |
| For comparison: HTML level 1 | 60     | 43 to 60  |

These are two runs, so small differences mean nothing. The new look first halved the speed of the main menu. The cure was simple: everything that stands still is drawn as one picture, and only the moving parts on top of it. The real menus must do the same.

I have not tested a really old computer, or Safari 14.

### Log out on shared computers

**On the main menu, next to the email address: one click.** Today it takes three. It is also in Profile. The captain walks back to the jetty, so everybody can see that nobody is logged in.

Two things to know:

- Levels that could not be saved stay on that computer until the same student logs in there again. Log out should warn: "2 levels are not saved yet."
- Character and font are saved per computer, not per student. The next student gets the previous one's choice.

_Main alternative:_ only in Profile. The main menu is calmer, but students forget it.

## What has to be built

### Controls

| Control                                 | Exists?                       |
| --------------------------------------- | ----------------------------- |
| Button: primary, secondary, text        | Yes                           |
| Text input and form with error line     | Yes                           |
| Sign                                    | Yes                           |
| Title on a ribbon                       | No                            |
| White line around a sign                | No                            |
| Button with an icon and a word          | No, but the font has icons    |
| Confirm sign                            | Yes, as a menu                |
| Text in several lines                   | No                            |
| Button with a picture, in a fixed size  | No                            |
| Choice group: one of several is pressed | Partly, the setting pickers   |
| Tabs                                    | No, could be the choice group |
| Progress bar                            | No                            |
| Level button: finished, next, later     | No                            |
| Back arrow on the corner of a sign      | Yes                           |
| Closed sign                             | No                            |
| Speech balloon                          | No                            |
| Arrow keys and Escape for a whole sign  | No                            |

### Engine

- **A camera.** Moving the view today also resizes the canvas every time. It needs a way to move the view only.
- **Walking to a place.** A list of steps (run, jump, fall) without physics. The prototype has one, about 200 lines.
- **Unused signs as one picture.** The engine can already do this. It matters, because the store for ready-made pictures holds only 100, and the map alone has 50 numbers.
- **Texts must not share a picture by mistake.** The ready-made picture of a text is stored under its words, but not its padding or icon. So a title "Settings" can get the picture of a button "Settings", shifted, and all icons look the same. The prototype works around it. The real fix is small, in `cacheKey` of `Text.ts`.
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
| Ribbons                         | `Wood and Paper`                                  | Tilemap "Wood and Paper", tiles 9, 10 and 15                                            |
| Icons on buttons                | `Chars`                                           | Tilemap "Chars", tiles 53, 72, 76 and 84                                                |
| Name of the game                | `CharsHero`                                       | The big letters the game already has                                                    |

The captain's file has one more tag, "Ground", for landing. His sword and knocked-out animations are only PNGs. The menus don't need them.

Still to draw:

- **Perhaps a speech balloon for text.** `Dialogue.aseprite` only has the small "!", "?" and "Dead" bubbles. The prototype draws one in their style with a few rectangles. That may be good enough.
- **Perhaps a ladder and a climbing captain.** The pack has neither. Until then he jumps up over two shelves, which looks fine to me.
- **Better icons.** The font has no person and no map. Profile uses a small arrow-like sign, and Map uses nine dots.

Useful for later, in the same files: the door can open (`Decorations`), a chest that opens (`Chest`), the four small map pieces and a big map that unfolds (`Pirate Treasure`).

Nothing here needs shadows, light or shaders. They can be added later. The light of the candles and portholes is part of the drawings.

## Build order

Each step is useful without the next one.

1. **Fix progress for old levels.** Playing one again must not set the player back.
2. **New menus on a plain background.** One-click Continue, log out on the main menu, the messages for unusual situations, Escape and arrow keys. _This is also minimal mode._
3. **The map**, still on a plain background.
4. **The world, without walking.** The island behind the signs, and the camera.
5. **The captain walks.**
6. **Extras:** treasure, balloons, more life in the scenery.

After step 3 the course has everything it needs. If the walks turn out to be annoying, you can stop after step 4.

## Your decisions

1. **After a win in story mode: next level, or map first?** The roadmap says the map comes "instead of jumping straight into a level". I recommend straight to the next level, and the map after every tenth, when there is new treasure.
2. **Who chooses minimal mode?** I recommend that the server setting decides how the game starts, and the player can switch it in Settings. If the course must look the same for everybody, the switch has to be hidden there.
3. **Do later levels stay locked?** I recommend yes, as today.
4. **Should playing an old level again be recorded?** I recommend no. If you want it for the course, it should be marked as a repeat.
5. **Do you like the island?** Jetty, beach, hill and hold are my choice. The new look is my reading of the pack's samples. The layout matters more than the theme: places close together, one step from the main menu.

## Try it

```powershell
npx vite --config prototypes/menu-world/vite.config.ts
```

Then open <http://localhost:4310>. The panel in the corner changes speed, camera and the player's state. Any email and password will do. The prototype never talks to the server and is not part of the game.
