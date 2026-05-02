/**
 * search.js
 * Real-time in-memory message search with highlight.
 */
export class MessageSearch {
  #store  = null;
  #render = null; // function(messages, query) → void

  /** @param {MemoryStore} store, @param {Function} renderFn */
  init(store, renderFn) {
    this.#store  = store;
    this.#render = renderFn;
  }

  /** Attach to an input element for live search. */
  bindInput(inputEl) {
    inputEl.addEventListener('input', () => {
      const q = inputEl.value.trim();
      this.search(q);
    });
  }

  search(query) {
    const all = this.#store.getAll();
    if (!query) {
      this.#render(all, '');
      return;
    }
    const lower = query.toLowerCase();
    const hits  = all.filter(m => m.plaintext?.toLowerCase().includes(lower));
    this.#render(hits, query);
  }

  /** Wrap matching substring in <mark> for highlight. */
  static highlight(text, query) {
    if (!query) return text;
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return text.replace(new RegExp(`(${escaped})`, 'gi'), '<mark>$1</mark>');
  }
}
