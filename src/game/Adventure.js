import * as THREE from 'three'
import { Session } from './Session.js'

const $ = id => document.getElementById(id)
const pad = n => String(n).padStart(2,'0')
const station = {x:0,y:-8,name:'Answer Station'}
const rescue = {x:7.8,y:12,name:'Rescue Siding'}
const format = ms => {const t=Math.ceil(ms/1000);return pad(Math.floor(t/60))+':'+pad(t%60)}

export class Adventure {
  constructor(game) {
    this.game=game
    this.rail=game.world.rescue
    this.session=new Session()
    this.map=$('map').getContext('2d')
    this.path=new Path2D()
    for(let i=0;i<=100;i++){
      const v=game.world.roadCurve.getPointAt(i/100)
      this.path.lineTo(v.x,v.y)
    }
    this.marker=new THREE.Group()
    const ring=new THREE.Mesh(new THREE.TorusGeometry(2.55,.12,6,40),new THREE.MeshBasicMaterial({color:0xffd54a}))
    const arrow=new THREE.Mesh(new THREE.ConeGeometry(.64,.94,4),ring.material)
    arrow.rotation.x=-Math.PI/2
    arrow.position.z=4.6
    this.marker.add(ring,arrow)
    this.marker.visible=false
    game.scene.add(this.marker)
    this.drawKeys(0)
    this.pressed=false
    this.draft=Object.create(null)
    this.lastHud=0
    this.poll=0
    this.busy=false
    this.kind='welcome'
    this.refreshWelcome()
    $('start').onclick=()=>this.begin(Boolean(this.session.previous))
    $('new').onclick=()=>this.begin(false)
    $('response').onsubmit=e=>{e.preventDefault();if(!this.busy)this.proceed?.()}
    $('secondary').onclick=()=>{if(!this.busy)this.other?.()}
    $('close').onclick=()=>this.dismiss()
    $('panel').oncancel=e=>{e.preventDefault();this.dismiss()}
    $('action').onclick=()=>this.interact()
    $('watch').onclick=()=>this.watch()
    $('exit-video').onclick=()=>this.closeFilm()
    $('cinema').oncancel=e=>{e.preventDefault();this.closeFilm()}
    $('train-video').onerror=()=>{$('video-note').textContent='Film unavailable. Rayyan and Umair are in the cab. Reach Salman before the train.'}
  }

  refreshWelcome() {
    const previous=!!this.session.previous
    $('start').innerHTML=previous?'Resume run <b>→</b>':'Start adventure <b>→</b>'
    $('new').hidden=!previous
    if(this.session.assessed) $('mode').textContent='Exam edition · Private session'
  }

  begin(resume) {
    this.game.audio.start()
    if(resume) return this.send('read')
    this.dialog('intro','Valley Railway · Mission brief','Save Salman',
      'Salman is trapped on the tracks. Rayyan and Umair are in the approaching train. Visit three landmarks, answer each quest at the station and use all three keys at the siding.',
      'Start the clock',()=>this.send('start'),'Watch train story',()=>this.watch())
  }

  watch() {
    this.game.pauseDriving()
    this.game.audio.setVideoOpen(true)
    const video=$('train-video')
    if(!video.getAttribute('src')) video.src='/assets/train-cinema.mp4'
    video.muted=this.game.audio.muted
    $('video-note').textContent=this.session.run?'The countdown continues during the film.':'Rayyan and Umair are on their way.'
    $('film-time').textContent=''
    $('cinema').showModal()
    video.play().catch(()=>{})
  }
  closeFilm() {
    if(!$('cinema').open)return
    $('train-video').pause()
    $('train-video').currentTime=0
    $('cinema').close()
    this.game.audio.setVideoOpen(false)
  }

