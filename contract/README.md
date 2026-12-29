# @bakingcore/overlay-elements

Make elements for the overlay editor of
[BakingCore](https://github.com/Quillianne/BakingCore). Users need the
[Overlay Editor](https://github.com/Quillianne/baking-plugin-overlay-editor) plugin,
or another editor with the contract `baking.overlay-editor`, to place them.

To make a plugin with an overlay of its own, you do not need this package:
[`@bakingcore/sdk`](https://www.npmjs.com/package/@bakingcore/sdk) is enough.

```sh
npm install --save-dev @bakingcore/overlay-elements @bakingcore/sdk
```

```ts
import { choice, color, defineElement } from "@bakingcore/overlay-elements";

export default defineElement({
  props: {
    tint: color("#ffffff", { label: "Colour" }),
    unit: choice("kmh", { kmh: "km/h", mph: "mph" }, { label: "Unit" }),
  },
  mount(root, { props, game }) {
    const text = document.createElement("strong");
    text.style.color = props.tint;
    root.append(text);
    game.onState(({ match }) => {
      const speed = match?.ball.speed ?? 0;
      text.textContent = String(Math.round(props.unit === "mph" ? speed / 1.609 : speed));
    });
  },
});
```

It holds the types of elements, and shorthands to declare their settings. Browsers do
not find packages by name, so bundle your module, for example with esbuild or Vite.

[Write an element](https://github.com/Quillianne/baking-plugin-overlay-editor/blob/main/docs/elements.md)
explains the rest: the entry in `baking.json`, the settings, and how to try it
without the game.

## Licence

MIT. An element may be under any licence.
