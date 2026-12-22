/** Bounded per-template counters shared by list and detail requests. */
export class TemplateUsesCache {
  private entries = new Map<
    number,
    { value: number | undefined; expires: number }
  >();
  constructor(
    private readonly ttl = 300_000,
    private readonly now = Date.now,
  ) {}

  get(
    ids: number[],
    load: (ids: number[]) => { id: number; apply_num: number }[],
  ) {
    const now = this.now();
    const missing = ids.filter(
      (id) => (this.entries.get(id)?.expires ?? 0) <= now,
    );
    if (missing.length) {
      const loaded = new Map(
        load(missing).map((item) => [item.id, item.apply_num]),
      );
      for (const id of missing) {
        this.entries.delete(id);
        this.entries.set(id, {
          value: loaded.get(id),
          expires: now + this.ttl,
        });
      }
    }
    const items: { id: number; apply_num: number }[] = [];
    let refreshAfter = this.ttl;
    for (const id of ids) {
      const entry = this.entries.get(id)!;
      refreshAfter = Math.min(refreshAfter, entry.expires - now);
      this.entries.delete(id);
      this.entries.set(id, entry);
      if (entry.value !== undefined) items.push({ id, apply_num: entry.value });
    }
    while (this.entries.size > 3000)
      this.entries.delete(this.entries.keys().next().value!);
    return { items, refresh_after_ms: Math.max(1, refreshAfter) };
  }

  clear() {
    this.entries.clear();
  }
}
