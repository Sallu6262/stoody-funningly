import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {randomUUID} from 'node:crypto'
import {practice} from '../src/core/practice.js'
import gateway from '../netlify/functions/run.mjs'

// Bound script simulation. All services remain in this process.
function workbook(){
  let selected,locked=false
  const sheets=[],props=new Map([['RESCUE_SECRET','synthetic']])
  class Sheet {
    rows=[]
    setName(n){this.name=n;return this}
    getName(){return this.name}
    getParent(){return book}
    getActiveCell(){return {getRow:()=>this.selected}}
    appendRow(values){this.rows.push(values)}
    getLastRow(){return this.rows.length}
    getRange(r,c,n=1,m=1){
      if(!(r>=1&&c>=1))throw Error('Invalid range')
      return {
        getValues:()=>Array.from({length:n},(_,j)=>Array.from({length:m},(_,i)=>this.rows[r-1+j]?.[c-1+i]??'')),
        getValue:()=>this.rows[r-1]?.[c-1]??'',
        setValues:v=>v.forEach((a,j)=>a.forEach((item,i)=>{(this.rows[r-1+j]??=[])[c-1+i]=item}))
      }
    }
  }
  const book={getSheets:()=>sheets,getId:()=>'fake',getSheetByName:name=>sheets.find(s=>s.name===name),
    insertSheet:name=>{const s=new Sheet().setName(name);sheets.push(s);return s}}
  book.insertSheet('Empty')
  const script=vm.createContext({
    SpreadsheetApp:{getActive:()=>book,getActiveSheet:()=>selected,openById:()=>book,flush(){}},
    Utilities:{getUuid:randomUUID},
    LockService:{getScriptLock:()=>({waitLock(){assert.equal(locked,false);locked=true},releaseLock(){locked=false}})},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})},
    ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>s})}
  })
  vm.runInContext(readFileSync('.private/Rescue.gs','utf8'),script)
  script.initializeRescue()
  assert.throws(()=>script.initializeRescue())
  return {script,sheets,select(index,row){selected=sheets[index];selected.selected=row}}
}

test('30 gateway clients, two activations, rollback, private review and replay isolation',async t=>{
  const {script,sheets,select}=workbook()
  const [sets,responses]=sheets
  const origin='https://synthetic.invalid'
  const call=(event,cookie='',from=origin)=>gateway(new Request(origin+'/api/run',{method:'POST',
    headers:{cookie,origin:from,'content-type':'application/json'},body:JSON.stringify(event)}))
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,origin)
    return new Response(script.doPost({postData:{contents:init.body}}))
  })
  process.env.RESCUE_SECRET='synthetic'
  process.env.RESCUE_SCRIPT_URL=origin
  process.env.CONTEXT='deploy-preview'
  assert.equal((await call({type:'start'})).status,503)
  process.env.CONTEXT='production'
  assert.equal((await call({type:'start'},'','https://different.invalid')).status,403)
  assert.equal((await call({type:'approve'})).status,400)
  assert.equal((await call({type:'read'})).status,401)
  assert.equal((await call({type:'start'})).status,503)
  const manual=structuredClone(practice)
  manual.version='manual-02'
  manual.quests[0].mode='manual'
  manual.quests[0].fields=[{id:'work',type:'textarea',label:'Explain your reasoning'}]
  for(const set of [practice,manual])sets.appendRow([JSON.stringify(set)])
  select(0,2)
  script.activateSelected()
  async function start(){
    const r=await call({type:'start'})
    assert.equal(r.status,200)
    const header=r.headers.get('set-cookie')
    assert.match(header,/Secure; HttpOnly; SameSite=Strict/)
    const data=await r.json()
    assert.doesNotMatch(JSON.stringify(data),/correct|nonce|secret/)
    const cookie=header.split(';')[0]
    return {cookie,...data}
  }
  async function send(client,type,answers){
    const {id,revision,keys}=client.run
    const r=await call({type,answers,id,revision,site:keys+1},client.cookie)
    assert.equal(r.status,200)
    return {cookie:client.cookie,...await r.json()}
  }
  const players=await Promise.all(Array.from({length:30},start))
  assert.equal(new Set(players.map(x=>x.cookie)).size,30)
  const before=JSON.stringify(responses.rows)
  select(0,3)
  script.activateSelected()
  assert.equal(JSON.stringify(responses.rows),before)
  const guest=await start()
  assert.equal(guest.set.version,manual.version)
  select(0,2)
  script.activateSelected()
  assert.equal((await start()).set.version,practice.version)
  await Promise.all(players.map(async p=>{
    const at=await send(p,'arrive')
    assert.equal(at.set.version,practice.version)
    for(const response of await Promise.all([1,2].map(()=>send(at,'submit',{signal:'10 flashes'})))){
      assert.equal(response.run.keys,1)
      assert.equal(response.run.attempts,1)
    }
  }))
  assert.equal(responses.rows.filter(row=>row[4]==='{"signal":"10 flashes"}').length,30)
  const at=await send(guest,'arrive')
  const pending=await send(at,'submit',{work:'=synthetic'})
  assert.equal(pending.run.phase,'review')
  assert.equal(responses.rows[31][4],'{"work":"=synthetic"}')
  select(1,32)
  responses.rows[31][8]='Show your working'
  script.rejectSelected()
  const returned=await send(pending,'read')
  assert.equal(returned.run.feedback,'Show your working')
  assert.equal((await send(players[0],'read')).run.feedback,'')
  const amended=await send(returned,'submit',{work:'New working'})
  script.approveSelected()
  assert.throws(()=>script.approveSelected())
  const replay=await send(at,'submit',{work:'Old'})
  assert.equal(replay.run.keys,1)
  assert.equal(replay.run.revision,amended.run.revision+1)
  assert.equal(responses.rows[31][4],'{"work":"New working"}')
  assert.equal((await call({type:'read'},guest.cookie.replace('32.','2.'))).status,401)
})
