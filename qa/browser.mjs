import { chromium,firefox,webkit } from 'playwright'
import { preview } from 'vite'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const engine={chromium,firefox,webkit}[process.env.ENGINE||'chromium']
mkdirSync('evidence',{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port:4173,strictPort:true}})
const origin='http://127.0.0.1:4173'
const browser=await engine.launch(engine===chromium?{args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']}:engine===firefox?{firefoxUserPrefs:{'webgl.force-enabled':true,'webgl.disabled':false,'gfx.webrender.software':true}}:{})
let failures=0
for(const [width,height] of [[1280,720],[390,844],[844,390],[320,640]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<900,serviceWorkers:'block',reducedMotion:width===1280&&engine===chromium?'no-preference':'reduce'})
  page.setDefaultTimeout(18000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')console.log('ERROR',msg.text().slice(0,350))})
  await page.route('**/*',route=>(route.request().url().startsWith(origin+'/')||route.request().url().startsWith('blob:'+origin+'/'))?route.continue():route.abort())
  const snap=async name=>{
    const file=engine.name()+'-'+width+'-'+name
    const bytes=await page.screenshot({path:'evidence/'+file+'.jpg',type:'jpeg',quality:68,timeout:9000})
    if(engine===chromium&&[1280,390].includes(width))console.log('SHOT '+file+' '+bytes.toString('base64'))
  }
  const click=async id=>page.locator('#'+id).click()
  const kind=async expected=>page.waitForFunction(k=>window.fixture.adventure.kind===k,expected)
  const travel=async(x,y)=>page.evaluate(([x,y])=>window.fixture.vehicle.reset({x,y,z:.55}),[x,y])
  try{
    await page.goto(origin,{waitUntil:'domcontentloaded'})
    await page.waitForFunction(()=>window.fixture?.elapsed>0)
    const mode=await page.locator('#game-canvas').getAttribute('data-renderer')
    console.log('RENDERER',engine.name(),width,mode)
    if(mode==='cpu'){
      const colors=await page.evaluate(()=>{
        const canvas=fixture.canvas
        const image=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
        return new Set(new Uint32Array(image.data.buffer)).size
      })
      assert.ok(colors>20,'Missing software-rendered scene')
    }
    await snap('start')
    // Simulate losing the local server once the menu is visible.
    const offlineStart=engine===chromium&&width===1280
    if(offlineStart)await page.context().setOffline(true)
    await click('start')
    await snap('story')
    await click('next')
    await kind('drive')
    if(offlineStart){
      await page.context().setOffline(false)
      console.log('PASS practice start offline after title')
    }
    await page.waitForTimeout(600)
    await snap('drive')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
    if(width===1280){
      await page.keyboard.down('w')
      await page.waitForFunction(()=>fixture.vehicle.speed>1)
      await kind('brief')
      await page.keyboard.up('w')
      await click('next')
      await kind('drive')
      await page.keyboard.press('r')
    }else if(engine===chromium){
      const cdp=await page.context().newCDPSession(page)
      const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
      await touch('touchStart',[{x:width/2,y:height*.29}])
      await page.waitForFunction(()=>fixture.touchControls.active&&fixture.vehicle.speed>.2)
      await touch('touchCancel',[])
      await page.waitForFunction(()=>!fixture.touchControls.active)
      await click('reset-car')
      if(width===390){
        await page.waitForTimeout(1000)
        await touch('touchStart',[{x:width/2,y:height*.32}])
        await kind('brief')
        await touch('touchEnd',[])
        await click('next')
        await kind('drive')
        await click('reset-car')
      }
    }
    if(width===1280||width===390){
      const drove=width===1280||engine===chromium
      if(!drove)await travel(0,-10)
      await page.waitForTimeout(500)
      assert.equal(await page.locator('#action').isVisible(),false)
      const sites=[[-28,-13],[4,29.8],[29,-5]]
      for(const [i,pos] of sites.entries()){
        if(i!==0||!drove){
          await travel(...pos)
          await kind('brief')
          await click('next')
        }
        await travel(0,-10)
        await kind('paper')
        if(i===0){
          await snap('paper')
          await click('close')
          await page.waitForTimeout(350)
          assert.equal(await page.evaluate(()=>fixture.adventure.kind),'drive')
          await click('action')
          await kind('paper')
          await page.locator('input[value="6 flashes"]').check()
          await click('next')
          await page.waitForFunction(()=>document.getElementById('feedback').textContent.length>0)
        }
        if(i===1)await page.locator('input[type=number]').fill('180')
        else await page.locator('input[value="'+(i===0?'10 flashes':'60 km/h')+'"]').check()
        await click('next')
        await kind('award')
        assert.equal(await page.locator('.earned').count(),i+1)
        await click('next')
      }
      await travel(7.8,14)
      await page.locator('#action').waitFor()
      await click('action')
      if(width===1280&&engine===chromium){
        await page.waitForFunction(()=>fixture.world.rescue.train.rescueTime>=2.7)
        await snap('rescue')
      }
      await kind('won')
      await snap('won')
      await page.reload({waitUntil:'domcontentloaded',timeout:30000})
      await click('start')
      await kind('won')
      await click('next')
      await kind('drive')
      await page.waitForTimeout(800)
      assert.deepEqual(await page.evaluate(()=>fixture.world.rescue.unlocked),[false,false,false])
      await click('watch')
      await page.evaluate(()=>{fixture.adventure.session.run.due=Date.now()-100})
      await kind('failed')
      assert.equal(await page.locator('#cinema').isVisible(),false)
      await snap('failed')
      await page.reload({waitUntil:'domcontentloaded',timeout:30000})
      await click('start')
      await kind('failed')
      assert.equal(await page.locator('#next').innerText(),'Retry')
      await click('next')
      await kind('drive')
      assert.equal(await page.evaluate(()=>fixture.adventure.session.remaining()>0),true)
    }
    assert.deepEqual(errors,[])
    console.log('PASS',engine.name(),width)
  }catch(e){failures++;console.log('FAIL',width,errors,e.message.slice(0,450),e.stack?.split('\n').slice(-2));await snap('error').catch(()=>{})}
  finally{await page.close().catch(()=>{})}
}
await browser.close()
server.httpServer.close()
if(failures)process.exitCode=1
