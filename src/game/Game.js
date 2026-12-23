import * as THREE from 'three'
import { bakeScenery } from './bakeScenery.js'
import { CanvasRenderer } from './CanvasRenderer.js'
import CANNON from 'cannon'
import { World } from './World.js'
import { Vehicle } from './Vehicle.js'
import { TouchControls } from './TouchControls.js'
import { SoundManager } from './SoundManager.js'

export class Game {
  constructor(canvas) {
    this.started = false
    this.collisions = 0
    this.lastCollisionAt = 0
    this.lastFrame = performance.now()
    this.elapsed = 0
    this.slowFrames = 0
    this.quality = 1
    this.transientStatusUntil = 0
    this.input = { forward: false, backward: false, left: false, right: false, brake: false, boost: false }
    this.cameraOrbitOffset = 0
    this.cameraZoom = 1
    this.cameraElevation = 2.8
    this.cameraCarPosition = new THREE.Vector3()
    this.cameraCarQuaternion = new THREE.Quaternion()
    this.cameraForward = new THREE.Vector3()
    this.cameraUp = new THREE.Vector3(0, 0, 1)
    this.cameraDesiredPosition = new THREE.Vector3()
    this.cameraDesiredTarget = new THREE.Vector3()
    this.cameraOrbitDirection = new THREE.Vector3()

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(0x94d7e9)
    this.scene.fog = new THREE.Fog(0x94d7e9, 38, 105)

    this.camera = new THREE.PerspectiveCamera(47, 1, 0.1, 145)
    this.camera.up.set(0, 0, 1)
    this.camera.position.set(-13, -11, 6.2)
    this.cameraTarget = new THREE.Vector3(-4, -1, 0.7)

    const mode=new URLSearchParams(location.search).get('renderer')
    let context=mode==='cpu'?null:canvas.getContext('webgl2',{
      alpha:false,antialias:false,powerPreference:'high-performance',
      failIfMajorPerformanceCaveat:mode!=='webgl'
    })
    // CPU-backed WebGL implementations spend most of their time emulating
    // shader pipelines. Prefer the flat-shaded path there. No device data leaves
    // the browser. Keep the explicit WebGL override for rendering comparisons.
    if(context&&mode!=='webgl'){
      const ext=context.getExtension('WEBGL_debug_renderer_info')
      if(ext&&/SwiftShader|llvmpipe|softpipe|Software Rasterizer/i.test(context.getParameter(ext.UNMASKED_RENDERER_WEBGL))){
        context.getExtension('WEBGL_lose_context')?.loseContext()
        const replacement=canvas.cloneNode(false)
        canvas.replaceWith(replacement)
        canvas=replacement
        context=null
      }
    }
    this.canvas=canvas
    this.software=!context
    this.renderer=context?new THREE.WebGLRenderer({canvas,context}):new CanvasRenderer(canvas)
    canvas.dataset.renderer=context?'webgl':'cpu'
    if(context){
      this.renderer.outputColorSpace = THREE.SRGBColorSpace
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping
      this.renderer.toneMappingExposure = 1.05
      this.renderer.shadowMap.enabled = true
    }
    this.compactDevice = window.innerWidth <= 720 || window.matchMedia('(pointer: coarse)').matches
    if (this.compactDevice) {
      this.cameraZoom = 1.6
      this.cameraElevation = 7.5
    }
    if(context)this.renderer.shadowMap.type = this.compactDevice ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap
    if(context)this.renderer.setClearColor(0x94d7e9)

    this.physics = new CANNON.World()
    this.physics.gravity.set(0, 0, -13)
    this.physics.broadphase = new CANNON.SAPBroadphase(this.physics)
    this.physics.solver.iterations = 10
    this.physics.allowSleep = true
    this.physics.defaultContactMaterial.friction = 0.28
    this.physics.defaultContactMaterial.restitution = 0.12

    this.addLights()
    this.world = new World(this.scene, this.physics)
    this.scenery=this.scene.children.slice()
    if(this.software){
      bakeScenery(this.scene,this.world,this.scenery)
      this.world.rescue.train.useDetailedModel=false
    }
    this.vehicle = new Vehicle({
      scene: this.scene,
      world: this.physics,
      groundMaterial: this.world.groundMaterial,
      onCollision: (impact, type) => this.handleCollision(impact, type)
    })
    this.contact=new THREE.Mesh(new THREE.CircleGeometry(1,24),new THREE.MeshBasicMaterial({color:0x0c242e,transparent:true,opacity:.32,depthWrite:false}))
    this.contact.scale.set(2,1,1)
    this.scene.add(this.contact)
    this.audio=new SoundManager()
    this.reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
    this.touchControls=new TouchControls(this)
    this.accumulator=0
    this.cameraRay=new THREE.Raycaster()
    this.obstacles=this.scene.children.filter(o=>o.isMesh&&!o.isInstancedMesh&&o.position.z>1&&o.geometry.type==='BoxGeometry')
    this.setupInput()
    this.resize()
    window.addEventListener('resize',()=>{this.pauseDriving();this.resize()})
    this.tick=this.tick.bind(this)
    requestAnimationFrame(this.tick)
  }

