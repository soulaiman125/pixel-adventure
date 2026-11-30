import { paintRig } from './painted-parts.js';

// Head, body, gear, motion family, base garment tint.
export const paintedEnemies = {
  slime:['slime',null,null,'gel'],
  brambleback:['bramble',null,null,'beetle','#5e7b45'],
  ice:['iceSlime',null,null,'gel'],
  fire:['fireSlime',null,null,'gel'],
  flying:['batHead','leather','batWing','wing','#5d526b'],
  bat:['batHead','leather','batWing','wing','#447351'],
  demon:['demon','stone','batWing','wing','#a64a43'],
  golem:['golemHead','stone','shield','heavy','#aa8c62'],
  shooter:['assassin','leather','crossbow','ground','#7e5742'],
  assassin:['assassin','lamellar','dagger','ground','#594a78'],
  knight:['knight','leather','shield','heavy','#687e95'],
  stalker:['mossHead','robes','dagger','ground','#477553'],
  charger:['boar','leather','katana','heavy','#a77e5a'],
  poison:['mossHead','chitin','crossbow','ground','#557f3c'],
  guard:['knight','lamellar','shield','heavy','#6c8765'],
  sentinel:['robot','titanPlate','spear','heavy','#5d7192'],
  robot:['robot','alloy','crossbow','heavy','#626b7f'],
  shadowRival:['assassin','lamellar','katana','ground','#594064'],
  ironGuardian:['knight','stone','shield','heavy','#be9b67'],
  nightHunter:['batHead','robes','batWing','wing','#61537e'],
  spectral:['specter','robes','katana','ground','#4d9389'],
  lantern:['lantern',null,null,'float','#ab763e'],
  phantomArcher:['specter','leather','bow','ground','#3f6c80'],
  coral:['coral','stone','shield','heavy','#51938f'],
  abyssStalker:['fish','chitin','dagger','ground','#5166a4'],
  tideCaster:['tide','robes','staff','ground','#358499'],
  harpy:['harpy','leather','featherWing','wing','#a58764'],
  skySentinel:['skyHelm','titanPlate','shield','heavy','#7994be'],
  stormWisp:['wisp',null,null,'float','#7caad6'],
  securityDrone:['drone',null,null,'float','#73408a'],
  cyberNinja:['cyberNinja','alloy','katana','ground','#964eaa'],
  shieldRobot:['robot','alloy','shield','heavy','#6654a8'],
  shadowKnight:['shadowKnight','imperial','shield','heavy','#7c467c'],
  voidHunter:['void','robes','dagger','ground','#ac4f84'],
  eclipseWraith:['specter','robes','featherWing','wing','#9d5575'],
};
const TAU=Math.PI*2;
const deadClips=new Set(['death','fall','defeat']);
const attackClips=new Set(['strike','lunge']);
const prepareClips=new Set(['prepare','windup','wind']);
const mechanical=new Set(['alloy','titanPlate']);
const organicArmor=new Set(['stone','chitin']);

