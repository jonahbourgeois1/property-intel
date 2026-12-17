import * as T from 'three';

import {colors,regions} from './surfaces.mjs';

function surfaceTexture([left,top,width,height]) {
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(width*6);
  canvas.height=Math.ceil(height*6);
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=colors.Rough;
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.scale(canvas.width/width,canvas.height/height);
  ctx.translate(-left,-top);
  for (const {surface,points} of regions) {
    ctx.beginPath();
    for (const [x,z] of points) ctx.lineTo(x,z);
    ctx.closePath();
    ctx.fillStyle=colors[surface];
    ctx.fill();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

export async function buildTerrain(info, sample) {
  const {cols,rows,cell,texture:[left,top,width,height]} = info;
  const stride = 3; // 75 cm display mesh, 25 cm simulation grid
  const points = [], uv = [], grade = [], indices = [];
  const ids = new Int32Array(cols*rows).fill(-1);
  for (let j=0; j<rows; j+=stride) {
    for (let i=0; i<cols; i+=stride) {
      const p = sample(i*cell,j*cell);
      if (!p) continue;
      const k = j*cols+i, id = ids[k] = points.length/3;
      points.push(p.x,p.y,p.z);
      uv.push((p.x-left)/width,1-(p.z-top)/height);
      grade.push(Math.hypot(p.dx,p.dz));
      if (j && i) {
        const a = ids[k-stride], b = ids[k-stride*cols], c = ids[k-stride*(cols+1)];
        if (a>=0 && b>=0 && c>=0) indices.push(c,a,b,b,a,id);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('grade',new T.Float32BufferAttribute(grade,1));
  geometry.setIndex(indices);
  const texture = await new T.TextureLoader().loadAsync('fairway.jpg');
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  const material = new T.ShaderMaterial({
    uniforms: {image:{value:texture}, surfaces:{value:surfaceTexture(info.texture)}, mode:{value:0}},
    vertexShader: `
      attribute float grade;
      varying vec2 tex;
      varying float slope, level;
      void main() {
        tex = uv;
        slope = grade;
        level = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D image;
      uniform sampler2D surfaces;
      uniform int mode;
      varying vec2 tex;
      varying float slope, level;
      void main() {
        vec3 color = texture2D(image, tex).rgb;
        if (mode == 1) {
          float f = clamp(slope*10.,0.,1.);
          vec3 yellow = vec3(1.,.74,.09);
          vec3 tint = f < .5 ? mix(vec3(.07,.60,.71), yellow, 2.*f)
                             : mix(yellow,vec3(.89,.13,.07), 2.*f-1.);
          color = mix(color,tint,.58);
        }
        if (mode == 2) {
          float v = level * 2.;
          float w = max(fwidth(v),.0001);
          float line = 1.-smoothstep(.28*w,1.25*w,abs(fract(v+.5)-.5));
          color = mix(color,vec3(1.,.97,.69),.8*line*(1.-smoothstep(.3,1.,w)));
        }
        if (mode == 3) color = mix(color,texture2D(surfaces,tex).rgb,.52);
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`
  });
  return new T.Mesh(geometry,material);
}


export function makeFlag(sample) {
  const flag=new T.Group(), p=sample(107,73);
  flag.position.set(p.x,p.y,p.z);
  const add=(geometry,color,y)=>{
    const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color,side:T.DoubleSide}));
    mesh.position.y=y;flag.add(mesh);return mesh;
  };
  add(new T.CylinderGeometry(.085,.085,3.6,12),0xfaf9e3,1.8);
  add(new T.CylinderGeometry(.095,.095,1.2,12),0x212e27,.65);
  const cloth=new T.BufferGeometry();
  cloth.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 2.1,.53,.12, 0,1.12,0],3));
  add(cloth,0xf43f34,2.46);
  add(new T.CircleGeometry(.32,24),0x163129,.06).rotation.x=-Math.PI/2;
  return flag;
}
