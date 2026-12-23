import { chromium } from 'playwright'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'
import { extname, resolve, sep } from 'node:path'
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.webp':'image/webp','.svg':'image/svg+xml','.glb':'model/gltf-binary','.mp3':'audio/mpeg'}
const server=createServer((req,res)=>{
  const path=resolve('dist','.'+(req.url==='/'?'/index.html':req.url.split('?')[0]))
  if(!path.startsWith(resolve('dist')+sep))return res.writeHead(403).end()
  try {
    const body=gzipSync(readFileSync(path))
    res.writeHead(200,{'content-type':types[extname(path)],'content-length':body.length,'content-encoding':'gzip','cache-control':'max-age=3600'})
    res.end(body)
  } catch {res.writeHead(404).end()}
})
server.listen(4225,'127.0.0.1')
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const width=Number(process.env.WIDTH||1280)
const result={width,device:'Chromium with SwiftShader available',trials:[]}
for(let i=0;i<5;i++){
  const page=await browser.newPage({viewport:{width,height:width===390?844:720},hasTouch:width===390})
  const cdp=await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:1250000,uploadThroughput:1250000})
  await page.addInitScript(()=>{
    const poll=()=>{if(window.fixture?.elapsed>0)requestAnimationFrame(()=>window.readyTime=performance.now());else requestAnimationFrame(poll)}
    requestAnimationFrame(poll)
  })
  for(const warm of [false,true]){
    if(warm)await page.reload()
    else await page.goto('http://127.0.0.1:4225/')
    await page.waitForFunction(()=>window.readyTime>0)
    const m=await page.evaluate(()=>({ms:Math.round(readyTime),bytes:[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].reduce((n,r)=>n+r.transferSize,0)}))
    result.trials.push({...m,warm})
    console.log('LOAD',i,warm,m)
  }
  if(i!==4){await page.close();continue}
  await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1})
  await page.click('#start')
  await page.click('#next')
  await page.waitForFunction(()=>fixture.adventure.kind==='drive')
  const metrics=await page.evaluate(async()=>{
    const game=fixture
    const firstFrame=game.renderer.info.render.frame
    let distance=0
    const intervals=[]
    const t0=performance.now()
    let last=t0,lastReset=t0
    game.reset(0)
    game.input.forward=true
    while(last-t0<300000){
      const t=await new Promise(requestAnimationFrame)
      if(t>last){intervals.push(t-last);distance+=Math.abs(game.vehicle.forwardSpeed)*(t-last)/1000}
      last=t
      if(t-lastReset>4500){
        game.reset(0)
        game.input.forward=true
        lastReset=t
      }
      game.input.left=t-lastReset>1200&&t-lastReset<1550
    }
    if(game.adventure.kind!=='drive')throw Error('Benchmark left driving mode')
    intervals.sort((a,b)=>a-b)
    const frames=game.renderer.info.render.frame-firstFrame
    return {distance,quality:game.quality,ms:last-t0,frames,callbacks:intervals.length,
      fps:frames*1000/(last-t0),p95:intervals[Math.floor(.95*intervals.length)],
      mode:game.canvas.dataset.renderer,buffer:[game.canvas.width,game.canvas.height],
      phase:game.adventure.session.run.phase,renderer:game.renderer.info.render}
  })
  Object.assign(result,metrics)
}
console.log('PERF',JSON.stringify(result))
mkdirSync('evidence',{recursive:true})
writeFileSync('evidence/performance-'+width+'.json',JSON.stringify(result,null,2))
await browser.close()
server.close()
