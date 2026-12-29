import { choice, color, defineElement, number, toggle } from "@bakingcore/overlay-elements";

const border = { group: { en: "Border", fr: "Bordure" } };

export default defineElement({
  props: {
    shape: choice(
      "rectangle",
      {
        rectangle: { en: "Rectangle", fr: "Rectangle" },
        ellipse: { en: "Ellipse", fr: "Ellipse" },
      },
      { label: { en: "Shape", fr: "Forme" } },
    ),
    color: color("#111827cc", { label: { en: "Colour", fr: "Couleur" } }),
    gradient: toggle(false, { label: { en: "Gradient", fr: "Dégradé" } }),
    second: color("#1873ffcc", {
      label: { en: "Second colour", fr: "Deuxième couleur" },
      when: { gradient: true },
    }),
    angle: number(90, {
      label: { en: "Angle", fr: "Angle" },
      min: 0,
      max: 360,
      unit: "°",
      when: { gradient: true },
    }),
    radius: number(16, {
      label: { en: "Rounded corners", fr: "Coins arrondis" },
      min: 0,
      max: 1000,
      unit: "px",
      when: { shape: "rectangle" },
    }),
    slant: number(0, {
      label: { en: "Slant", fr: "Inclinaison" },
      min: -60,
      max: 60,
      unit: "°",
    }),
    border: number(0, {
      ...border,
      label: { en: "Thickness", fr: "Épaisseur" },
      min: 0,
      max: 200,
      unit: "px",
    }),
    borderColor: color("#ffffff", { ...border, label: { en: "Colour", fr: "Couleur" } }),
  },

  mount(root, { props }) {
    const style = document.createElement("style");
    style.textContent = "div { box-sizing: border-box; width: 100%; height: 100%; }";
    const box = document.createElement("div");
    root.append(style, box);

    const update = (next: typeof props) => {
      box.style.background = next.gradient
        ? `linear-gradient(${next.angle}deg, ${next.color}, ${next.second})`
        : next.color;
      box.style.borderRadius = next.shape === "ellipse" ? "50%" : `${next.radius}px`;
      box.style.border = `${next.border}px solid ${next.borderColor}`;
      box.style.transform = `skewX(${-next.slant}deg)`;
    };
    update(props);
    return { update };
  },
});
