/** Remembers the previous versions of something that is never modified in place. */

const LONGEST = 200;
/** Changes of the same kind this close together are undone together. */
const TOGETHER = 800;

export class History<T> {
  #past: T[] = [];
  #future: T[] = [];
  #last: { kind: string; at: number } | undefined;

  constructor(private readonly now: () => number = () => performance.now()) {}

  get canUndo(): boolean {
    return this.#past.length > 0;
  }

  get canRedo(): boolean {
    return this.#future.length > 0;
  }

  /** `kind` is for changes that come in a row, such as typing a text. */
  add(before: T, kind?: string): void {
    const at = this.now();
    const continues = kind && kind === this.#last?.kind && at - this.#last.at < TOGETHER;
    if (!continues) {
      this.#past.push(before);
      if (this.#past.length > LONGEST) this.#past.shift();
    }
    this.#last = kind ? { kind, at } : undefined;
    this.#future = [];
  }

  undo(current: T): T | undefined {
    return this.#travel(this.#past, this.#future, current);
  }

  redo(current: T): T | undefined {
    return this.#travel(this.#future, this.#past, current);
  }

  clear(): void {
    this.#past = [];
    this.#future = [];
    this.#last = undefined;
  }

  #travel(from: T[], to: T[], current: T): T | undefined {
    const next = from.pop();
    if (next !== undefined) to.push(current);
    this.#last = undefined;
    return next;
  }
}
