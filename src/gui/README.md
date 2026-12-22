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
- **Sizes are in pixels of the art.** Controls, signs and ribbons are twice as
  big on phones: multiply by `getControlScale()`. `Panel`, `Window` and
  `OutlineGroup` are not enlarged, because their size depends on the screen.
- **Fingers need 44 pixels.** `coverWithElement(…, true)` makes the element
  bigger than the picture on phones.
- **The font can change.** Center words with `text.middle`, which is right for
  the pixel font and the crisp one.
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
