import { flowSurface, grain } from './flow-materials.js';
import { canvasLayer } from './projected-shadows.js';
import { makeCanvas } from './lighting.js';
import { GROUND_Y } from '../level-one.js';

export function visibleHazard(scene, left, right, margin = 24) {
  const camera=scene.cameras.main;
  return right >= camera.scrollX-margin && left <= camera.scrollX+camera.width+margin;
}

function polygon(art, color, alpha, points) {
  art.fillStyle(color,alpha);
  art.beginPath();
  art.moveTo(points[0][0],points[0][1]);
  for (let i=1;i<points.length;i++) art.lineTo(points[i][0],points[i][1]);
  art.closePath().fillPath();
}

export function woodenFloorTrap(hazard) {
  return hazard.kind==='piston' && hazard.dy<0 && hazard.y-hazard.height/2>=GROUND_Y;
}

export function paintWoodenFloorTrap(art, frame, clock, reduced) {
  const {x,width,phase,warning}=frame;
  const floor=GROUND_Y;
  const left=x-width/2,right=x+width/2;
  const tip=frame.y-frame.height/2;
  const travel=Math.max(0,floor-tip);
  const open=Math.min(1,travel/9);
  const shake=phase==='warning'&&!reduced?Math.sin(clock*.075)*warning*.85:0;
  const tell=phase==='warning'?warning:0;
  art.fillStyle(0x242d2a,.63).fillRoundedRect(left-2,floor-1,right-left+4,5,1);
  art.fillStyle(0x1f2428,.96).fillRect(left+1,floor-1,width-2,2.4);
  if (travel>0) {
    const span=(width-4)/3;
    for (let index=0;index<3;index++) {
      const base=left+2+index*span;
      const apex=base+span*.49;
      if (!reduced && frame.age<.25)
        art.lineStyle(2.1,0xa6b3ad,.15*(1-frame.age*4)).lineBetween(apex,tip,apex,floor);
      art.fillStyle(0x33323a).fillTriangle(base,floor,apex,tip,base+span,floor);
      art.fillStyle(0x9eaa9e).fillTriangle(base+.9,floor,apex,tip,apex+.6,floor);
      art.lineStyle(.65,0xe2cf9e,.85).lineBetween(apex,tip,base+.9,floor-1);
    }
  }
  for (const side of [-1,1]) {
    const end=x+side*(width/2+1);
    const split=x+side*(1+open*width*.24)+shake;
    const rise=open*4.5;
    const hingeY=floor-1;
    polygon(art,0x503c33,1,[[end,hingeY],[split,hingeY-rise],[split,hingeY+3.4-rise],[end,hingeY+3.4]]);
    polygon(art,0x7a6246,1,[[end,hingeY],[split,hingeY-rise],[split,hingeY+1.2-rise],[end,hingeY+1.5]]);
    art.lineStyle(.6,0xaa8e5a,.58).lineBetween(end-side,hingeY+.35,split+side,hingeY+.35-rise);
    art.lineStyle(.7,0x354a35,.93).lineBetween(end,hingeY+.25,end-side*4,hingeY+.25-rise*.34);
    // Torn end-grain stays on each leaf of the trapdoor as the hinges swing.
    for (let mark=1;mark<=3;mark++) {
      const t=mark/5, gx=end+(split-end)*t, gy=hingeY-rise*t;
      art.lineStyle(.42,mark===2?0xdab187:0x30251e,.82)
        .lineBetween(gx,gy+1.65,gx+(split-end)*.17,gy+1.45-rise*.17);
    }
    art.fillStyle(0xc9a76a,.62).fillCircle(end-side*2.6,hingeY+1.4,.62);
  }
  if (phase==='warning') {
    art.lineStyle(.85,0xecc579,.35+tell*.62).lineBetween(x-1.1+shake,floor-2.3,x+1.15+shake,floor-.8);
    if(tell>.58) art.lineStyle(.65,0xe7b97d,.62).lineBetween(x-1.1+shake,floor-2.3,x-4,floor-3.3);
  }
}

