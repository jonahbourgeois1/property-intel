import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {field, roll} from './physics.mjs';
import {buildTerrain, loadMesh} from './terrain.mjs';
import {colors, regions, surfaceAt} from './surfaces.mjs';
import {gap, suggestShot} from './putt.mjs';
import {greenLines, projectGrid} from './green-grid.mjs?v=2.6.1';
import {createMaps} from './maps.mjs?v=2.4';
import {greenFlights} from './greens.mjs?v=2.4';

const BUILD = 'v2.6.1';
const $ = id => document.getElementById(id);
const presets = [
  {x:81,z:104}, {x:91,z:76}, {x:84,z:252}, {x:84,z:374}, {x:88,z:90}
];
function swatch(surface) {
  const tag=document.createElement('span');
  tag.style.setProperty('--swatch',colors[surface]);
  tag.textContent=surface;
  return tag;
}
const yards = m => `${(m/.9144).toFixed(1)} yd`;
const degrees = Math.PI/180;
const lime = '#c0f37c';
let timer;
function notify(text, ms=2400) {
  clearTimeout(timer);
  $('notice').textContent = text;
  if (ms) timer = setTimeout(()=> $('notice').textContent='', ms);
}

async function fetchLocal(url, method) {
  const res = await fetch(url);
  if (!res.ok) throw Error(`${url}: ${res.status}`);
  return res[method]();
}

