// Uses everything that the contract offers and that the other elements do not.
export default {
  version: 2,
  props: {
    label: { type: "text", default: "new" },
    columns: {
      type: "choices",
      default: ["goals"],
      options: [
        { value: "goals", label: "Goals" },
        { value: "saves", label: "Saves" },
      ],
    },
  },
  migrate: ({ title, ...values }) => ({ ...values, label: title }),
  examples: { "test.count@1/count": 42 },
  async mount(root, ctx) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    const line = (id, text) => {
      const p = document.createElement("p");
      p.id = id;
      p.textContent = text;
      root.append(p);
      return p;
    };
    line("props", `${ctx.props.label} ${ctx.props.columns}`);
    const size = line("size", `${ctx.size.width}x${ctx.size.height}`);
    const goals = line("goals", "0");
    const count = line("count", "none");
    line("preview", String(ctx.preview));
    ctx.game.onEvent(({ type }) => {
      if (type === "goalScored") goals.textContent = String(Number(goals.textContent) + 1);
    });
    ctx.watch("test.count@1/count", (value) => (count.textContent = value));
    return { resize: ({ width, height }) => (size.textContent = `${width}x${height}`) };
  },
};
