# Write an element

An element is something users place in an overlay: a score, a clock, a logo. Any
plugin can offer some. It needs no process, only a JavaScript module and an entry
in `baking.json`:

```json
{
  "id": "example.speed",
  "name": "Speed",
  "version": "1.0.0",
  "api": 1,
  "author": "Me",
  "license": "MIT",
  "uses": { "baking.overlay-editor": "1.0" },
  "extends": [
    {
      "point": "baking.overlay-editor@1/elements",
      "entry": {
        "id": "ball",
        "title": { "en": "Ball speed", "fr": "Vitesse de la balle" },
        "module": "ball.js",
        "size": { "width": 240, "height": 80 }
      }
    }
  ]
}
```

`module` is relative to the `web` folder of the plugin. The other fields are
described in [`overlay.json`](../contract/overlay.json). Never change the `id` of
an element: saved scenes refer to it.

`web/ball.js`:

```js
export default {
  props: {
    tint: { type: "color", default: "#ffffff", label: "Colour" },
  },
  mount(root, ctx) {
    const text = document.createElement("strong");
    root.append(text);
    const paint = ({ tint }) => (text.style.color = tint);
    paint(ctx.props);

    ctx.game.onState(({ match }) => {
      text.textContent = match ? Math.round(match.ball.speed) : "";
    });
    return { update: paint };
  },
};
```

The folder [`ball-speed`](../examples/ball-speed) is a complete example. To try it
with a simulated match, and without the game:

```sh
baking dev path/to/baking-plugin-overlay-editor examples/ball-speed
```

## `mount(root, ctx)`

`root` is a shadow root: styles inside it reach nothing else, and those of others
do not reach it. It fills a box whose size the user chooses, so prefer sizes that
follow it, such as `100%` or the `cqw` and `cqh` units, which are relative to the
box. Any framework can draw in it.

| `ctx` | |
| --- | --- |
| `props`, `size` | Current settings and size |
| `game.onState(listener, { maxRate })` | State of the game, at most 30 times per second by default |
| `game.onEvent(listener)` | Goals, saves, end of the match... |
| `watch(item, listener)` | Value published by a plugin, such as `example.goals@1/count` |
| `call(item, input)` | Calls a function of a plugin, if it is open to scenes |
| `baseUrl` | Address of the `web` folder of the plugin |
| `language` | Language of the app |
| `preview` | `true` in the editor while an invented match is held at one moment: show examples of what only happens at times, such as a goal. With the real game, it is `false` |
| `signal` | Aborted when the element goes away, to stop timers and requests |

What comes from `ctx` stops by itself when the element goes away.

`mount` returns, if needed, an object with:

- `update(props)`: the user changed a setting. Without it, the element is mounted
  again each time.
- `resize(size)`: only useful when CSS is not enough.
- `destroy()`: the element goes away.

It may also return a promise of this object.

A plugin that uses `watch` or `call` mentions the contract in the `uses` field of
its `baking.json`. An `examples` field in the module gives values to show in the
editor when there are none:

```js
examples: { "example.goals@1/count": { blue: 2, orange: 1 } },
```

Some values are hidden from players, such as the boost of others. Always handle
a value that is missing.

## Settings

The editor shows a field for each setting in `props`.

| Type | Value | Its own options |
| --- | --- | --- |
| `color` | `#rrggbb` or `#rrggbbaa` | |
| `text` | Text | `multiline`, `placeholder` |
| `number` | Number | `min`, `max`, `step`, `unit` |
| `toggle` | `true` or `false` | |
| `choice` | One value of `options` | `options: [{ value, label }]` |
| `choices` | Some values of `options`, in the user's order | `options: [{ value, label }]` |
| `image` | Address of a picture, or `""` | |
| `font` | Value for `font-family` | |

All of them have a `default`, and accept `label`, `help`, `group` (a title above
several settings) and `when`, which shows the setting only if others have some
values: `when: { showLogo: true }`.

Texts shown to users can be given per language, with at least English:
`{ en: "Colour", fr: "Couleur" }`.

You can add a setting at any time: saved scenes get its default. When a setting is
renamed or changes meaning, raise `version` and convert the old values:

```js
version: 2,
migrate(values, from) {
  if (from < 2) values.tint = values.colour;
  return values;
},
```

