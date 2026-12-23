// Exercise an assessed build with intercepted synthetic responses only.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {practice} from '../src/core/practice.js'
import {newRun,transition,publicSet} from '../src/core/exam.js'

const server=await preview({preview:{host:'127.0.0.1',port:4174,strictPort:true}})
const origin='http://127.0.0.1:4174'
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'})
  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage disabled')}}))
  const set=structuredClone(practice)
  set.version='exam-sandbox'
  set.quests[0].mode='manual'
  let run,starts=0,submits=0,retries=0
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.route('**/*',async route=>{
    const req=route.request()
    if(!req.url().startsWith(origin+'/'))return route.abort()
    if(req.url()!==origin+'/api/run'){
      if(/\.(glb|mp3|mp4)$/.test(req.url()))return route.abort()
      return route.continue()
    }
    const event=req.postDataJSON()
    if(event.type==='retry'&&++retries===1)return route.abort()
    const now=Date.now()
    if(event.type==='start'){
      starts++
      run=newRun(set,now,'synthetic')
    }else run=transition(run,set,event,now)
    // The second retry reaches the server. Lose only the acknowledgement.
    if(event.type==='retry'&&retries===2)return route.abort()
    // Lose the first response after the examiner queue already received it.
    if(event.type==='submit'&&++submits===1)return route.abort()
    return route.fulfill({json:{now,run,set:publicSet(set)}})
  })
  const kind=k=>page.waitForFunction(k=>window.fixture?.adventure.kind===k,k)
  const click=id=>page.locator('#'+id).click()
  const travel=(x,y)=>page.evaluate(([x,y])=>fixture.vehicle.reset({x,y,z:.55}),[x,y])
  await page.goto(origin)
  await click('start')
  await click('clue')
  await click('next')
  await kind('drive')
  await travel(-28,-13)
  await kind('brief')
  await click('next')
  await travel(0,-10)
  await kind('paper')
  await page.locator('input[value="10 flashes"]').check()
  await page.evaluate(()=>{
    const btn=document.getElementById('next')
    btn.click()
    btn.click()
  })
  await kind('error')
  assert.equal(run.phase,'review')
  await click('next')
  await kind('review')
  assert.equal(starts,1)
  assert.equal(submits,1)
  const left=()=>page.evaluate(()=>fixture.adventure.session.remaining())
  const paused=await left()
  await page.waitForTimeout(1300)
  assert.equal(await left(),paused)
  assert.equal(await page.evaluate(()=>fixture.world.rescue.train.timerState),'paused')
  function mark(type){
    run=transition(run,set,{type,id:run.id,revision:run.revision,feedback:'Include units'},Date.now(),true)
  }
  mark('reject')
  await click('secondary')
  await kind('drive')
  await click('action')
  await kind('paper')
  assert.equal(await page.innerText('#feedback'),'Include units')
  await page.locator('input[value="10 flashes"]').check()
  await click('next')
  await kind('review')
  mark('approve')
  await click('secondary')
  await kind('award')
  assert.equal(await page.locator('.earned').count(),1)
  assert.equal(starts,1)
  await click('next')
  await kind('drive')
  run.due=Date.now()-100
  await page.evaluate(()=>{
    fixture.reduced=false
    fixture.adventure.session.run.due=Date.now()-100
  })
  await kind('failed')
  assert.equal(await page.evaluate(()=>fixture.world.rescue.train.phase),'failed')
  await click('next')
  await kind('error')
  await click('next')
  await kind('failed')
  assert.equal(await page.innerText('#next'),'Retry')
  await click('next')
  await kind('error')
  assert.equal(run.phase,'drive')
  await click('next')
  await kind('drive')
  // The HUD wrapper has zero height because its children are fixed.
  await page.locator('#time').waitFor({state:'visible'})
  await page.locator('#brake').waitFor({state:'visible'})
  assert.equal(await page.evaluate(()=>fixture.world.rescue.train.phase),'tracking')
  assert.equal(await page.locator('.earned').count(),1)
  assert.equal(run.keys,1)
  assert.equal(retries,2)
  // Verify the recovered train can time out normally and a normal retry works.
  run.due=Date.now()-100
  await page.evaluate(()=>{fixture.adventure.session.run.due=Date.now()-100})
  await kind('failed')
  await click('next')
  await kind('drive')
  assert.equal(retries,3)
  assert.equal(starts,1)
  assert.deepEqual(errors,[])
  console.log('PASS retry dropped before and after commit, visible controls, one key, subsequent failure and retry')
  console.log('PASS assessed recovery, blocked storage/media, duplicate submit, paused review, rejection and approval')
} finally {
  await browser.close()
  server.httpServer.close()
}