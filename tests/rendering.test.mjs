import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { CanvasRenderer } from '../src/game/CanvasRenderer.js'
import { makeSalman } from '../src/game/Salman.js'

function renderer(){
  const r=new CanvasRenderer({getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData(){}
  })})
  r.resize(48,36)
  return r
}

test('depth and clipping preserve the near surface in either draw order',()=>{
  const r=renderer()
  for(const z of [1,.4,2,.2])r.triangle(0,0,z,46,0,z,0,36,z,z*10)
  assert.equal(r.pixels[49],20)
  r.depth.fill(0)
  r.clip(0,.5,-.1,-.5,-.5,1,.5,-.5,1,42)
  assert.equal(r.pixels[18*48+24],42)
  assert.ok(r.depth.every(Number.isFinite))
})

test('software renderer projects geometry, culls hidden meshes and bounds allocation',()=>{
  const r=renderer()
  const scene=new THREE.Scene()
  const camera=new THREE.PerspectiveCamera(55,4/3,.1,100)
  camera.position.z=4
  const cube=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshBasicMaterial({color:0xff0000}))
  scene.add(cube)
  r.render(scene,camera)
  const i=18*48+24
  assert.equal(r.pixels[i],0xff0000ff)
  cube.visible=false
  r.render(scene,camera)
  assert.equal(r.depth[i],0)
  r.resize(3840,2160)
  assert.ok(r.depth.length<312000)
})

test('Salman regains all facial details before a close shot',()=>{
  const hero=makeSalman()
  const count=()=>{let n=0;hero.traverseVisible(o=>{if(o.isMesh)n++});return n}
  const detailed=count()
  hero.userData.setDetail(false)
  assert.ok(count()<detailed)
  hero.userData.setDetail(true)
  assert.equal(count(),detailed)
})