export function paintDroppingHazard(art, ice, x, floor, cx, cy, width, phase, age, reduced, light) {
  const air=phase==='warning'||phase==='flight';
  const w=width*.5;
  const trim=ice?0x5caab7:0x6d5160, rim=ice?0xdefaff:0xe4ad86;
  const contact=Math.max(.1,Math.min(1,cy/floor));
  art.clear();
  art.fillStyle(0x142331, .17 + (air?contact*.36:0))
    .fillEllipse(x-light*(1-contact)*13,floor-1,width*(air?1.25-contact*.19:.8),3+contact*2);
  if (phase==='warning') {
    const intensity=reduced?.88:.76+age*.22;
    art.fillStyle(0x20273b,.83).fillRoundedRect(x-w-4,floor-4,width+8,5,1.5);
    art.lineStyle(1,0xffd68c,intensity).lineBetween(x-w-2,floor-2,x+w+2,floor-2);
    const arrowY=floor-9-(reduced?0:Math.sin(age*Math.PI)*2);
    art.fillStyle(0x20273b,.88).fillTriangle(x-4.5,arrowY-1,x+4.5,arrowY-1,x,arrowY+6);
    art.fillStyle(0xffe7a1,intensity).fillTriangle(x-3,arrowY,x+3,arrowY,x,arrowY+4);
  }
  if (ice) {
    polygon(art,0x344b6b,.9,[[x-w-3,20],[x+w+2,19],[x+w+3,23],[x+w*.4,25],[x-2,24],[x-w,27]]);
    art.lineStyle(.9,0xb9effa,.68).lineBetween(x-w-1,22,x+w-1,21);
  }
  if (!air) {
    if (ice) art.lineStyle(.75,rim,.46 + age*.32).lineBetween(x-4,23,x+3,25);
    return;
  }
  if (phase==='flight' && !reduced) {
    const tail=3+age*16;
    art.lineStyle(ice?2:2.5,rim,.20+age*.14).lineBetween(cx-2,cy-6-tail,cx-2,cy-3);
    art.lineStyle(.65,trim,.48).lineBetween(cx+3,cy-7-tail*.65,cx+3,cy-5);
  }
  if (ice) {
    const tip=Math.min(floor,cy+9);
    polygon(art,0x2d506e,.95,[[cx-w-1,cy-8],[cx+w,cy-9],[cx+w*.72,cy-3],[cx,tip],[cx-w*.43,cy+1]]);
    polygon(art,0x8ad7ed,1,[[cx-w,cy-7],[cx-w*.12,cy-9],[cx+1,tip],[cx-w*.42,cy+.1]]);
    polygon(art,0x429aaf,1,[[cx-w*.12,cy-9],[cx+w*.94,cy-8],[cx+w*.54,cy-1],[cx+1,tip]]);
    polygon(art,0xcbf7ff,.77,[[cx-w*.52,cy-6],[cx+w*.08,cy-7],[cx+.2,tip-1],[cx-1.6,cy-.4]]);
    // Refracted slivers and trapped air sit inside the tapered silhouette.
    polygon(art,0xe9fcff,.53,[[cx-w*.83,cy-6],[cx-w*.18,cy-7.2],[cx-w*.33,cy-3.1]]);
    polygon(art,0x226582,.65,[[cx+w*.65,cy-6],[cx+w*.31,cy-.5],[cx+.6,tip-2]]);
    art.fillStyle(0xe0f8ff,.71).fillEllipse(cx-w*.18,cy-3.8,1.15,.66);
    const side=light>0?1:-1;
    art.lineStyle(.8,0xf4fdff,.86).lineBetween(cx+side*w*.63,cy-5,cx+side,Math.max(cy-5,tip-4));
    if (phase==='warning') {
      art.lineStyle(.7,0x1c4560,.5+age*.45);
      art.beginPath().moveTo(cx-w*.65,cy-6).lineTo(cx-1,cy-3).lineTo(cx+1+age*3,cy-3+age*4).strokePath();
    }
  } else {
    polygon(art,0x573948,1,[[cx-w,cy-3],[cx-w*.52,cy-8],[cx+w*.35,cy-8],[cx+w,cy-4],[cx+w*.75,cy+4],[cx-1,cy+6],[cx-w,cy+1]]);
    polygon(art,0xb87d67,1,[[cx-w+.8,cy-3],[cx-w*.48,cy-7],[cx+w*.25,cy-7],[cx+w*.58,cy-1],[cx-1,cy+1]]);
    art.lineStyle(1,rim).lineBetween(cx-w*.44,cy-6,cx+w*.12,cy-6);
  }
}

