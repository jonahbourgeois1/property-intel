import * as T from 'three';

const $=id=>document.getElementById(id);
const radius=.021335; // meters
const up=new T.Vector3(0,1,0);

// A replay uses one continuous stretch of green, never a jump across another surface.
function greenSegment(path){
  const first=path.findIndex(p=>p.surface==='Green');
  if(first<0) return [];
  const end=path.findIndex((p,i)=>i>first && p.surface!=='Green');
  return path.slice(first,end<0?path.length:end);
}

function turf(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=1024;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#658c35';
  ctx.fillRect(0,0,1024,1024);
  let seed=128;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(const color of ['#3f6a30','#80a23a','#577c21','#abc65c','#668b28','#b5d664']){
    ctx.strokeStyle=color;
    ctx.globalAlpha=.6;
    for(let i=0;i<27000;i++){
      const x=random()*1024,y=random()*1024;
      ctx.lineWidth=.6+random()*2.8;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x+random()*7-1,y-3-random()*8);
      ctx.stroke();
    }
  }
  const map=new T.CanvasTexture(canvas);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.setScalar(8);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function closeupScene(){
  const renderer=new T.WebGLRenderer({canvas:$('zoomCanvas'),antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.005,4);
  const texture=turf();
  const lawn=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:texture}));
  lawn.rotation.x=-Math.PI/2;
  scene.add(lawn);
  // Analytic dimple shading in ball space keeps the spin visible at close range.
  const ball=new T.Mesh(new T.SphereGeometry(radius,80,56),new T.ShaderMaterial({
    vertexShader:`
      varying vec3 local;
      void main(){
        local=normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 local;
      uniform mat4 modelMatrix;
      void main(){
        vec3 n=normalize(local);
        float row=acos(clamp(n.y,-1.,1.))*6.;
        float band=floor(row);
        float count=max(3.,floor(38.*sin((band+.5)/6.)+.5));
        float lon=atan(n.z,n.x)/6.2831853;
        vec2 d=fract(vec2(lon*count+.5*mod(band,2.),row))-.5;
        float r=length(d);
        vec3 axis=normalize(vec3(-n.z,0.,n.x));
        vec3 sculpt=n-.47*(axis*d.x+cross(n,axis)*d.y)*(1.-smoothstep(.31,.46,r));
        vec3 normal=normalize(mat3(viewMatrix*modelMatrix)*sculpt);
        vec3 light=normalize(vec3(-.45,.82,.54));
        float lum=clamp(dot(normal,light),0.,1.);
        float rim=pow(1.-abs(normal.z),2.);
        vec3 tint=mix(vec3(.96,.98,1.),vec3(.78,.94,.70),smoothstep(.35,.95,-normal.y));
        vec3 color=tint*(.39+.69*lum+.1*rim)*(.94+.06*smoothstep(.28,.44,r));
        color+=.18*pow(max(0.,dot(normal,normalize(light+vec3(0.,0.,1.)))),45.);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }));
  ball.position.y=radius;
  scene.add(ball);
  const shadow=new T.Mesh(new T.PlaneGeometry(.105,.09),new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec2 st;
      void main(){st=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 st;
      void main(){gl_FragColor=vec4(.02,.08,.015,.68*exp(-24.*dot(st,st)));}`
  }));
  shadow.rotation.x=-Math.PI/2;
  shadow.position.set(.005,.0001,.003);
  scene.add(shadow);

  return (point,spin,direction,progress)=>{
    const w=$('zoomDialog').clientWidth,h=$('zoomDialog').clientHeight;
    if(!w||!h) return;
    const ratio=Math.min(2,devicePixelRatio);
    if(renderer.domElement.width!==Math.floor(w*ratio)||renderer.domElement.height!==Math.floor(h*ratio)){
      renderer.setPixelRatio(ratio);
      renderer.setSize(w,h,false);
    }
    // The lens follows the actual ground track; leave room on the right for coordinates.
    const tag=$('tracker'), compact=w<=560;
    const gap=compact?20:34;
    const diameter=Math.min(h*.29,w*.2,188);
    const room=w-tag.offsetWidth-gap-diameter-24;
    const x=diameter/2+12+room*(.29+.42*progress);
    const y=h*.5;
    const distance=radius*h/(diameter*Math.tan(T.MathUtils.degToRad(camera.fov/2)));
    camera.position.set(-direction.z*.78,.626,direction.x*.78).multiplyScalar(distance).add(ball.position);
    camera.lookAt(ball.position);
    camera.setViewOffset(w,h,w/2-x,h/2-y,w,h);
    tag.style.left=`${x+diameter/2+gap}px`;
    tag.style.top=`${y}px`;
    texture.offset.set((point.x*4)%1,(-point.z*4)%1);
    ball.quaternion.copy(spin);
    renderer.render(scene,camera);
  };
}

