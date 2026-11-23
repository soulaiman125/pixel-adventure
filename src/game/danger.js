import { segmentIntersectsBox } from './monster-ai.js';
import { addLiquidArt } from './rendering/hazard-liquid.js';
import { beamContact, isBeam, paintBeams } from './rendering/hazard-beams.js';
import { paintWoodenFloorTrap, visibleHazard, woodenFloorTrap } from './rendering/hazard-physical.js';
import { VIEW_HEIGHT } from './level-one.js';

const palette = {
  laser: [0x5bf4ff, 0xe8ffff], lightning: [0xb19bff, 0xf0ecff],
  saw: [0xe6aabc, 0xfbe3ed], crusher: [0x9275a9, 0xfed3a6], walls: [0x9275a9, 0xfed3a6],
  electricFloor: [0x5ea4ff, 0xe1faff], electricPulse: [0x935eff, 0xf2daff],
  poisonPool: [0x7d9c3a, 0xdbf685], poisonCloud: [0x9baa46, 0xe5f29c],
  poisonSpit: [0x96c74d, 0xf0ffab], risingLava: [0xe15149, 0xffb560],
  rotatingLaser: [0x459ce4, 0xe2fcff], laserGrid: [0x7896fa, 0xe7faff],
  piston: [0xbd756e, 0xffd7a0], charged: [0x7159b9, 0xd6fbff],
};

export function hazardPhase(hazard, elapsed) {
  if (hazard.kind === 'saw' || hazard.kind === 'poisonPool') return 'active';
  const period = hazard.period ?? 3100;
  const time = ((elapsed + (hazard.offset ?? (hazard.x * 3) % 850)) % period + period) % period;
  const warning = hazard.warning ?? 780;
  if (time < warning) return 'warning';
  return time < warning + (hazard.active ?? 740) ? 'active' : 'idle';
}

// Reuse the frame object in the game loop. Its coordinates always match the active art.
export function hazardFrame(hazard, elapsed, frame = {}) {
  const { kind, x, y, width, height, dx = 0, dy = 0 } = hazard;
  const period = hazard.period ?? 3100;
  const time = ((elapsed + (hazard.offset ?? (x * 3) % 850)) % period + period) % period;
  const phase = hazardPhase(hazard, elapsed);
  const age = Math.min(1, Math.max(0, (time - (hazard.warning ?? 780)) / (hazard.active ?? 740)));
  const travel = Math.sin(elapsed / period * 2 * Math.PI);
  frame.phase = phase;
  frame.warning = phase === 'warning' ? time / (hazard.warning ?? 780) : 0;
  frame.age = age;
  frame.width = width;
  frame.height = height;
  frame.x = x;
  frame.y = y;
  frame.otherX = undefined;
  if (kind === 'saw' || kind === 'laser' || kind === 'lightning') {
    frame.x += dx * travel;
    frame.y += dy * travel;
  } else if (kind === 'crusher' || kind === 'piston') {
    frame.y += phase === 'active' ? dy * Math.min(1, age * 4, (1 - age) * 4) : 0;
  } else if (kind === 'walls') {
    const closing = phase === 'active' ? Math.min(1, age * 3, (1 - age) * 3) : 0;
    frame.x = x - hazard.spread * (1 - closing * .78);
    frame.otherX = 2 * x - frame.x;
  } else if (kind === 'poisonSpit') {
    frame.x += age * dx;
    frame.y -= 37 * 4 * age * (1 - age);
  } else if (kind === 'risingLava' && phase === 'active') {
    frame.y = Math.max(202, y - dy * Math.sin(Math.PI * age));
  } else if (kind === 'rotatingLaser') {
    const angle = (hazard.angle ?? 0) + age * Math.PI;
    frame.armX = Math.cos(angle) * hazard.radius;
    frame.armY = Math.sin(angle) * hazard.radius;
  }
  return frame;
}

