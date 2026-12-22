import * as T from 'three';
import {makeDrape} from './projection.mjs';
import {operations} from './operations.mjs';

const $=id=>document.getElementById(id);
const styles={
  360:{color:'#ffda38',label:'360° head'},
  180:{color:'#46eb83',label:'180° head'},
  0:{color:'#ff6158',label:'Valve'}
};
const descriptions={
  services:'Try a package on Hole 1. Each includes the one above it.',
  work:'Tap a head or valve to log work, or mark another spot on the map.',
  toro:'For planning only. Head locations are estimates, not RTK survey points.',
  night:'Switch between two images to compare the same area.',
  mesh:'Nearmap · July 2, 2026',
  photo:'Google Earth and Esri over Nearmap terrain.',
  topo:'Lines are 2 ft apart in elevation. USGS lidar, 2010–11.',
  thermal:'Illustration only. Colors do not show measured temperatures.',
  ids:'Tap a marker or enter an ID, like 12-04.',
  spray:'Blue shows estimated reach. Tap a head to see its spray.',
  drone:'Play the flyover or choose a numbered view.'
};
const asset=name=>`hole1/${name}`;
const kind=h=>styles[h.arc];
const radians=Math.PI/180;
const pin=arc=>`<i class="pin" style="--color:${styles[arc].color}"></i>`;