  addLights() {
    const hemisphere = new THREE.HemisphereLight(0xf4fbf4, 0xffdeac, 1.95)
    this.scene.add(hemisphere)

    const sun = new THREE.DirectionalLight(0xffeed2, 2.65)
    sun.position.set(-14, -19, 30)
    sun.castShadow = true
    const shadowSize = this.compactDevice ? 512 : 1024
    sun.shadow.mapSize.set(shadowSize, shadowSize)
    sun.shadow.camera.left = -36
    sun.shadow.camera.right = 36
    sun.shadow.camera.top = 36
    sun.shadow.camera.bottom = -36
    sun.shadow.camera.near = 1
    sun.shadow.camera.far = 72
    sun.shadow.bias = -0.00045
    sun.shadow.normalBias = 0.025
    this.scene.add(sun)

    const fill = new THREE.DirectionalLight(0x67bfc5, 0.52)
    fill.position.set(18, 12, 10)
    this.scene.add(fill)
  }

  setupInput() {
    const keyMap = {
      ArrowUp: 'forward', KeyW: 'forward',
      ArrowDown: 'backward', KeyS: 'backward',
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right',
      Space: 'brake', ShiftLeft: 'boost', ShiftRight: 'boost'
    }

    window.addEventListener('keydown',e=>{
      if(e.target.matches?.('input,textarea,select')||this.isDrivingBlocked())return
      if(e.code==='KeyE'&&!e.repeat)this.adventure.interact()
      if(e.code==='KeyR'&&!e.repeat)this.reset()
      if(e.code==='KeyH'&&!e.repeat)this.audio.honk()
      if(e.code==='KeyL'&&!e.repeat)this.audio.toggleMute()
      if(keyMap[e.code]){
        if(e.code==='Space'&&e.target.closest?.('button'))return
        e.preventDefault()
        this.touchControls.reset()
        this.input[keyMap[e.code]]=true
      }
    })
    window.addEventListener('keyup',e=>{if(keyMap[e.code])this.input[keyMap[e.code]]=false})
    window.addEventListener('blur',()=>this.pauseDriving())
    document.addEventListener('visibilitychange',()=>{this.pauseDriving();this.lastFrame=performance.now()})
    document.getElementById('horn').onclick=()=>this.audio.honk()
    document.getElementById('reset-car').onclick=()=>this.reset()
    for(const key of ['boost','brake']){
      const b=document.getElementById(key)
      b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);this.input[key]=true}
      b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>this.input[key]=false
    }
  }
  reset(yaw=Math.atan2(5,-22.5)){
    this.pauseDriving()
    this.vehicle.reset(undefined,yaw)
    this.accumulator=0
    this.cameraOrbitOffset=0
    this.cameraZoom=this.touchControls.touchMode?1.48:1.18
    this.cameraElevation=this.touchControls.touchMode?6.7:4.1
    this.updateCamera(.45)
    this.canvas.focus()
  }
  isDrivingBlocked(){
    return !this.started||this.adventure?.busy||this.adventure?.kind!=='drive'||document.getElementById('cinema').open
  }
  pauseDriving() {
    for (const key of Object.keys(this.input)) this.input[key] = false
    this.touchControls?.reset()
    this.vehicle.body.velocity.setZero()
    this.vehicle.body.angularVelocity.setZero()
    this.vehicle.body.force.setZero()
    this.vehicle.body.torque.setZero()
    this.vehicle.forwardSpeed = 0
    this.vehicle.speed = 0
    this.vehicle.boosting = false
    this.vehicle.throttle = 0
    this.vehicle.braking = false
    for (let i = 0; i < 4; i += 1) {
      this.vehicle.raycast.applyEngineForce(0, i)
      this.vehicle.raycast.setBrake(0, i)
    }
  }
  handleCollision(impact,type) {
    if(performance.now()-this.lastCollisionAt<180)return
    this.lastCollisionAt=performance.now()
    this.audio.collision(impact,type)
  }
  updateCamera(delta) {
    const camera=this.camera
    if(!this.started){
      const portrait=camera.aspect<.88
      const motion=this.reduced?0:Math.sin(this.elapsed*.35)*.36
      camera.position.set(-3.8+motion,-23.4,portrait?4.1:3.15)
      camera.fov=portrait?THREE.MathUtils.clamp(2*Math.atan(.331/camera.aspect)*180/Math.PI,56,85):41
      camera.setViewOffset(innerWidth,innerHeight,portrait?innerWidth*.042:-innerWidth*.196,portrait?-innerHeight*.22:0,innerWidth,innerHeight)
      camera.lookAt(-9,-18,.72)
      return
    }
    if(camera.view?.enabled) camera.clearViewOffset()
    const train=this.world.rescue.train
    if(['ending','failed','won'].includes(this.adventure?.kind)&&!this.reduced){
      if(['crashing','failed'].includes(train.phase))return train.applyCinematicCamera(camera,this.cameraTarget,delta)
      if(train.phase==='rescue'){
        const f=THREE.MathUtils.smoothstep(train.rescueTime,1.1,2.7)
        const wide=camera.aspect<.8?1.7:0
        camera.position.lerp(this.cameraDesiredPosition.set(6.7-.55*f,3.75-wide,3.5-1.45*f),1-Math.exp(-delta*7))
        camera.lookAt(4.5,9-2.15*f,.82+.35*f)
        return
      }
    }
    const forward=this.cameraForward.set(1,0,0).applyQuaternion(this.vehicle.quaternion)
    forward.z=0
    forward.normalize()
    const v=this.vehicle.forwardSpeed
    if(!this.touchControls.gesture&&!this.touchControls.active&&Math.abs(v)>2)
      this.cameraOrbitOffset*=Math.exp(-delta*1.7)
    const direction=this.cameraOrbitDirection.copy(forward).applyAxisAngle(this.cameraUp,this.cameraOrbitOffset)
    const position=this.cameraCarPosition.copy(this.vehicle.position)
    const desired=this.cameraDesiredPosition.copy(position).addScaledVector(direction,-(5.5+Math.abs(v)*.04)*this.cameraZoom)
    desired.z+=this.cameraElevation
    const look=this.cameraDesiredTarget.copy(position).addScaledVector(forward,v<-.5?-1.4:this.touchControls.touchMode ? .45:1.55)
    look.z+=.42
    const ray=this.cameraRay
    ray.ray.origin.copy(look)
    ray.ray.direction.subVectors(desired,look).normalize()
    ray.far=desired.distanceTo(look)
    const obstacle=ray.intersectObjects(this.obstacles,false)[0]
    if(obstacle&&obstacle.distance>1.6)ray.ray.at(obstacle.distance-.35,desired)
    const f=1-Math.exp(-delta*7)
    camera.position.lerp(desired,f)
    this.cameraTarget.lerp(look,f)
    camera.lookAt(this.cameraTarget)
    camera.fov=THREE.MathUtils.lerp(camera.fov,49+(this.reduced?0:Math.min(8,Math.abs(v)*.27)),f)
    camera.updateProjectionMatrix()
  }
  resize() {
    const width = window.innerWidth
    const height = window.innerHeight
    const compact = width <= 720 || window.matchMedia('(pointer: coarse)').matches
    const maxDpr = compact ? 1.15 : 1.5
    const density=Math.min(Math.max(window.devicePixelRatio,1),maxDpr)
    if(this.software)this.renderer.resize(width,height)
    else this.renderer.setPixelRatio(this.quality===1?density:Math.max(.5,density*this.quality))
    if(!this.software)this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    
  }
  tick(time) {
    requestAnimationFrame(this.tick)
    if(document.hidden)return
    const delta=Math.min((time-this.lastFrame)/1000,.1)
    if((!this.started||this.isDrivingBlocked())&&this.adventure?.kind!=='ending'&&delta<.04)return
    this.lastFrame=time
    this.elapsed+=delta
    this.touchControls.update()
    if(!this.isDrivingBlocked()){
      if(!this.software&&this.quality>.48){
        this.slowFrames=Math.max(0,this.slowFrames+(delta>(this.compactDevice ? .036:.023)?1:-1))
        if(this.slowFrames>=24){
          if(this.quality===1)bakeScenery(this.scene,this.world,this.scenery)
          this.quality=this.quality===1 ? .78:.48
          this.slowFrames=0
          this.renderer.shadowMap.enabled=false
          this.resize()
        }
      }
      const input=this.touchControls.active?{...this.touchControls.input,brake:this.input.brake,boost:this.input.boost}:this.input
      this.accumulator+=delta
      while(this.accumulator>=1/60){
        this.vehicle.updateControls(input,1/60)
        this.physics.step(1/60)
        this.accumulator-=1/60
      }
    }
    this.vehicle.syncVisuals()
    this.contact.visible=this.software||!this.renderer.shadowMap.enabled
    this.contact.position.copy(this.vehicle.position)
    this.contact.position.z=.11
    this.contact.rotation.z=this.vehicle.model.rotation.z
    this.world.update(this.elapsed,delta)
    this.world.rescue.sidingLabel.visible=this.world.rescue.train.phase!=='rescue'
    this.adventure.update(time)
    this.updateCamera(delta)
    this.audio.update(this)
    const train=this.world.rescue.train
    if(train.assetLoaded){
      const detailed=train.group.position.distanceTo(this.camera.position)<26||this.adventure.kind==='ending'
      train.asset.visible=detailed
      train.placeholder.visible=!detailed
    }
    const hero=this.world.rescue.hero
    const far=this.world.rescue.captiveGroup.position.distanceToSquared(this.camera.position)>18*18
    hero.userData.setDetail(!far)
    this.renderer.render(this.scene,this.camera)
  }
}