export function paintEnemy(scene,ctx,ox,oy,w,h,id,clip,frame,count) {
  const [head,body,gear,family,tint]=paintedEnemies[id];
  const {layer,bone,bonePoint,limb,attach,joint,weapon}=paintRig(scene,ctx,ox,oy);
  const lining=organicArmor.has(body)
    ? {tone:'#35332b',highlight:'#615747'}
    : {tone:'#2d2839',highlight:'#504656'};
  const looping=clip==='patrol'||clip==='idle';
  const t=frame/Math.max(1,count-Number(!looping)), beat=t*TAU;
  const death=deadClips.has(clip), strike=attackClips.has(clip), prepare=prepareClips.has(clip);
  const hit=clip==='hurt'||clip==='hit'||clip==='evade';
  const busy=clip==='patrol'||clip==='run', airborne=clip==='air';
  const attack=strike?Math.sin(Math.PI*t):0;
  const lift=airborne?Math.sin(Math.PI*t)*h*.065:0;
  const recoil=hit?-Math.sin(Math.PI*t)*w*.12:0;
  const shrink=death?Math.max(.25,1-t*.76):1;
  const x=w*.5+attack*w*.063+recoil, floor=h-2-lift;
  const sit=prepare?h*.055*t:0;
  const bob=busy?Math.abs(Math.sin(beat))*h*.046:Math.sin(beat)*h*.024;
  const roll=death?t*.84:recoil*.08+(looping?Math.sin(beat)*.038:0);

  if(family==='beetle'){
    const crawl=busy?Math.sin(beat):0;
    const back=floor-h*.23*shrink+bob+sit;
    for(let i=0;i<3;i++){
      const stride=busy?Math.sin(beat+i*2.1):0;
      const root=[x+(i-1)*w*.17,back], foot=[root[0]+stride*w*.09,floor-Math.max(0,stride)*h*.08];
      joint([[x,back-h*.10],root,foot],w*.09,lining);
      bone('boot',root,foot,w*.13,
        {tint,crop:[.52,1],alpha:i===0?.77:.95});
    }
    layer(head,x,floor-h*.38*shrink+bob+sit,w*(.83+attack*.13),h*.72*shrink,
      {angle:roll+crawl*.033,tint});
    return;
  }
  if(family==='gel'||family==='float'){
    const floating=family==='float';
    const stretch=floating?0:Math.sin(beat)*.065+(airborne?lift/h:0);
    const breadth=w*(floating?.66:.84)*(1+attack*.16-stretch);
    const span=h*(floating?.73:.62)*shrink*(1+attack*.12+stretch);
    const cy=floor-span*.5+(floating?-h*.06:0)+bob+sit;
    layer(head,x,cy,breadth,span,{angle:roll+attack*.12,tint});
    return;
  }
  if(family==='wing'){
    const sweep=Math.sin(beat)*.58+(strike?attack*.42:0);
    const y=floor-h*.38+sit+(death?h*.18*t:0)-bob;
    const back=[x+w*.035,y+h*.025],front=[x-w*.075,y+h*.060];
    const chest=[x,y+h*.11],neck=[x+w*.11,y+h*.025];
    joint([back,chest,front],w*.16*shrink,lining);
    joint([chest,neck],w*.20*shrink,lining);
    attach(gear,back,w*.43,h*.67*shrink,{anchor:[.93,.46],angle:.27+sweep,flip:true,tint,alpha:.78});
    layer(body,chest[0],chest[1],w*.33,h*.53*shrink,{angle:roll,tint});
    attach(gear,front,w*.43,h*.70*shrink,{anchor:[.93,.46],angle:-.23-sweep,tint});
    attach(head,neck,w*.39,h*.46*shrink,{anchor:[.52,.73],angle:roll*.69+attack*.17,tint});
    return;
  }
  const heavy=family==='heavy';
  const sleeve=mechanical.has(body)?'alloyArm':organicArmor.has(body)?'stoneArm':'sleeve';
  const boot=mechanical.has(body)?'alloyBoot':organicArmor.has(body)?'stoneBoot':'boot';
  if(body==='robes'){
    const root=[x+w*.05,floor-h*.58*shrink+bob];
    attach('battleCloak',root,w*.45,h*.61*shrink,
      {anchor:[.55,.19],angle:.29+Math.sin(beat)*.09,tint,alpha:.83});
  }
  const hip=[x-w*.03,floor-h*.29*shrink+sit*.6];
  const shoulder=[x+w*.032+attack*w*.065,floor-h*.585*shrink+sit+bob];
  const idle=clip==='idle';
  const foot=busy?Math.sin(beat)*w*.12:attack*w*.12;
  for(const side of [1,-1]){
    const sole=[x+side*(w*.16+foot),floor+(idle?1.3:0)-(busy?Math.max(0,side*Math.sin(beat))*h*.12:0)];
    const root=[hip[0]+w*.08*side,hip[1]-1.3];
    const knee=[(root[0]+sole[0])/2+1,(root[1]+sole[1])/2];
    joint([hip,root],w*(heavy?.14:.10),lining);
    limb(boot,[root,knee,sole],w*(heavy?.27:.23),
      {jointRow:boot==='alloyBoot'?.33:.52,pivot:.39,flat:idle,alpha:side>0?.92:1,tint});
  }
  const leftShoulder=[shoulder[0]+w*.16,shoulder[1]+h*.055];
  const leftPalm=[x+w*(.34-attack*.1),floor-h*(.26+attack*.06)*shrink];
  const leftElbow=[(leftShoulder[0]+leftPalm[0])/2+w*.028,(leftShoulder[1]+leftPalm[1])/2];
  joint([shoulder,leftShoulder],w*.16,lining);
  limb(sleeve,[leftShoulder,leftElbow,leftPalm],w*(heavy?.22:.19),{jointRow:.51,flip:true,tint,alpha:.92});

  const neck=[shoulder[0]+w*.035,shoulder[1]-.8];
  joint([hip,shoulder,neck],w*(heavy?.32:.25),lining);
  const bodyWidth=w*(heavy?.61:.49);
  bone(body,shoulder,hip,bodyWidth,{tint});
  attach(head,neck,w*(heavy?.42:.36),h*.38*shrink,{anchor:[.55,.77],angle:roll+attack*.19,tint});
  const rightShoulder=bonePoint(shoulder,hip,bodyWidth,[.23,.23]);
  const rightPalm=idle?[x-w*.24,floor-h*.25]:[x+w*.23+attack*w*.1,shoulder[1]+h*.16];
  const rightElbow=[(rightShoulder[0]+rightPalm[0])/2-w*.036,(rightShoulder[1]+rightPalm[1])/2+h*.026];
  limb(sleeve,[rightShoulder,rightElbow,rightPalm],w*(heavy?.25:.23),{jointRow:.51,tint});
  if(gear==='shield'||gear==='bow'||gear==='crossbow'){
    const shield=gear==='shield';
    const anchor=shield?[.48,.49]:gear==='bow'?[.82,.52]:[.27,.65];
    attach(gear,rightPalm,w*(shield?.38:gear==='bow'?.28:.48),h*(shield?.5:gear==='bow'?.61:.36)*shrink,
      {anchor,angle:shield?-.15+attack*.2:-attack*.24,tint:shield?tint:null});
  } else if(gear)weapon(gear,rightPalm,
    [rightPalm[0]+w*(idle?-.21:.28+attack*.09),rightPalm[1]-h*(.35-attack*.38)],h*.16);

}