## Another version of an element

An element can be another version of an existing one, even from another plugin,
with its own look and its own content. Its entry then names the original, as
`plugin/element`:

```json
{
  "id": "round",
  "title": { "en": "Round ball speed", "fr": "Vitesse de la balle, en rond" },
  "variantOf": "example.ball-speed/ball",
  "module": "round.js",
  "size": { "width": 200, "height": 200 }
}
```

It is a complete element, with its own module. In the editor, users find it under
**Appearance** when they select the original, and go from one to the other without
losing the place, the size or the layer.

- Settings with the same name are shared: they keep their value when the
  appearance changes. Give them the same meaning, and the same options for a
  `choice`. The others belong to each version.
- The plugin of the original is not needed, so do not add it to `uses`. Without
  it, the variant is in the list of elements like any other. When it comes, both
  are together and scenes do not change.
- When the plugin of the variant is absent, scenes show the original.
- `variantOf` names an original, not another variant.

An appearance decides what is shown and how it is arranged. For styles, such as shapes,
colours and fonts, use a `choice` named `theme`: the editor shows a picture of the element for
each option, next to the appearances.

## Offer a complete overlay

A plugin can also offer whole scenes. Users find them under **New overlay**, and get a
copy that they change like any other. Build the scene in the editor, use **Export**,
then put the file in the `web` folder:

```json
{
  "point": "baking.overlay-editor@1/templates",
  "entry": {
    "id": "caster",
    "title": { "en": "Caster", "fr": "Commentateur" },
    "description": "Everything for a tournament.",
    "scene": "templates/caster.json",
    "picture": "templates/caster.webp"
  }
}
```

- `uses` must ask for version `1.2` of `baking.overlay-editor`.
- `picture` shows what it looks like, best at 16:9.
- The scene takes the name of the template. In the file, the names of layers and
  elements, and the texts in `props`, can be given per language:
  `{ "en": "Victory", "fr": "Victoire" }`.
- `looks` offers the same scene with other settings, each with its title and its
  picture: `[{ "title": "Dark", "picture": "dark.webp", "props": { "theme": "dark" } }]`.
  The values replace those of the settings that are already in the file.
- `waiting` and `paused` are moments too, for what is shown around the matches. The
  scene then needs version `1.4` of `baking.scenes`, in `uses`.
- `freeplay` is the moment of training, where nothing made for the match is shown. The
  scene then needs version `1.5` of `baking.scenes`.
- Layers of the scene can be for some moments of the match only, and for players or
  spectators: a single overlay can follow the match from start to end.
- A scene can hold elements of other plugins. Without them, the editor says which
  plugin is missing.
- Changing a template later does not change the scenes made from it.

## With TypeScript

The `contract` folder of this repository is the package
`@bakingcore/overlay-elements`. It holds the types, and shorthands that give each
setting its type:

```ts
import { choice, color, defineElement } from "@bakingcore/overlay-elements";

export default defineElement({
  props: {
    tint: color("#ffffff", { label: "Colour" }),
    unit: choice("kmh", { kmh: "km/h", mph: "mph" }, { label: "Unit" }),
  },
  mount(root, { props }) {
    // props.unit is "kmh" or "mph".
  },
});
```

It is [on npm](https://www.npmjs.com/package/@bakingcore/overlay-elements), under the
MIT licence: `npm install --save-dev @bakingcore/overlay-elements @bakingcore/sdk`.
Browsers do not find packages by name, so bundle your module, for example with
esbuild or Vite. Keep the name of the file the same from one version to the next.

## The waiting screen and the break

The item `screen` of the contract `baking.scenes`, since version `1.4`, says what
scenes show around the matches:

| | |
| --- | --- |
| `mode` | What the user chose: `waiting`, `paused`, `match`, or `auto` |
| `asked` | What a plugin asks for: `waiting`, `paused` or `null`. It only counts in `auto`, while no match is in progress |
| `until` | When the countdown ends, in milliseconds since 1970, or `null` |

- `showScreen` is for a plugin that acts by itself, such as one that follows a series
  of matches. The user always has the last word.
- `chooseScreen` is for a button or a key that the user presses.
- `setCountdown` starts or removes the countdown.

Nothing is kept when the app starts again: watch `screen` to ask again.
