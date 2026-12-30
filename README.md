# Overlay Editor

A plugin for [BakingCore](https://github.com/Quillianne/BakingCore) to build
overlays with the mouse, and show them in OBS or above the game.

![The editor, with an overlay made of elements from several plugins](docs/editor.png)

- Each overlay has its own address, to add to OBS as a browser source. It follows
  the editor: no need to reload anything.
- Text, pictures and shapes come with it. Other plugins add their own elements,
  such as a score or the boost of players.
- An element can be shown only at some moments: in play, during a goal replay, in
  the menus... and only when you play, or when you watch. It can be animated when it
  comes and goes.
- The preview stays at any moment, or plays a whole goal: the goal, its replay and the
  kick-off.
- A new overlay can start from a ready-made overlay. Any plugin can offer some, and
  everything in them can be changed.
- Several elements can be selected to change at once the settings they share.
- Elements can have several appearances, made by any plugin. Changing keeps the place
  and the settings they share. Themes are chosen from pictures too.
- Elements are put in order, and in layers, by dragging their names in the list. The panel
  can be made wider to read them.
- Layers hold several elements, to show, hide or lock them together, always or only
  at some moments.
- In freeplay and custom training, an overlay shows what was made for them, nothing at all, or
  the same as in a match.
- Beside the match, there is a waiting screen and a break, with a countdown. They are
  chosen in the editor, under **On stream**, or with a Stream Deck, and another plugin can ask for them
  between two matches.
- Without the game, the editor shows an invented match.
- Overlays can be exported to a file, with their pictures.

The interface is in English and French.

## Make your own elements

See [the guide](docs/elements.md) and [an example](examples/ball-speed). The
elements work with any editor that provides the contract `baking.overlay-editor`.

## Develop

You need Node.js 22 or later and the `baking` tool, built from BakingCore.

```sh
npm ci
npm run build
baking dev . examples/ball-speed
```

This prints the address of the editor. Run `npm run build` again after a change:
the pages reload by themselves.

| Folder | |
| --- | --- |
| `contract` | What elements are, for other plugins, and the functions on scenes |
| `src/logic` | The process, which keeps scenes and pictures |
| `src/scene`, `src/stage` | The page for OBS, and what draws a scene |
| `src/editor` | The editor |
| `src/elements` | Text, picture and shape |

- `npm run check` checks the types.
- `npm test` tests the parts one by one.
- `npm run test:browser` tests everything in a browser, with the real BakingCore
  and a simulated match. Give the path of `baking` in the variable `BAKING` if it
  is not installed, and run `npx playwright install chromium` the first time.

## Licence

GPL-3.0-or-later, see [LICENSE](LICENSE). The `contract` and `examples` folders,
which elements are built from, are under the MIT licence.

The package also has the Barlow and Anton fonts, under the SIL Open Font License, and Svelte,
under the MIT licence. Their texts are in its folder `dist/web/licenses`.

As an additional permission under section 7 of the GPL, an element that only uses
the contract `baking.overlay-editor` may be under any licence, even though it runs in the
same page as this plugin.
