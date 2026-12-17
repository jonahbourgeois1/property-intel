// All distances and DXF entities are in fictional local meters.
const $=id=>document.getElementById(id);
export function download(name,content,type='text/plain') {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([content],{type}));
  a.download=`Dune-Loop-demo-${name}`;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
export function csv(name,rows) {
  const cell=value=>{
    let s=String(value??'');
    if(typeof value==='string' && /^\s*[=+@-]/.test(s) && !Number.isFinite(Number(s))) s="'"+s;
    return `"${s.replaceAll('"','""')}"`;
  };
  download(name,rows.map(row=>row.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}
export function coordinates(info) {
  return ({x,z})=>({east:x.toFixed(3),north:(info.north-z).toFixed(3)});
}
export function layoutDXF(heads,gps) {
  const fields=[0,'SECTION',2,'HEADER',9,'$INSUNITS',70,6,0,'ENDSEC',0,'SECTION',2,'ENTITIES'];
  for(const f of heads){
    const {east,north}=gps(f);
    fields.push(0,'POINT',8,`HEAD_${f.arc}`,10,east,20,north,30,0,
      0,'TEXT',8,'HEAD_ID',10,+east+.3,20,north,30,0,40,.45,1,f.id);
  }
  return [...fields,0,'ENDSEC',0,'EOF',''].join('\r\n');
}
export function parseController(text,info) {
  const rows=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/).filter(s=>s.trim());
  const cells=line=>line.split(',').map(s=>s.trim().replace(/^"(.*)"$/,'$1').trim());
  const header=cells(rows.shift()||'').map(s=>s.toLowerCase());
  const cols=['id','easting','northing'].map(k=>header.indexOf(k));
  if(cols.includes(-1)) throw Error('Expected id, easting, northing columns.');
  const map=new Map();
  for(const row of rows){
    const values=cells(row);
    if (values.length!==header.length) throw Error('Check the number of CSV columns.');
    if(values[header.indexOf('kind')]?.toLowerCase()==='valve') continue;
    const [name,e,n]=cols.map(c=>values[c]);
    const id=name.toUpperCase();
    if(!id || map.has(id) || !e || !n || !Number.isFinite(+e) || !Number.isFinite(+n))
      throw Error('Check for duplicate IDs, blank or invalid coordinates.');
    const x=+e-info.east,z=info.north-n;
    if(Math.abs(x)>1000 || Math.abs(z)>1000) throw Error('Use the virtual grid in meters.');
    map.set(id,{x,z});
  }
  if(!map.size) throw Error('No heads found in the CSV.');
  return map;
}
export function differences(heads,base,feet) {
  const report=[];
  const remaining=new Map(base);
  for(const f of heads){
    const old=remaining.get(f.id);
    if(!old) report.push([f.id,'Missing in controller','']);
    else {
      const distance=Math.hypot(f.x-old.x,f.z-old.z)/.3048;
      if(distance>feet) report.push([f.id,'Check position',distance.toFixed(2)]);
      remaining.delete(f.id);
    }
  }
  for(const id of remaining.keys()) report.push([id,'Only in controller','']);
  return report;
}
export function initHandoff(fixtures,info,gps) {
  const heads=fixtures.filter(f=>f.arc);
  $('pointsCsv').onclick=()=>csv('map.csv',[
    ['id','easting','northing','kind','section','station_hint','arc','throw_ft','bearing_grid_deg','crs','basis'],
    ...fixtures.map(f=>{
      const c=gps(f);
      return [f.id,c.east,c.north,f.arc?'head':'valve',f.section,
        f.arc && /^[A-Z]+-/.test(f.id)?f.id.split('-')[0]:'',f.arc||'',f.feet,
        f.arc===180?((f.angle+90)%360).toFixed(2):'',info.crs,f.draft?'Local draft':'Simulated'];
    })
  ]);
  $('dxf').onclick=()=>download('local-heads.dxf',layoutDXF(heads,gps),'application/dxf');
  let baseline,report=[];
  function refresh(){
    if(!baseline) return;
    const tolerance=$('tolerance');
    if(!tolerance.value || !tolerance.validity.valid){
      $('diffCsv').hidden=true;
      $('difference').textContent='Enter a valid tolerance in feet.';
      return;
    }
    report=differences(heads,baseline,+tolerance.value);
    $('difference').textContent=`${report.length} flags · ${report.filter(r=>r[1]==='Check position').length} offsets · ${report.filter(r=>!r[2]).length} unmatched IDs`;
    $('diffCsv').hidden=false;
  }
  $('baseline').onchange=async()=>{
    baseline=null;
    $('diffCsv').hidden=true;
    const file=$('baseline').files[0];
    if(!file) return;
    try {
      if(file.size>2e6) throw Error('Please use a sample CSV under 2 MB.');
      baseline=parseController(await file.text(),info);
      refresh();
    } catch(err) { $('difference').textContent=err.message; }
  };
  $('tolerance').oninput=refresh;
  $('diffCsv').onclick=()=>csv('map-differences.csv',[['id','flag','offset_ft'],...report]);
  $('brief').onclick=()=>download('flight-brief.txt',[
    'VYANET Golf Mapping | Dune Loop | Virtual demo',new Date().toLocaleDateString(),
    `Request: ${$('mission').value}`,`Area: ${$('section').value}`,
    'Planning draft only. Confirm site access, flight authorization, pilot and observer requirements with VYANET.',
    'Deliverables: dated georeferenced imagery, updated viewer and raw data files.'
  ].join('\r\n'));
  return refresh;
}
