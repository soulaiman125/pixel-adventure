import { paintRig } from './painted-parts.js';

const equipment={
  shadow:['hood','katana','katana','shadowCoat'],
  flame:['flameHelm','katana','greatsword','flameCoat'],
  frost:['frostHood','dagger','chakram','frostCoat'],
  thunder:['thunderHelm','spear','staff','thunderCoat'],
  ranger:['rangerHood','bow','crossbow','rangerCoat'],
};
const outfitTones={
  ember:'#914943', frost:'#4f78a0', storm:'#654686', jade:'#347257', plum:'#8b4c83',
  dawn:'#a46b40', silver:'#b4bace', scout:null,
};
const coatTones={shadow:null,flame:'#b3502b',frost:'#6d9eb7',thunder:'#51429b',ranger:'#30624c'};

export function drawPaintedHero(scene,ctx,ox,oy,pose,clip,frame,hero,costume) {
  const {bone,bonePoint,limb,attach,joint,weapon}=paintRig(scene,ctx,ox+24,oy+5);
  const {head:[x,y],chest:[cx,cy],hips:[hx,hy],rear,hand,backLeg,leadLeg,blade}=pose;
  const id=hero?.id??'shadow';
  const [hood,standard,alternate,torso]=equipment[id];
  const sleeve=id==='flame'?'lacquerArm':'sleeve';
  const boot=id==='thunder'?'alloyBoot':'boot';
  const armament=hero?.alternate?alternate:standard;
  const coat=outfitTones[costume]??coatTones[id];
  const scarf=(costume==='scout'?coatTones[id]:outfitTones[costume])??undefined;
  const fall=clip==='death'||clip==='knockback';
  const lean=(cx-hx)*.028;
  const gust=clip==='run'||clip==='sprintLoop'||clip.startsWith('dash')?39:29;
  const flutter=Math.sin(frame*.63)*3+Math.sin(frame*.22)*2;
  const neck=[x-2,y+7], shoulder=[cx,cy+2], pelvis=[hx,hy-1];
  const cloth={tone:'#303041',highlight:'#565468'};
  const torsoTop=[cx,cy], torsoBottom=[hx,hy+1];
  const torsoWidth=id==='flame'?25:id==='ranger'?20:23;
  // The right-facing art shows the character's right shoulder on the viewer's left.
  const rightShoulder=bonePoint(torsoTop,torsoBottom,torsoWidth,[.20,.27]);
  const leftShoulder=bonePoint(torsoTop,torsoBottom,torsoWidth,[.83,.26]);
  attach('scarf',neck,gust,10+Math.abs(flutter)*.32,{anchor:[.9,.24],angle:-flutter/21+(fall?.43:0),tint:scarf});
  if(!blade?.length && !fall && id!=='ranger' && armament!=='chakram')
    weapon(armament,[cx-5,cy+4],[hx-9,hy+13],7,{alpha:.76});

  function leg(track,right) {
    const [kx,ky,ax,ay]=track;
    const hip=[hx+(right?-3:3),hy-4.5];
    const knee=[kx,ky],sole=[ax,ay+3.5];
    const width=right?10.6:9.4, alpha=right?1:.92;
    joint([pelvis,hip],width*.58,{...cloth,alpha});
    limb(boot,[hip,knee,sole],width,{jointRow:boot==='alloyBoot'?.33:.52,pivot:.39,flat:ay>=69,alpha,tint:coat});
  }
  function arm(palm,socket,right) {
    const elbow=[(socket[0]+palm[0])*.5+(right?-2.4:2.1),(socket[1]+palm[1])*.5+1];
    const alpha=right?1:.92;
    limb(sleeve,[socket,elbow,palm],right?9.9:8.9,{jointRow:.51,tint:coat,alpha,flip:!right});
  }

  arm(rear,leftShoulder,false);
  leg(backLeg,false);
  leg(leadLeg,true);
  joint([[hx,hy],shoulder,neck],id==='flame'?13:11,cloth);
  bone(torso,torsoTop,torsoBottom,torsoWidth,{tint:outfitTones[costume]});
  attach(hood,neck,id==='flame'?26:21,id==='ranger'?21:23,
    {anchor:[.54,.81],angle:fall?lean*.62:lean*.45,tint:scarf});
  arm(hand,rightShoulder,true);
  if(blade?.length){
    if(armament==='bow'||armament==='chakram'){
      attach(armament,hand,armament==='bow'?13:21,armament==='bow'?32:21,{
        anchor:armament==='bow'?[.83,.52]:[.22,.52],angle:Math.atan2(blade[1]-hand[1],blade[0]-hand[0])*.42});
      if(armament==='chakram')attach(armament,rear,16,16,{anchor:[.23,.53],angle:frame*.19,alpha:.87});
    } else {
      const scale=id==='frost'?.70:1;
      const end=[hand[0]+(blade[0]-hand[0])*scale,hand[1]+(blade[1]-hand[1])*scale];
      if(armament==='crossbow')attach(armament,hand,25,13,{anchor:[.26,.65],angle:Math.atan2(end[1]-hand[1],end[0]-hand[0])*.38});
      else weapon(armament,hand,end,id==='flame'?11:id==='thunder'?8:7.5);
      if((id==='shadow'&&hero?.alternate)||(id==='frost'&&!hero?.alternate))
        weapon(armament,rear,[rear[0]-16-frame%5,rear[1]-8+Math.sin(frame*.6)*5],6);
    }
  } else if(id==='ranger' && (clip==='idle'||clip==='throw')){
    attach(armament,hand,armament==='bow'?13:24,armament==='bow'?30:13,
      {anchor:armament==='bow'?[.83,.52]:[.26,.65],angle:clip==='throw'?-.18:.22});
  }
}
