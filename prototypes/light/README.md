# Light prototype

One level with its light and shadows, without the menus and the server. It is for judging the look and measuring the speed. The light itself is part of the game, in `src/game/light`: see [Light and shadows](../../docs/level-layouts.md#light-and-shadows).

Start it from the root of the project:

```powershell
npx vite --config prototypes/light/vite.config.ts
```

Then open <http://localhost:4312/?level=9>. The level can be played as usual, but there are no touch buttons. The L key switches the light. `&light=off` starts without it, and `&light=force` has it also without a graphics card. Only the HTML levels 1 to 10 have some.

With the server running, in this folder:

| Command                              | What it does                             |
| ------------------------------------ | ---------------------------------------- |
| `node pictures.mjs <folder> [level]` | Takes pictures with and without light    |
| `node measure.mjs`                   | Measures the speed, takes about a minute |

## Speed

Measured on 28 December 2026 in Chrome at 1366 x 768, on a computer with an RTX 3070 and an i5-9600K:

| Case                                                         | Without light                 | With light                                     |
| ------------------------------------------------------------ | ----------------------------- | ---------------------------------------------- |
| Work of the page for each frame                              | 0.60 ms                       | 0.67 ms                                        |
| The same with the processor slowed down 6 times              | 11.8 ms, 80 frames per second | 15.3 ms, 64 frames per second                  |
| No graphics card                                             | 60 frames per second          | The light stays off: 60 frames per second      |
| No graphics card, light forced (the processor does the work) |                               | 22 frames per second: that is why it stays off |

How long a weak graphics card needs is not known: there was no other card to try. That is why the game measures it and switches the light off where it is slow. The WebKit of January 2021 shows the light correctly.

The old try with Pixi.js replaced all the drawing and was not faster, because drawing was never the slow part.
