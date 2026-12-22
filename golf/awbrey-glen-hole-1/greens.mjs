import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {frames} from './greens/frames.mjs';

const $=id=>document.getElementById(id);
// Framing uses the local axes of each product, never Hole 1 coordinates.
const flights={
  7:[
    {id:'7-full',name:'Full hole',full:true,detail:'5 videos · Tee to green'},
    {id:'7-both',name:'Two-way · 70 ft',detail:'Green · Two passes'},
    {id:'7-pass',name:'One-way · 100 ft',detail:'Green · Approach'},
    {id:'7-turn',name:'Orbit · 125 ft',detail:'Green · Overhead'},
    {id:'7-low',name:'One-way · 50 ft',detail:'Green · Low pass'}
  ],
  8:[
    {id:'8-full',name:'Full hole',full:true,detail:'3 videos · Tee to green'},
    {id:'8-orbit',name:'Orbit · 125 ft',detail:'Green · Overhead'},
    {id:'8-pass',name:'One-way · 50 ft',detail:'Green · Low pass'}
  ]
};

async function imagePlane(url) {
  const texture=await new T.TextureLoader().loadAsync(url);
  texture.colorSpace=T.SRGBColorSpace;
  const ratio=texture.image.width/texture.image.height;
  return new T.Mesh(new T.PlaneGeometry(40*ratio,40),new T.MeshBasicMaterial({map:texture,transparent:true}));
}

function release(object) {
  const textures=new Set();
  object.traverse(part=>{
    if (!part.isMesh) return;
    part.geometry.dispose();
    if (part.material.map) textures.add(part.material.map);
    part.material.dispose();
  });
  for (const texture of textures) {
    texture.dispose();
    texture.image?.close?.();
  }
  object.removeFromParent();
}

