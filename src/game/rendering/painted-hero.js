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
  const {bone,attach,joint,weapon}=paintRig(scene,ctx,ox+24,oy+5);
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
  attach('scarf',neck,gust,10+Math.abs(flutter)*.32,{anchor:[.9,.24],angle:-flutter/21+(fall?.43:0),tint:scarf});
  if(!blade?.length && !fall && id!=='ranger' && armament!=='chakram')
    weapon(armament,[cx-5,cy+4],[hx-9,hy+13],7,{alpha:.76});

  function leg(track,far) {
    const [kx,ky,ax,ay]=track;
    const hip=[hx+(far?-3.5:3.5),hy-2];
    const knee=[kx,ky],ankle=[ax,ay+1.8];
    const width=far?8.2:9.8, alpha=far?.83:1;
    joint([pelvis,hip,knee,ankle],width*.62,{...cloth,alpha});
    bone(boot,hip,knee,width,{crop:[0,.54],alpha,tint:coat});
    bone(boot,knee,ankle,width,{crop:[.46,1],alpha,tint:coat});
  }
  function arm(palm,far) {
    const socket=[cx+(far?-5:5),cy+2.4];
    const elbow=[(socket[0]+palm[0])*.5-(far?2.8:1.4),(socket[1]+palm[1])*.5+2];
    const alpha=far?.81:1;
    joint([shoulder,socket,elbow,palm],far?4.7:5.3,{...cloth,alpha});
    bone(sleeve,socket,elbow,far?8:9.4,{crop:[0,.55],tint:coat,alpha});
    bone(sleeve,elbow,palm,far?6.6:7.5,{crop:[.43,1],tint:coat,alpha});
  }

  arm(rear,true);
  leg(backLeg,true);
  leg(leadLeg,false);
  joint([[hx,hy],shoulder,neck],id==='flame'?13:11,cloth);
  bone(torso,[cx,cy],[hx,hy+1],id==='flame'?25:id==='ranger'?20:23,{tint:outfitTones[costume]});
  attach(hood,neck,id==='flame'?26:21,id==='ranger'?21:23,
    {anchor:[.54,.81],angle:fall?lean*.62:lean*.45,tint:scarf});
  arm(hand,false);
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
