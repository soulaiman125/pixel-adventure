import { addDanger, paintSaw } from './danger.js';
import { addLiquidArt } from './rendering/hazard-liquid.js';
import { paintDroppingHazard, visibleHazard } from './rendering/hazard-physical.js';
import { surfaceLight } from './rendering/lighting.js';

const WARNING_MS = 620;
const FLIGHT_MS = 660;
const CYCLE_MS = 2700;

export function contact(scene, x, y, width, height, onContact = () => scene.damage()) {
  const body = scene.player.body;
  if (body.right > x - width / 2 && body.left < x + width / 2
    && body.bottom > y - height / 2 && body.top < y + height / 2) onContact();
}

function addSpikes(scene,x,y,width) {
  const art=scene.add.graphics().setDepth(1).setName('forged-spikes');
  let previous=-1;
  return time=>{
    const left=x-width/2, right=x+width/2;
    const visible=visibleHazard(scene,left,right);
    art.setVisible(visible);
    const glint=scene.ui.reduceMotion?0:Math.floor(time/93)%Math.ceil(width/5);
    if(visible&&glint!==previous) {
      previous=glint;
      art.clear().fillStyle(0x28263b,.63).fillEllipse(x,y-1,width+3,4);
      for(let offset=0;offset<width;offset+=5){
        const a=left+offset,b=Math.min(a+5,right),tip=(a+b)/2;
        art.fillStyle(0x625059).fillTriangle(a,y,tip,y-8,b,y);
        art.fillStyle(0xe4c7b9).fillTriangle(a,y,tip,y-8,tip,y);
        art.lineStyle(.65,offset/5===glint?0xfff1d0:0xba9d9c,.9).lineBetween(a+.2,y-1,tip,y-8);
      }
    }
    contact(scene,x,y-4,width-3,8);
  };
}

export function fallingTrapFrame(x,floor,time) {
  const phase=(time+(x*11)%CYCLE_MS)%CYCLE_MS;
  if (phase<WARNING_MS) return { phase:'warning', y:25, age:phase/WARNING_MS };
  const flight=phase-WARNING_MS;
  if (flight<FLIGHT_MS) {
    const age=flight/FLIGHT_MS;
    return { phase:'flight', y:25+(floor-17)*age*age, age };
  }
  const recovery=flight-FLIGHT_MS;
  return { phase:recovery<420?'impact':'idle', y:floor, age:recovery/(CYCLE_MS-WARNING_MS-FLIGHT_MS) };
}

function falling(scene,type,x,y,width) {
  const ice=type==='icicle';
  const art=scene.add.graphics().setDepth(5).setName('hazard-'+type);
  let previous;
  return time=>{
    const frame=fallingTrapFrame(x,y,time);
    const visible=visibleHazard(scene,x-width,x+width);
    const near=Math.abs(scene.player.x-x)<140;
    const warning=frame.phase==='warning';
    const shake=warning&&!scene.ui.reduceMotion?Math.sin(time*.098)*frame.age*1.8:0;
    art.setVisible(visible);
    if(visible){
      const direction=scene.lightRig?surfaceLight(scene.lightRig,x,frame.y).direction:0;
      paintDroppingHazard(art,ice,x,y,x+shake,frame.y,width,frame.phase,frame.age,scene.ui.reduceMotion,direction);
      if(previous==='flight'&&frame.phase!=='flight'){
        scene.feedback?.emitHazard(ice?'ice':'rubble',x,y-2);
        if(ice) scene.feedback?.emitHazard('frost',x,y-1);
      }
    }
    previous=visible?frame.phase:undefined;
    if(near&&frame.phase==='flight') contact(scene,x,frame.y,width-4,11);
  };
}

function paintJet(art,x,top,width,height,clock) {
  const lean=Math.sin(clock*.023)*width*.18;
  for(const [color,fraction,inset] of [[0xde473d,1,0],[0xff9344,.77,4],[0xffe19d,.44,12]]) {
    const radius=width*fraction*.5;
    const bottom=top+height;
    const crest=top+inset;
    art.fillStyle(color,.94).beginPath().moveTo(x-radius,bottom);
    for (const side of [-1,1]) for (let step=1;step<=5;step++){
      const t=side<0?step/5:1-step/5;
      const edge=radius*Math.sqrt(1-t)*(1+.16*Math.sin(clock*.028+t*10));
      art.lineTo(x+lean*t+edge*side,bottom+(crest-bottom)*t);
    }
    art.closePath().fillPath();
  }
}