export function zoomReplay(north){
  const dialog=$('zoomDialog'),time=$('zoomTime'),play=$('zoomPlay');
  let draw,clip,direction,spins,duration,previous,frame;
  const spin=new T.Quaternion();
  function paint(){
    const at=+time.value;
    const i=Math.max(0,clip.findLastIndex(p=>p.time-clip[0].time<=at));
    const a=clip[i],b=clip[i+1]||a;
    const t=b===a?0:(at+clip[0].time-a.time)/(b.time-a.time);
    const mix=k=>T.MathUtils.lerp(a[k],b[k],t);
    const point={x:mix('x'),z:mix('z')};
    $('zoomEast').textContent=point.x.toFixed(2);
    $('zoomNorth').textContent=(north-point.z).toFixed(2);
    $('zoomHeight').textContent=mix('y').toFixed(2);
    $('zoomSpeed').textContent=`${mix('speed').toFixed(2)} m/s`;
    spin.slerpQuaternions(spins[i],spins[i+1]||spins[i],t);
    draw(point,spin,direction,at/duration);
  }
  function pause(){
    cancelAnimationFrame(frame);
    frame=null;
    play.textContent=+time.value>=duration?'Replay':'Resume';
  }
  function tick(now){
    if(!dialog.open) return;
    if(previous!=null) time.value=Math.min(duration,+time.value+(now-previous)/1000);
    previous=now;
    paint();
    if(+time.value>=duration-1e-7) pause();
    else frame=requestAnimationFrame(tick);
  }
  function run(){
    if(+time.value>=duration-1e-7) time.value=0;
    previous=null;
    play.textContent='Pause';
    frame=requestAnimationFrame(tick);
  }
  play.onclick=()=>frame==null?run():pause();
  time.oninput=()=>{pause();paint();};
  $('zoomClose').onclick=()=>dialog.close();
  dialog.onclose=pause;
  new ResizeObserver(()=>{if(dialog.open) paint();}).observe(dialog);
  return (path,samplePutt)=>{
    clip=greenSegment(path);
    const example=clip.length<2;
    if(example) clip=greenSegment(samplePutt());
    $('zoomSource').textContent=example?'Sample putt · your shot misses the green':'Your roll · green only';
    duration=clip.at(-1).time-clip[0].time;
    time.max=duration;
    time.value=0;
    direction=new T.Vector3(clip.at(-1).x-clip[0].x,0,clip.at(-1).z-clip[0].z).normalize();
    if(!direction.lengthSq()) direction.set(1,0,0);
    // Integrate rotations once so scrubbing backwards restores the same orientation.
    spins=[new T.Quaternion()];
    for(let i=1;i<clip.length;i++){
      const a=clip[i-1],b=clip[i];
      const axis=new T.Vector3().crossVectors(up,new T.Vector3(b.x-a.x,0,b.z-a.z)).normalize();
      spins.push(new T.Quaternion().setFromAxisAngle(axis,(b.distance-a.distance)/radius).multiply(spins.at(-1)));
    }
    draw??=closeupScene();
    dialog.showModal();
    paint();
    run();
  };
}
