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
    ticks: { type: "number", default: 8, label: "Ticks" },
  },
  mount(root, { props }) {
    const paint = ({ unit, ticks }) => (root.textContent = `dial ${unit} ${ticks}`);
    paint(props);
    return { update: paint };
  },
};