export function dangerHits(body, hazard, frame) {
  if (frame.phase !== 'active') return false;
  if (hazard.kind === 'rotatingLaser') {
    return segmentIntersectsBox(frame.x - frame.armX, frame.y - frame.armY, frame.x + frame.armX, frame.y + frame.armY,
      body.left - 2, body.top - 2, body.right + 2, body.bottom + 2);
  }
  if (hazard.kind === 'laserGrid') {
    if (body.bottom < frame.y - frame.height / 2 || body.top > frame.y + frame.height / 2) return false;
    for (let beam = -1; beam <= 1; beam++) {
      const position = frame.x + beam * hazard.spacing;
      if (body.left - 2 <= position && body.right + 2 >= position) return true;
    }
    return false;
  }
  const halfWidth = Math.max(1, frame.width / 2 - 2);
  const halfHeight = Math.max(1, frame.height / 2 - 1);
  if (hazard.kind === 'saw') {
    const dx = Math.max(body.left - frame.x, 0, frame.x - body.right);
    const dy = Math.max(body.top - frame.y, 0, frame.y - body.bottom);
    return dx * dx + dy * dy < halfWidth ** 2;
  }
  if (body.bottom <= frame.y - halfHeight || body.top >= frame.y + halfHeight) return false;
  return (body.right > frame.x - halfWidth && body.left < frame.x + halfWidth)
    || (frame.otherX !== undefined && body.right > frame.otherX - halfWidth && body.left < frame.otherX + halfWidth);
}

function drawBlock(graphics, x, y, width, height, color, edge) {
  const left = x - width / 2;
  const top = y - height / 2;
  graphics.fillStyle(color).fillRect(left, top, width, height);
  graphics.fillStyle(edge).fillRect(left + 2, top + height - 4, width - 4, 2);
}

function drawWarning(graphics, hazard, frame, opacity, assisted) {
  const { kind, dx = 0, dy = 0, spread } = hazard;
  const { x, y, width, height } = frame;
  const size = kind === 'walls' ? spread * 2 + width : Math.max(12, width + Math.abs(dx) * 2);
  const left = hazard.x - size / 2;
  graphics.fillStyle(0xffd787, opacity);
  for (let mark = 0; mark < size; mark += 8) {
    graphics.fillRect(left + mark, 181, Math.min(5, size - mark), 2);
  }
  const color = assisted ? 0xfff2a3 : 0xffca77;
  graphics.lineStyle(assisted ? 2 : 1, color, opacity);
  if (kind === 'laser' || kind === 'lightning') {
    graphics.strokeRect(x - width / 2, y - height / 2, width, height);
    if (assisted && (dx || dy)) {
      graphics.strokeRect(hazard.x - width / 2 - Math.abs(dx), hazard.y - height / 2 - Math.abs(dy),
        width + Math.abs(dx) * 2, height + Math.abs(dy) * 2);
    }
  } else if (kind === 'crusher' || kind === 'piston') {
    graphics.strokeRect(x - width / 2, y + dy - height / 2, width, height);
    if (assisted) graphics.strokeRect(x - width / 2, y + Math.min(0, dy) - height / 2, width, height + Math.abs(dy));
  } else if (kind === 'risingLava') {
    graphics.fillRect(x - width / 2, Math.max(202, y - dy) - height / 2, width, 2);
  } else if (kind === 'poisonSpit') {
    for (let step = 0; step <= 1; step += .25) {
      graphics.fillRect(x + dx * step, y - 148 * step * (1 - step), 2, 2);
    }
  } else if (kind !== 'walls') {
    graphics.strokeRect(x - width / 2, y - height / 2, width, height);
  }
}

