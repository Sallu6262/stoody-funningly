import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import CANNON from 'cannon'
import {Vehicle} from '../src/game/Vehicle.js'

function measure(hz){
  const world=new CANNON.World()
  world.gravity.set(0,0,-13)
  const groundMaterial=new CANNON.Material('ground')
  const floor=new CANNON.Body({mass:0,material:groundMaterial})
  floor.addShape(new CANNON.Plane())
  world.addBody(floor)
  const car=new Vehicle({world,scene:new THREE.Scene(),groundMaterial})
  let accumulator=0
  function drive(input,seconds){
    const start=car.position.x
    for(let j=0;j<hz*seconds;j++){
      accumulator+=1/hz
      while(accumulator>=1/60){
        car.updateControls(input,1/60)
        world.step(1/60)
        accumulator-=1/60
      }
      car.syncVisuals()
    }
    return car.position.x-start
  }
  const acceleration=drive({forward:true},1),coast=drive({},1),brake=drive({brake:true},1)
  return {hz,acceleration,coast,brake}
}
test('Cannon distances agree within five percent across refresh rates',()=>{
  const samples=[30,60,120].map(measure)
  console.log('DRIVE',JSON.stringify(samples))
  for(const m of samples){
    assert.ok(m.acceleration>1&&m.coast>1&&m.brake<m.coast)
    for(const k of ['acceleration','coast','brake'])assert.ok(Math.abs(m[k]-samples[1][k])<=Math.abs(samples[1][k])*.05)
  }
})
