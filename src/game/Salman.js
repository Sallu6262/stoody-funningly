import * as THREE from 'three'

// Local Z is up, -Y faces the camera. Shared geometry keeps the silhouette compact.
export function makeSalman(){
  const body=new THREE.Group(),head=new THREE.Group()
  body.add(head)
  head.position.z=1.65
  const ball=new THREE.SphereGeometry(1,14,10)
  const mats=new Map()
  function part(parent,color,x,y,z,w,d,h,angle=0){
    if(!mats.has(color))mats.set(color,new THREE.MeshStandardMaterial({color,roughness:.82}))
    const m=new THREE.Mesh(ball,mats.get(color))
    m.position.set(x,y,z);m.scale.set(w,d,h);m.rotation.y=angle;m.castShadow=true
    parent.add(m);return m
  }
  const hair=0x231c25,skin=0xc77f54,shirt=0xd9c3a5,denim=0x234459
  part(body,shirt,0,0,1,.33,.22,.46)
  part(body,skin,0,0,1.34,.14,.14,.24)
  part(body,hair,0,-.218,1.09,.043,.034,.075)
  part(head,skin,0,0,.005,.434,.382,.49)
  part(head,hair,0,.055,.255,.46,.39,.34)
  for(let i=0;i<5;i++)part(head,hair,-.22+i*.102,-.23,.325+i*.029,.237,.157,.116,-.27)
  part(head,skin,0,-.363,-.057,.069,.089,.088)
  const smile=new THREE.Mesh(new THREE.TorusGeometry(.111,.018,6,12,1.98),new THREE.MeshStandardMaterial({color:0x6c332a}))
  smile.rotation.z=Math.PI*1.5-.99
  smile.scale.y=.47
  smile.position.set(0,-.34,-.179)
  head.add(smile)
  part(head,0x543027,0,-.239,-.349,.133,.047,.052)
  const arms=[]
  for(const side of [-1,1]){
    const x=side*.17
    part(head,skin,side*.423,0,-.03,.079,.068,.119)
    part(head,0xfff6eb,x,-.34,.021,.113,.054,.092)
    part(head,0x402829,x,-.385,.021,.06,.025,.07)
    part(head,0xffffff,x-.018,-.408,.048,.016,.012,.017)
    part(head,hair,x,-.329,.163,.132,.034,.032,side*.17)
    part(head,0x42302b,side*.071,-.35,-.144,.082,.024,.024,side*.22)
    part(body,0xffe8c7,side*.1,-.175,1.255,.061,.044,.108,side*.6)
    const arm=new THREE.Group()
    arm.position.set(side*.305,0,1.21)
    body.add(arm);arms.push(arm)
    part(arm,shirt,0,0,-.18,.111,.126,.24)
    part(arm,skin,0,0,-.418,.085,.086,.154)
    part(arm,skin,0,-.012,-.575,.09,.09,.095)
    part(body,denim,side*.135,0,.455,.126,.132,.36)
    part(body,hair,side*.14,-.052,.114,.136,.20,.115)
  }
  const distant=new THREE.SphereGeometry(1,6,4)
  const parts=[]
  body.traverse(child=>{if(child.geometry===ball)parts.push(child)})
  let detailed=true
  function setDetail(close){
    if(detailed===close)return
    detailed=close
    for(const part of parts){
      part.geometry=close?ball:distant
      part.visible=close||part.scale.lengthSq()>.03
    }
  }
  body.userData={arms,head,setDetail}
  return body
}