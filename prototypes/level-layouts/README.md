# Level layouts prototype

Ten possible places for the levels, described in [docs/level-layouts.md](../../docs/level-layouts.md). It is for judging the places and for taking the pictures. It is not part of the game and never contacts the server.

Start it from the root of the project:

```powershell
npx vite --config prototypes/level-layouts/vite.config.ts
```

Then open <http://localhost:4311/?id=html-1>. The places are `html-1` to `html-5` and `css-1` to `css-5`. Add `&today` to see the same level as it is in the game now.

The arrow keys and the space bar work as in the game. Shift changes the character. The Menu button, the tabs and the touch buttons do nothing, and levels can't be won.

With the server running, in this folder:

| Command                                          | What it does                                                                                        |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| `node pictures.mjs <folder> [screen] [place...]` | Takes pictures and checks that all tags fit. Screens: `wide`, `ultrawide`, `sideways` and `upright` |
| `node jumps.mjs`                                 | Jumps from every row to the next one                                                                |

`layouts.ts` has the places as data, `scenery.ts` draws them.
