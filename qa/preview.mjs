import { chromium } from 'playwright'
import { drive } from './drive.mjs'
import assert from 'node:assert/strict'
const origin=process.env.PREVIEW_URL?.replace(/\/$/,'')
assert.match(origin,/^https:\/\/deploy-preview-\d+--[a-z0-9-]+\.netlify\.app$/)
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
  const p=await browser.newPage({serviceWorkers:'block'})
  const blocked=[],errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',route=>{
    const req=route.request(), url=new URL(req.url())
    if(req.method()==='GET'&&url.origin===origin&&(/^\/(?:assets|audio)\/[\w.-]+$/.test(url.pathname)||['/','/favicon.svg'].includes(url.pathname)))return route.continue()
    // Keep the Netlify preview toolbar out of synthetic sessions.
    if(url.origin===origin&&url.pathname==='/.netlify/scripts/cdp')return route.abort()
    blocked.push(url.pathname)
    return route.abort()
  })
  await p.goto(origin)
  assert.match(await p.innerText('#mode'),/Practice edition/i)
  assert.equal(await p.evaluate(()=>window.fixture),undefined)
  await p.click('#start')
  await p.click('#next')
  await p.waitForFunction(()=>document.querySelector('#target').textContent==='Signal Point')
  const dialog=kind=>p.waitForSelector('#panel[open][data-kind="'+kind+'"]')
  const next=()=>p.click('#next')
  const routes=[
    [[[-31.5,-13]],[[-14,-16],[-3,-15],[0,-8]]],
    [[[4,-20],[17,-18],[26,-5],[26,14],[16,24],[4,33]],[[18,24],[26,15],[26,-2],[19,-11],[0,-8]]],
    [[[15,-12],[32,-5]],[[15,-11],[0,-8]]]
  ]
  for(const [i,[site,station]] of routes.entries()){
    await p.evaluate(drive,{path:site})
    await dialog('brief')
    await next()
    await p.evaluate(drive,{path:station,gear:-1})
    await dialog('paper')
    if(i===1)await p.fill('input[type=number]','180')
    else await p.check(i===0?'input[value="10 flashes"]':'input[value="60 km/h"]')
    await next()
    await dialog('award')
    assert.equal(await p.locator('#keys .earned').count(),i+1)
    await next()
    console.log('PASS practice quest and key',i+1)
  }
  await p.evaluate(drive,{path:[[14,-10],[22,1],[21,13],[7.8,12]],rescue:true})
  await p.click('#action')
  await dialog('won')
  await next()
  await p.waitForSelector('#panel[open]',{state:'hidden'})
  // Advance only wall time in this isolated page. Animation timing stays real.
  await p.evaluate(()=>{const now=Date.now;Date.now=()=>now()+361000})
  await dialog('failed')
  await next()
  await p.waitForSelector('#panel[open]',{state:'hidden'})
  await p.waitForFunction(()=>document.querySelector('#time').textContent.startsWith('05:')||
    document.querySelector('#time').textContent==='06:00')
  assert.equal(await p.locator('#keys .earned').count(),0)
  assert.deepEqual(errors,[])
  assert.deepEqual(blocked,[])
  console.log('PREVIEW PASSED. Practice build, no test global, keyboard drive through rescue, replay, simulated timeout and retry, zero external or API requests.')
}finally{await browser.close()}