/** Per-server bounded TTL cache. Revision changes invalidate results across all write paths. */
export class SearchCache<T> {
  private entries = new Map<string, { value: T; expires: number }>();
  hits = 0;
  misses = 0;
  constructor(
    private readonly capacity = 200,
    private readonly ttl = 300_000,
    private readonly now = Date.now,
  ) {}
  get(key: string, load: () => T): T {
    const cached = this.entries.get(key);
    if (cached && cached.expires > this.now()) {
      this.entries.delete(key);
      this.entries.set(key, cached);
      this.hits++;
      return cached.value;
    }
    this.entries.delete(key);
    this.misses++;
    const value = load();
    this.entries.set(key, { value, expires: this.now() + this.ttl });
    while (this.entries.size > this.capacity)
      this.entries.delete(this.entries.keys().next().value!);
    return value;
  }
  clear() {
    this.entries.clear();
  }
}