function flame(scene,type,x,y,width) {
  if (type==='lava') {
    const draw=addLiquidArt(scene,'lava',1,x-width/2,width);
    return time=>{
      draw(time,y,28);
      contact(scene,x,y+14,width,28);
    };
  }
  const art=scene.add.graphics().setDepth(1).setName('hazard-'+type);
  let wasActive=false;
  let nextEmber=0;
  return time=>{
    const phase=(time+x*6)%2800;
    const active=phase>=650&&phase<1600;
    const visible=visibleHazard(scene,x-width,x+width);
    if(active&&!wasActive&&Math.abs(scene.player.x-x)<92) scene.ui.playSound('fire');
    wasActive=active;
    art.setVisible(visible);
    const reduced=scene.ui.reduceMotion;
    const tick=reduced?0:time;
    const warning=phase<650;
    const height=type==='jet'?40:12;
    const t=(phase-650)/950;
    const top=type==='jet'?y-height:y-12-106*t*(1-t);
    if(visible){
      art.clear().fillStyle(0x4a3141).fillEllipse(x,y-1,width+4,7);
      art.fillStyle(0x8c5a54).fillEllipse(x,y-3,width+1,4.5);
      art.fillStyle(0x2e1f31).fillEllipse(x,y-3,width*.69,2.6);
      if(warning){
        const pressure=phase/650;
        art.fillStyle(0xef6b43,.32+pressure*.31).fillEllipse(x,y-4,width*pressure+5,5+pressure*3);
        art.fillStyle(0xffd78a,.8).fillEllipse(x+1,y-4,width*.45*pressure+2,2);
        if(scene.ui.dangerGuides&&type==='jet')
          art.lineStyle(1,0xffd893,.85).strokeRect(x-width/2,y-40,width,40);
      }else if(active){
        const waft=1.8*Math.sin(tick*.022);
        art.fillStyle(0xf65533,.27).fillEllipse(x+waft,top+height/2,width*1.6,height*1.04);
        if(type==='jet') paintJet(art,x,top,width,height,tick);
        else {
          art.fillStyle(0xea553c,.91).fillEllipse(x,top+height*.53,width,height);
          art.fillStyle(0xff9b45,1).fillEllipse(x+waft*.43,top+height*.59,width*.69,height*.79);
          art.fillStyle(0xffe29a,.95).fillEllipse(x-waft*.33,top+height*.65,width*.31,height*.61);
        }
        if(!reduced&&time>=nextEmber&&Math.abs(scene.player.x-x)<165){
          nextEmber=time+190;
          scene.feedback?.emitHazard('ember',x+waft,top+height*.41);
        }
      }
    }
    if(active) contact(scene,x,top+height/2,width-4,height-2);
  };
}

export function addObstacles(scene, hazards = []) {
  const updates=[];
  for(const hazard of hazards){
    if(!Array.isArray(hazard)){
      updates.push(addDanger(scene,hazard));
      continue;
    }
    const [type,x,y,width,range]=hazard;
    if(type==='rock'||type==='icicle'){
      updates.push(falling(scene,type,x,y,width));
      continue;
    }
    if(['lava','jet','fireball'].includes(type)){
      updates.push(flame(scene,type,x,y,width));
      continue;
    }
    if(type==='sweep'){
      const saw=scene.add.graphics().setDepth(2).setName('hazard-sweep');
      let nextSound=0;
      updates.push(time=>{
        const position=x+Math.sin(time/520)*range;
        const visible=visibleHazard(scene,position-width,position+width);
        saw.setVisible(visible);
        if(visible){
          saw.clear();
          paintSaw(saw,position,y,width,scene.ui.reduceMotion?0:time/175,scene.ui.dangerGuides);
        }
        if(time>=nextSound&&Math.abs(scene.player.x-position)<35){
          nextSound=time+1200;
          scene.ui.playSound('saw');
        }
        contact(scene,position,y,width*.72,width*.72);
      });
      continue;
    }
    updates.push(addSpikes(scene,x,y,width));
  }
  return updates;
}

export function updatePlatforms(scene) {
  for (const ledge of scene.specialPlatforms) {
    const { surface, visual, x, y, kind, a, b, period } = ledge;
    if (kind === 'vanish') {
      const phase = (scene.elapsed + x * 7) % period / period;
      const present = phase < 0.76;
      surface.body.enable = present;
      ledge.paintVanish(phase);
      visual.setAlpha(!present ? 0.13 : phase > 0.59 ? (scene.ui.reduceMotion ? 0.57 : 0.62 + Math.sin(phase * 140) * 0.2) : 1);
      continue;
    }
    if (kind === 'crumble') {
      if (scene.riding === surface && ledge.triggered === undefined) ledge.triggered = scene.elapsed;
      const age=ledge.triggered===undefined ? -1 : scene.elapsed-ledge.triggered;
      ledge.paintBreakup(age>=2300?-1:age);
      if(age>=2300){
        ledge.triggered=undefined;
        surface.body.enable=true;
        visual.setAlpha(1).setPosition(x,y).setVisible(true);
      }else if(age>=540){
        if(surface.body.enable&&visibleHazard(scene,x,x+surface.width))
          scene.feedback.emitHazard('splinter',x+surface.width/2,y+6);
        surface.body.enable=false;
        visual.setVisible(false);
      }else if(age>=0){
        const shake=scene.ui.reduceMotion?0:Math.sin(age/24)*Math.min(1.1,age/340);
        visual.setAlpha(.84+shake*.075).setPosition(x+shake,y);
      }
      continue;
    }
    if (kind !== 'moving') continue;
    const phase = (1 - Math.cos(scene.elapsed / period * 2 * Math.PI)) / 2;
    const nextX = x + a * (phase - 0.5) * 2;
    const nextY = y + b * (phase - 0.5) * 2;
    const dx = nextX - visual.x;
    const dy = nextY - visual.y;
    if (scene.riding === surface) {
      const player = scene.player;
      if (player.body.velocity.y >= 0) {
        player.x += dx;
        player.y += dy;
      }
    }
    visual.setPosition(nextX, nextY);
    surface.setPosition(surface.x + dx, surface.y + dy).body.updateFromGameObject();
  }
  scene.riding = null;
}