export function greenFlights(renderer) {
  const stage=$('greenStage'),badge=document.querySelector('.hole'),title=document.title;
  const canvasLabel=$('view').getAttribute('aria-label');
  const camera=new T.PerspectiveCamera(43,1,.03,1200);
  const scene=new T.Scene();
  const orbit=new OrbitControls(camera,$('greenSurface'));
  const loader=new GLTFLoader();
  const toolIds=['greenFocus','greenReset','greenIn','greenOut'];
  let active=false,hole=8,flight=flights[hole][0],model=true,request=0,focused=false;
  orbit.enabled=false;

  function draw() {
    if (!active) return;
    const w=$('viewport').clientWidth,h=stage.clientHeight;
    camera.setViewOffset(w,h,-stage.offsetLeft/2,0,w,h);
    renderer.render(scene,camera);
  }
  orbit.addEventListener('change',draw);

  function reset(focus=false) {
    if (!scene.children.length) return;
    const aspect=stage.clientWidth/stage.clientHeight;
    const {width,height,green}=frames[flight.id];
    const planeScale=40/height;
    const close=flight.full && focus;
    focused=close;
    const orbitDetail=flight.id==='8-orbit' && model;
    const span=close?58:orbitDetail?46:height;
    const framing=flight.full && !close && aspect>=1.3 ? (hole===7?1.12:1.30) : 1.47;
    const distance=model?Math.max(span,(close?58:orbitDetail?55:width)/aspect)*framing
      :1.58*planeScale*Math.max(span,(close?58:width)/aspect);
    orbit.minDistance=model?2:.65;
    orbit.maxDistance=model?1000:300;
    orbit.enableRotate=model;
    orbit.maxPolarAngle=model?Math.PI*.49:Math.PI/2;
    orbit.mouseButtons.LEFT=model?T.MOUSE.ROTATE:T.MOUSE.PAN;
    orbit.touches.ONE=model?T.TOUCH.ROTATE:T.TOUCH.PAN;
    orbit.target.set(0,0,0);
    if (orbitDetail) orbit.target.set(4,.7,8);
    if (close) {
      if (model) orbit.target.set(...green);
      else orbit.target.set(green[0]*planeScale,-green[2]*planeScale,0);
    }
    const direction=new T.Vector3(0,0,1);
    if (model) {
      if (flight.full && !close) {
        const angle=(hole===7?Math.PI:-Math.PI*.75)+(aspect>1.15?1.05:.1);
        direction.set(Math.sin(angle),1.4,Math.cos(angle));
      } else direction.set(.17,1,.78);
      direction.normalize();
    }
    camera.position.copy(orbit.target).addScaledVector(direction,distance);
    orbit.update();
    draw();
  }
  function zoom(factor) {
    camera.position.lerp(orbit.target,1-factor);
    orbit.update();
  }
  $('greenReset').onclick=()=>reset();
  $('greenFocus').onclick=()=>reset(true);
  $('greenIn').onclick=()=>zoom(.75);
  $('greenOut').onclick=()=>zoom(1/.75);
  $('greenModel').onclick=()=>show(true,false,focused);
  $('greenImage').onclick=()=>show(false,false,focused);

  function clear() {
    orbit.enabled=false;
    delete stage.dataset.loaded;
    if (scene.children.length) release(scene.children[0]);
    for (const id of toolIds) $(id).disabled=true;
    draw();
  }
  async function show(useModel,fallback=false,focus=false) {
    const token=++request;
    clear();
    model=useModel;
    const {id,full,name}=flight;
    $('view').setAttribute('aria-label',`Hole ${hole}, ${name}, ${model?'3D model':'orthophoto'}`);
    $('greenFocus').hidden=!full;
    $('greenModel').setAttribute('aria-pressed',String(model));
    $('greenImage').setAttribute('aria-pressed',String(!model));
    $('greenHint').textContent=model?'Drag to orbit · Right-drag to pan · Scroll to zoom':'Drag to pan · Scroll to zoom';
    $('greenNote').textContent=(fallback?'3D unavailable. Showing the ortho. ':'')+frames[id].note;
    for (const b of $('flights').children) b.setAttribute('aria-pressed',String(b.dataset.flight===id));
    $('greenStatus').textContent=model?'Loading 3D model…':'Loading image…';
    try {
      const object=model?(await loader.loadAsync(`greens/${id}.glb?v=2.4`)).scene:await imagePlane(`greens/${id}.webp?v=2.4`);
      if (token!==request) return release(object);
      scene.add(object);
      reset(focus);
      orbit.enabled=true;
      for (const key of toolIds) $(key).disabled=false;
      $('greenStatus').textContent='';
      stage.dataset.loaded=`${id}-${model?'model':'image'}`;
    } catch {
      if (token!==request) return;
      if (model) return show(false,true,focus);
      $('greenStatus').textContent='Image unavailable. Select the flight to retry.';
    }
  }
  function list() {
    badge.textContent=`Hole ${hole}`;
    document.title=`Awbrey Glen · Hole ${hole} · VYANET Golf Mapping`;
    for (const b of $('greenHoles').children) b.setAttribute('aria-pressed',String(+b.dataset.hole===hole));
    $('flights').replaceChildren(...flights[hole].map(item=>{
      const button=document.createElement('button'),img=new Image();
      const label=document.createElement('span'),kind=document.createElement('small');
      button.dataset.flight=item.id;
      img.src=`greens/${item.id}-thumb.webp?v=2.4`;
      img.alt='';
      label.textContent=item.name;
      kind.textContent=item.detail;
      label.append(kind);
      button.append(img,label);
      button.onclick=()=>{flight=item;show(model);};
      return button;
    }));
  }
  for (const b of $('greenHoles').children) b.onclick=()=>{
    if (+b.dataset.hole===hole) return;
    hole=+b.dataset.hole;
    flight=flights[hole][0];
    list();
    show(model);
  };
  function setActive(value) {
    if (active===value) return;
    active=value;
    stage.hidden=$('greenPanel').hidden=!active;
    if (active) {
      list();
      show(model);
    } else {
      request++;
      clear();
      badge.textContent='Hole 1';
      document.title=title;
      $('view').setAttribute('aria-label',canvasLabel);
    }
  }
  return {get active(){return active;},setActive,draw};
}