async function main() {
  $('version').textContent = BUILD;
  const [info, buffer, data, bounds] = await Promise.all([fetchLocal('course.json','json'),fetchLocal('heights.bin','arrayBuffer'),fetchLocal('hole1/map.json','json'),fetchLocal('services/bounds.json','json')]);
  const heights=new Float32Array(buffer);
  const sample = field(info,heights);
  const homeFlag=sample(89,65);
  const green=regions.find(r=>r.surface==='Green' && r.north<=homeFlag.z && r.south>=homeFlag.z);
  const outline=[...green.points,green.points[0]].map(([x,z])=>sample(x,z));
  const gridButton=$('greenGrid');
  let gridLines,gridPaths,gridEnabled=false,gridChosen=false;
  const marker=$('flagMarker');
  let flag=homeFlag, flagDrag=null, automatic=true;
  const scene = new T.Scene();
  const renderer = new T.WebGLRenderer({canvas:$('view'),alpha:true,antialias:true});
  const greens = greenFlights(renderer);
  const camera = new T.PerspectiveCamera(43,1,.12,3000);
  const controls = new OrbitControls(camera,$('view'));
  controls.minDistance = 4;
  controls.maxDistance = 1400;
  controls.maxPolarAngle = 82*degrees;
  controls.screenSpacePanning = false;
  const ground = await buildTerrain(info,sample);
  scene.add(ground);
  const ctx = $('trace').getContext('2d');
  let w,h,mesh,loading,scale=1;
  let maps, inLab=false, labLayer='mesh';
  let start, result, mode, elapsed=0, playing=false, last=null, frame=0;
  const point = new T.Vector3();
  function project(p,lift=.055) {
    point.set(p.x,p.y*scale+lift,p.z).project(camera);
    if (point.z>1 || point.z< -1) return null;
    return [(1+point.x)*w/2,(1-point.y)*h/2];
  }
  function mark(id,p) {
    const [left,top,width,height] = info.texture;
    $(id).style.left = `${100*(p.x-left)/width}%`;
    $(id).style.top = `${100*(p.z-top)/height}%`;
  }
  let topDown;
  function drawScene() {
    if (!w) return;
    if (greens.active) return greens.draw();
    const overhead=controls.getPolarAngle()<.01;
    if (topDown!==overhead) {
      topDown=overhead;
      $('top').textContent=overhead?'Angled view':'Top down';
      $('top').setAttribute('aria-pressed',String(overhead));
    }
    renderer.render(scene,camera);
    gridPaths=null; // Reproject after camera/terrain changes, not every playback frame.
    mark('center',controls.target);
    if (inLab && result) overlay();
    else maps?.draw();
  }
  function resize() {
    w = $('viewport').clientWidth;
    h = $('viewport').clientHeight;
    const ratio = Math.min(devicePixelRatio,2);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w,h,false);
    $('trace').width = w*ratio;
    $('trace').height = h*ratio;
    ctx.setTransform(ratio,0,0,ratio,0,0);
    const offset = matchMedia('(max-width:800px)').matches ? 0 : $(inLab?'ballPanel':'panel').offsetWidth/2;
    camera.setViewOffset(w,h,-offset,0,w,h);
    drawScene();
  }
  function look(at, distance, overhead=false) {
    controls.target.set(at.x,at.y*scale,at.z);
    const offset = overhead ? new T.Vector3(0,1,.0001) : new T.Vector3(0.16,.81,1);
    camera.position.copy(controls.target).addScaledVector(offset.normalize(),distance);
    controls.update();
    drawScene();
  }
  function focus(overhead=false) {
    const mid = result.path.find(p=>p.distance>=result.distance/2) || start;
    const d = Math.max(result.distance*2.85, result.path[0].surface==='Green' ? 20 : 45);
    look(mid,d*Math.max(1,680/h,560/w),overhead);
  }
  function pathLine(path,color,dash=[],width=3) {
    ctx.beginPath();
    let active=false;
    for (const p of path) {
      const xy = project(p);
      if (!xy) {active=false; continue;}
      if (active) ctx.lineTo(...xy); else ctx.moveTo(...xy);
      active = true;
    }
    ctx.setLineDash(dash);
    ctx.strokeStyle='#0b1919aa';
    ctx.lineWidth=width+2;
    ctx.stroke();
    ctx.strokeStyle=color;
    ctx.lineWidth=width;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  function circle(p,r,fill,border) {
    const xy = project(p);
    if (!xy) return;
    ctx.beginPath();
    ctx.arc(...xy,r,0,Math.PI*2);
    ctx.fillStyle=fill;
    ctx.fill();
    ctx.strokeStyle=border;
    ctx.lineWidth=2;
    ctx.stroke();
  }
  function arrows() {
    const range = controls.getDistance();
    const step = Math.max(1,Math.round(range/10));
    const x0 = Math.round(controls.target.x/step)*step, z0 = Math.round(controls.target.z/step)*step;
    ctx.lineWidth=1.6;
    ctx.strokeStyle='#112320aa';
    ctx.beginPath();
    for(let i=-14;i<=14;i++) for(let j=-12;j<=12;j++) {
      const p = sample(x0+i*step,z0+j*step);
      if (!p || Math.hypot(p.dx,p.dz)<.003) continue;
      if (gridEnabled && onPuttingGreen(p)) continue;
      const a=project(p), b=project({...p,x:p.x-p.dx,z:p.z-p.dz,y:p.y-p.dx**2-p.dz**2});
      if (!a || !b) continue;
      const t=Math.atan2(b[1]-a[1],b[0]-a[0]), c=Math.cos(t), s=Math.sin(t);
      ctx.moveTo(a[0]-7*c,a[1]-7*s);
      ctx.lineTo(a[0]+7*c,a[1]+7*s);
      ctx.moveTo(a[0]+c-4*s,a[1]+s+4*c);
      ctx.lineTo(a[0]+7*c,a[1]+7*s);
      ctx.lineTo(a[0]+c+4*s,a[1]+s-4*c);
    }
    ctx.stroke();
  }
  let currentSegment=-1;
  function showRoute() {
    currentSegment=-1;
    $('route').replaceChildren();
    result.transitions.forEach((p,i)=>{
      const length=(result.transitions[i+1]?.distance ?? result.distance)-p.distance;
      const tag=swatch(p.surface);
      tag.title=`${yards(length)} on ${p.surface.toLowerCase()}`;
      if (i) $('route').append(' → ');
      $('route').append(tag);
    });
    $('green').hidden=!result.transitions.some(p=>p.surface==='Green');
  }
  function positionFlag(xy) {
    marker.hidden=!xy || xy[0]<0 || xy[0]>w || xy[1]<0 || xy[1]>h;
    if (xy) {
      marker.style.left=`${xy[0]}px`;
      marker.style.top=`${xy[1]}px`;
    }
  }
  function setGrid(enabled) {
    gridEnabled=enabled;
    gridButton.setAttribute('aria-pressed',String(enabled));
    $('gridKey').hidden=!enabled;
  }
  gridButton.onclick=()=>{
    gridChosen=true;
    setGrid(!gridEnabled);
    overlay();
  };
  function drawGrid() {
    gridLines??=greenLines(green,sample,info.cell);
    gridPaths??=projectGrid(gridLines,project);
    ctx.save();
    ctx.setLineDash([]);
    ctx.strokeStyle='#ffffff75';
    ctx.lineWidth=1.1;
    ctx.stroke(gridPaths.cross);
    ctx.strokeStyle='#fff66cbf';
    ctx.lineWidth=1.15;
    ctx.stroke(gridPaths.fine);
    ctx.strokeStyle='#ffef76e6';
    ctx.lineWidth=1.9;
    ctx.stroke(gridPaths.bold);
    ctx.strokeStyle='#12241dc9';
    ctx.lineWidth=3.6;
    ctx.stroke(gridPaths.arrows);
    ctx.strokeStyle='#ffffff';
    ctx.lineWidth=1.7;
    ctx.stroke(gridPaths.arrows);
    ctx.restore();
  }
  function overlay() {
    ctx.clearRect(0,0,w,h);
    ctx.lineCap='round';
    ctx.lineJoin='round';
    const settingFlag=mode==='flag' || flagDrag?.moving;
    if (gridEnabled) drawGrid();
    if ($('layer').value==='grade') arrows();
    if (!flagDrag?.moving) positionFlag(project(flag,0));
    if (settingFlag) pathLine(outline,lime,[6,4],2);
    const path=result.path, end=path.at(-1);
    if (!settingFlag) pathLine(path,lime,[7,6]);
    const i = path.findLastIndex(p=>p.time<=elapsed);
    const a=path[i], b=path[i+1];
    const t=b ? (elapsed-a.time)/(b.time-a.time) : 0;
    const ball=b ? {
      x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t, z:a.z+(b.z-a.z)*t,
      surface:a.surface
    } : a;
    mark('dot',ball);
    const segment=result.transitions.findLastIndex(p=>p.time<=elapsed);
    if (currentSegment!==segment) {
      currentSegment=segment;
      $('surface').value=ball.surface;
      $('surface').style.setProperty('--swatch',colors[ball.surface]);
      Array.from($('route').children).forEach((tag,k)=>tag.setAttribute('aria-current',String(k===segment)));
    }
    if (elapsed>0) pathLine([...path.slice(0,i+1),ball],lime);
    if (!settingFlag) {
      for (const change of result.transitions.slice(1)) circle(change,4,colors[change.surface],'#182419');
      circle(end,6,colors[end.surface],'#182419');
    }
    circle(start,13,'#101d1933','#ffffffbb');
    ctx.shadowColor='#0009';
    ctx.shadowBlur=5;
    ctx.shadowOffsetY=2;
    circle(ball,8,'white','#e6e8de');
    ctx.shadowBlur=ctx.shadowOffsetY=0;
  }
  function stop() {
    cancelAnimationFrame(frame);
    playing=false;
    elapsed=0;
    $('play').textContent='▶  Roll ball';
  }
  function predict(auto=automatic) {
    stop();
    const stimp=+$('stimp').value;
    automatic=auto;
    if (automatic) {
      const shot=suggestShot(sample,start,flag,stimp);
      $('heading').value=shot.heading;
      $('speed').value=shot.speed;
    }
    $('autoAim').setAttribute('aria-pressed',String(automatic));
    const heading=+$('heading').value, speed=+$('speed').value;
    $('feet').textContent=`${stimp} ft`;
    $('stimp').setAttribute('aria-valuetext',`${stimp} feet`);
    for (const row of $('stimpGuide').querySelectorAll('[data-min]')) {
      row.classList.toggle('matches',stimp>=Number(row.dataset.min) && stimp<=Number(row.dataset.max));
    }
    $('bearing').textContent=`${heading}° ${['N','NE','E','SE','S','SW','W','NW'][Math.round(heading/45)%8]}`;
    $('velocity').textContent=`${speed.toFixed(2)} m/s`;
    result=roll(sample,start,{heading,speed,stimp});
    const miss=gap(result.path.at(-1),flag);
    $('toFlag').value=yards(gap(start,flag));
    $('miss').value=miss<.9144 ? `${(miss/.0254).toFixed(1)} in` : yards(miss);
    showRoute();
    $('distance').textContent=yards(result.distance);
    $('delta').textContent=`${result.delta>=0?'+':''}${(result.delta/.3048).toFixed(1)} ft`;
    $('slope').textContent=`${(Math.hypot(start.dx,start.dz)*100).toFixed(1)}%`;
    $('duration').textContent=`${result.time.toFixed(1)} s`;
    $('play').disabled=false;
    notify(result.status==='Stopped' ? '' : result.status==='Water hazard' ? 'Water hazard · roll ends at shore' : `${result.status} · path truncated`,0);
    if (inLab) overlay();
  }
  function tick(now) {
    if (!playing) return;
    // Use only frame timestamps: the first frame can predate the click.
    if (last!==null) elapsed=Math.min(result.time,elapsed+(now-last)/1000);
    last=now;
    overlay();
    if (elapsed<result.time) frame=requestAnimationFrame(tick);
    else {
      playing=false;
      $('play').textContent='↻  Replay';
      notify(`${result.status} · ${yards(result.distance)}`);
    }
  }
  $('play').onclick=()=>{
    tool();
    if (playing) {
      playing=false;
      cancelAnimationFrame(frame);
      $('play').textContent='▶  Resume';
      return;
    }
    if (elapsed>=result.time) elapsed=0;
    playing=true;
    last=null;
    $('play').textContent='Ⅱ  Pause';
    frame=requestAnimationFrame(tick);
  };
  let down=null;
  function tool(value=null) {
    down=null;
    mode=value;
    $('view').classList.toggle('targeting',Boolean(mode));
    for (const id of ['flag','aim','place']) $(id).setAttribute('aria-pressed',String(id===mode));
    $('help').textContent=mode==='aim' ? 'Tap a point to set the launch direction.'
      : mode==='flag' ? 'Tap inside the green outline or drag the flag.'
      : mode==='place' ? 'Tap where the ball should start. Drag to move the camera.'
      : 'Drag the flag on the green, then tap to place the ball.';
    if (inLab && result) overlay();
  }
  function chooseTool(id) {
    if (mode===id) return tool();
    stop();
    if (id==='flag' && !gridChosen) setGrid(true);
    tool(id);
    if (id==='flag') look(sample(89,69),46*Math.max(1,h/w,410/h),true);
  }
  for (const id of ['place','aim']) $(id).onclick=()=>chooseTool(id);
  window.addEventListener('keydown',e=>{
    if (inLab && e.key==='Escape') {
      cancelFlagDrag();
      tool();
    }
  });
  $('autoAim').onclick=()=>{tool();predict(true);};
  for (const id of ['speed','heading']) $(id).oninput=()=>{tool();predict(false);};
  $('stimp').oninput=()=>{tool();predict();};
  $('focus').onclick=()=>focus();
  $('top').onclick=()=>look({x:controls.target.x,y:controls.target.y/scale,z:controls.target.z},controls.getDistance(),controls.getPolarAngle()>=.01);
  $('overview').onclick=()=>maps.goSection(0);
  $('mini').onclick=e=>{
    const box=$('mini').getBoundingClientRect();
    const [left,top,width,height]=info.texture;
    const p=sample(left+width*(e.clientX-box.left)/box.width,top+height*(e.clientY-box.top)/box.height);
    if (p) look(p,95);
    else notify('Outside terrain coverage');
  };
  const ray=new T.Raycaster();
  let dragging=false;
  function terrainPoint(e) {
    const rect=$('view').getBoundingClientRect();
    if (e.clientX<rect.left || e.clientX>rect.right || e.clientY<rect.top || e.clientY>rect.bottom) return null;
    ray.setFromCamera({x:2*(e.clientX-rect.left)/w-1,y:1-2*(e.clientY-rect.top)/h},camera);
    const hit=ray.intersectObject(ground)[0]?.point;
    return hit && sample(hit.x,hit.z);
  }
  function onPuttingGreen(p) {
    // The export includes a second green on the adjoining hole.
    return p && p.z>=green.north && p.z<=green.south && p.x>=green.left && p.x<=green.right &&
      surfaceAt(p.x,p.z)==='Green';
  }
  function placeFlag(p) {
    if (!onPuttingGreen(p)) {
      overlay();
      return notify('Place the flag on the Hole 1 green');
    }
    if (gap(start,p)<.1) return notify('Choose a spot away from the ball');
    flag=p;
    tool('place');
    predict(true);
  }
  function cancelFlagDrag() {
    if (!flagDrag) return;
    const {source,pointerId}=flagDrag;
    flagDrag=null;
    marker.classList.remove('dragging');
    if (source.hasPointerCapture(pointerId)) source.releasePointerCapture(pointerId);
    if (inLab) overlay();
  }
  // Capture on the icon, not the terrain, so ordinary camera drags still orbit.
  for (const source of [marker,$('flag')]) {
    source.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0 || flagDrag) return;
      const rect=marker.getBoundingClientRect();
      flagDrag={source,pointerId:e.pointerId,x:e.clientX,y:e.clientY,
        dx:source===marker ? rect.left+13-e.clientX : 0,
        dy:source===marker ? rect.top+50-e.clientY : 0};
      source.setPointerCapture(e.pointerId);
    };
    source.onpointermove=e=>{
      const drag=flagDrag;
      if (!drag || e.pointerId!==drag.pointerId) return;
      if (!drag.moving) {
        if (Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4) return;
        drag.moving=true;
        marker.classList.add('dragging');
        if (!gridChosen) setGrid(true);
        stop();
        overlay();
      }
      const rect=$('view').getBoundingClientRect();
      positionFlag([e.clientX+drag.dx-rect.left,e.clientY+drag.dy-rect.top]);
    };
    source.onpointerup=e=>{
      if (!flagDrag || e.pointerId!==flagDrag.pointerId) return;
      const {moving,dx,dy}=flagDrag;
      cancelFlagDrag();
      if (!moving) return chooseTool('flag');
      const x=e.clientX+dx, y=e.clientY+dy;
      const target=document.elementFromPoint(x,y);
      const onMap=target===$('view') || marker.contains(target);
      placeFlag(onMap && terrainPoint({clientX:x,clientY:y}));
    };
    source.onpointercancel=source.onlostpointercapture=cancelFlagDrag;
    source.onclick=e=>{if (!e.detail) chooseTool('flag');};
  }
  $('view').addEventListener('pointerdown',e=>{
    if (dragging) return;
    down=(!inLab || mode) && e.isPrimary && e.button===0 ? e : null;
    if (!inLab && down && maps?.ops.canDrag(e.offsetX,e.offsetY)) {
      dragging=true;
      controls.enabled=false;
      $('view').setPointerCapture(e.pointerId);
    }
  },true);
  // A drag is navigation even if the pointer comes back to its starting point.
  function moved(e) {
    return e.pointerId!==down.pointerId || Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)>4;
  }
  $('view').addEventListener('pointermove',e=>{
    if (!dragging && down && moved(e)) down=null;
  });
  function releaseDrag(e) {
    if (dragging && e.pointerId!==down.pointerId) return;
    dragging=false;
    controls.enabled=true;
    down=null;
  }
  $('view').addEventListener('pointercancel',releaseDrag);
  $('view').addEventListener('lostpointercapture',releaseDrag);
  $('view').addEventListener('pointerup',e=>{
    if(dragging){
      if(e.pointerId!==down.pointerId) return;
      const relocate=moved(e) && maps.ops.mode()==='edit';
      releaseDrag(e);
      if(relocate) maps.ops.groundClick(terrainPoint(e));
      return;
    }
    if (!down || moved(e)) return;
    down=null;
    const rect=$('view').getBoundingClientRect();
    if (!inLab && maps.ops.mode()) return maps.ops.groundClick(terrainPoint(e));
    if (!inLab) return maps.pick(e.clientX-rect.left,e.clientY-rect.top);
    if (!mode) return;
    const p=terrainPoint(e);
    if (mode==='flag') return placeFlag(p);
    if (!p) return notify('Outside terrain coverage');
    if (mode==='place') {
      if (surfaceAt(p.x,p.z)==='Water') return notify('Place the ball on dry ground');
      if (gap(p,flag)<.1) return notify('Place the ball away from the flag');
      start=p;
      $('preset').selectedIndex=presets.length;
    } else {
      if (Math.hypot(p.x-start.x,p.z-start.z)<.1) return notify('Choose a point away from the ball');
      $('heading').value=(Math.round(Math.atan2(p.x-start.x,start.z-p.z)/degrees)+360)%360;
    }
    const placed=mode==='place';
    tool();
    predict(placed);
  });
  function applyLayer() {
    const layer=$('layer').value;
    const showMesh=layer==='mesh' && !!mesh;
    if (mesh) mesh.visible=showMesh;
    ground.visible=!showMesh;
    ground.material.uniforms.mode.value=({grade:1,contour:2,surfaces:3})[layer] ?? 0;
    $('height').disabled=showMesh;
    const old=scale;
    scale=showMesh ? 1 : +$('height').value;
    const shift=controls.target.y*(scale/old-1);
    camera.position.y+=shift;
    controls.target.y+=shift;
    ground.scale.y=scale;
    ground.updateMatrixWorld();
    $('legend').hidden=!['grade','contour','surfaces'].includes(layer);
    $('legend').classList.toggle('surface-key',layer==='surfaces');
    if (layer==='surfaces') $('legend').replaceChildren(...Object.keys(colors).map(swatch));
    else $('legend').innerHTML=layer==='grade'?'0% <i></i> 10%+ &nbsp; · &nbsp; Arrows downhill':'0.5 m contours';
    drawScene();
  }
  $('height').onchange=applyLayer;
  async function selectLayer() {
    if ($('layer').value==='mesh' && !mesh) {
      notify('Loading 3D mesh · 80 MB…',0);
      try {
        loading ??= loadMesh();
        const model = await loading;
        if (!mesh) {
          maps.attach(model);
          scene.add(model);
        }
        mesh=model;
        if ($('layer').value==='mesh') {
          $('height').value='1';
          notify('');
        }
      } catch (err) {
        loading=null;
        if ($('layer').value==='mesh') {
          $('layer').value='photo';
          notify('3D mesh unavailable · using aerial terrain',4000);
        }
      }
    } else notify('');
    applyLayer();
  }
  $('layer').onchange=()=>{labLayer=$('layer').value;selectLayer();};
  function selectStart() {
    const settings=presets[$('preset').selectedIndex];
    if (gap(settings,flag)<.1) {
      $('preset').selectedIndex=presets.length;
      return notify('Choose a start away from the flag');
    }
    start=sample(settings.x,settings.z);
    tool();
    predict(true);
    focus();
  }
  function reset() {
    flag=homeFlag;
    gridChosen=false;
    setGrid(false);
    $('preset').selectedIndex=1;
    $('stimp').value=10;
    selectStart();
  }
  $('reset').onclick=reset;
  $('preset').onchange=selectStart;
  let deferredMesh=false;
  function switchView(isRoll,isGreens) {
    greens.setActive(isGreens);
    if (!isGreens && deferredMesh) {
      deferredMesh=false;
      selectLayer();
    }
    if (inLab===isRoll) return;
    cancelFlagDrag();
    tool();
    if (playing) $('play').click();
    inLab=isRoll;
    $('layer').value=inLab ? labLayer : mesh || loading ? 'mesh' : 'photo';
    notify('');
    resize();
    applyLayer();
    if (inLab) focus();
    else maps.goSection($('section').selectedIndex);
  }
  controls.addEventListener('change',drawScene);
  resize();
  maps=createMaps({info,data,bounds,ground,heights,sample,ctx,project,look,switchView,drawScene,notify,
    size:()=>({w,h,range:controls.getDistance()})});
  reset();
  maps.start();
  new ResizeObserver(resize).observe($('viewport'));
  deferredMesh=greens.active;
  if (!deferredMesh) await selectLayer();
  document.body.dataset.ready='true';
}
main().catch(err=>{
  console.error(err);
  notify(`Unable to load course: ${err.message}`,0);
});
