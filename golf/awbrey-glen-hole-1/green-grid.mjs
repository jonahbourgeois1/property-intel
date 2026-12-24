import {surfaceAt} from './surfaces.mjs';

const onGreen=p=>p && surfaceAt(p.x,p.z)==='Green';

// March the actual DEM cells. Height varies linearly on each cell edge.
// Use integer levels so neighbouring cells share the same 5 cm contours.
function contours(green,sample,cell) {
  const lines=[];
  function edge(a,b,y) {
    const t=(y-a.y)/(b.y-a.y);
    return {x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z),y};
  }
  function trim(inside,outside) {
    for (let i=0;i<8;i++) {
      const p={x:(inside.x+outside.x)/2,z:(inside.z+outside.z)/2,y:inside.y};
      if (onGreen(p)) inside=p;
      else outside=p;
    }
    return inside;
  }
  for (let j=Math.floor(green.north/cell);j*cell<green.south;j++) {
    for (let i=Math.floor(green.left/cell);i*cell<green.right;i++) {
      const ring=[sample(i*cell,j*cell),sample((i+1)*cell,j*cell),
        sample((i+1)*cell,(j+1)*cell),sample(i*cell,(j+1)*cell)];
      if (ring.some(p=>!p)) continue;
      const heights=ring.map(p=>p.y);
      const top=Math.max(...heights)*20;
      for (let level=Math.ceil(Math.min(...heights)*20);level<top;level++) {
        const y=level/20, hits=[];
        for (let k=0;k<4;k++) {
          const a=ring[k],b=ring[(k+1)%4];
          if ((a.y>y)!==(b.y>y)) hits.push(edge(a,b,y));
        }
        // Resolve a saddle using the bilinear field's centre height.
        if (hits.length===4 && (ring[0].y>y)!==(sample((i+.5)*cell,(j+.5)*cell).y>y)) {
          hits.unshift(hits.pop());
        }
        for (let k=0;k<hits.length;k+=2) {
          const a=hits[k],b=hits[k+1];
          const aIn=onGreen(a),bIn=onGreen(b);
          if (!aIn && !bIn) continue;
          lines.push({major:level%2===0,a:aIn?a:trim(b,a),b:bIn?b:trim(a,b)});
        }
      }
    }
  }
  return lines;
}

// Trace the gradient in both directions, then order each line high to low.
// Space out converging traces so a low point doesn't become a solid stripe.
function fallLines(green,sample) {
  const paths=[],occupied=[];
  const near=(p,d)=>occupied.some(q=>(p.x-q.x)**2+(p.z-q.z)**2<d*d);
  function follow(p,sign) {
    const path=[];
    for (let i=0;i<200;i++) {
      const slope=Math.hypot(p.dx,p.dz);
      if (slope<.003) break;
      const step=sign*.15/slope;
      const next=sample(p.x+p.dx*step,p.z+p.dz*step);
      if (!onGreen(next) || sign*(next.y-p.y)<=0 || near(next,.95)) break;
      path.push(next);
      p=next;
    }
    return path;
  }
  for (let z=green.north+1;z<green.south;z+=1.5) {
    for (let x=green.left+1;x<green.right;x+=1.5) {
      const seed=sample(x,z);
      if (!onGreen(seed) || near(seed,1.4)) continue;
      const path=[...follow(seed,1).reverse(),seed,...follow(seed,-1)];
      if (path.length<10) continue;
      paths.push(path);
      occupied.push(...path);
    }
  }
  return paths;
}

export function greenLines(green,sample,cell) {
  return {levels:contours(green,sample,cell),falls:fallLines(green,sample)};
}

export function projectGrid({levels,falls},project) {
  const fine=new Path2D(),bold=new Path2D(),cross=new Path2D(),arrows=new Path2D();
  for (const {major,a,b} of levels) {
    const from=project(a,0),to=project(b,0);
    if (!from || !to) continue;
    const path=major ? bold : fine;
    path.moveTo(...from);
    path.lineTo(...to);
  }
  for (const line of falls) {
    let prev=null,run=0;
    for (const p of line) {
      const xy=project(p,0);
      if (xy && prev) {
        cross.lineTo(...xy);
        const [x,y]=xy,dx=x-prev[0],dy=y-prev[1],len=Math.hypot(dx,dy);
        run+=len;
        if (run>=36 && len>0) {
          const u=dx/len,v=dy/len;
          arrows.moveTo(x-5*u+3*v,y-5*v-3*u);
          arrows.lineTo(x,y);
          arrows.lineTo(x-5*u-3*v,y-5*v+3*u);
          run=-30;
        }
      } else if (xy) cross.moveTo(...xy);
      prev=xy;
    }
  }
  return {fine,bold,cross,arrows};
}
