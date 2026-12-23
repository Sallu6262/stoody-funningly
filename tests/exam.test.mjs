import test from 'node:test'
import assert from 'node:assert/strict'
import { grade, newRun, transition, validateSet, publicSet } from '../src/core/exam.js'
import { practice } from '../src/core/practice.js'
const fresh = () => newRun(practice,0,'test')
function send(s,type,at=1,answers,site=s.keys+1,set=practice,examiner=false) {
  return transition(s,set,{id:s.id,revision:s.revision,type,answers,site},at,examiner)
}
test('grading includes numeric zero, ignores disabled items, hides keys',()=>{
  const set=structuredClone(practice)
  const q=set.quests[1]
  q.fields[0].correct=0
  q.fields.push({enabled:false,id:'removed',type:'number',correct:42})
  validateSet(set)
  assert.equal(grade(q,{water:'0'}),'pass')
  assert.equal(grade(q,{water:'2'}),'revise')
  assert.throws(()=>grade(q,{water:''}))
  assert.doesNotMatch(JSON.stringify(publicSet(set)), /correct|removed|tolerance/)
})
test('invalid sets are rejected before activation',()=>{
  for(const change of [s=>s.quests.pop(),s=>s.quests[1].site=1,s=>s.quests[1].fields[0].id='q1',
    s=>s.quests[2].fields[0].id='water',s=>s.quests[0].fields[0].options=['A','A'],
    s=>s.quests[1].pass='',s=>s.quests[1].pass=0,s=>s.quests[1].fields[0].correct=null,
    s=>s.quests[0].fields[0].limit=8000,s=>s.quests[1].fields=Array(41).fill({})]){
    const s=structuredClone(practice)
    change(s)
    assert.throws(()=>validateSet(s))
  }
})
test('one deadline, ordered arrivals, three distinct awards and one rescue',()=>{
  let s=fresh()
  for(const q of practice.quests){
    assert.deepEqual(send(s,'free'),s)
    assert.deepEqual(send(s,'submit'),s)
    assert.deepEqual(send(s,'arrive',1,{},0),s)
    s=send(s,'arrive')
    const f=q.fields[0]
    const event={id:s.id,revision:s.revision,type:'submit',site:q.site,answers:{[f.id]:String(f.correct)}}
    s=transition(s,practice,event,10)
    assert.deepEqual(transition(s,practice,event,11),s)
    assert.equal(s.keys,q.site)
    assert.equal(s.due,360000)
  }
  const won=send(s,'free',100)
  assert.equal(won.phase,'won')
  assert.deepEqual(send(won,'read',900000),won)
  const late=send(s,'free',s.due)
  assert.equal(late.phase,'failed')
  assert.equal(send(late,'retry',500000).phase,'rescue')
})
test('expiration wins over late submissions, survives reload and can retry',()=>{
  const s=send(fresh(),'arrive')
  const failed=send(s,'submit',s.due,{signal:'10 flashes'})
  assert.equal(failed.phase,'failed')
  assert.deepEqual(send(JSON.parse(JSON.stringify(failed)),'read',s.due+5000),failed)
  const retry=send(failed,'retry',s.due+5000)
  assert.equal(retry.keys,0)
  assert.equal(retry.phase,'drive')
  assert.equal(retry.due,s.due*2+5000)
})
test('manual review freezes time, only examiner can decide',()=>{
  const set=structuredClone(practice)
  set.quests[0].mode='manual'
  const s=send(send(fresh(),'arrive'),'submit',1000,{signal:'10 flashes'},1,set)
  assert.equal(s.phase,'review')
  assert.deepEqual(send(s,'approve',900000),s)
  assert.deepEqual(send(s,'submit',900000),s)
  for(const decision of ['approve','reject']){
    const r=send(s,decision,900000,null,1,set,true)
    assert.equal(r.due,1259000)
    assert.equal(r.keys,decision==='approve'?1:0)
  }
})
test('30 independent runs, switched versions and rollback',()=>{
  const v2={...practice,version:'new-version'}
  const runs=Array.from({length:30},(_,n)=>newRun(practice,20,String(n)))
  for(const s of runs){
    assert.throws(()=>transition(s,v2,{type:'read'},30))
    assert.deepEqual(transition(s,practice,{id:'other',revision:0,type:'arrive',site:1},30),s)
    assert.equal(send(send(s,'arrive',25),'submit',30,{signal:'10 flashes'}).keys,1)
  }
  assert.equal(newRun(v2,30,'new').version,v2.version)
  assert.equal(fresh().version,practice.version)
})
