const beams = new Set(['laser','laserGrid','rotatingLaser','lightning']);
export const isBeam = kind => beams.has(kind);

function traceBeams(hazard, frame, draw) {
  const { x,y,width,height }=frame;
  if (hazard.kind==='rotatingLaser') {
    draw(x-frame.armX,y-frame.armY,x+frame.armX,y+frame.armY);
  } else if (hazard.kind==='laserGrid') {
    for (let lane=-1;lane<=1;lane++) {
      const lx=x+lane*hazard.spacing;
      draw(lx,y-height/2,lx,y+height/2);
    }
  } else if (height>=width) {
    draw(x,y-height/2,x,y+height/2);
  } else {
    draw(x-width/2,y,x+width/2,y);
  }
}

function housing(g, x, y, color, energy, compact) {
  g.fillStyle(0x1f2538,.94).fillCircle(x,y,4.3);
  g.fillStyle(0x464e5c,.98).fillRoundedRect(x-4.5,y-2.2,9,4.4,1);
  g.lineStyle(.65,0xb0b4a9,.83).lineBetween(x-3.8,y-1.8,x-1.3,y-2.4);
  g.fillStyle(0x101c2b,1).fillCircle(x,y,2.65);
  if(compact) {
    g.fillStyle(color,.35+energy*.6).fillCircle(x,y,1.35+energy);
    return;
  }
  g.lineStyle(.8,0x7689a3,.94).strokeCircle(x,y,3.9);
  if (energy>0) {
    g.fillStyle(color,energy*.13).fillCircle(x,y,5+energy*3);
    g.fillStyle(color,.36+energy*.58).fillCircle(x,y,1.25+energy*1.5);
    g.fillStyle(0xecfdff,energy).fillCircle(x-.35,y-.35,1.1);
  } else {
    g.fillStyle(color,.38).fillCircle(x,y,1.2);
  }
}

export function paintBeams(g,hazard,frame,elapsed,reduced,assisted,glow,core,compact) {
  const { phase, warning, x,y }=frame;
  const charge=reduced?.74:Math.max(.13,(warning??0)**1.24);
  const firing=phase==='active';
  const flicker=reduced?1:.91+.09*Math.sin(elapsed/32+x*.19);
  if (hazard.kind==='rotatingLaser' && (phase==='warning'||assisted)) {
    g.lineStyle(assisted?1.35:.75,0xffcb87,phase==='warning'?.24+charge*.48:.46)
      .strokeCircle(x,y,hazard.radius);
  }
  traceBeams(hazard,frame,(x1,y1,x2,y2)=>{
    if (phase==='warning') {
      const dx=x2-x1,dy=y2-y1;
      const length=Math.hypot(dx,dy);
      const steps=Math.ceil(length/(compact?10:7));
      g.lineStyle(assisted?1.35:.85,0xffd49c,.35+.45*charge);
      for(let mark=0;mark<steps;mark++) {
        const start=mark/steps, end=(mark+.51)/steps;
        g.lineBetween(x1+dx*start,y1+dy*start,x1+dx*end,y1+dy*end);
      }
      if (charge>.45) {
        g.lineStyle(3,glow,.19*charge).lineBetween(x1,y1,x1+dx*charge*.72,y1+dy*charge*.72);
      }
    } else if (firing) {
      if(!compact) g.lineStyle(13,glow,.12*flicker).lineBetween(x1,y1,x2,y2);
      g.lineStyle(8,glow,(compact?.34:.24)*flicker).lineBetween(x1,y1,x2,y2);
      if(!compact) g.lineStyle(4.5,glow,.64*flicker).lineBetween(x1,y1,x2,y2);
      g.lineStyle(2.2,core,.97).lineBetween(x1,y1,x2,y2);
      if (!reduced) {
        const dx=x2-x1,dy=y2-y1;
        const len=Math.max(1,Math.hypot(dx,dy));
        const offsetX=dy/len,offsetY=-dx/len;
        for (let i=0;i<(compact?1:3);i++) {
          const at=((elapsed*.0019+i*.33+x1*.037)%1);
          const wobble=Math.sin(elapsed*.024+i*8)*(3+i*.7);
          g.lineStyle(.75,core,.49).lineBetween(x1+dx*at+offsetX*wobble,y1+dy*at+offsetY*wobble,
            x1+dx*Math.min(1,at+.085)+offsetX*wobble*.52,y1+dy*Math.min(1,at+.085)+offsetY*wobble*.52);
        }
      }
    }
    const energy=firing?flicker:phase==='warning'?charge*.79:0;
    housing(g,x1,y1,glow,energy,compact);
    housing(g,x2,y2,glow,energy*.86,compact);
  });
  if (hazard.kind==='rotatingLaser') housing(g,x,y,glow,firing?flicker:phase==='warning'?charge:0,compact);
}

export function beamContact(hazard,frame,body) {
  const px=(body.left+body.right)/2, py=(body.top+body.bottom)/2;
  let best=Infinity, x=px, y=py;
  traceBeams(hazard,frame,(x1,y1,x2,y2)=>{
    const dx=x2-x1,dy=y2-y1;
    const along=Math.max(0,Math.min(1,((px-x1)*dx+(py-y1)*dy)/Math.max(1,dx*dx+dy*dy)));
    const bx=x1+dx*along,by=y1+dy*along;
    const distance=(px-bx)**2+(py-by)**2;
    if (distance>=best) return;
    best=distance;
    x=bx;
    y=by;
  });
  return { x,y };
}
