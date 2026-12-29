import { choice, color, defineElement, font, number, text, toggle } from "@bakingcore/overlay-elements";

export default defineElement({
  props: {
    text: text("Text", { label: { en: "Text", fr: "Texte" }, multiline: true }),
    font: font("system-ui", { label: { en: "Font", fr: "Police" } }),
    size: number(64, {
      label: { en: "Size", fr: "Taille" },
      min: 1,
      max: 1000,
      unit: "px",
    }),
    weight: choice(
      "700",
      {
        "300": { en: "Light", fr: "Fin" },
        "400": { en: "Normal", fr: "Normal" },
        "700": { en: "Bold", fr: "Gras" },
        "900": { en: "Black", fr: "Très gras" },
      },
      { label: { en: "Weight", fr: "Graisse" } },
    ),
    italic: toggle(false, { label: { en: "Italic", fr: "Italique" } }),
    capitals: toggle(false, { label: { en: "Capitals", fr: "Majuscules" } }),
    color: color("#ffffff", { label: { en: "Colour", fr: "Couleur" } }),
    align: choice(
      "center",
      {
        left: { en: "Left", fr: "Gauche" },
        center: { en: "Centre", fr: "Centre" },
        right: { en: "Right", fr: "Droite" },
      },
      { label: { en: "Horizontal position", fr: "Position horizontale" } },
    ),
    vertical: choice(
      "center",
      {
        start: { en: "Top", fr: "Haut" },
        center: { en: "Middle", fr: "Milieu" },
        end: { en: "Bottom", fr: "Bas" },
      },
      { label: { en: "Vertical position", fr: "Position verticale" } },
    ),
    spacing: number(0, {
      label: { en: "Letter spacing", fr: "Espace entre les lettres" },
      min: -50,
      max: 200,
      unit: "px",
    }),
    line: number(1.2, {
      label: { en: "Line height", fr: "Hauteur de ligne" },
      min: 0.5,
      max: 4,
      step: 0.1,
    }),
    outline: number(0, {
      label: { en: "Outline", fr: "Contour" },
      group: { en: "Effects", fr: "Effets" },
      min: 0,
      max: 50,
      unit: "px",
    }),
    outlineColor: color("#000000", {
      label: { en: "Outline colour", fr: "Couleur du contour" },
      group: { en: "Effects", fr: "Effets" },
    }),
    shadow: toggle(false, {
      label: { en: "Shadow", fr: "Ombre" },
      group: { en: "Effects", fr: "Effets" },
    }),
    shadowColor: color("#000000aa", {
      label: { en: "Shadow colour", fr: "Couleur de l’ombre" },
      group: { en: "Effects", fr: "Effets" },
      when: { shadow: true },
    }),
  },

  mount(root, { props }) {
    const style = document.createElement("style");
    style.textContent = `
      div { width: 100%; height: 100%; display: flex; }
      p { margin: 0; width: 100%; white-space: pre-wrap; overflow-wrap: break-word; paint-order: stroke fill; }
    `;
    const box = document.createElement("div");
    const line = document.createElement("p");
    box.append(line);
    root.append(style, box);

    const update = (next: typeof props) => {
      line.textContent = next.text;
      box.style.alignItems = next.vertical;
      Object.assign(line.style, {
        fontFamily: next.font,
        fontSize: `${next.size}px`,
        fontWeight: next.weight,
        fontStyle: next.italic ? "italic" : "normal",
        textTransform: next.capitals ? "uppercase" : "none",
        color: next.color,
        textAlign: next.align,
        letterSpacing: `${next.spacing}px`,
        lineHeight: String(next.line),
        // Half of the outline is under the letters.
        webkitTextStroke: next.outline ? `${next.outline * 2}px ${next.outlineColor}` : "",
        textShadow: next.shadow ? `0 0.05em 0.12em ${next.shadowColor}` : "none",
      });
    };
    update(props);
    return { update };
  },
});
