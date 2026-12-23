import * as THREE from 'three'

// One low-cost static layer for sustained slow frames. Leave articulated
// objects, gameplay indicators, dynamic boxes and all physics bodies intact.
export function bakeScenery(scene,world,objects) {
  const moving = new Set([...world.dynamic.map(o=>o.mesh),...world.rescue.beacons])
  const lights = new Set(world.rescue.consoleLights)
  const position=[], colors=[], indices=[]
  const local=new THREE.Matrix4(), transform=new THREE.Matrix4()
  const p=new THREE.Vector3(),normal=new THREE.Vector3(),matrix=new THREE.Matrix3()
  const sun=new THREE.Vector3(-14,-19,30).normalize()
  const color=new THREE.Color(), tint=new THREE.Color()
  for(const mesh of objects){
    if(!mesh.isMesh||moving.has(mesh)||!mesh.visible||(!mesh.material.isMeshStandardMaterial&&!mesh.isInstancedMesh)||
       mesh.material.transparent||lights.has(mesh.material)||mesh.material.map)continue
    const geometry=mesh.geometry
    const {position:xyz,normal:n}=geometry.attributes
    if(!xyz||!n)continue
    mesh.updateMatrixWorld(true)
    for(let j=0;j<(mesh.isInstancedMesh?mesh.count:1);j++){
      const base=position.length/3
      transform.copy(mesh.matrixWorld)
      color.copy(mesh.material.color)
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(j,local)
        transform.multiply(local)
        if(mesh.instanceColor){mesh.getColorAt(j,tint);color.multiply(tint)}
      }
      matrix.getNormalMatrix(transform)
      for(let i=0;i<xyz.count;i++){
        p.fromBufferAttribute(xyz,i).applyMatrix4(transform)
        position.push(p.x,p.y,p.z)
        normal.fromBufferAttribute(n,i).applyMatrix3(matrix).normalize()
        const brightness=.52+.1*normal.z+.81*Math.max(0,normal.dot(sun))
        colors.push(color.r*brightness,color.g*brightness,color.b*brightness)
      }
      const index=geometry.index
      for(let i=0;i<(index?.count??xyz.count);i++)indices.push(base+(index?index.getX(i):i))
    }
    // Hidden original boxes remain available to the chase camera raycaster.
    mesh.visible=false
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(position,3))
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  scene.add(new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true})))
}