export function createMaps({info,data,bounds,ground,heights,sample,ctx,project,look,switchView,drawScene,notify,size}) {
  const drape=makeDrape(info,ground,heights,drawScene,notify);
  let tab='ids',selected=null,show=true,labels=true,spray=false,animating=false;
  let frame=0,visible=[],hits=[],photo=0;
  const enabled=new Set([360,180,0]);
  const sections=[{name:'Full hole',center:[92,274],width:184,height:550},...data.sections];
  const at=(x,z)=>sample(x,z);
  const fixtures=data.items.map(f=>{
    const p=at(f.x,f.z);
    if (!p) throw Error(`${f.id} is outside terrain coverage`);
    return {...f,y:p.y};
  });
  const mediaPoints=[[129,521],[85,345],[82,284],[78,210],[82,120],[91,70]].map(([x,z],i)=>({...at(x,z),id:String(i+1)}));
  function goSection(index) {
    $('section').selectedIndex=index;
    const s=sections[index],p=at(...s.center);
    const {w,h}=size();
    const available=w-(matchMedia('(max-width:800px)').matches?0:$('panel').offsetWidth+50);
    const distance=Math.max(s.height*(index?1.54:1.74),s.width*h/available*1.55);
    look(p,distance,index===0);
  }
  $('section').onchange=()=>{
    choose(null);
    goSection($('section').selectedIndex);
  };

  function locate(f) {
    $('section').value=f.section;
    look(f,Math.max(60,(f.feet||0)*1.15));
  }
  function toggles() {
    for(const [id,state] of [['markers',show],['numbers',labels],['coverage',spray],['animate',animating]])
      $(id).setAttribute('aria-pressed',String(state));
    $('animate').textContent=animating?'Stop spray':'Play spray';
    for(const el of $('filters').children) el.setAttribute('aria-pressed',String(enabled.has(+el.dataset.arc)));
  }
  function animate(on) {
    cancelAnimationFrame(frame);
    animating=on;
    if (on) {
      show=spray=true;
      const tick=()=>{
        draw();
        frame=requestAnimationFrame(tick);
      };
      frame=requestAnimationFrame(tick);
    }
    toggles();
    draw();
  }
  function choose(f,zoom=false) {
    if (f!==selected) {
      ops.cancelEdit();
      $('locationTools').open=false;
    }
    selected=f;
    $('selected').hidden=!f;
    if (f) {
      $('browse').open=$('options').open=false;
      $('section').value=f.section;
    }
    if (f) {
      show=true;
      $('fixtureId').textContent=`${f.id} · ${kind(f).label}`;
      $('fixtureId').style.color=kind(f).color;
      $('details').textContent=`${f.section} · ${Math.round((info.altitude+f.y)/.3048).toLocaleString('en-US')} ft elev.`+
        (f.arc ? ` · ${Number(f.feet.toFixed(1))} ft throw` : '');
      $('animate').hidden=!f.arc;
      if (f.arc) sector(f);
      $('remark').textContent=[f.draft?'Local draft':f.note,f.partial?'Spray extends past the terrain edge.':''].filter(Boolean).join(' · ');
      if (zoom) locate(f);
    }
    for (const row of $('directory').children) row.setAttribute('aria-current',String(row.dataset.id===f?.id));
    animate(false);
  }
  function list() {
    const q=$('query').value.trim().toUpperCase();
    visible=fixtures.filter(f=>enabled.has(f.arc) && f.id.includes(q));
    $('directory').replaceChildren();
    $('total').textContent=`${visible.length} / ${fixtures.length}`;
    for (const f of visible) {
      const row=document.createElement('button');
      row.dataset.id=f.id;
      row.innerHTML=`<span>${pin(f.arc)}<b></b></span><small></small><small>${f.arc ? f.arc+'°' : 'Valve'}</small>`;
      row.querySelector('b').textContent=f.id;
      row.querySelector('small').textContent=f.section;
      row.setAttribute('aria-current',String(f===selected));
      row.onclick=()=>choose(f,true);
      $('directory').append(row);
    }
    if (!visible.length) $('directory').textContent='No matching IDs. Check the filters.';
    if (selected && !visible.includes(selected)) choose(null);
    toggles();
    draw();
  }
  for (const f of fixtures) $('fixtureList').append(new Option(f.section,f.id));
  for(const arc of [360,180,0]) {
    const button=document.createElement('button');
    button.dataset.arc=arc;
    const count=fixtures.filter(f=>f.arc===arc).length;
    button.innerHTML=`${pin(arc)}${count}<small>${arc?arc+'° heads':'Valves'}</small>`;
    button.onclick=()=>{
      if (!enabled.delete(arc)) enabled.add(arc);
      show=true;
      list();
    };
    $('filters').append(button);
  }
  $('findForm').onsubmit=e=>{
    e.preventDefault();
    const q=$('query').value.trim().toUpperCase();
    const f=fixtures.find(f=>f.id===q) || (visible.length===1 && visible[0]);
    if (!f) return notify('Enter a matching head or valve ID');
    enabled.add(f.arc);
    $('query').value='';
    list();
    choose(f,true);
    $('query').blur();
  };
  $('query').oninput=()=>{list();$('browse').open=!!$('query').value;};
  $('clear').onclick=()=>choose(null);
  $('zoom').onclick=()=>locate(selected);
  $('animate').onclick=()=>animate(!animating);
  $('markers').onclick=()=>{
    show=!show;
    if (!show) {labels=false;choose(null);}
    toggles();draw();
  };
  $('numbers').onclick=()=>{labels=!labels;if (labels) show=true;toggles();draw();};
  $('coverage').onclick=()=>{spray=!spray;if (!spray) animate(false);toggles();draw();};
  $('opacity').oninput=()=>{
    $('percent').textContent=`${$('opacity').value}%`;
    drape.opacity(+$('opacity').value/100);
  };

  const menus=[['mesh','courseView'],['ids','irrigationTask']];
  const pages=new Map(Array.from($('tabs').children,b=>[b.dataset.page,b.dataset.page]));
  for(const [page,id] of menus) {
    for(const item of $(id).options) pages.set(item.value,page);
    $(id).onchange=()=>setTab($(id).value);
  }
  function setTab(key) {
    const page=pages.get(key);
    const button=$('tabs').querySelector(`[data-page="${page}"]`);
    if (!button) return;
    const course=page==='mesh',irrigation=page==='ids';
    animate(false);
    tab=key;
    document.body.dataset.tab=key;
    $('area').hidden=['services','toro','roll','greens'].includes(key);
    $('courseMenu').hidden=!course;
    $('irrigationMenu').hidden=!irrigation;
    if(course) $('courseView').value=key;
    if(irrigation) $('irrigationTask').value=key;
    for(const b of $('tabs').children) b.setAttribute('aria-pressed',String(b===button));
    const lab=key==='roll',drone=key==='drone',color=key==='thermal'||key==='topo';
    $('media').hidden=!drone;
    $('measure').hidden=!course||drone;
    $('irrigation').hidden=!irrigation||key==='toro';
    $('browse').open=$('options').open=false;
    $('findForm').hidden=$('browse').hidden=$('options').hidden=key==='night';
    $('headingMap').textContent=course?'Course map':key==='greens'?'Green flights':button.textContent;
    $('about').hidden=key==='greens';
    $('about').textContent=descriptions[key]||'';
    $('drape').hidden=!color && key!=='photo';
    $('ramp').hidden=!color;
    if (color) {
      $('gradient').style.background=`linear-gradient(90deg,${data[key].join(',')})`;
      const ends=key==='thermal'?['Cooler','Warmer']:data.range.map(ft=>`${ft} ft`);
      $('ends').replaceChildren(...ends.map(text=>{const span=document.createElement('span');span.textContent=text;return span;}));
    }
    drape.set($('drape').hidden?null:key);
    spray=key==='spray';
    labels=key==='ids';
    show=labels||spray||['work','toro','night'].includes(key);
    const keyBox=$('mapKey');
    keyBox.hidden=!['ids','work','night'].includes(key);
    keyBox.innerHTML={
      work:'<span><i class="keyDot" style="background:#ff524e"></i>Open job</span><span><i class="keyDot" style="background:#48ec97"></i>Fixed</span>',
    }[key] || [360,180,0].map(n=>`<span>${pin(n)}${styles[n].label}</span>`).join('');
    if ($('irrigation').hidden || !show) choose(null);
    if (show) {
      $('query').value='';
      for(const n of [0,180,360]) enabled.add(n);
      list();
    }
    ops.enter(key);
    switchView(lab,key==='greens');
    $('panel').scrollTop=0;
    toggles();
    drawScene();
    history.replaceState(null,'',`#v=${key}`);
  }
  for (const b of $('tabs').children) b.onclick=()=>setTab(b.dataset.page);

  // Project the actual DEM rim, not a screen-space circle. Preserve half-head bearings.
  function rim(f,angle) {
    const edge=f.feet*.3048;
    const along=r=>at(f.x+r*Math.cos(angle),f.z+r*Math.sin(angle));
    const p=along(edge);
    if (p) return p;
    // Trim the spray footprint only, never the fixture position or rated throw.
    f.partial=true;
    let lo=0,hi=edge;
    for(let n=0;n<10;n++) {
      const mid=(lo+hi)/2;
      if (along(mid)) lo=mid;
      else hi=mid;
    }
    return along(lo);
  }
  function sector(f) {
    if (f.boundary) return f.boundary;
    const half=f.arc===180, n=half?36:72;
    const ring=half?[f]:[];
    for(let i=0;i<=n;i++) ring.push(rim(f,(f.angle-f.arc/2+f.arc*i/n)*radians));
    f.boundary=ring;
    return ring;
  }
  function coverage(f) {
    const points=sector(f);
    const xy=points.map(p=>p && project(p));
    if (xy.includes(null)) return;
    ctx.beginPath();
    for (const p of xy) ctx.lineTo(...p);
    ctx.closePath();
    ctx.fillStyle='#249bff'+(selected===f?'9c':selected?'22':'52');
    ctx.fill();
    ctx.strokeStyle=selected===f?'white':'#8bdaffcd';
    ctx.lineWidth=selected===f?2:1;
    ctx.setLineDash(selected===f?[]:[4,4]);ctx.stroke();ctx.setLineDash([]);
  }
  function sweep(f) {
    const t=performance.now()/1150;
    const a=f.angle*radians+(f.arc===180?Math.sin(t)*Math.PI/2:t);
    const end=rim(f,a);
    if (!end) return;
    ctx.beginPath();
    for (let i=0;i<=24;i++) {
      const k=i/24;
      const xy=project({x:f.x+(end.x-f.x)*k,z:f.z+(end.z-f.z)*k,y:f.y+(end.y-f.y)*k+6*k*(1-k)});
      if (xy) ctx.lineTo(...xy);
    }
    ctx.strokeStyle='#95eaff';ctx.lineWidth=3;ctx.stroke();
    ctx.strokeStyle='white';ctx.lineWidth=1;ctx.stroke();
  }
  function draw() {
    if(tab==='roll') return;
    const {w,h,range}=size();
    ctx.clearRect(0,0,w,h);
    hits=[];
    const drone=tab==='drone';
    const points=drone?mediaPoints:visible;
    if (!drone && spray) for (const f of points) if(f.arc) coverage(f);
    if (animating && selected) sweep(selected);
    if (!show && !drone) return ops.draw();
    const radius=drone?14:range>500?3.5:range>250?5:7;
    const boxes=[];
    ctx.textBaseline='middle';
    ctx.textAlign='center';
    ctx.font='600 12px "Segoe UI", sans-serif';
    for (const f of points) {
      const xy=project(f);
      if (!xy) continue;
      const [x,y]=xy;
      if(x<0||x>w||y<0||y>h) continue;
      hits.push({f,x,y});
      const color=drone?'#c0f37c':kind(f).color;
      ctx.beginPath();
      ctx.arc(x,y,radius,0,2*Math.PI);
      ctx.fillStyle=color;ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle='#12211d';ctx.stroke();
      if (f===selected) {
        ctx.beginPath();ctx.arc(x,y,radius+4,0,2*Math.PI);
        ctx.lineWidth=2.5;ctx.strokeStyle='white';ctx.stroke();
      }
      if (drone) {ctx.fillStyle='#11261d';ctx.fillText(f.id,x,y);continue;}
    }
    if (!drone) for (const hit of [...hits].sort((a,b)=>Number(b.f===selected)-Number(a.f===selected))) {
      const {x,y,f}=hit;
      if (f!==selected && !labels) continue;
      const left=x+radius+5, top=y-22;
      if(f!==selected && (boxes.some(([l,t])=>Math.abs(left-l)<49 && Math.abs(top-t)<21) ||
        hits.some(q=>q.f!==f && q.x>left-radius && q.x<left+46+radius && q.y>top-radius && q.y<top+19+radius))) continue;
      boxes.push([left,top]);
      hit.label=[left,top];
      ctx.beginPath();ctx.roundRect(left,top,46,19,5);
      ctx.fillStyle=f===selected?'#fff':'#0c1a18df';ctx.fill();
      ctx.fillStyle=f===selected?'#11211d':'#fff';ctx.fillText(f.id,left+23,top+9);
    }
    ctx.textBaseline='alphabetic';
    ops.draw();
  }
  function pick(x,y) {
    if(['work','night'].includes(tab) && ops.work.pick(x,y)) return;
    const drone=tab==='drone';
    let best=null,distance=drone?20:15;
    for (const hit of hits) {
      if (hit.label) {
        const [l,t]=hit.label;
        if (x>=l && x<=l+46 && y>=t && y<=t+19) {best=hit.f;break;}
      }
      const d=Math.hypot(hit.x-x,hit.y-y);
      if(d<distance) {distance=d;best=hit.f;}
    }
    if (drone) {if (best) openPhoto(+best.id-1);}
    else if (tab==='work' && best) ops.work.open(best);
    else if (tab==='toro' && best) {setTab('ids');choose(best,true);}
    else if (show) choose(best);
  }

  function openPhoto(i) {
    photo=(i+data.photos.length)%data.photos.length;
    const entry=data.photos[photo];
    $('movie').hidden=true;
    $('still').hidden=$('paging').hidden=false;
    $('caption').textContent=`${photo+1} / ${data.photos.length} · ${entry.cap}`;
    $('still').src=asset(entry.src);
    $('still').alt=entry.cap;
    if (!$('lightbox').open) $('lightbox').showModal();
  }
  data.photos.forEach((entry,i)=>{
    const button=document.createElement('button'),img=new Image();
    img.src=asset(entry.thumb);img.alt='';
    button.append(img,`${i+1}. ${entry.cap}`);
    button.onclick=()=>openPhoto(i);
    $('stills').append(button);
  });
  $('previous').onclick=()=>openPhoto(photo-1);
  $('next').onclick=()=>openPhoto(photo+1);
  $('flyover').onclick=()=>{
    $('movie').hidden=false;
    $('still').hidden=$('paging').hidden=true;
    $('caption').textContent=data.video.cap;
    $('movie').poster=asset(data.video.poster);
    $('movie').src=asset(data.video.src);
    $('lightbox').showModal();
    $('movie').play().catch(()=>{});
  };
  $('closeMedia').onclick=()=>$('lightbox').close();
  $('lightbox').onclose=()=>$('movie').pause();
  const ops=operations({info,bounds,fixtures,data,sample,ctx,project,notify,drape,go:setTab,draw,tab:()=>tab,choose,selection:()=>selected,look,drawScene});
  function start() {
    list();
    goSection(4);
    const key=new URLSearchParams(location.hash.slice(1)).get('v');
    setTab(pages.has(key)?key:'mesh');
    ops.work.load();
  }
  return {draw,pick,goSection,start,attach:drape.attach,ops};
}
