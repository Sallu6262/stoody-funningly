import * as THREE from 'three'

// Software 3D path for machines without accelerated WebGL. Use the same scene,
// transforms and camera as WebGL. Flat lighting and an inverse-depth buffer keep
// the inner loop to a comparison, a depth increment and two typed array writes.
const near = .1
const linearToByte = Uint8Array.from({length: 1024}, (_,i) =>
  Math.round(255 * THREE.ColorManagement.fromWorkingColorSpace(new THREE.Color(i/1023,0,0), THREE.SRGBColorSpace).r))
const channel = c => linearToByte[Math.min(1023, Math.max(0, Math.round(c*1023)))]
const rgba = (r,g,b) => 0xff000000 | channel(b)<<16 | channel(g)<<8 | channel(r)
const sun = new THREE.Vector3(-14,-19,30).normalize()

export class CanvasRenderer {
  constructor(canvas) {
    this.canvas=canvas
    this.ctx=canvas.getContext('2d',{alpha:false})
    if(!this.ctx)throw Error('Canvas unavailable')
    this.info={render:{frame:0,calls:0,triangles:0}}
    this.view=new THREE.Matrix4()
    this.transform=new THREE.Matrix4()
    this.frustum=new THREE.Frustum()
    this.normalMatrix=new THREE.Matrix3()
    this.direction=new THREE.Vector3()
    this.point=new THREE.Vector3()
    this.colors=new WeakMap()
    this.vertices=new Float32Array(0)
    this.sprites=[]
    this.draw=this.draw.bind(this)
  }

  resize(w,h) {
    const scale=Math.min(1,Math.sqrt(310000/(w*h)))
    this.width=this.canvas.width=Math.round(w*scale)
    this.height=this.canvas.height=Math.round(h*scale)
    this.image=this.ctx.createImageData(this.width,this.height)
    this.pixels=new Uint32Array(this.image.data.buffer)
    this.depth=new Float32Array(this.pixels.length)
  }

  render(scene,camera) {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    this.view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    this.frustum.setFromProjectionMatrix(this.view)
    this.camera=camera
    this.pixels.fill(0xffe9d794)
    this.depth.fill(0)
    const stats=this.info.render
    stats.calls=stats.triangles=0
    stats.frame++
    this.ring=null
    this.sprites.length=0
    scene.traverseVisible(this.draw)
    this.ctx.putImageData(this.image,0,0)
    for(const sprite of this.sprites)this.drawSprite(sprite)
    if(this.ring)this.drawTouchRing(this.ring)
  }

  drawTouchRing(mesh) {
    const c=this.ctx,u=mesh.material.uniforms
    this.transform.multiplyMatrices(this.view,mesh.matrixWorld)
    const arc=(r,start,end,width,color)=>{
      c.beginPath()
      for(let j=0;j<=48;j++){
        const angle=start+(end-start)*j/48
        const p=this.point.set(r*Math.cos(angle),r*Math.sin(angle),0).applyMatrix4(this.transform)
        c.lineTo((p.x+1)*this.width*.5,(1-p.y)*this.height*.5)
      }
      c.strokeStyle=color
      c.lineWidth=width
      c.stroke()
    }
    arc(2,0,Math.PI*2,2,'#173a3f90')
    arc(4.5,0,Math.PI*2,2,'#fff6d2a0')
    const direction=u.forward.value?0:Math.PI
    const limit=u.forward.value?Math.PI*.75:Math.PI*.25
    arc(4.5,direction-limit,direction+limit,3,'#ffca4a')
    arc(2+2.4*u.progress.value,u.startAngle.value,u.endAngle.value,5,'#ffca4a')
  }

  drawSprite(sprite) {
    const p=this.point.setFromMatrixPosition(sprite.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse)
    const z=-p.z
    if(z<near)return
    p.applyMatrix4(this.camera.projectionMatrix)
    const x=(1+p.x)*this.width*.5,y=(1-p.y)*this.height*.5
    const pixels=this.height*.5*this.camera.projectionMatrix.elements[5]/z
    const w=sprite.scale.x*pixels,h=sprite.scale.y*pixels
    if(w<5||x<0||y<0||x>=this.width||y>=this.height||this.depth[(y|0)*this.width+(x|0)]>1/(z-.15))return
    this.ctx.drawImage(sprite.material.map.image,x-w/2,y-h/2,w,h)
  }

