import {csv,download} from './handoff.mjs';

const $=id=>document.getElementById(id);
const latest=job=>job.events.at(-1);
const color=job=>latest(job).status==='Fixed'?'#48ec97':'#ff524e';
const localDay=date=>{
  const d=new Date(date);
  return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
};
function database(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('dune-loop-demo-v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('jobs',{keyPath:'id'});
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
}
async function store(job){
  const db=await database();
  try {
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('jobs',job?'readwrite':'readonly');
      const table=tx.objectStore('jobs');
      const req=job?table.put(job):table.getAll();
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    });
  } finally {db.close();}
}
async function picture(file) {
  if(!file) return '';
  if(file.size>15*1024**2) throw Error('Choose a photo under 15 MB.');
  const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
  const ratio=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
  canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg',.82);
}
export function workLog({gps,project,ctx,look,draw,notify,tab,go}) {
  let jobs=[],filter='All',fixture='',pending=null,hits=[],crew='';
  const dialog=$('jobDialog');
  const location=job=>job.fixture||'Ground pin';
  function matches(){
    const date=$('workDay').value;
    return jobs.filter(j=>(!fixture||j.fixture===fixture) && (filter==='All'||latest(j).status===filter)
      && (!date||j.events.some(e=>localDay(e.date)===date)));
  }
  function list(){
    const rows=matches();
    for(const b of $('jobFilters').children){
      b.setAttribute('aria-pressed',String(filter===b.dataset.filter));
      b.textContent=`${b.dataset.filter} ${jobs.filter(j=>b.dataset.filter==='All'||latest(j).status===b.dataset.filter).length}`;
    }
    $('allJobs').hidden=!(fixture||$('workDay').value||filter!=='All');
    $('allJobs').textContent=fixture?`${fixture} · Clear filters`:'Clear filters';
    $('jobList').replaceChildren();
    if(!rows.length) $('jobList').textContent=jobs.length?'No matching work.':'No work logged on this device yet.';
    for(const j of rows){
      const e=latest(j), row=document.createElement('button');
      const title=document.createElement('b');
      title.style.color=color(j);
      title.textContent=`${e.status} · ${location(j)} · ${e.type}`;
      const sub=document.createElement('small');
      sub.textContent=`${e.assigned||'Unassigned'} · ${new Date(e.date).toLocaleDateString()} · ${j.events.length} ${j.events.length===1?'entry':'entries'}`;
      row.append(title,sub);
      row.onclick=()=>{look(j,72);open(j,j);};
      $('jobList').append(row);
    }
    draw();
  }
  let temporary=false;
  async function load(){
    if(temporary) return list();
    try {
      jobs=(await store()).sort((a,b)=>latest(b).date.localeCompare(latest(a).date));
      crew=latest(jobs[0]||{events:[]})?.worker||'';
      list();
    } catch {
      temporary=true;
      $('storageNote').textContent='Demo saved in memory only. Reloading clears this list.';
      $('saveJob').textContent='Save for this session';
      list();
    }
  }
  function open(p,existing=null,pass=''){
    const old=existing && latest(existing);
    const {x,y,z}=p;
    pending=existing||{id:crypto.randomUUID(),fixture:p.id||'',x,y,z,pass,events:[]};
    const {east,north}=gps(p);
    $('jobTitle').textContent=`${old?'Update':'Log work'} · ${location(pending)}`;
    $('jobWhere').textContent=`Local grid · ${east} E, ${north} N (m)${pending.pass?' · '+pending.pass:''}`;
    $('jobForm').reset();
    $('worker').value=crew;
    $('assigned').value=old?.assigned||'';
    $('jobStatus').value=old?.status||'Open';
    $('jobType').value=old?.type||'Maintenance';
    $('jobError').textContent='';
    $('timeline').replaceChildren();
    for(const e of [...pending.events].reverse()){
      const item=document.createElement('article'),meta=document.createElement('small');
      meta.textContent=`${new Date(e.date).toLocaleString()} · ${e.worker} · ${e.type} · ${e.status} · ${e.assigned||'Unassigned'}`;
      item.append(meta,e.note);
      if(e.photo){
        const img=new Image();
        img.src=e.photo;img.alt='Work photo';item.append(img);
      }
      $('timeline').append(item);
    }
    dialog.showModal();
    dialog.scrollTop=0;
  }
  $('dismiss').onclick=()=>dialog.close();
  $('jobForm').onsubmit=async e=>{
    e.preventDefault();
    const job=pending;
    const event={date:new Date().toISOString(),worker:$('worker').value.trim(),assigned:$('assigned').value.trim(),
      type:$('jobType').value,status:$('jobStatus').value,note:$('jobNote').value.trim()};
    if(!event.worker||!event.note){$('jobError').textContent='Enter your name and a work note.';return;}
    $('saveJob').disabled=true;
    try {
      event.photo=await picture($('jobPhoto').files[0]);
      const updated={...job,events:[...job.events,event]};
      if (temporary) jobs=[updated,...jobs.filter(j=>j.id!==job.id)];
      else await store(updated);
      dialog.close();
      fixture='';filter='All';$('workDay').value='';
      await load();
      if(tab()!=='night') go('work');
      notify(temporary?'Saved for this session':'Work saved in this browser');
    } catch(err) { $('jobError').textContent=`Not saved: ${err.message}`; }
    finally { $('saveJob').disabled=false; }
  };
  function history(id=''){
    fixture=id;filter='All';$('workDay').value='';
    go('work');list();
  }
  $('allJobs').onclick=()=>history();
  $('workDay').oninput=list;
  for (const b of $('jobFilters').children) b.onclick=()=>{filter=b.dataset.filter;list();};
  function exportLog(night){
    const rows=[['job_id','head_or_valve','easting_m','northing_m','pass','time_utc','reported_by','assigned','type','status','note','photo']];
    for(const j of night?jobs.filter(j=>j.pass):matches()){
      const {east,north}=gps(j);
      for(const e of j.events){
        if(!night && $('workDay').value && localDay(e.date)!==$('workDay').value) continue;
        rows.push([j.id,j.fixture,east,north,j.pass,e.date,e.worker,e.assigned,e.type,e.status,e.note,e.photo?'yes':'no']);
      }
    }
    if(rows.length===1) return notify('No matching observations to export');
    csv(night?'night-inspections.csv':'work-log.csv',rows);
  }
  $('nightReport').onclick=()=>exportLog(true);
  $('logCsv').onclick=()=>exportLog(false);
  $('logJson').onclick=()=>download('job-history.json',JSON.stringify(matches().map(j=>({...j,...gps(j)}))),'application/json');
  function pins(){
    hits=[];
    if(!['work','night'].includes(tab())) return;
    const rows=tab()==='work'?matches():jobs.filter(j=>j.pass);
    for(const j of [...rows].reverse()){
      const xy=project(j);
      if(!xy) continue;
      const [x,y]=xy;
      hits.unshift({x,y:y-17,j});
      ctx.fillStyle=color(j);ctx.strokeStyle='#12231a';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-8,y-12);ctx.arc(x,y-17,10,Math.PI*.82,Math.PI*2.18);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='#102019';ctx.textAlign='center';ctx.font='bold 13px sans-serif';
      ctx.fillText(latest(j).status==='Fixed'?'✓':'!',x,y-13);
    }
  }
  function pick(x,y){
    const hit=hits.find(p=>Math.hypot(p.x-x,p.y-y)<12);
    if(!hit) return false;
    open(hit.j,hit.j);
    return true;
  }
  return {load,open,history,pins,pick};
}
