/** Counts something per caller and says when it has happened too often. */
export class Limiter {
  #max: number;
  #windowMs: number;
  #hits = new Map<string, { count: number; until: number }>();

  constructor(max: number, windowMs: number) {
    this.#max = max;
    this.#windowMs = windowMs;
  }

  isOver(caller: string, now = Date.now()): boolean {
    const entry = this.#hits.get(caller);
    return entry !== undefined && entry.until > now && entry.count >= this.#max;
  }

  /** Records one more. Returns false if the caller was already at the limit. */
  hit(caller: string, now = Date.now()): boolean {
    if (this.isOver(caller, now)) return false;
    const entry = this.#hits.get(caller);
    if (entry && entry.until > now) entry.count += 1;
    else this.#hits.set(caller, { count: 1, until: now + this.#windowMs });
    if (this.#hits.size > 5000) this.#sweep(now);
    return true;
  }

  #sweep(now: number): void {
    for (const [caller, { until }] of this.#hits) if (until <= now) this.#hits.delete(caller);
  }
}
