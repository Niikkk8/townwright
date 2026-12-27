// What the drawing does by itself when nobody is working (package 3).
export class Idle {
  constructor(ctx) { this.ctx = ctx; this.on = {} }
  update(dt, t) {}
}
