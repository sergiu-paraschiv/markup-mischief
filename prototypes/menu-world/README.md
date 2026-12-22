# Menu world prototype

A rough model of the idea in [docs/menu-ux.md](../../docs/menu-ux.md): all menus are places in one level. It is for judging the walks and for taking the pictures. It is not part of the game, uses a fake server and saves nothing.

Start it from the root of the project:

```powershell
npx vite --config prototypes/menu-world/vite.config.ts
```

Then open <http://localhost:4310>.

With the server running, in this folder:

| Command                                                | What it does                                                                                                 |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `node pictures.mjs`                                    | Takes all pictures for the document again. `node pictures.mjs map` takes only those with "map" in their name |
| `node measure.mjs`                                     | Checks keys and clicks, measures walks and frames per second. About a minute; `quick` leaves out the frames  |
| `node sheet.mjs <folder> <output> <height> <names...>` | Puts pictures next to each other                                                                             |

Levels are the real ones of the game. The panel in the corner has a button that wins them.

Known shortcuts: Register does nothing, the font in Settings does not change, and the default mode from the server is missing.