export function addCurrentArt(scene, wind, water) {
  if(!wind.length&&!water.length) return;
  const air=wind.length?scene.add.graphics().setDepth(-1).setName('wind-current'):null;
  // Ground each current between wet banks; the existing water bounds still drive physics.
  for (const [left,right,,surface] of water) {
    const h = GROUND_Y-surface;
    for (const [bank,flip] of [[left,false],[right,true]]) {
      scene.add.image(bank,GROUND_Y+1,'hazard-props',1).setOrigin(.5,1)
        .setDisplaySize(h*2.05,h*1.08).setDepth(-.31).setFlipX(flip);
    }
  }
  const material = water.length ? scene.textures.get('surface-materials').getSourceImage() : null;
  if (water.length) canvasLayer(scene, -.35, (ctx, camera) => {
    const time = scene.ui.reduceMotion ? 0 : scene.elapsed;
    for (const [left, right, flow, surface] of water) {
      const start = Math.max(left, camera.scrollX - 2);
      const end = Math.min(right, camera.scrollX + camera.width + 2);
      if (end <= start) continue;
      const direction = Math.sign(flow), depth = GROUND_Y - surface;
      // Shallow shelving at the two banks gives the pool a tapered shoreline.
      const shoal = x => Math.max(0, 1 - Math.min(x-left,right-x)/8) ** 2 * depth*.70;
      const wave = x => surface + shoal(x) + .9 * Math.sin(x * .16 - time * .003 * direction)
        + .52 * Math.sin(x * .31 - time * .002 * direction);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(start, wave(start));
      for (let x = start + 3; x < end; x += 3) ctx.lineTo(x, wave(x));
      ctx.lineTo(end, wave(end));
      ctx.lineTo(end, GROUND_Y);
      ctx.lineTo(start, GROUND_Y);
      ctx.closePath();
      ctx.clip();
      ctx.globalAlpha = .69;
      flowSurface(ctx, material, 'river', start, end, surface - 2, depth + 2, time, .031 * direction);
      ctx.globalAlpha = .64;
      ctx.strokeStyle = '#c6f5ee';
      ctx.lineWidth = .8;
      ctx.beginPath();
      for (let x = start; x <= end + 3; x += 3) ctx.lineTo(Math.min(x, end), wave(Math.min(x, end)) + .6);
      ctx.stroke();
      ctx.restore();
    }
  }).setName('tide-current');
  let previous=-1;
  return elapsed=>{
    const tick=Math.floor(elapsed/34);
    if(previous===tick) return;
    previous=tick;
    const time=scene.ui.reduceMotion?0:elapsed;
    if (!air) return;
    air.clear();
    for(const [left,right,force] of wind) {
      if(!visibleHazard(scene,left,right)) continue;
      const direction=Math.sign(force), width=right-left;
      for(let i=9;i<width-5;i+=22) {
        const x=left+((i+(direction*time*.041)%width+width)%width);
        const y=142+Math.sin(time*.003+i*.35)*7;
        const to=Math.max(left,Math.min(right,x+direction*9));
        air.lineStyle(.8,0xa6edef,.54).lineBetween(x,y,to,y-1);
        air.fillStyle(0xc8f3f3,.61).fillTriangle(to-direction*4,y-3,to,y-1,to-direction*4,y+1);
      }
    }
  };
}

