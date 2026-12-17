import {surfaceAt as courseSurface} from './surfaces.mjs';

// World axes: x east, z south. Heights relative to the delivery datum, in metres.
export function field({cols, rows, cell}, data) {
  if (data.length !== rows * cols) throw Error('Invalid DEM length');
  return (x, z) => {
    const u = x/cell, v = z/cell, i = Math.floor(u), j = Math.floor(v);
    if (!(i >= 0 && j >= 0 && i < cols-1 && j < rows-1)) return null;
    const p = j*cols+i, a = data[p], b = data[p+1], c = data[p+cols], d = data[p+cols+1];
    if (!Number.isFinite(a+b+c+d)) return null;
    const fx = u-i, fz = v-j;
    return {
      x, z, y: (a*(1-fx)+b*fx)*(1-fz) + (c*(1-fx)+d*fx)*fz,
      dx: ((b-a)*(1-fz)+(d-c)*fz)/cell,
      dz: ((c-a)*(1-fx)+(d-b)*fx)/cell
    };
  };
}

export function resistance(surface, stimp) {
  // Assumed constant flat-ground deceleration, m/s². A Stimpmeter releases at ~6 ft/s.
  const r = {Green: 1.8288**2/(2*stimp*0.3048), Fairway: 1.06, Rough: 2.2, Sand: 4.5, Path: 0.35}[surface];
  if (!Number.isFinite(r) || r <= 0) throw Error('Invalid surface resistance');
  return r;
}

export function roll(sample, start, {speed, heading, surfaceAt=courseSurface, stimp=10}) {
  const angle = heading * Math.PI / 180;
  let p = sample(start.x, start.z);
  if (!p) throw Error('Start outside terrain');
  let surface = surfaceAt(p.x,p.z);
  if (surface==='Water') throw Error('Cannot start in water');
  let friction = resistance(surface,stimp);
  let vx = Math.sin(angle), vz = -Math.cos(angle);
  const scale = speed / Math.hypot(1, vx*p.dx + vz*p.dz);
  vx *= scale;
  vz *= scale;
  const path = [{...p, speed, time:0, distance:0, surface}];
  const transitions = [path[0]];
  let distance = 0, time = 0, status = 'Time limit';
  const dt = 1/120;
  for (let n = 0; n < 120*60; n++) {
    // Gravity projected onto the terrain tangent for a rolling solid sphere.
    const norm2 = 1+p.dx*p.dx+p.dz*p.dz;
    const g = (5/7)*9.80665/norm2;
    const ax = vx - g*p.dx*dt, az = vz - g*p.dz*dt;
    const free = Math.hypot(ax, az, ax*p.dx+az*p.dz);
    const next = Math.max(0, free-friction*dt/Math.sqrt(norm2));
    const ratio = next ? next/free : 0;
    const nx = ax*ratio, nz = az*ratio;
    const q = sample(p.x+(vx+nx)*dt/2, p.z+(vz+nz)*dt/2);
    if (!q) { status = 'Left coverage'; break; }
    distance += Math.hypot(q.x-p.x, q.y-p.y, q.z-p.z);
    time += dt;
    p = q;
    vx = nx;
    vz = nz;
    // Check every integration step, including those between playback frames.
    const previous = surface;
    surface = surfaceAt(p.x,p.z);
    const changed = previous !== surface;
    if (changed || n%3 === 2 || !next) {
      path.push({...p, speed:surface==='Water' ? 0 : next, time, distance, surface});
    }
    if (changed) {
      transitions.push(path.at(-1));
      if (surface==='Water') { status='Water hazard'; break; }
      friction = resistance(surface,stimp);
    }
    if (!next) { status = 'Stopped'; break; }
  }
  if (path.at(-1).time < time) path.push({...p, time, distance, surface, speed:Math.hypot(vx,vz)});
  return {path, transitions, status, time, distance, delta:p.y-path[0].y};
}
