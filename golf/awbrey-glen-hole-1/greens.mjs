import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const $=id=>document.getElementById(id);
// Targets and framing distances are local to each reconstruction, never Hole 1 coordinates.
const flights={
  7:[
    {id:'7-both',name:'Two-way · 70 ft',mapped:true,target:[0,1.6,1],distance:46},
    {id:'7-pass',name:'One-way · 100 ft',target:[9,2,32],distance:21},
    {id:'7-turn',name:'Orbit · 125 ft'},
    {id:'7-low',name:'One-way · 50 ft'}
  ],
  8:[
    {id:'8-orbit',name:'Orbit · 125 ft',mapped:true,target:[4,.7,8],distance:65},
    {id:'8-pass',name:'One-way · 50 ft',target:[-9.5,-.3,15],distance:21}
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
  let active=false,hole=8,flight=flights[hole][0],model=true,request=0;
  orbit.enabled=false;

  function draw() {
    if (!active) return;
    const w=$('viewport').clientWidth,h=stage.clientHeight;
    camera.setViewOffset(w,h,-stage.offsetLeft/2,0,w,h);
    renderer.render(scene,camera);
  }
  orbit.addEventListener('change',draw);

  function reset() {
    if (!scene.children.length) return;
    const aspect=stage.clientWidth/stage.clientHeight;
    const distance=model?flight.distance*Math.max(1,1.18/aspect)
      :64*Math.max(1,scene.children[0].geometry.parameters.width/(40*aspect));
    orbit.minDistance=distance/22;
    orbit.maxDistance=Math.max(230,distance*2);
    orbit.enableRotate=model;
    orbit.maxPolarAngle=model?Math.PI*.49:Math.PI/2;
    orbit.mouseButtons.LEFT=model?T.MOUSE.ROTATE:T.MOUSE.PAN;
    orbit.touches.ONE=model?T.TOUCH.ROTATE:T.TOUCH.PAN;
    orbit.target.set(...(model?flight.target:[0,0,0]));
    const direction=model?new T.Vector3(.18,1,flight.id==='8-pass'?.42:.75).normalize():new T.Vector3(0,0,1);
    camera.position.copy(orbit.target).addScaledVector(direction,distance);
    orbit.update();
    draw();
  }
  function zoom(factor) {
    camera.position.lerp(orbit.target,1-factor);
    orbit.update();
  }
  $('greenReset').onclick=reset;
  $('greenIn').onclick=()=>zoom(.75);
  $('greenOut').onclick=()=>zoom(1/.75);
  $('greenModel').onclick=()=>show(true);
  $('greenImage').onclick=()=>show(false);

  function clear() {
    orbit.enabled=false;
    delete stage.dataset.loaded;
    if (scene.children.length) release(scene.children[0]);
    for (const id of ['greenReset','greenIn','greenOut']) $(id).disabled=true;
    draw();
  }
  async function show(useModel,fallback=false) {
    const token=++request;
    clear();
    model=useModel && !!flight.target;
    const {id,mapped,target,name}=flight;
    $('view').setAttribute('aria-label',`Hole ${hole} green, ${name}, ${model?'3D model':'image'}`);
    $('greenViews').hidden=!target;
    $('greenModel').setAttribute('aria-pressed',String(model));
    $('greenImage').setAttribute('aria-pressed',String(!model));
    $('greenImage').textContent=mapped?'Overhead':'Preview';
    $('greenHint').textContent=model?'Drag to orbit · Right-drag to pan · Scroll to zoom':'Drag to pan · Scroll to zoom';
    $('greenNote').textContent=(fallback?'Model unavailable. Showing the image instead. ':'')+
      (mapped?(hole===7?'Gaps near the bunker and edges. ':'')+'GPS mapped. Not survey grade.'
        :target?'Visual preview only. No GPS or scale. Edges may be distorted.'
        :'Stitched video frames only. No scale or 3D model.');
    for (const b of $('flights').children) b.setAttribute('aria-pressed',String(b.dataset.flight===id));
    $('greenStatus').textContent=model?'Loading 3D model…':'Loading image…';
    try {
      const object=model?(await loader.loadAsync(`greens/${id}.glb`)).scene:await imagePlane(`greens/${id}.webp`);
      if (token!==request) return release(object);
      scene.add(object);
      reset();
      orbit.enabled=true;
      for (const key of ['greenReset','greenIn','greenOut']) $(key).disabled=false;
      $('greenStatus').textContent='';
      stage.dataset.loaded=`${id}-${model?'model':'image'}`;
    } catch {
      if (token!==request) return;
      if (model) return show(false,true);
      $('greenStatus').textContent='Image unavailable. Select the flight to retry.';
    }
  }
  function list() {
    badge.textContent=`Hole ${hole}`;
    document.title=`Awbrey Glen · Hole ${hole} green · VYANET Golf Mapping`;
    for (const b of $('greenHoles').children) b.setAttribute('aria-pressed',String(+b.dataset.hole===hole));
    $('flights').replaceChildren(...flights[hole].map(item=>{
      const button=document.createElement('button'),img=new Image();
      const label=document.createElement('span'),kind=document.createElement('small');
      button.dataset.flight=item.id;
      img.src=`greens/${item.id}-thumb.webp`;
      img.alt='';
      label.textContent=item.name;
      kind.textContent=item.mapped?'Mapped 3D':item.target?'Unscaled 3D':'2D mosaic';
      label.append(kind);
      button.append(img,label);
      button.onclick=()=>{flight=item;show(true);};
      return button;
    }));
  }
  for (const b of $('greenHoles').children) b.onclick=()=>{
    if (+b.dataset.hole===hole) return;
    hole=+b.dataset.hole;
    flight=flights[hole][0];
    list();
    show(true);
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