export function addVanishingArt(scene, ledge, width) {
  const {x,y}=ledge;
  const art=scene.add.graphics().setDepth(1.38).setName('vanishing-ledge');
  let last=-1;
  return phase=>{
    const visible=visibleHazard(scene,x,x+width);
    art.setVisible(visible);
    if(!visible) return;
    const state=phase<.59?0:phase<.76?1:2;
    const tick=scene.ui.reduceMotion?state*100:Math.floor(phase*62);
    if(last===tick) return;
    last=tick;
    art.clear();
    const pulse=scene.ui.reduceMotion?.65:.59+Math.sin(phase*70)*.32;
    const tint=state===1?0xffd9a4:0xaedcef;
    if(state!==2) {
      art.lineStyle(.85,tint,state===1?pulse:.49).lineBetween(x+3,y+1,x+width-3,y+1);
      if(state===0) return;
    }
    for(let i=3;i<width-2;i+=7) {
      const drift=state===2?Math.floor((phase-.76)*25)+i%3:0;
      art.fillStyle(tint,state===2?(1-phase)*1.1:pulse*.75).fillRect(x+i,y+2-drift,3,1);
    }
  };
}

export function addCrumbleArt(scene, ledge, width) {
  const tile=ledge.visual.list[0].texture.getSourceImage();
  let time=-1;
  const boards=new Map();
  function board(size) {
    if(!boards.has(size)) {
      const image=makeCanvas(size,6);
      grain(image.getContext('2d'),scene.textures.get('surface-materials').getSourceImage(),size,6);
      boards.set(size,image);
    }
    return boards.get(size);
  }
  const {x,y}=ledge;
  const art=canvasLayer(scene,1.38,(ctx)=>{
    const reduced=scene.ui.reduceMotion;
    if (time>=540) {
      const t=(time-540)/380;
      if (t>=1) return;
      ctx.globalAlpha=1-t;
      for (let i=0;i<3;i++) {
        const part=Math.floor((i+1)*width/3)-Math.floor(i*width/3);
        const col=Math.floor(i*width/3);
        const drift=i-1;
        ctx.save();
        ctx.translate(x+col+part/2+(reduced?0:drift*t*9),y+(reduced?0:54*t*t+2*t*i));
        if (!reduced) ctx.rotate((drift*.65+.19)*t);
        ctx.translate(-part/2,0);
        ctx.drawImage(tile,col,0,part,12,0,0,part,12);
        ctx.drawImage(board(part),0,0);
        ctx.restore();
      }
      return;
    }
    const tension=Math.max(0,time/540);
    ctx.translate(x+(time>=0&&!reduced?Math.sin(time*.086)*tension*.7:0),y+5);
    ctx.drawImage(board(width),0,0);
    for (const seam of [Math.floor(width/3),Math.floor(width*2/3)]) {
      ctx.strokeStyle='#3e2935';
      ctx.lineWidth=tension>.45?1.25:.65;
      ctx.beginPath();
      ctx.moveTo(seam,0);
      ctx.lineTo(seam-1,2.7);
      ctx.lineTo(seam+1,Math.min(6,3+tension*5));
      ctx.stroke();
      ctx.fillStyle='#edd29b';
      ctx.fillRect(seam+3,3,.9,.85);
      if (time>=0) {
        ctx.strokeStyle=tension>.7?'#ffe0a2':'#b37754';
        ctx.lineWidth=.75;
        ctx.beginPath();
        ctx.moveTo(seam,1);
        ctx.lineTo(seam-3*tension,3);
        ctx.lineTo(seam-6*tension,4.5);
        ctx.stroke();
      }
    }
  });
  art.setName('timber-ledge');
  return age=>{
    time=age;
    art.setVisible(visibleHazard(scene,x,x+width) && age<920);
  };
}
