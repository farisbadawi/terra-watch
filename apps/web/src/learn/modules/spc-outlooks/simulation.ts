import { rng, simulateDay } from './science';

export interface DayListener {
  onDay?(index: number, hit: boolean, hits: number, instant: boolean): void;
  onReset?(target: number): void;
}

/** Seconds day `k` of a run takes: slow at first so single days are easy to follow, then fast. */
export const dayInterval = (k: number, target: number) =>
  Math.max(target > 100 ? 0.0032 : 0.04, 0.42 * 0.86 ** k);

/**
 * Runs simulated days at a forecast probability and tells subscribers about
 * each one. It holds no React state, so the scene, the day grid, and the
 * counters can all update straight from the animation loop.
 */
export class DayRunner {
  results: boolean[] = [];
  hits = 0;
  target = 0;
  probability = 0;
  private random = rng(1);
  private clock = 0;
  private next = 0;
  private seed = 20260303;
  private listeners = new Set<DayListener>();

  constructor(initial?: { target: number; probability: number; instant: boolean }) {
    if (initial) this.begin(initial.target, initial.probability, initial.instant);
  }

  subscribe(listener: DayListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  get running() {
    return this.results.length < this.target;
  }

  begin(target: number, probability: number, instant: boolean) {
    this.results = [];
    this.hits = 0;
    this.target = target;
    this.probability = probability;
    this.random = rng(this.seed++);
    this.clock = 0;
    this.next = dayInterval(0, target);
    this.listeners.forEach((l) => l.onReset?.(target));
    if (instant) this.finish(true);
  }

  clear() {
    this.results = [];
    this.hits = 0;
    this.target = 0;
    this.listeners.forEach((l) => l.onReset?.(0));
  }

  /** Run every remaining day now. */
  finish(instant = true) {
    while (this.running) this.step(instant);
  }

  /** Advance the clock by `dt` seconds. Returns true on the frame the run completes. */
  tick(dt: number): boolean {
    if (!this.running) return false;
    this.clock += dt;
    while (this.clock >= this.next && this.running) {
      this.step(false);
      this.next += dayInterval(this.results.length, this.target);
    }
    return !this.running;
  }

  private step(instant: boolean) {
    const hit = simulateDay(this.probability, this.random);
    this.results.push(hit);
    if (hit) this.hits++;
    const index = this.results.length - 1;
    this.listeners.forEach((l) => l.onDay?.(index, hit, this.hits, instant));
  }
}
