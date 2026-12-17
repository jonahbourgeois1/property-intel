import * as T from 'three';
import {regions} from './surfaces.mjs';
import {coordinates,initHandoff} from './handoff.mjs';
import {workLog} from './work.mjs';

const $=id=>document.getElementById(id);
const draftKey='awbrey-1:layout:v1';
export function operations(api) {
  const {info,bounds,fixtures,data,sample,ctx,project,notify,drape,go,draw,tab,choose,selection,look,drawScene}=api;
  const gps=coordinates(info,bounds);
  const work=workLog({gps,ctx,project,look,draw,notify,tab,go});
  const refresh=initHandoff(fixtures,info,gps);
  let mode='',points=[],draft={},editing=null;
  let pass='running',gapTexture=null;
  const passes={
    running:{name:'Irrigation running',hint:'Look for leaks or gaps while the sprinklers run.'},
    dawn:{name:'Pre-dawn',hint:'Look for warm, dry patches before sunrise.'},
    before:{name:'Before Spatial Adjust',hint:'Choose an image taken before the change.'},
    after:{name:'After Spatial Adjust',hint:'Compare images taken at the same time of day and color scale.'}
  };
  const passLabel=()=>`${passes[pass].name} · ${passes[pass].date||'field note'}`;
  function updatePass(){
    const item=passes[pass];
    const seasonal=pass==='before'||pass==='after';
    $('surveyPair').value=seasonal?'season':'cycle';
    $('running').parentElement.hidden=seasonal;
    $('before').parentElement.hidden=!seasonal;
    for(const id of Object.keys(passes)) $(id).setAttribute('aria-pressed',String(id===pass));
    $('passHint').textContent=item.hint;
    $('passDate').value=item.date||'';
    $('passFile').value='';
    $('removePass').disabled=!item.texture;
    $('passStatus').textContent=item.texture?`Imported pass · ${item.date}`:'Planning view · no flight loaded';
    $('mapKey').textContent=item.texture?passLabel():'No thermal survey loaded';
    drape.set(item.texture||null);
    drawScene();
  }
  $('surveyPair').onchange=()=>{pass=$('surveyPair').value==='season'?'before':'running';updatePass();};
  for(const id of Object.keys(passes)) $(id).onclick=()=>{pass=id;updatePass();};
  $('passFile').onchange=async()=>{
    const file=$('passFile').files[0],date=$('passDate').value,item=passes[pass];
    if(!file) return;
    if(!date){$('passFile').value='';return notify('Set the flight date first');}
    const url=URL.createObjectURL(file);
    try {
      const texture=await new T.TextureLoader().loadAsync(url);
      const {width,height}=texture.image;
      if(!((width===1372&&height===4096)||(width===2744&&height===8192))){
        texture.dispose();
        throw Error('Use a registered 1372 × 4096 or 2744 × 8192 image');
      }
      texture.colorSpace=T.SRGBColorSpace;
      item.texture?.dispose();
      item.texture=texture;item.date=date;
      if(tab()==='night'&&item===passes[pass]) updatePass();
    } catch(err){ $('passFile').value='';notify(err.message||'Could not load this pass'); }
    finally {URL.revokeObjectURL(url);}
  };
  $('removePass').onclick=()=>{
    passes[pass].texture?.dispose();
    delete passes[pass].texture;delete passes[pass].date;updatePass();
  };
  function gaps(on){
    gapTexture?.dispose();gapTexture=null;
    $('gaps').setAttribute('aria-pressed',String(on));
    $('gaps').textContent=on?'Hide coverage gaps':'Show coverage gaps';
    $('gapResult').textContent='';
    if (!on) {drape.set(null);drawScene();return;}
    // Main fairway and putting green only. The remaining short-cut polygons include adjacent holes.
    const canvas=document.createElement('canvas');
    const [left,top,w,h]=info.texture;
    canvas.width=Math.round(w*4);canvas.height=Math.round(h*4);
    const c=canvas.getContext('2d',{willReadFrequently:true});
    c.scale(canvas.width/w,canvas.height/h);
    c.translate(-left,-top);
    c.fillStyle='#ff9036';
    for(const [index,region] of regions.entries()){
      if(index>=2 && ['Fairway','Green'].includes(region.surface)) continue;
      c.globalCompositeOperation=index<2?'source-over':'destination-out';
      c.beginPath();
      for(const [x,z] of region.points)c.lineTo(x,z);
      c.closePath();c.fill();
    }
    function area(){
      const pixels=c.getImageData(0,0,canvas.width,canvas.height).data;
      let count=0;
      for(let i=3;i<pixels.length;i+=4) count+=pixels[i]/255;
      return count*(w*h)/(canvas.width*canvas.height);
    }
    const total=area();
    c.globalCompositeOperation='destination-out';
    for(const f of fixtures){
      if(!f.arc) continue;
      const a=f.angle*Math.PI/180, half=f.arc*Math.PI/360;
      c.beginPath();c.moveTo(f.x,f.z);c.arc(f.x,f.z,f.feet*.3048,a-half,a+half);c.closePath();c.fill();
    }
    const uncovered=area();
    $('gapResult').textContent=`Orange: ${(100*uncovered/total).toFixed(1)}% of the main fairway and green is outside modeled reach. Includes all 104 heads.`;
    gapTexture=new T.CanvasTexture(canvas);
    gapTexture.colorSpace=T.SRGBColorSpace;
    drape.set(gapTexture);
  }
  $('gaps').onclick=()=>gaps(!gapTexture);

  function setMode(next=''){
    mode=next;
    $('view').classList.toggle('targeting',!!mode);
    $('measureBar').hidden=mode!=='measure';
    $('measure').textContent=mode==='measure'?'Stop measuring':'Measure distance';
    $('editing').hidden=mode!=='edit';
    for (const [id,action] of [['measure','measure'],['newSpot','spot'],['nightSpot','spot'],['adjust','edit']])
      $(id).setAttribute('aria-pressed',String(mode===action));
    if(mode!=='edit') editing=null;
    if(mode!=='measure') points=[];
    if(mode==='spot') notify('Tap the ground to log a location · Esc cancels');
    if(mode==='measure') $('reading').textContent='Tap two points to measure';
    draw();
  }
  $('measure').onclick=()=>setMode(mode==='measure'?'':'measure');
  $('clearMeasure').onclick=()=>{points=[];setMode('measure');};
  $('endMeasure').onclick=()=>setMode();
  $('nightSpot').onclick=$('newSpot').onclick=()=>setMode(mode==='spot'?'':'spot');
  window.addEventListener('keydown',e=>{if(mode && e.key==='Escape') setMode();});
  $('logAt').onclick=()=>work.open(selection(),null,tab()==='night'?passLabel():'');
  $('history').onclick=()=>work.history(selection().id);
  function measure(p){
    if(points.length===2) points=[];
    points.push(p);
    $('reading').textContent='Tap the end point';
    if(points.length===2){
      const [a,b]=points;
      const dist=Math.hypot(b.x-a.x,b.z-a.z),rise=b.y-a.y;
      if(dist<.1){points.pop();return notify('Choose a second point farther away');}
      $('reading').textContent=`${(dist/.9144).toFixed(1)} yd horizontal · ${(rise/.3048).toFixed(1)} ft rise · ${(rise/dist*100).toFixed(1)}% grade`;
    }
    draw();
  }
  function drawOperations(){
    work.pins();
    if(!points.length) return;
    const xy=points.map(project);
    if(xy.some(p=>!p)) return;
    ctx.save();
    ctx.beginPath();ctx.moveTo(...xy[0]);ctx.lineTo(...xy.at(-1));
    ctx.strokeStyle='#12241c';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle='#ffdb5e';ctx.lineWidth=3;ctx.stroke();
    for(const pair of xy){
      ctx.beginPath();ctx.arc(...pair,6,0,Math.PI*2);
      ctx.fillStyle='#172b1e';ctx.fill();ctx.stroke();
    }
    ctx.restore();
  }
  function applyDraft(f,value){
    const original=data.items.find(o=>o.id===f.id);
    const {x,z,angle}=value||original;
    if(!Number.isFinite(x+z) || (f.arc && !Number.isFinite(angle))) return false;
    const p=sample(x,z);
    if(!p) return false;
    Object.assign(f,{x,z,angle,y:p.y,draft:!!value,partial:false,boundary:null});
    return true;
  }
  try {
    draft=JSON.parse(localStorage.getItem(draftKey)||'{}');
    for(const f of fixtures) if(draft[f.id]&&!applyDraft(f,draft[f.id])) delete draft[f.id];
  } catch {draft={};}
  function change(value){
    if(!editing) return;
    const f=editing;
    if(!applyDraft(f,value)) return notify('Outside terrain coverage');
    if(value) draft[f.id]=value;
    else delete draft[f.id];
    try {localStorage.setItem(draftKey,JSON.stringify(draft));}
    catch {notify('Storage unavailable · edit kept in memory only');}
    if(gapTexture) gaps(true);
    refresh();
    choose(f);
    edit(f);
  }
  function edit(f){
    editing=f;
    if(f.arc && $('coverage').getAttribute('aria-pressed')!=='true') $('coverage').click();
    setMode('edit');
    $('fan').hidden=$('arcLabel').hidden=f.arc!==180;
    if(f.arc===180) {
      $('fan').value=Math.round((f.angle+90)%360)%360;
      $('azimuth').textContent=`${$('fan').value}° grid`;
    }
  }
  $('adjust').onclick=()=>editing?setMode():edit(selection());
  $('finishEdit').onclick=()=>setMode();
  $('restore').onclick=()=>change(null);
  $('fan').oninput=()=>change({x:editing.x,z:editing.z,angle:(+$('fan').value+270)%360});
  function groundClick(p){
    if(!p) return notify('Outside terrain coverage');
    if(mode==='measure') measure(p);
    else if(mode==='spot'){
      setMode();
      work.open(p,null,tab()==='night'?passLabel():'');
    } else if(editing) change({x:p.x,z:p.z,angle:editing.angle});
  }
  function enter(key){
    setMode();
    gapTexture?.dispose();gapTexture=null;
    $('gaps').setAttribute('aria-pressed','false');
    $('gaps').textContent='Show coverage gaps';
    $('gapResult').textContent='';
    $('guide').hidden=key!=='services';
    $('jobs').hidden=key!=='work';
    $('handoff').hidden=key!=='toro';
    $('nightPanel').hidden=key!=='night';
    $('gapPanel').hidden=key!=='spray';
    if(key==='night') updatePass();
  }
  for(const b of document.querySelectorAll('[data-go]')) b.onclick=()=>{
    if(b.dataset.go==='night') pass=b.id==='verify'?'before':'running';
    go(b.dataset.go);
    if(b.id==='dockCard') $('station').open=true;
  };
  return {enter,work,groundClick,draw:drawOperations,mode:()=>mode,
    cancelEdit:()=>{if(editing) setMode();},
    canDrag:(x,y)=>{
      const xy=editing && project(editing);
      return !!xy && Math.hypot(x-xy[0],y-xy[1])<=18;
    }};
}
