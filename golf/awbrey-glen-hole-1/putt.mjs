import {resistance,roll} from './physics.mjs';
import {surfaceAt} from './surfaces.mjs';

const degree=Math.PI/180;
export const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

// Estimate launch energy along a straight line, then correct lateral break
// and pace against the very same forward simulation used for playback.
export function suggestShot(sample,start,flag,stimp) {
  const range=gap(start,flag);
  if (range<.1) return null;
  const dx=flag.x-start.x,dz=flag.z-start.z;
  const direct=Math.atan2(dx,-dz)/degree;
  const steps=Math.ceil(range/.25);
  let energy=5/7*9.80665*(flag.y-start.y);
  for (let i=0;i<steps;i++) {
    const u=(i+.5)/steps;
    const surface=surfaceAt(start.x+u*dx,start.z+u*dz);
    if (surface==='Water') break;
    energy+=resistance(surface,stimp)*range/steps;
  }
  const initial=Math.sqrt(2*Math.max(energy,.005));
  let best;
  function trial(angle,pace) {
    // Match the input increments exactly, so the displayed shot is reproducible.
    const heading=((Math.round(angle*10)%3600+3600)%3600)/10;
    const speed=Math.min(15,Math.max(.1,Math.round(pace*100)/100));
    const result=roll(sample,start,{heading,speed,stimp});
    const end=result.path.at(-1);
    const score=gap(end,flag)+(result.status==='Stopped'?0:range);
    const shot={heading,speed,score,end};
    if (!best || score<best.score) best=shot;
    return shot;
  }
  trial(direct,initial);
  // Bounded search: never invent a stop at the cup or bypass a hazard.
  for (let i=0;i<7 && best.score>.035;i++) {
    const {heading,speed,end,score}=best;
    const along=((flag.x-end.x)*dx+(flag.z-end.z)*dz)/range;
    const across=((flag.z-end.z)*dx-(flag.x-end.x)*dz)/range;
    const turn=Math.atan2(across,range)/degree;
    const pace=speed*Math.sqrt(Math.max(.2,1+along/range));
    trial(heading+turn,pace);
    if (best.score>=score*.85) {
      trial(heading+turn*.5,speed);
      trial(heading,(speed+pace)/2);
    }
    if (best.score>=score) break;
  }
  return {heading:best.heading,speed:best.speed};
}
