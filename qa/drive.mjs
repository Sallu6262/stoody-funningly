// Follow the displayed map and speedometer on a normal practice build.
// The map leaves its transform at the player's arrow, 3.4 pixels per metre.
export async function drive({path,gear=1,rescue=false}){
  const panel=document.querySelector('#panel')
  const canvas=document.querySelector('#game-canvas')
  const map=document.querySelector('#map').getContext('2d')
  const speedometer=document.querySelector('#speed')
  const held=new Set()
  function key(code,down){
    if(down===held.has(code))return
    if(down)held.add(code)
    else held.delete(code)
    canvas.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,bubbles:true,cancelable:true}))
  }
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
  const start=performance.now()
  let previous=0,stamp=0,turnRate=0
  try {
    while(performance.now()-start<30000){
      await new Promise(requestAnimationFrame)
      if(panel.open)return
      const m=map.getTransform()
      const x=(m.e-150)/3.4,y=(150-m.f)/3.4
      const speed=Number(speedometer.textContent)/3.6
      const yaw=Math.atan2(-m.b,m.a)
      if(previous!==yaw){
        const t=performance.now()
        turnRate=stamp?wrap(yaw-previous)*1000/Math.max(t-stamp,90):0
        stamp=t
        previous=yaw
      }
      const dx=path[0][0]-x,dy=path[0][1]-y
      const distance=Math.hypot(dx,dy)
      if(path.length>1&&distance<3){path.shift();continue}
      const brake=path.length===1&&distance<4.2
      if(brake&&rescue&&speed<1)return
      const angle=wrap(Math.atan2(dy,dx)-yaw-(gear<0?Math.PI:0))
      const steer=(angle-turnRate*.13)*gear
      key('KeyD',steer<-.055)
      key('KeyA',steer>.055)
      key('Space',brake)
      key(gear>0?'KeyW':'KeyS',!brake&&speed<(Math.abs(angle)>.38?4:7.5))
    }
    throw Error('Timed out driving to '+path[0])
  } finally {
    for(const code of [...held])key(code,false)
  }
}