  dialog(kind,tag,title,body,button,proceed,otherLabel='',other=null) {
    this.game.pauseDriving()
    this.kind=kind
    this.proceed=proceed
    this.other=other
    $('clue').hidden=kind!=='intro'
    $('clue').open=false
    $('panel').dataset.kind=kind
    $('eyebrow').textContent=tag
    $('title').textContent=title
    $('body').textContent=body
    $('inside').textContent=['paper','brief'].includes(kind)?format(this.session.remaining()):''
    $('feedback').textContent=''
    $('questions').replaceChildren()
    $('next').textContent=button
    $('secondary').hidden=!otherLabel
    $('secondary').textContent=otherLabel
    $('close').hidden=!['intro','brief','paper','award','review'].includes(kind)
    $('portrait').hidden=!['intro','failed','won'].includes(kind)
    if(!$('portrait').hidden) $('portrait').src='/assets/salman.webp'
    if(!$('panel').open)$('panel').showModal()
    $('panel').scrollTop=0
    $('next').focus({preventScroll:true})
  }
  dismiss() {
    if(this.busy||$('close').hidden)return
    if(this.kind==='intro') {this.kind='welcome';$('panel').close();return}
    this.drive()
  }
  drive() {
    this.kind='drive'
    $('panel').close()
    this.game.canvas.focus()
    this.near=this.distance()<=4.6
    this.lastHud=0
  }
  drawKeys(count) {
    $('keys').innerHTML=Array.from({length:3},(_,i)=>'<svg class="'+(i<count?'earned':'')+'"><use href="#key"/></svg>').join('')
    $('keys').setAttribute('aria-label',count+' of 3 keys')
  }
  async send(type,extra={}) {
    if(this.busy)return
    const prior=this.session.run
    this.busy=true
    $('next').disabled=$('start').disabled=$('action').disabled=true
    try {
      const s=await this.session.send(type,extra)
      this.poll=performance.now()+20000
      if(type==='read' && prior && prior.revision===s.revision && prior.id===s.id && this.kind!=='error') {
        if(this.kind==='review') $('feedback').textContent='Still under review.'
        return
      }
      // A response may be lost after the server committed a start or retry.
      // Reconcile the actual state, including the hidden HUD and stopped train.
      const terminal=phase=>phase==='failed'||phase==='won'
      const resumeActive=prior&&terminal(prior.phase)&&!terminal(s.phase)
      if(!prior||prior.id!==s.id||resumeActive||type==='start'||type==='retry'){
        this.draft=Object.create(null)
        this.game.started=true
        this.game.reset()
        $('welcome').hidden=true
        $('play').hidden=false
        this.rail.train.resetForPaper()
        this.rail.resetLocks()
      }
      this.drawKeys(s.keys)
      this.destination=s.phase==='drive'?this.rail.locations[s.keys]:s.phase==='rescue'?rescue:station
      this.marker.visible=['drive','station','rescue'].includes(s.phase)
      this.marker.position.set(this.destination.x,this.destination.y,.28)
      $('leg').textContent=s.phase==='review'?'Review paused':s.phase==='rescue'?'All keys found':'Quest '+Math.min(s.keys+1,3)+' / 3'
      $('target').textContent=s.phase==='review'?'Awaiting examiner':this.destination.name
      $('action').hidden=true
      this.lastHud=0
      if(s.phase==='failed'||s.phase==='won')return this.finish(s.phase,type==='read'&&(!prior||prior.phase===s.phase||prior.id!==s.id))
      if(s.phase==='review'){
        this.draft=Object.create(null)
        if(!s.feedback)this.dialog('review','Sent to examiner','Clock paused','Your answer is under review. Explore the valley while you wait.','Explore',()=>this.drive(),'Check now',()=>this.send('read'))
      } else if(prior&&s.keys>prior.keys){
        this.draft=Object.create(null)
        this.dialog('award','Quest complete','Key '+s.keys+' of 3',s.keys===3?'All keys collected. Drive to the rescue siding beside Salman.':'Next stop, '+this.destination.name+'. Follow the gold marker.','Keep driving',()=>this.drive())
      } else if(s.phase==='station' && type==='arrive') {
        const q=this.session.set.quests[s.keys]
        this.dialog('brief','Quest '+(s.keys+1)+' · '+this.rail.locations[s.keys].name,q.prompt,
          q.fields.map(f=>f.label).join('\n')+'\n\nTake your answer to the striped station in the valley.','Drive to station',()=>this.drive())
      } else if(type==='submit'&&s.phase==='station') {
        this.paper()
      } else {
        this.drive()
        this.notify(s.feedback || (s.phase==='drive'&&s.keys===0?'Find the signal west of the starting grid.':'Follow the gold marker.'))
      }
    } catch(error) {
      console.warn('Run unavailable',error.name)
      this.closeFilm()
      if(!this.session.assessed){
        this.dialog('error','Practice edition','Couldn’t open practice',
          'Reload the game to try again. If a saved run won’t open, choose New run from the title screen.',
          'Reload game',()=>location.reload())
        return
      }
      this.dialog('error','Connection interrupted','Run unavailable',this.session.previous?'Check your connection. The existing deadline still applies.':'The session expired or the exam service is unavailable.','Try again',()=>this.send(this.session.previous?'read':'start'),'Back to title',()=>location.reload())
    } finally {
      this.busy=false
      $('next').disabled=$('start').disabled=$('action').disabled=false
    }
  }
  notify(message) {
    $('toast').textContent=message
    $('toast').hidden=false
    clearTimeout(this.timer)
    this.timer=setTimeout(()=>$('toast').hidden=true,3400)
  }
  paper() {
    const s=this.session.run,q=this.session.set.quests[s.keys]
    this.dialog('paper','Answer Station · '+(s.keys+1)+' / 3',q.prompt,q.mode==='auto'?'Answer correctly to earn a key.':'An examiner will review this paper.',
      'Submit answers',()=>this.send('submit',{answers:{...this.draft}}))
    $('feedback').textContent=s.feedback
    for(const f of q.fields){
      const field=document.createElement('fieldset')
      const legend=document.createElement('legend')
      legend.textContent=f.label+(f.unit?' ('+f.unit+')':'')
      field.append(legend)
      for(const option of f.options||[null]){
        const label=document.createElement('label')
        const input=document.createElement(f.type==='textarea'?'textarea':'input')
        input.name=f.id
        input.required=true
        if(option!==null){
          input.type='radio'
          input.value=option
          input.checked=this.draft[f.id]===option
          label.append(input,document.createTextNode(option))
        } else {
          if(f.type==='number'){
            input.inputMode='decimal'
            input.type='number'
            input.step='any'
          }
          input.maxLength=f.limit
          input.setAttribute('aria-label',f.label)
          input.value=this.draft[f.id]||''
          label.append(input)
        }
        input.oninput=()=>{this.draft[f.id]=input.value;input.setCustomValidity(!input.value.trim()?'Enter an answer':input.value.length>f.limit?'Use at most '+f.limit+' characters':'')}
        field.append(label)
      }
      $('questions').append(field)
    }
    $('questions').querySelector('input,textarea')?.focus({preventScroll:true})
  }
  distance() {
    const pos=this.game.vehicle.position,t=this.destination
    return Math.hypot(pos.x-t.x,pos.y-t.y)
  }
  interact() {
    if(this.busy||this.kind!=='drive'||$('cinema').open)return
    const s=this.session.run
    if(s.phase==='review')return this.send('read')
    if(this.distance()>4.6)return
    if(s.phase==='station')this.paper()
    if(s.phase==='drive')this.send('arrive')
    if(s.phase==='rescue'&&this.game.vehicle.speed<2)this.send('free')
  }
  finish(result,restored) {
    this.closeFilm()
    $('panel').close()
    this.game.pauseDriving()
    this.kind='ending'
    $('play').hidden=true
    const won=result==='won'
    const complete=()=>{
      this.dialog(result,won?'Mission complete':'Time ran out',won?'Salman is safe!':'The train arrived',
        won?'Three keys, three open locks. Rayyan and Umair made it through the valley.':'You kept your keys. Try the remaining route with a fresh countdown.',
        won?'Play again':'Retry',()=>this.send(won?'start':'retry'),'Back to title',()=>{this.session.clear();location.reload()})
    }
    if(won){
      this.rail.train.beginRescue()
      if(restored||this.game.reduced)this.rail.train.rescueTime=3
      const run=this.session.run
      for(let i=0;i<3;i++){
        if(restored||this.game.reduced)this.rail.unlock(i)
        else setTimeout(()=>{
          if(this.session.run!==run)return
          this.rail.unlock(i)
          this.game.audio.tone(520+i*135,.24)
        },i*280)
      }
      if(restored||this.game.reduced)complete()
      else this.onSafe=complete
    } else if(restored||this.game.reduced)complete()
    else this.rail.train.timeout(complete)
  }
  update(now) {
    const s=this.session.run
    if(this.onSafe&&this.rail.train.rescueTime>=3.5){
      const complete=this.onSafe
      this.onSafe=null
      complete()
    }
    if(!s||this.kind==='ending'||['failed','won'].includes(s.phase))return
    const left=this.session.remaining()
    if(this.kind!=='error'&&!this.busy&&((left<=0&&s.phase!=='review')||(s.phase==='review'&&now>=this.poll)))this.send('read')
    const train=this.rail.train
    train.setTimerProgress(1-left/(this.session.set.seconds*1000),Math.ceil(left/1000),s.phase==='review'?'paused':'running')
    if(!this.game.reduced)this.marker.children[1].position.z=4.6+Math.sin(now*.004)*.26
    if(now-this.lastHud<100)return
    this.lastHud=now
    const stamp=format(left)
    if($('cinema').open)$('film-time').textContent=s.phase==='review'?'Paused':stamp
    if($('time').textContent!==stamp)$('time').textContent=stamp
    if(['paper','brief','award'].includes(this.kind))$('inside').textContent=stamp
    $('clock-label').textContent=s.phase==='review'?'Paused':'Train arrives'
    $('time').classList.toggle('urgent',left<30000)
    const car=this.game.vehicle
    $('speed').textContent=Math.round(Math.abs(car.forwardSpeed)*3.6)
    const d=this.distance(),review=s.phase==='review'
    const near=d<=4.6
    $('direction').textContent=review?'Clock paused':Math.round(d)+' m · '+this.heading()
    this.drawMap()
    $('action').hidden=this.kind!=='drive'||(!near&&!review)
    if(!$('action').hidden){
      const ready=s.phase!=='rescue'||car.speed<2
      $('action').disabled=!ready||this.busy
      $('action').textContent=review?'Check review':s.phase==='rescue'?(ready?'Free Salman':'Stop to rescue'):s.phase==='drive'?'Read quest':'Answer quest'
      if(!this.near&&!this.busy&&!review&&s.phase!=='rescue'&&!$('cinema').open)this.interact()
    }
    this.near=near
  }
  heading() {
    const p=this.game.vehicle.position,t=this.destination
    return ['East','NE','North','NW','West','SW','South','SE'][(8+Math.round(Math.atan2(t.y-p.y,t.x-p.x)*4/Math.PI))%8]
  }
  drawMap() {
    const c=this.map,car=this.game.vehicle
    c.setTransform(3.4,0,0,-3.4,150,150)
    c.clearRect(-45,-45,90,90)
    c.lineWidth=4;c.strokeStyle='#577785';c.stroke(this.path)
    c.lineWidth=1.5;c.beginPath()
    for(const site of this.rail.locations){c.moveTo(site.approach.x,site.approach.y);c.lineTo(site.x,site.y)}
    c.moveTo(0,-18);c.lineTo(0,-8);c.stroke()
    c.strokeStyle='#f3bc92';c.setLineDash([2,1]);c.beginPath();c.moveTo(-36,9);c.lineTo(36,9);c.stroke();c.setLineDash([])
    c.fillStyle='#ff6343';c.fillRect(this.rail.train.group.position.x-2,7,4,4)
    c.fillStyle='#ffd451';c.beginPath();c.arc(this.destination.x,this.destination.y,3.2,0,7);c.fill()
    const q=car.quaternion
    c.translate(car.position.x,car.position.y)
    c.rotate(Math.atan2(2*(q.w*q.z+q.x*q.y),1-2*(q.y*q.y+q.z*q.z)))
    c.beginPath();c.moveTo(5,0);c.lineTo(-3,3);c.lineTo(-2,0);c.lineTo(-3,-3);c.closePath()
    c.fillStyle='white';c.fill()
  }
}
