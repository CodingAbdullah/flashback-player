/** Stands in for localStorage, but forgets everything when the page closes. */
class MemoryStorage implements Storage {
  [name: string]: unknown;
  readonly #items = new Map<string, string>();
  get length() {
    return this.#items.size;
  }
  key(index: number) {
    return [...this.#items.keys()][index] ?? null;
  }
  getItem(key: string) {
    return this.#items.get(String(key)) ?? null;
  }
  setItem(key: string, value: string) {
    this.#items.set(String(key), String(value));
  }
  removeItem(key: string) {
    this.#items.delete(String(key));
  }
  clear() {
    this.#items.clear();
  }
}

/** Games can write save data, which Ruffle puts in localStorage. This keeps it in memory instead. */
export function keepSavesInMemory() {
  Object.defineProperty(window, "localStorage", { value: new MemoryStorage(), configurable: true });
}
