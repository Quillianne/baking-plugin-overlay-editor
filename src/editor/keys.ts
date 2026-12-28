/** The keys that change a scene. Those that change the view belong to the page. */

import type { Editor } from "./editor.svelte.ts";

export function shortcut(editor: Editor, event: KeyboardEvent): (() => void) | undefined {
  return event.ctrlKey || event.metaKey ? withControl(editor, event) : alone(editor, event);
}

function withControl(editor: Editor, { key, shiftKey }: KeyboardEvent): (() => void) | undefined {
  switch (key.toLowerCase()) {
    case "z":
      return () => (shiftKey ? editor.redo() : editor.undo());
    case "y":
      return () => editor.redo();
    case "a":
      return () => editor.selectAll();
    case "d":
      return () => editor.duplicate();
    case "g":
      return () => (shiftKey ? editor.ungroup() : editor.group());
    case "s":
      return () => void editor.flush();
  }
}

function alone(editor: Editor, { key, shiftKey }: KeyboardEvent): (() => void) | undefined {
  const step = shiftKey ? 10 : 1;
  switch (key) {
    case "ArrowLeft":
      return () => editor.nudge(-step, 0);
    case "ArrowRight":
      return () => editor.nudge(step, 0);
    case "ArrowUp":
      return () => editor.nudge(0, -step);
    case "ArrowDown":
      return () => editor.nudge(0, step);
    case "Delete":
    case "Backspace":
      return () => editor.remove();
    case "PageUp":
      return () => editor.reorder(shiftKey ? "front" : "forward");
    case "PageDown":
      return () => editor.reorder(shiftKey ? "back" : "backward");
  }
}
