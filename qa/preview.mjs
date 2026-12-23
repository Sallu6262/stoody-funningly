import { chromium } from 'playwright'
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
  await p.keyboard.down('w')
  await p.waitForFunction(()=>document.getElementById('panel').open&&document.querySelector('#panel').dataset.kind==='brief')
  await p.keyboard.up('w')
  assert.deepEqual(errors,[])
  assert.deepEqual(blocked,[])
  console.log('PREVIEW PASSED. Practice build, no test global, keyboard drive to Signal Point, zero external or API requests.')
}finally{await browser.close()}