import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('evidence',{recursive:true})
const site=await preview({preview:{host:'127.0.0.1',port:4173,strictPort:true}})
const origin='http://127.0.0.1:4173'
let failures=0
for(const engine of [chromium,firefox,webkit]){
  let browser
  try {
    browser=await engine.launch(engine===chromium?{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']}:{})
    for (const [width,height] of [[1280,720],[390,844],[844,390],[320,640]]) {
      const page=await browser.newPage({viewport:{width,height},hasTouch:width<900,serviceWorkers:'block'})
      page.setDefaultTimeout(10000)
      const errors=[]
      page.on('pageerror',err=>errors.push(err.message))
      await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort())
      const snap=async name=>{
        const file=engine.name()+'-'+width+'-'+name
        const bytes=await page.screenshot({path:'evidence/'+file+'.jpg',type:'jpeg',quality:60})
        if(engine===chromium&&[1280,390].includes(width))console.log('SHOT '+file+' '+bytes.toString('base64'))
      }
      try {
        await page.goto(origin)
        await snap('start')
        await page.click('#start-button')
        await page.click('#cinematic-skip')
        await page.click('#story-skip')
        await page.fill('#clue-input','signal point')
        await page.click('#story-continue')
        await page.click('#story-continue')
        await page.waitForTimeout(600)
        await snap('drive')
        const state=await page.evaluate(()=>window.__SW_RACING__.getState())
        assert.equal(state.phase4.apiMode,'mock')
        console.log('BASELINE',engine.name(),width,state.fps,state.render)
        if(width===1280){
          await page.evaluate(()=>window.__SW_RACING__.teleport(-30,-13))
          await page.click('#story-continue')
          await page.click('#timer-end')
          await page.locator('#failure-retry').waitFor({timeout:30000})
          await page.reload()
          await page.click('#start-button')
          await page.waitForTimeout(700)
          console.log('retry after reload',await page.locator('#failure-retry').isVisible())
        }
        assert.deepEqual(errors,[])
      } catch(e){console.log('FAIL',engine.name(),width,errors,e.message.slice(0,400));failures++;await snap('error')}
      finally{await page.close()}
    }
  } catch(e){console.log('LAUNCH',engine.name(),e.message.slice(0,400));failures++}
  finally{await browser?.close()}
}
site.httpServer.close()
if(failures)process.exitCode=1
