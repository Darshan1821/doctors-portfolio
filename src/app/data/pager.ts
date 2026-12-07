import { signal } from '@angular/core';

/**
 * Newest-first paging over a growing collection (enquiries, feedback): reads one
 * page at a time instead of the whole collection. `load(after)` must return rows
 * ordered by `createdAt` descending that are older than `after`.
 */
export class Pager<T extends { id: string; createdAt?: Date }> {
  readonly items = signal<T[]>([]);
  readonly loading = signal(false);
  readonly error = signal<unknown>(null);
  /** True once a short page shows nothing older is left. */
  readonly done = signal(false);
  private started = false;

  constructor(
    private readonly load: (after: Date | undefined, size: number) => Promise<T[]>,
    readonly size = 25,
  ) {}

  /** Loads the first page unless that has already happened. */
  start(): void {
    if (!this.started) void this.more();
  }

  async more(): Promise<void> {
    if (this.loading() || this.done()) return;
    this.started = true;
    this.loading.set(true);
    this.error.set(null);
    try {
      const last = this.items().at(-1)?.createdAt;
      const page = await this.load(last, this.size);
      this.items.update((list) => [...list, ...page]);
      if (page.length < this.size) this.done.set(true);
    } catch (err) {
      this.error.set(err);
    } finally {
      this.loading.set(false);
    }
  }

  /** Starts again from the newest row. */
  reload(): void {
    this.items.set([]);
    this.done.set(false);
    this.started = false;
    void this.more();
  }

  /** Applies a saved change locally, so the list need not be read again. */
  patch(id: string, changes: Partial<T>): void {
    this.items.update((list) => list.map((x) => (x.id === id ? { ...x, ...changes } : x)));
  }
}
