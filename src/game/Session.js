const assessed = import.meta.env.VITE_GAME_MODE === 'assessed'
const storageKey = assessed ? 'rescue-active' : 'rescue-practice-v1'
function saved() {
  try { return JSON.parse(localStorage.getItem(storageKey)) } catch { return null }
}
export class Session {
  constructor() {
    this.assessed = assessed
    this.previous = saved()
    this.offset = 0
  }
  clear() {
    try {localStorage.removeItem(storageKey)} catch {}
    this.previous = null
  }
  async send(type, extra = {}) {
    const event = {type, id:this.run?.id, revision:this.run?.revision, site:(this.run?.keys ?? 0)+1,...extra}
    if (assessed) {
      const controller = new AbortController()
      const timeout = setTimeout(()=>controller.abort(),12000)
      try {
        const response = await fetch('/api/run',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(event),signal:controller.signal})
        if (response.status===401) this.clear()
        if (!response.ok) throw Error('Run unavailable')
        const data = await response.json()
        this.offset = data.now-Date.now()
        this.run = data.run
        this.set = data.set
      } finally { clearTimeout(timeout) }
    } else {
      const [{practice},{newRun,publicSet,transition}] = await Promise.all([import('../core/practice.js'),import('../core/exam.js')])
      this.set = publicSet(practice)
      const prior = this.run || this.previous
      this.run = type==='start' || prior?.version!==practice.version
        ? newRun(practice,Date.now(),String(Date.now()))
        : transition(prior,practice,event,Date.now())
    }
    this.previous = assessed ? true : this.run
    try { localStorage.setItem(storageKey,JSON.stringify(this.previous)) } catch {}
    return this.run
  }
  remaining() {
    const s=this.run
    return Math.max(0,['won','failed','review'].includes(s.phase)?s.remaining:s.due-Date.now()-this.offset)
  }
}