export function paintSaw(graphics,x,y,width,angle,assisted=false) {
  const r=width/2;
  graphics.fillStyle(0x211b30,.33).fillEllipse(x,y+r*.68,r*2.05,r*.64);
  graphics.fillStyle(0x625663).fillCircle(x,y,r*.78);
  for(let i=0;i<10;i++) {
    const turn=angle+i*Math.PI/5;
    const tipX=x+Math.cos(turn)*r,tipY=y+Math.sin(turn)*r;
    const ax=x+Math.cos(turn-.39)*r*.63,ay=y+Math.sin(turn-.39)*r*.63;
    const bx=x+Math.cos(turn+.19)*r*.65,by=y+Math.sin(turn+.19)*r*.65;
    graphics.fillStyle(i%2?0xd9acac:0xf1d3bf).fillTriangle(tipX,tipY,ax,ay,bx,by);
    graphics.lineStyle(.55,0x533745,.9).lineBetween(tipX,tipY,bx,by);
  }
  graphics.lineStyle(1,0xd5ada6).strokeCircle(x,y,r*.62);
  graphics.fillStyle(0x342738).fillCircle(x,y,r*.29);
  graphics.fillStyle(0xe1aba0).fillCircle(x,y,r*.13);
  if(assisted) graphics.lineStyle(1,0xffe49a,.78).strokeCircle(x,y,r-2);
}

const mechanical=new Set(['piston','crusher','walls']);
const electric=new Set(['electricFloor','electricPulse','charged']);

function paintMechanism(g,h,frame,clock,fill,edge) {
  const {x,y,width,height,otherX,phase,warning}=frame;
  const live=phase==='active';
  for(const center of otherX===undefined?[x]:[x,otherX]) {
    const down=h.dy??0;
    const trackTop=Math.min(y,h.y)-height*.48;
    const track=height+Math.abs(y-h.y);
    g.fillStyle(0x1d2332,.85).fillRect(center-2,trackTop,4,track);
    g.fillStyle(0x7b6882,.94).fillRect(center-.75,trackTop,1.5,track);
    const jointY=y-height/2;
    g.fillStyle(0x221e2c,.38).fillEllipse(center,Math.min(184,y+height*.6),width*1.18,5);
    drawBlock(g,center,y,width,height,fill,edge);
    g.fillStyle(0x372b41).fillRect(center-width/2+1,jointY+2,width-2,2);
    g.fillStyle(0xf1c9a0,.55).fillRect(center-width/2+2,jointY+5,width-4,1);
    for(let mark=3;mark<width-1;mark+=6) {
      const left=center-width/2+mark;
      const face=jointY+height-(down<0?height-2:3);
      g.fillStyle(0x222636,.7).fillTriangle(left-1,face,left+2,face,left,face+2.3);
    }
    const power=live ? .93 : phase==='warning' ? .46+warning*.44 : .24;
    g.fillStyle(0xf6b264,.18*power).fillCircle(center,jointY+height*.52,4);
    g.fillStyle(0xffcf88,power).fillCircle(center,jointY+height*.52,1.45);
    if(live && clock && Number.isFinite(down) && down!==0) {
      const blur=4+2*Math.sin(clock*.035);
      g.lineStyle(1,edge,.33).lineBetween(center-3,jointY,center-3,jointY-Math.sign(down)*blur);
    }
  }
}

function paintElectric(g,h,f,clock,fill,edge) {
  const {x,y,width,height,phase,warning}=f;
  const active=phase==='active';
  const top=y-height/2,left=x-width/2;
  const charger=h.kind==='electricFloor'?top+height-2:y-1;
  g.fillStyle(0x2b243d,.88).fillRect(left,charger,width,3);
  for(let pos=left+3;pos<x+width/2;pos+=8) {
    const charge=phase==='warning' ? .22+warning*.64 : active?.86:.14;
    g.fillStyle(fill,charge*.2).fillCircle(pos,charger,4);
    g.fillStyle(edge,charge).fillCircle(pos,charger,1.2);
  }
  if(!active) return;
  g.fillStyle(fill,.23).fillRoundedRect(left,top,width,height,2);
  for (let layer=0;layer<2;layer++) {
    g.lineStyle(layer?.85:4,layer?edge:fill,layer?.96:.30);
    g.beginPath().moveTo(left,y);
    const steps=Math.max(2,Math.ceil(width/5));
    for(let i=1;i<=steps;i++) {
      const value=i===steps?0:Math.sin(clock*.036+i*13+layer*.22)*height*.40;
      g.lineTo(left+i*width/steps,y+value);
    }
    g.strokePath();
  }
}

