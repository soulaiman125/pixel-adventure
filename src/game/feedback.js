import { paintedEffect } from './rendering/painted-parts.js';

const PARTICLE_LIMIT = 32;
const PULSE_LIMIT = 5;
const POINT_LIFE = 270;
const hazardParticles = {
  ember: { count:2, colors:[0xff862b,0xffd970], life:510, speed:10, rise:26, gravity:-25 },
  ice: { count:8, colors:[0xc8faff,0x64bbc9,0xffffff], life:420, speed:63, rise:43, gravity:285 },
  frost: { count:5, colors:[0xe4f7ff,0xa6d5e5], life:480, speed:30, rise:20, gravity:37 },
  splinter: { count:8, colors:[0xdca06a,0xa4653f,0xffd8a2], life:440, speed:57, rise:27, gravity:260 },
  rubble: { count:6, colors:[0xa79a91,0xe3ccad,0x655c67], life:400, speed:53, rise:24, gravity:220 },
  beam: { count:2, colors:[0x8ad9ff,0xe7faff], life:170, speed:21, rise:15, gravity:45 },
  laserHit: { count:8, colors:[0x66e4ff,0xf1fdff,0xb7a4ff], life:240, speed:77, rise:46, gravity:115 },
};

export function createFeedback(scene) {
  const art=scene.add.graphics().setName('feedback-bursts').setVisible(false).setDepth(6);
  const particles=Array.from({length:PARTICLE_LIMIT},()=>({until:0}));
  const pulses=Array.from({length:PULSE_LIMIT},()=>({
    until:0, flare:paintedEffect(scene,'impactWarm',6.1),
  }));
  for(const part of ['impactCool','death','halo']){
    const ready=paintedEffect(scene,part,6.1);
    ready.destroy();
  }
  const echo=scene.add.image(0,0,'hero-fall').setOrigin(.5,1).setVisible(false).setDepth(5);
  const shield=scene.add.graphics().setDepth(5);
  let cursor=0, nextPulse=0, echoUntil=0, echoY=0, shownUntil=0;

  function reservePoint() {
    const item = particles[cursor];
    cursor = (cursor + 1) % particles.length;
    return item;
  }

  function flash(x, y, color, part, size) {
    const pulse = pulses[nextPulse];
    Object.assign(pulse, { x, y, color, until:scene.elapsed + 150, size });
    pulse.flare.setTexture('painted-fx-' + part).setPosition(x,y).setAlpha(.8).setVisible(true);
    nextPulse = (nextPulse + 1) % pulses.length;
  }

  function emitHazard(kind, x, y) {
    if (scene.ui.reduceMotion) return;
    const profile = hazardParticles[kind];
    const time = scene.elapsed;
    shownUntil = Math.max(shownUntil, time + profile.life);
    for (let index = 0; index < profile.count; index++) {
      const item = reservePoint();
      const spread = (2 * index / (profile.count - 1)) - 1;
      const scatter = Math.sin(x * 3 + time * .013 + index * 7);
      Object.assign(item, {
        x, y, kind, until:time + profile.life, life:profile.life,
        dx:(spread * .8 + scatter * .19) * profile.speed,
        dy:-profile.rise * (.58 + (index % 4) * .21),
        color:profile.colors[index % profile.colors.length],
        gravity:profile.gravity, size:1.25 + (index % 4) * .42,
      });
    }
    if (kind === 'laserHit') flash(x,y,0xaeedff,'impactCool',12);
  }

  function emit(x,y,color,count,dust=false,finish) {
    if (scene.ui.reduceMotion) return;
    const time=scene.elapsed;
    const life=dust?210:POINT_LIFE;
    shownUntil=Math.max(shownUntil,time+POINT_LIFE);
    for(let index=0;index<count;index++){
      const item=reservePoint();
      item.kind=undefined;
      const angle=index*Math.PI*2/count-Math.PI/2;
      item.x=x;
      item.y=y;
      item.dx=dust?(index-1.5)*7:Math.cos(angle)*(13+index%4*3);
      item.dy=dust?-4:Math.sin(angle)*(10+index%3*4)-4;
      item.color=color;
      item.life=life;
      item.until=time+life;
      item.size=dust?2.6:1.15+(index%3)*.45;
      item.dust=dust;
    }
    if(!dust&&count>=8){
      const part=finish??(color===0xffba83||color===0xffd97d||color===0xffe184?'impactWarm':'impactCool');
      flash(x,y,color,part,count>=11?14:9);
    }
  }

  function paintHazardPoint(item, t) {
    const seconds = t * item.life / 1000;
    const x = item.x + item.dx * seconds;
    const y = item.y + item.dy * seconds + .5 * item.gravity * seconds ** 2;
    const opacity = (1 - t) ** 1.1;
    const size = item.size * (1 - t * .62);
    if (item.kind === 'frost') {
      art.fillStyle(item.color, .36 * opacity).fillEllipse(x,y,size * (3.5 + 2 * t),size * 1.65);
    } else if (item.kind === 'ember') {
      art.fillStyle(0xe95124, .23 * opacity).fillCircle(x,y,size * 2);
      art.fillStyle(item.color, .92 * opacity).fillCircle(x,y,size * .62);
    } else if (item.kind === 'beam' || item.kind === 'laserHit') {
      art.lineStyle(1, item.color, opacity).lineBetween(x,y,x-item.dx*.036,y-item.dy*.036);
    } else {
      const lean = Math.sin(seconds * 19 + item.dx) * size;
      art.fillStyle(item.color, opacity).fillTriangle(x-lean,y-size,x+size,y+.6,x-size,y+size);
      if (item.kind === 'ice') art.lineStyle(.65,0xffffff,.7 * opacity).lineBetween(x-lean,y-size,x+size,y+.6);
    }
  }

  function paint(now) {
    const reduced=scene.ui.reduceMotion;
    for(const {until,size,flare} of pulses){
      if(until<=now||reduced){if(flare.visible)flare.setVisible(false);continue;}
      const t=1-(until-now)/150;
      const width=9+size*t*1.25;
      flare.setAlpha(.82*(1-t)**1.15).setDisplaySize(width,width*.84);
    }
    if (now>=shownUntil || reduced) {
      if(art.visible)art.clear().setVisible(false);
      return;
    }
    art.clear().setVisible(true);
    for(const {x,y,color,until,size} of pulses){
      if(until<=now)continue;
      const t=1-(until-now)/150;
      art.lineStyle(1.1,color,.58*(1-t)**2).strokeEllipse(x,y,(4+size*t)*2,6+size*t);
    }
    for(const item of particles){
      if(item.until<=now)continue;
      const t=1-(item.until-now)/item.life;
      if (item.kind) { paintHazardPoint(item,t); continue; }
      const flight=1-(1-t)**2;
      const x=item.x+item.dx*flight,y=item.y+item.dy*flight+6*t*t;
      const size=item.size*(1-t*.72);
      const alpha=(1-t)**1.3;
      if(item.dust) {
        art.fillStyle(item.color,.42*alpha).fillEllipse(x,y,size*2.5,size);
        continue;
      }
      const tailX=x-item.dx*.19,tailY=y-item.dy*.19;
      art.fillStyle(item.color,.26*alpha).fillCircle(x,y,size*1.54);
      art.fillStyle(item.color,.88*alpha)
        .fillTriangle(tailX,tailY,x+size,y+size*.48,x-size*.55,y-size);
      art.lineStyle(.7,0xffe5bd,.79*alpha).lineBetween(x+size*.72,y+size*.21,x,y-size*.29);
    }
  }

  return {
    emit,
    emitHazard,
    death(player) {
      if (scene.ui.reduceMotion) return;
      echoY=player.y;
      echoUntil=scene.elapsed+245;
      echo.setPosition(player.x,echoY).setTexture('hero-fall')
        .setFlipX(player.flipX).setAlpha(.85).setVisible(true);
    },
    update() {
      const now=scene.elapsed;
      paint(now);
      if(echo.visible){
        const left=Math.max(0,(echoUntil-now)/245);
        echo.setVisible(!scene.ui.reduceMotion&&left>0).setAlpha(left*.85).setY(echoY-(1-left)*8);
      }
      if(shield.commandBuffer.length)shield.clear();
      if(now<scene.invulnerableUntil){
        const {x,y}=scene.player;
        const strength=scene.ui.reduceMotion?.86:.60+.22*Math.sin(now/105)**2;
        shield.lineStyle(1,0xffeca9,strength).strokeRoundedRect(Math.round(x-10),Math.round(y-23),20,22,4);
      }
    },
  };
}
