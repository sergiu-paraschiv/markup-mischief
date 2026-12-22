# GUI library

Everything the game needs for menus, drawn with the art of Treasure Hunters.
Import from `@gui`.

See and try all of it: `npm run start:gallery`, then open
http://localhost:4300. Each page also shows how to use its control.

## How it is built

- `art/` cuts the pictures of the art pack into frames, ribbons, bars and so
  on. Nothing else should know where something is on the sheets.
  All of it comes from the Aseprite files, through `AssetsLoader`. Paint in
  those files and the controls change too. Moving or renumbering tiles needs a
  change in `art/` as well. The PNG copies in `Sprites` are never loaded.
- `text/`, `layout/`, `panels/` and `controls/` are what a menu is made of.

## Rules for controls

- **A real HTML element does the work.** `coverWithElement()` puts a
  transparent `<button>` or `<input>` over the picture. Mouse, fingers, keyboard
  and screen readers all use that, and the control only shows its state. Give
  it a name with `aria-label`.
- **Sizes are in pixels of the art, on every device.** Never make a part of a
  control bigger: its corners and lines would not fit any more. The game zooms
  whole menus until they fill the screen. Where that does not happen, like in a
  level, put the control into a `Magnifier`. It enlarges everything: art, words,
  gaps, and what can be pressed. Levels use 2 on every device
  (`GameUIManager.ts`), the gallery uses `getUiScale()`.
- **Menus should be narrow on upright phones**, because then they are shown
  bigger. `isUprightPhone()` in `src/game/screen` tells.
- **Arrow keys move the focus.** Menus call `moveFocus()` for them. It finds the
  next button or input by its place on the screen, also on a second board.
- **One main thing per menu.** `createMainButton()` for it, `createTileButton()`
  on a second board for what is next to it, and a ribbon over the corner for ways
  out. `OutlinedWindow` puts these together.
- **Fingers need 44 pixels.** `coverWithElement(…, true)` makes the element
  at least 26 pixels of the art big on phones, which are shown 1.7 times as big
  or more in most menus.
- **The font can change.** Center words with `text.middle`, which is right for
  the pixel font and the crisp one. Crisp words are page elements, so they are
  missing in a node that is `cacheable`. Use `isAlwaysPixels` there.
- **Red is for leaving.** `Window` puts a red button on its corner for `onBack`
  and `onClose`. Other buttons with a size can be red too: `variant: 'danger'`.
- **Callbacks are only for what the player does.** Setting a value from code
  does not call them.
- **Old browsers.** No `OffscreenCanvas`, no `gap` in flexbox: see
  `npm run test:old`.

## A new control

1. Write it here and export it in `index.ts`.
2. Add it to a page in `src/gallery/pages`, in every state.
3. Run `npx vitest run tests/gui/gallery.spec.ts --mode goldens`, and look at
   the new pictures in `tests/goldens/gui`.
4. Test what it does in `tests/gui`.