function paintVapor(g,f,clock,fill,edge,spit) {
  const {x,y,width,height,phase,warning}=f;
  const active=phase==='active';
  const opacity=active?.65:phase==='warning'?.18+warning*.28:.13;
  g.fillStyle(0x233332,.31).fillEllipse(x,y+height*.39,width*.9,Math.min(height*.28,6));
  if (spit && active) {
    const r=Math.min(height,width)/2;
    g.fillStyle(fill,.22).fillCircle(x,y,r*1.26);
    g.fillStyle(fill,.91).fillEllipse(x,y,width*.83,height*.73);
    g.fillStyle(edge,.88).fillEllipse(x-r*.21,y-r*.23,r*.86,r*.48);
    g.fillStyle(edge,.27).fillCircle(x-Math.sign(Math.cos(clock*.013))*width*.55,y+2,r*.56);
    return;
  }
  for(let i=0;i<7;i++){
    const a=i/6;
    const wave=Math.sin(clock*.006+i*7);
    const fx=x+(a-.5)*width*.74+wave*width*.07;
    const fy=y+Math.sin(clock*.004+i*8)*height*.23;
    const density=opacity*(.44+.13*(i%3));
    g.fillStyle(i%4?fill:edge,density).fillEllipse(fx,fy,width*.35,height*(.49+i%3*.13));
    if(active) g.fillStyle(edge,.36).fillCircle(fx,fy+wave*height*.18,.65+i%2*.4);
  }
}

export function paintDanger(graphics, hazard, frame, elapsed = 0, reduced = false, assisted = false, compact = false) {
  graphics.clear();
  const { kind } = hazard;
  const { x, y, width, height, phase, otherX } = frame;
  const [fill, edge] = palette[kind];
  const clock=reduced?0:elapsed;
  const pulse=reduced?.85:.72+Math.sin(clock/155)*.13;
  if(isBeam(kind)) {
    if(assisted && phase==='warning' && (kind==='laser'||kind==='lightning'))
      drawWarning(graphics,hazard,frame,pulse,true);
    paintBeams(graphics,hazard,frame,elapsed,reduced,assisted,fill,edge,compact);
    return;
  }
  if(kind==='saw') {
    paintSaw(graphics,x,y,width,clock/125,assisted);
    return;
  }
  const timber=woodenFloorTrap(hazard);
  if(timber) paintWoodenFloorTrap(graphics,frame,clock,reduced);
  else if(mechanical.has(kind)) paintMechanism(graphics,hazard,frame,clock,fill,edge);
  else if(electric.has(kind)) paintElectric(graphics,hazard,frame,clock,fill,edge);
  else if(kind==='poisonCloud'||kind==='poisonSpit') paintVapor(graphics,frame,clock,fill,edge,kind==='poisonSpit');
  if(phase==='warning'&&(!timber||assisted)) drawWarning(graphics,hazard,frame,pulse,assisted);
  if(assisted&&phase==='active'){
    graphics.lineStyle(1,0xffeca7,.92).strokeRect(x-width/2,y-height/2,width,height);
    if(otherX!==undefined) graphics.strokeRect(otherX-width/2,y-height/2,width,height);
  }
}

const hazardSounds = {
  laser: ['laserCharge', 'laserFire'],
  lightning: ['laserCharge', 'electric'],
  electricFloor: ['charge', 'electric'],
  electricPulse: ['charge', 'electric'],
  risingLava: ['warning', 'fire'],
  crusher: ['charge', 'impact'],
  walls: ['charge', 'impact'],
  poisonCloud: ['warning', 'poison'],
  poisonSpit: ['warning', 'poison'],
  rotatingLaser: ['laserCharge', 'laserFire'],
  laserGrid: ['laserCharge', 'laserFire'],
  piston: ['charge', 'impact'],
  charged: ['charge', 'electric'],
};

export function hitWithDanger(scene,hazard,frame) {
  const {body}=scene.player;
  if(!dangerHits(body,hazard,frame)) return;
  if(isBeam(hazard.kind) && !scene.complete && !scene.failed && scene.elapsed>=scene.invulnerableUntil){
    const {x,y}=beamContact(hazard,frame,body);
    scene.feedback?.emitHazard('laserHit',x,y);
  }
  scene.damage();
}