  draw(mesh) {
    if(mesh.isSprite){this.sprites.push(mesh);return}
    if(!mesh.isMesh||mesh.isInstancedMesh||!this.frustum.intersectsObject(mesh))return
    const mat=mesh.material
    if(mat.isShaderMaterial){this.ring=mesh;return}
    if(mat.transparent&&mat.opacity<.25&&mesh.position.z<.02)return
    if(mat.map?.image&&mesh.geometry.type==='CircleGeometry'){
      const p=this.point.setFromMatrixPosition(mesh.matrixWorld).applyMatrix4(this.camera.matrixWorldInverse)
      if(p.z< -near){
        const size=mesh.geometry.parameters.radius*this.height*this.camera.projectionMatrix.elements[5]/-p.z
        if(size>4){
          const billboard={matrixWorld:mesh.matrixWorld,material:mat,scale:{x:2*mesh.geometry.parameters.radius,y:2*mesh.geometry.parameters.radius}}
          this.sprites.push(billboard)
        }
      }
    }
    const geometry=mesh.geometry,attr=geometry.attributes
    const xyz=attr.position.array,normals=attr.normal?.array,index=geometry.index?.array
    const m=this.transform.multiplyMatrices(this.view,mesh.matrixWorld).elements
    if(this.vertices.length<xyz.length)this.vertices=new Float32Array(xyz.length)
    const v=this.vertices
    // Keep homogeneous coordinates until near-plane clipping is complete.
    for(let i=0;i<xyz.length;i+=3){
      const x=xyz[i],y=xyz[i+1],z=xyz[i+2]
      v[i]=m[0]*x+m[4]*y+m[8]*z+m[12]
      v[i+1]=m[1]*x+m[5]*y+m[9]*z+m[13]
      v[i+2]=m[3]*x+m[7]*y+m[11]*z+m[15]
    }
    let colors=this.colors.get(geometry)
    if(attr.color&&!colors){
      colors=new Uint32Array(attr.position.count)
      const c=attr.color.array
      for(let i=0;i<colors.length;i++)colors[i]=rgba(c[i*3],c[i*3+1],c[i*3+2])
      this.colors.set(geometry,colors)
    }
    const light=this.direction.copy(sun).applyMatrix3(this.normalMatrix.getNormalMatrix(mesh.matrixWorld).transpose()).normalize()
    const c=mat.color
    const count=index?index.length:attr.position.count
    this.info.render.calls++
    this.info.render.triangles+=count/3
    for(let i=0;i<count;i+=3){
      const a=3*(index?index[i]:i),b=3*(index?index[i+1]:i+1),d=3*(index?index[i+2]:i+2)
      const z=v[a+2],t=v[b+2],u=v[d+2]
      if(z<near&&t<near&&u<near)continue
      const x=v[a],y=v[a+1],p=v[b],q=v[b+1],r=v[d],s=v[d+1]
      if((x>z&&p>t&&r>u)||(x< -z&&p< -t&&r< -u)||(y>z&&q>t&&s>u)||(y< -z&&q< -t&&s< -u))continue
      if(mat.side===THREE.FrontSide&&x*(q*u-s*t)+p*(s*z-y*u)+r*(y*t-q*z)<=0)continue
      let color
      if(colors)color=colors[a/3]
      else {
        let f=1
        if(normals&&mat.isMeshStandardMaterial){
          const nx=normals[a]+normals[b]+normals[d],ny=normals[a+1]+normals[b+1]+normals[d+1],nz=normals[a+2]+normals[b+2]+normals[d+2]
          f=.55+.8*Math.max(0,Math.min(1,(nx*light.x+ny*light.y+nz*light.z)/3))
        }
        color=mat.emissiveIntensity>1?0xff3640ff:rgba(c.r*f,c.g*f,c.b*f)
      }
      if(z<near||t<near||u<near)this.clip(x,y,z,p,q,t,r,s,u,color)
      else this.project(x,y,z,p,q,t,r,s,u,color)
    }
  }

  clip(x,y,z,p,q,t,r,s,u,color) {
    // Sutherland-Hodgman against the camera near plane, only for straddling faces.
    const out=[]
    for(const [a,b,c] of [[p,q,t],[r,s,u],[x,y,z]]){
      if((z>=near)!==(c>=near)){
        const f=(near-z)/(c-z)
        out.push(x+(a-x)*f,y+(b-y)*f,near)
      }
      if(c>=near)out.push(a,b,c)
      x=a;y=b;z=c
    }
    for(let i=3;i+5<out.length;i+=3)
      this.project(out[0],out[1],out[2],out[i],out[i+1],out[i+2],out[i+3],out[i+4],out[i+5],color)
  }

  project(x,y,z,p,q,t,r,s,u,color) {
    const w=this.width*.5,h=this.height*.5
    this.triangle(w+w*x/z,h-h*y/z,1/z,w+w*p/t,h-h*q/t,1/t,w+w*r/u,h-h*s/u,1/u,color)
  }

  triangle(x,y,z,p,q,t,r,s,u,color) {
    let tmp
    if(q<y){tmp=p;p=x;x=tmp;tmp=q;q=y;y=tmp;tmp=t;t=z;z=tmp}
    if(s<q){tmp=r;r=p;p=tmp;tmp=s;s=q;q=tmp;tmp=u;u=t;t=tmp}
    if(q<y){tmp=p;p=x;x=tmp;tmp=q;q=y;y=tmp;tmp=t;t=z;z=tmp}
    const end=Math.min(this.height,Math.ceil(s))
    const start=Math.max(0,Math.ceil(y))
    if(start>=end)return
    const dx=(r-x)/(s-y), dz=(u-z)/(s-y)
    const span=p-x-dx*(q-y)
    if(Math.abs(span)<.00001)return
    const inc=(t-z-dz*(q-y))/span
    const top=(p-x)/(q-y),bottom=(r-p)/(s-q)
    const depth=this.depth,pixels=this.pixels,width=this.width
    for(let j=start;j<end;j++){
      const a=x+dx*(j-y),b=j<q?x+top*(j-y):p+bottom*(j-q)
      const left=Math.max(0,Math.ceil(Math.min(a,b))),right=Math.min(width,Math.ceil(Math.max(a,b)))
      let d=z+dz*(j-y)+inc*(left-a)
      for(let k=j*width+left,stop=j*width+right;k<stop;k++,d+=inc){
        if(d>depth[k]){depth[k]=d;pixels[k]=color}
      }
    }
  }
}
