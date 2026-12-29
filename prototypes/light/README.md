# Light prototype

One level with its light, without the menus and the server. It is for judging the look and measuring the speed. The light itself is part of the game, in `src/game/light`: see [Light](../../docs/level-layouts.md#light).

Start it from the root of the project:

```powershell
npx vite --config prototypes/light/vite.config.ts
```

Then open <http://localhost:4312/?level=9>. The level can be played as usual, but there are no touch buttons. The L key switches the light. `&light=off` starts without it, and `&light=force` has it also without a graphics card. All levels have some, such as <http://localhost:4312/?type=css&level=25>. The menus are not here, only in the game.

With the server running, in this folder:

| Command                                | What it does                             |
| -------------------------------------- | ---------------------------------------- |
| `node pictures.mjs <folder> [level]`   | Takes pictures with and without light    |
| `node measure.mjs [html\|css] [level]` | Measures the speed, takes about a minute |

## Speed

Measured on 28 December 2026 in Chrome at 1366 x 768, on a computer with an RTX 3070 and an i5-9600K:

| Case                                                         | Without light                 | With light                                     |
| ------------------------------------------------------------ | ----------------------------- | ---------------------------------------------- |
| Work of the page for each frame                              | 0.60 ms                       | 0.67 ms                                        |
| The same with the processor slowed down 6 times              | 11.8 ms, 80 frames per second | 15.3 ms, 64 frames per second                  |
| No graphics card                                             | 60 frames per second          | The light stays off: 60 frames per second      |
| No graphics card, light forced (the processor does the work) |                               | 22 frames per second: that is why it stays off |

How long a weak graphics card needs is not known: there was no other card to try. That is why the game measures it and switches the light off where it is slow. The WebKit of January 2021 shows the light correctly.

The lamps in the hold cost a little more, measured on the same day:

| Case                                            | Without light                 | With light                    |
| ----------------------------------------------- | ----------------------------- | ----------------------------- |
| Work of the page for each frame                 | 0.89 ms                       | 1.10 ms                       |
| The same with the processor slowed down 6 times | 5.1 ms, 126 frames per second | 7.4 ms, 103 frames per second |
| No graphics card, light forced                  |                               | 17 frames per second          |

The two places with the most to do, measured on 29 December 2026:

| Case                                            | Without light                 | With light                    |
| ----------------------------------------------- | ----------------------------- | ----------------------------- |
| Sandbanks (sun): work for each frame            | 0.64 ms                       | 0.81 ms                       |
| The same with the processor slowed down 6 times | 8.3 ms, 105 frames per second | 15.7 ms, 61 frames per second |
| Chamber (lamps): work for each frame            | 0.83 ms                       | 0.96 ms                       |
| The same with the processor slowed down 6 times | 15.7 ms, 61 frames per second | 17.4 ms, 56 frames per second |

The menus stay at the 144 frames per second of the screen, also while the view moves.

The old try with Pixi.js replaced all the drawing and was not faster, because drawing was never the slow part.
