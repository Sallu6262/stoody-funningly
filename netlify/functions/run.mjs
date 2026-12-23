import { randomUUID } from 'node:crypto'
export const config = {
  path:'/api/run',
  rateLimit:{windowLimit:600,windowSize:60,aggregateBy:['ip']}
}
const reply = (status, data, cookie) => Response.json(data, {status, headers:{
  'Cache-Control':'private, no-store',
  ...(cookie ? {'Set-Cookie':'__Host-rescue='+cookie+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=28800'} : {})
}})

export default async function run(request) {
  if (process.env.CONTEXT !== 'production' || !process.env.RESCUE_SCRIPT_URL || !process.env.RESCUE_SECRET)
    return reply(503,{error:'Service unavailable'})
  if (request.method !== 'POST' || request.headers.get('origin') !== new URL(request.url).origin ||
      request.headers.get('content-type') !== 'application/json') return reply(403,{error:'Invalid request'})
  const token = request.headers.get('cookie')?.match(/(?:^|; *)__Host-rescue=(\d+\.[a-f0-9-]{36})(?:;|$)/)?.[1]
  let event
  try {
    const raw = await request.text()
    if (raw.length > 18000) throw Error()
    const { type, id, revision, answers, site } = JSON.parse(raw)
    if (!['start','arrive','submit','read','free','retry'].includes(type)) throw Error()
    if (type !== 'start' && !token) return reply(401,{error:'Session expired'})
    event = {type,id,revision,site,answers:type==='submit'?answers:undefined}
  } catch { return reply(400,{error:'Invalid request'}) }
  try {
    const nonce = randomUUID()
    const res = await fetch(process.env.RESCUE_SCRIPT_URL,{
      method:'POST',signal:AbortSignal.timeout(8000),
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({secret:process.env.RESCUE_SECRET,token,nonce,event})
    })
    const data = await res.json()
    if (!res.ok || !data.ok) return reply(data.expired?401:503,{error:'Run unavailable'})
    const {run,set,now} = data
    return reply(200,{run,set,now},data.row ? data.row+'.'+nonce : null)
  } catch { return reply(503,{error:'Please retry'}) }
}
