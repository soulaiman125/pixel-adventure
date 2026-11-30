import { paintRig } from './painted-parts.js';

export const paintedBosses={
  crown:['crown','imperial','katana','#887cad'],
  queen:['queen','chitin','dagger','#62914b'],
  titan:['titan','titanPlate','staff','#437c9b'],
  phantom:['phantom','robes','katana','#75a69d'],
  abyss:['abyss','titanPlate','shield','#5b9886'],
  dragon:['dragon','chitin','wyrmWing','#a68bc8'],
  cyber:['cyber','alloy','spear','#9565bc'],
  emperor:['emperor','imperial','greatsword','#9c4258'],
};
const cycles=new Set(['idle','waiting','open']);
const windClips=new Set(['wind','warn']);
const attackClips=new Set(['strike','attack','wave','bolts','impact']);

export function paintBoss(scene,ctx,ox,oy,w,h,id,clip,frame,count) {
  const [head,body,gear,tint]=paintedBosses[id];
  const {bone,limb,attach,joint,weapon}=paintRig(scene,ctx,ox,oy);
  const cycle=cycles.has(clip);
  const t=frame/Math.max(1,count-Number(!cycle));
  const hit=clip==='hurt',death=clip==='death'||clip==='defeat'||clip==='defeated';
  const warning=windClips.has(clip),attack=attackClips.has(clip),heavy=id==='titan'||id==='abyss';
  const swing=attack?Math.sin(Math.PI*t):0, throwback=warning?Math.sin(Math.PI*t)*.10:0;
  const stagger=hit?Math.sin(Math.PI*t)*.11:0;
  const settle=clip==='open'?.06:0;
  const pulse=cycle?Math.sin(Math.PI*2*t)*.025:0;
  const x=w*(.47+swing*.065-throwback-stagger);
  const y=h*(.42+pulse+settle);
  const turn=swing*.22-stagger*1.45-throwback*.90;
  const lining=heavy
    ? {tone:'#252532',highlight:'#4a454f'}
    : {tone:'#302531',highlight:'#52404a'};
  ctx.save();
  if(death) {
    const progress=t*t*(3-2*t);
    const pivotX=ox+w*.48,pivotY=oy+h*.93;
    ctx.translate(pivotX,pivotY);
    ctx.rotate(progress*.84);
    ctx.scale(1-progress*.17,1-progress*.43);
    ctx.translate(-pivotX,-pivotY);
  }

  if(id==='dragon'){
    const root=[x-w*.085,y+h*.17], neck=[x+w*.11,y+h*(.09-swing*.04)];
    const wing=[root[0]-w*.036,root[1]-h*.07];
    const flap=cycle?pulse*7:turn*.7+swing*.32;
    joint([root,wing,neck],w*.17,lining);
    attach('wyrmWing',wing,w*.45,h*.57,{anchor:[.92,.38],angle:-.36+flap,flip:true,tint,alpha:.78});
    bone('dragonScales',[x-w*.22,y+h*.25],neck,w*.33,{tint});
    attach('wyrmWing',wing,w*.43,h*.62,{anchor:[.92,.38],angle:.14-flap,tint});
    attach(head,neck,w*.46,h*.55,{anchor:[.30,.81],angle:turn});
    ctx.restore();
    return;
  }

  const hip=[x-w*.04,y+h*.24];
  const resting=clip==='waiting'||clip==='idle';
  const soleY=resting?h-1:h*.95;
  const leftFoot=[x+w*(.15+swing*.07),soleY],rightFoot=[x-w*.21,soleY];
  const shoulder=[x+w*.06,y-h*.01];
  const metal=heavy||id==='cyber';
  const boot=metal?'alloyBoot':'boot';
  const sleeve=metal?'alloyArm':id==='emperor'||id==='crown'?'lacquerArm':'sleeve';
  if(id==='phantom'||id==='emperor') {
    const cape=id==='emperor'?'scarf':'battleCloak';
    attach(cape,[x-w*.10,y+h*.065],w*.35,h*.40,
      {anchor:id==='emperor'?[.9,.24]:[.55,.21],angle:.28+turn+pulse*5,tint,alpha:.91});
  }
  if(id==='queen'){
    const wing=[x-w*.09,y+h*.15];
    joint([wing,shoulder],w*.15,lining);
    attach('wyrmWing',wing,w*.47,h*.58,{anchor:[.92,.38],angle:-.30-turn-swing*.25,tint,alpha:.90});
    attach('wyrmWing',[x+w*.07,y+h*.12],w*.40,h*.56,{anchor:[.92,.38],angle:.18+turn,flip:true,tint,alpha:.72});
  } else {
    const leftHip=[hip[0]+w*.085,hip[1]], rightHip=[hip[0]-w*.085,hip[1]];
    for(const [root,sole,alpha] of [[leftHip,leftFoot,.92],[rightHip,rightFoot,1]]) {
      const knee=[(root[0]+sole[0])/2+w*.023,(root[1]+sole[1])/2];
      joint([hip,root],w*(heavy?.105:.078),lining);
      limb(boot,[root,knee,sole],w*(heavy?.22:.18),
        {jointRow:boot==='alloyBoot'?.33:.52,pivot:.39,flat:resting,tint,alpha});
    }
  }
  const bodyW=w*(heavy?.59:id==='queen'?.47:.54);
  const bodyH=h*(id==='queen'?.57:heavy?.54:.48);
  const neck=[x+w*.063,y-h*.035];
  const leftShoulder=[x+w*.21,y+h*.05];
  const leftPalm=[x+w*(.35-swing*.064),y+h*(.31+swing*.08)];
  const leftElbow=[(leftShoulder[0]+leftPalm[0])/2+w*.045,(leftShoulder[1]+leftPalm[1])/2];
  const rightShoulder=[x-w*.145,y+h*.086];
  const rightPalm=resting?[x-w*.235,y+h*.37]:[x+w*(.22+swing*.09),y+h*(.21+throwback-swing*.12)];
  const rightElbow=[(rightShoulder[0]+rightPalm[0])/2-w*.048,(rightShoulder[1]+rightPalm[1])/2+h*.036];
  joint([hip,shoulder],w*.19,lining);
  joint([shoulder,neck],w*.12,lining);
  joint([shoulder,leftShoulder],w*.11,lining);
  limb(sleeve,[leftShoulder,leftElbow,leftPalm],w*(heavy?.19:.16),{jointRow:.51,tint,flip:true,alpha:.92});
  attach(body,[x+w*.02,y+h*.06],bodyW,bodyH,{anchor:[.5,.23],angle:turn*.72,tint});
  const skullW=w*(id==='queen'?.40:heavy?.35:.36),skullH=h*(heavy?.40:.46);
  attach(head,neck,skullW,skullH,{anchor:[.55,.79],angle:turn});
  limb(sleeve,[rightShoulder,rightElbow,rightPalm],w*(heavy?.19:.17),{jointRow:.51,tint});
  if(gear==='shield')attach(gear,rightPalm,w*.32,h*.49,{anchor:[.48,.49],angle:.11+turn,tint});
  else {
    const length=w*(id==='emperor'?.34:id==='cyber'?.32:.29);
    const point=[rightPalm[0]+length*(swing>.5?.54:-.49),rightPalm[1]-h*(resting?.11:.19+swing*.25)];
    weapon(gear,rightPalm,point,h*(id==='emperor'?.19:.135),{anchor:.17});
  }
  ctx.restore();
}
