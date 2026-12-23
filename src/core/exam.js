// Also bundled into the private Apps Script service. No DOM or network access.
function requireValue(ok, message) {
  if (!ok) throw new Error(message)
}
function validText(value, size = 400) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= size
}
function validId(value) {
  return typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]{2,47}$/.test(value)
}

export function validateSet(set) {
  requireValue(validId(set?.version) && validText(set.title, 80), 'Invalid set identity')
  requireValue(Number.isInteger(set.seconds) && set.seconds >= 60 && set.seconds <= 7200, 'Invalid duration')
  requireValue(Array.isArray(set.quests) && set.quests.length === 3, 'Exactly three quests required')
  const ids = new Set()
  for (const [index, q] of set.quests.entries()) {
    requireValue(q.site === index + 1 && validText(q.prompt, 800), 'Missing or unordered quest')
    requireValue(['auto','manual','hybrid'].includes(q.mode), 'Unknown review mode')
    requireValue(Number.isFinite(q.pass) && q.pass > 0 && q.pass <= 100, 'Invalid pass threshold')
    requireValue(Array.isArray(q.fields) && q.fields.length <= 40, 'Too many fields')
    const fields = q.fields.filter(f => f.enabled !== false)
    requireValue(fields.length > 0, 'Empty quest')
    let max = 0
    for (const f of fields) {
      requireValue(validId(f.id) && !ids.has(f.id) && validText(f.label), 'Invalid or duplicate field')
      ids.add(f.id)
      requireValue(['mcq','number','text','textarea'].includes(f.type), 'Unknown field type')
      requireValue(f.unit === undefined || validText(f.unit, 30), 'Invalid unit')
      requireValue(f.enabled === undefined || f.enabled === true, 'Invalid enabled flag')
      requireValue(Number.isInteger(f.limit ?? 500) && (f.limit ?? 500) >= 1 && (f.limit ?? 500) <= 5000, 'Invalid answer size')
      max += f.limit ?? 500
      requireValue(Number.isInteger(f.points ?? 1) && (f.points ?? 1) > 0 && (f.points ?? 1) <= 100, 'Invalid points')
      if (f.type === 'mcq') {
        requireValue(Array.isArray(f.options) && f.options.length >= 2 && f.options.length <= 8 &&
          f.options.every(o => validText(o, Math.min(f.limit ?? 500, 180)) && o === o.trim()) &&
          new Set(f.options).size === f.options.length, 'Invalid choices')
        if (q.mode !== 'manual') requireValue(f.options.includes(f.correct), 'Missing correct choice')
      } else if (f.type === 'number') {
        if (q.mode !== 'manual') requireValue(Number.isFinite(f.correct), 'Missing numeric answer')
        requireValue(Number.isFinite(f.tolerance ?? 0) && (f.tolerance ?? 0) >= 0, 'Invalid tolerance')
      } else requireValue(q.mode !== 'auto', 'Written answers require examiner review')
    }
    requireValue(max <= 12000, 'Answers exceed total limit')
    if (q.mode === 'hybrid') requireValue(fields.some(f => ['mcq','number'].includes(f.type)), 'Missing automatic component')
  }
  requireValue(JSON.stringify(set).length <= 40000, 'Set exceeds workbook limits')
  return set
}

export function publicSet(set) {
  return { version:set.version, title:set.title, seconds:set.seconds,
    quests:set.quests.map(({ site,prompt,mode,fields }) => ({ site,prompt,mode,
      fields:fields.filter(f => f.enabled !== false).map(({ id,label,type,options,unit,limit }) =>
        ({ id,label,type,options:type === 'mcq' ? options : undefined,unit,limit:limit ?? 500 })) })) }
}

export function grade(q, answers) {
  const enabled = q.fields.filter(f => f.enabled !== false)
  requireValue(answers && typeof answers === 'object' && !Array.isArray(answers) &&
    Object.keys(answers).length === enabled.length && JSON.stringify(answers).length <= 15000, 'Invalid answer fields')
  let earned = 0, possible = 0
  for (const f of enabled) {
    const a = Object.prototype.hasOwnProperty.call(answers,f.id) ? answers[f.id] : null
    requireValue(validText(a, f.limit ?? 500), 'Complete every answer')
    if (f.type === 'mcq') requireValue(f.options.includes(a), 'Invalid choice')
    if (f.type === 'number') requireValue(Number.isFinite(Number(a)), 'Invalid number')
    if (q.mode === 'manual' || !['mcq','number'].includes(f.type)) continue
    const correct = f.type === 'mcq' ? f.correct === a : Math.abs(Number(a) - f.correct) <= (f.tolerance ?? 0)
    possible += f.points ?? 1
    if (correct) earned += f.points ?? 1
  }
  if (possible && earned * 100 < q.pass * possible) return 'revise'
  return q.mode === 'auto' ? 'pass' : 'review'
}

export function newRun(set, now, id) {
  validateSet(set)
  return { id, version:set.version, revision:0, keys:0, phase:'drive', due:now + set.seconds*1000,
    remaining:0, feedback:'', attempts:0 }
}

// A transition is a compare-and-swap on a specific run revision. The store
// serializes calls and supplies its own clock. Reading state can expire a run.
export function transition(run, set, event, now, examiner = false) {
  requireValue(set.version === run.version, 'Paper version mismatch')
  const s = { ...run }
  if (['drive','station','rescue'].includes(s.phase) && now >= s.due) {
    return { ...s, phase:'failed', remaining:0, revision:s.revision + 1, feedback:'' }
  }
  if (event.type === 'read' || event.id !== s.id || event.revision !== s.revision) return s
  const accept = () => {
    s.keys++
    s.phase = s.keys === 3 ? 'rescue' : 'drive'
    s.feedback = ''
  }
  if (s.phase === 'drive' && event.type === 'arrive' && event.site === s.keys + 1) {
    s.phase = 'station'
  } else if (s.phase === 'station' && event.type === 'submit' && event.site === s.keys + 1) {
    const result = grade(set.quests[s.keys], event.answers)
    s.attempts++
    if (result === 'pass') accept()
    else if (result === 'review') {
      s.remaining = s.due - now
      s.phase = 'review'
      s.feedback = ''
    } else s.feedback = 'Check your working and try again.'
  } else if (s.phase === 'review' && examiner && ['approve','reject'].includes(event.type)) {
    s.due = now + s.remaining
    if (event.type === 'approve') accept()
    else {
      s.phase = 'station'
      s.feedback = String(event.feedback || 'Review your answer and resubmit.').slice(0,500)
    }
  } else if (s.phase === 'failed' && event.type === 'retry') {
    s.phase = s.keys === 3 ? 'rescue' : 'drive'
    s.due = now + set.seconds * 1000
  } else if (s.phase === 'rescue' && s.keys === 3 && event.type === 'free') {
    s.phase = 'won'
    s.remaining = s.due - now
  } else return s
  s.revision++
  return s
}
