const KMH_PER_MPH = 1.609344;

export default {
  props: {
    tint: { type: "color", default: "#ffffff", label: { en: "Colour", fr: "Couleur" } },
    background: {
      type: "color",
      default: "#111827cc",
      label: { en: "Background", fr: "Fond" },
    },
    unit: {
      type: "choice",
      default: "kmh",
      label: { en: "Unit", fr: "Unité" },
      options: [
        { value: "kmh", label: "km/h" },
        { value: "mph", label: "mph" },
      ],
    },
  },

  mount(root, ctx) {
    root.innerHTML = `
      <style>
        div {
          box-sizing: border-box; height: 100%; padding: 0 8cqw; border-radius: 12cqh;
          display: flex; align-items: center; justify-content: space-between;
          font: 800 55cqh system-ui, sans-serif; font-variant-numeric: tabular-nums;
        }
        small { font-size: 26cqh; font-weight: 600; opacity: 0.7; }
      </style>
      <div><span></span><small></small></div>
    `;
    const box = root.querySelector("div");
    const speed = root.querySelector("span");
    const unit = root.querySelector("small");

    const paint = (props) => {
      box.style.color = props.tint;
      box.style.background = props.background;
      unit.textContent = props.unit === "mph" ? "mph" : "km/h";
    };
    paint(ctx.props);

    ctx.game.onState(({ match }) => {
      const kmh = match?.ball.speed ?? 0;
      speed.textContent = Math.round(ctx.props.unit === "mph" ? kmh / KMH_PER_MPH : kmh);
    });
    return { update: paint };
  },
};
