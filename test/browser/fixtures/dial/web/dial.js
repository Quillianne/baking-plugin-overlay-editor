// Another version of the ball speed, with a setting in common and one of its own.
export default {
  props: {
    unit: {
      type: "choice",
      default: "kmh",
      label: "Unit",
      options: [
        { value: "kmh", label: "km/h" },
        { value: "mph", label: "mph" },
      ],
    },
    theme: {
      type: "choice",
      default: "plain",
      label: "Theme",
      options: [
        { value: "plain", label: "Plain" },
        { value: "bold", label: "Bold" },
        { value: "round", label: "Round" },
      ],
    },
    ticks: { type: "number", default: 8, label: "Ticks" },
  },
  mount(root, { props }) {
    const paint = ({ unit, ticks, theme }) =>
      (root.textContent = `dial ${unit} ${ticks}${theme === "plain" ? "" : ` ${theme}`}`);
    paint(props);
    return { update: paint };
  },
};
