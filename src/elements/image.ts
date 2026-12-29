import { choice, defineElement, image, number } from "@bakingcore/overlay-elements";

export default defineElement({
  props: {
    picture: image("", { label: { en: "Picture", fr: "Image" } }),
    fit: choice(
      "contain",
      {
        contain: { en: "Whole picture", fr: "Image entière" },
        cover: { en: "Fill the box", fr: "Remplir le cadre" },
        fill: { en: "Stretch", fr: "Étirer" },
      },
      { label: { en: "Fit", fr: "Ajustement" } },
    ),
    radius: number(0, {
      label: { en: "Rounded corners", fr: "Coins arrondis" },
      min: 0,
      max: 1000,
      unit: "px",
    }),
  },

  mount(root, { props, preview, language }) {
    const style = document.createElement("style");
    style.textContent = `
      img { width: 100%; height: 100%; display: block; }
      p {
        margin: 0; height: 100%; display: grid; place-items: center; text-align: center;
        font: 600 20px system-ui, sans-serif; color: #fff; background: #0006;
        outline: 2px dashed #fff8; outline-offset: -2px;
      }
    `;
    const picture = document.createElement("img");
    const hint = document.createElement("p");
    hint.textContent = language.startsWith("fr") ? "Choisis une image" : "Choose a picture";

    const update = (next: typeof props) => {
      root.replaceChildren(style, ...(next.picture ? [picture] : preview ? [hint] : []));
      if (next.picture && picture.src !== next.picture) picture.src = next.picture;
      picture.style.objectFit = next.fit;
      picture.style.borderRadius = `${next.radius}px`;
    };
    update(props);
    return { update };
  },
});