export function addDanger(scene, hazard) {
  const molten=hazard.kind==='risingLava', poison=hazard.kind==='poisonPool';
  const graphics=scene.add.graphics().setDepth(molten||poison?-1:2).setName('hazard-'+hazard.kind);
  const liquid=molten||poison?addLiquidArt(scene,molten?'lava':'poison',-1.08,hazard.x-hazard.width/2,hazard.width):null;
  const pad=(hazard.spread??0)+(hazard.radius??0)+Math.abs(hazard.dx??0)+hazard.width/2;
  const frame={};
  const beam=isBeam(hazard.kind);
  const timber=woodenFloorTrap(hazard);
  const translates=beam && hazard.kind!=='rotatingLaser';
  const handheld=beam && matchMedia('(pointer: coarse)').matches;
  const painted={phase:null,x:0,y:0,tick:-1,reduced:false,compact:false};
  let previous, impacted=false, sawAfter=0, nextTrail=0;
  return elapsed=>{
    const visible=visibleHazard(scene,hazard.x-pad,hazard.x+pad,32);
    const nearEnough=Math.abs(scene.player.x-hazard.x)<500;
    if(!visible&&!nearEnough){
      graphics.setVisible(false);
      previous=undefined;
      impacted=false;
      return;
    }
    hazardFrame(hazard,elapsed,frame);
    liquid?.(elapsed,frame.y-frame.height/2,frame.height+10,frame.phase,frame.warning);
    graphics.setVisible(visible);
    if(visible) {
      const compact=handheld || scene.game.canvas.height<=VIEW_HEIGHT;
      const reduced=scene.ui.reduceMotion, guides=scene.ui.dangerGuides;
      if(translates && !guides){
        // Repaint energy pulses at a lower cadence. Translate the whole beam
        // each frame so the rendered core still follows the collision geometry.
        const tick=reduced || frame.phase==='idle' ? 0 : Math.floor(elapsed/(compact?60:32));
        if(painted.phase!==frame.phase || painted.tick!==tick || painted.reduced!==reduced || painted.compact!==compact){
          paintDanger(graphics,hazard,frame,elapsed,reduced,false,compact);
          Object.assign(painted,{phase:frame.phase,x:frame.x,y:frame.y,tick,reduced,compact});
        }
        graphics.setPosition(frame.x-painted.x,frame.y-painted.y);
      } else {
        if(painted.phase!==null){
          graphics.setPosition(0,0);
          painted.phase=null;
        }
        paintDanger(graphics,hazard,frame,elapsed,reduced,guides,compact);
      }
      if(!compact && frame.phase==='active' && Math.abs(scene.player.x-frame.x)<180 && elapsed>=nextTrail && beam){
        nextTrail=elapsed+225;
        const {x,y}=beamContact(hazard,frame,{left:frame.x,right:frame.x,top:frame.y-7,bottom:frame.y-7});
        scene.feedback?.emitHazard('beam',x,y);
      }
      if(!impacted && frame.phase==='active' && frame.age>=(timber?.08:.24) && mechanical.has(hazard.kind)){
        impacted=true;
        if(Math.abs(scene.player.x-frame.x)<170)
          scene.feedback?.emitHazard(timber?'splinter':'rubble',frame.x,timber?hazard.y-hazard.height/2:frame.y+frame.height/2);
      }
    }
    if(frame.phase!=='active') impacted=false;
    const near=Math.abs(scene.player.x-frame.x)<110;
    if(near && previous!==frame.phase && hazardSounds[hazard.kind]){
      const [warn,activate]=hazardSounds[hazard.kind];
      if(frame.phase==='warning') scene.ui.playSound(warn);
      if(frame.phase==='active') scene.ui.playSound(activate);
    }
    if(hazard.kind==='saw' && Math.abs(scene.player.x-frame.x)<42 && elapsed>=sawAfter){
      sawAfter=elapsed+1200;
      scene.ui.playSound('saw');
    }
    previous=near?frame.phase:undefined;
    hitWithDanger(scene,hazard,frame);
  };
}
