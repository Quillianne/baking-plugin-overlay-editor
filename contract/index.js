// Shorthands to declare an element. Each one returns plain data, so a module
// can also be written without this file.

export const defineElement = (definition) => definition;

const setting = (type) => (value, options) => ({ type, default: value, ...options });

export const color = setting("color");
export const text = setting("text");
export const number = setting("number");
export const toggle = setting("toggle");
export const image = setting("image");
export const font = setting("font");

const list = (options) => Object.entries(options).map(([value, label]) => ({ value, label }));

export const choice = (value, options, more) => ({
  type: "choice",
  default: value,
  options: list(options),
  ...more,
});

export const choices = (values, options, more) => ({
  type: "choices",
  default: values,
  options: list(options),
  ...more,
});
