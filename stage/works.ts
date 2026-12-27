// What an agent's work leaves on the sheet. For now one mark: a cloud round each floor that changed.
import { cloud } from './ink.ts'
import { LOOK } from './look.ts'

export class Works {
  constructor(ctx) {
    this.ctx = ctx; this.clouds = new Map()
    this.on = {
      town: () => this.clouds.clear(), // the batches were emptied with the old town
      edit: ({ f, agent, bulk, fresh }) => { if (!bulk && !fresh) this.clouds.set(f, agent?.colour ?? LOOK.line) },
      gone: ({ f }) => { this.ctx.ink.drop('cloud ' + f.path); this.clouds.delete(f) },
    }
  }
  update() {
    for (const [f, colour] of this.clouds) {
      if (!f.tower || !f.slot) continue
      const sig = f.tower.floors.filter((q) => f.touched?.has(q.name) && !q.open).map((q) => q.y.toFixed(2) + q.h.toFixed(2)).join()
      if (f.cloud_ === sig) continue
      f.cloud_ = sig
      this.ctx.ink.set('cloud ' + f.path, f.slot, f.tower.floors.filter((q) => f.touched?.has(q.name) && !q.open).flatMap((q) => cloud({ x: 0, y: q.y + q.h / 2, w: q.w + 0.3, h: q.h + 0.14, z: 0.06 }, { colour })))
    }
  }
}
