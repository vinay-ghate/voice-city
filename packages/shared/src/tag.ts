export const TAG_RANGE = 2.4;
export const TAG_COOLDOWN = 2;
export interface TagView { it: string | null; scores: Record<string, number>; timeLeft: number; ended: boolean; winner: string | null }
type Pos = { x: number; z: number } | undefined;

/** Tag: the player who is "it" tags others by getting close. Score = seconds spent not being it. */
export class TagGame {
  it: string | null;
  scores: Record<string, number> = {};
  timeLeft: number;
  ended = false;
  private cool = 0;
  private lastIt: string | null = null;
  constructor(public ids: string[], duration = 60, rng: () => number = Math.random) {
    this.timeLeft = duration;
    ids.forEach((id) => (this.scores[id] = 0));
    this.it = ids.length ? ids[Math.floor(rng() * ids.length)] : null;
  }
  remove(id: string, rng: () => number = Math.random): void {
    this.ids = this.ids.filter((x) => x !== id);
    delete this.scores[id];
    if (this.ids.length < 2) { this.finish(); return; }
    if (this.it === id) this.it = this.ids[Math.floor(rng() * this.ids.length)];
  }
  tick(dt: number, pos: (id: string) => Pos): void {
    if (this.ended) return;
    this.timeLeft -= dt;
    this.cool = Math.max(0, this.cool - dt);
    for (const id of this.ids) if (id !== this.it) this.scores[id] += dt;
    const ip = this.it ? pos(this.it) : undefined;
    if (ip && this.cool === 0) {
      for (const id of this.ids) {
        if (id === this.it || id === this.lastIt) continue;
        const p = pos(id);
        if (p && Math.hypot(p.x - ip.x, p.z - ip.z) <= TAG_RANGE) { this.lastIt = this.it; this.it = id; this.cool = TAG_COOLDOWN; break; }
      }
    }
    if (this.cool === 0) this.lastIt = null;
    if (this.timeLeft <= 0) this.finish();
  }
  private finish(): void { this.ended = true; this.timeLeft = Math.max(0, this.timeLeft); }
  view(): TagView {
    let winner: string | null = null;
    if (this.ended) { let best = -1; for (const id of this.ids) if (this.scores[id] > best) { best = this.scores[id]; winner = id; } }
    const scores: Record<string, number> = {};
    for (const id of this.ids) scores[id] = Math.round(this.scores[id] * 10) / 10;
    return { it: this.it, scores, timeLeft: Math.round(this.timeLeft * 10) / 10, ended: this.ended, winner };
  }
}
