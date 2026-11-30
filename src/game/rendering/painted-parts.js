import rects from './painted-parts.json' with { type: 'json' };
import { actorBiome, biomeLight } from './actor-art.js';

const parts = {
  ninja:['hood','lamellar','sleeve','boot','scarf','katana','flameHelm','frostHood','thunderHelm','rangerHood','bow','dagger'],
  classic:['slime','golemHead','knight','batHead','batWing','demon','mossHead','robot','leather','stone','shield','crossbow'],
  bosses:['emperor','queen','crown','titan','phantom','abyss','dragon','cyber','imperial','chitin','titanPlate','wyrmWing'],
  legends:['specter','lantern','coral','fish','harpy','featherWing','drone','cyberNinja','shadowKnight','void','robes','alloy'],
  variants:['bramble','iceSlime','fireSlime','assassin','boar','wisp','skyHelm','tide','spear','greatsword','chakram','staff'],
  ui:['health','throw','dash','charged','parry','cyclone','execution','coin','impactWarm','impactCool','death','halo'],
  wardrobe:['shadowCoat','flameCoat','frostCoat','thunderCoat','rangerCoat','stoneArm','stoneBoot','alloyArm','alloyBoot','dragonScales','battleCloak','lacquerArm'],
};

const address = new Map(Object.entries(parts).flatMap(([pack,list]) =>
  list.map((name,i)=>[name,[pack,rects[pack][i]]])));
const cached = new WeakMap();
const actKeys = Object.keys(parts);
const DESKTOP = { directory: '', scale: 1, density: 4, canvasBudget: 36 * 1024 * 1024 };
const MOBILE = { directory: 'mobile/', scale: .75, density: 3, canvasBudget: 20 * 1024 * 1024 };
const tiers = new WeakMap();

export function paintedSpriteTier(textures) {
  if (!tiers.has(textures)) {
    const handheld = location.protocol !== 'pixel:' && matchMedia('(pointer: coarse)').matches;
    tiers.set(textures, handheld ? MOBILE : DESKTOP);
  }
  return tiers.get(textures);
}

export function backdropAsset(scene, folder, name) {
  const { directory } = paintedSpriteTier(scene.textures);
  return import.meta.env.BASE_URL + folder + '/' + directory + name + '.webp';
}

export function preloadPaintedSprites(scene) {
  const { directory } = paintedSpriteTier(scene.textures);
  for(const name of actKeys){
    const key='painted-parts-'+name;
    if(!scene.textures.exists(key))
      scene.load.image(key,import.meta.env.BASE_URL+'sprites/painted/'+directory+name+'.webp');
  }
}

function tintedPart(textures,name,fill,light) {
  let cache=cached.get(textures);
  if(!cache){cache=new Map();cached.set(textures,cache);}
  const key=name+'|'+(fill??'')+'|'+light.join(',');
  if(cache.has(key))return cache.get(key);
  const [pack,[x,y,w,h]]=address.get(name);
  const source=textures.get('painted-parts-'+pack).getSourceImage();
  const { scale } = paintedSpriteTier(textures);
  const left = Math.round(x*scale), top = Math.round(y*scale);
  const image=document.createElement('canvas');
  image.width=Math.round((x+w)*scale)-left;
  image.height=Math.round((y+h)*scale)-top;
  const ctx=image.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,left,top,image.width,image.height,0,0,image.width,image.height);
  if(fill){
    ctx.globalCompositeOperation='source-atop';
    ctx.globalAlpha=.25;
    ctx.fillStyle=fill;
    ctx.fillRect(0,0,image.width,image.height);
  }
  if(!parts.ui.includes(name)){
    const filter=ctx.createLinearGradient(0,0,image.width*.86,image.height);
    filter.addColorStop(0,'rgba('+light.join(',')+',.19)');
    filter.addColorStop(.47,'rgba('+light.join(',')+',.035)');
    filter.addColorStop(1,'rgba(26,25,52,.14)');
    ctx.globalCompositeOperation='source-atop';
    ctx.globalAlpha=1;
    ctx.fillStyle=filter;
    ctx.fillRect(0,0,image.width,image.height);
  }
  while(cache.size>=192)cache.delete(cache.keys().next().value);
  cache.set(key,image);
  return image;
}

export function paintedPart(textures,name) {
  return tintedPart(textures,name,null,biomeLight.verdant);
}

export function paintedEffect(scene,part,depth) {
  const key='painted-fx-'+part;
  if(!scene.textures.exists(key))scene.textures.addImage(key,paintedPart(scene.textures,part));
  return scene.add.image(0,0,key).setDepth(depth).setVisible(false);
}

export function paintRig(scene,ctx,ox,oy) {
  const light=biomeLight[actorBiome(scene)]??biomeLight.verdant;
  function layer(part,x,y,w,h,{angle=0,flip=false,tint,alpha=1,crop=null}={}){
    const image=tintedPart(scene.textures,part,tint,light);
    const [top,bottom]=crop??[0,1];
    const sy=Math.floor(image.height*top), sh=Math.max(1,Math.floor(image.height*bottom)-sy);
    ctx.save();
    ctx.translate(ox+x,oy+y);
    if(angle)ctx.rotate(angle);
    if(flip)ctx.scale(-1,1);
    if(alpha!==1)ctx.globalAlpha*=alpha;
    ctx.drawImage(image,0,sy,image.width,sh,-w/2,-h/2,w,h);
    ctx.restore();
  }
  function bone(part,a,b,w,options={}){
    const dx=b[0]-a[0],dy=b[1]-a[1];
    layer(part,(a[0]+b[0])/2,(a[1]+b[1])/2,w,Math.hypot(dx,dy)+w*.39+1,
      {...options,angle:Math.atan2(dy,dx)-Math.PI/2});
  }
  function bonePoint(a,b,w,[u,v]) {
    const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.max(1,Math.hypot(dx,dy));
    const along=(v-.5)*(length+w*.39+1)/length;
    const across=(u-.5)*w/length;
    return [(a[0]+b[0])/2+along*dx+across*dy,(a[1]+b[1])/2+along*dy-across*dx];
  }
  // Both spans share the same texture row and cross-section at the joint.
  function limb(part,[root,bend,tip],width,{jointRow=.53,pivot=.47,flat=false,flip=false,tint,alpha=1}={}) {
    const image=tintedPart(scene.textures,part,tint,light);
    const dx=tip[0]-root[0],dy=tip[1]-root[1],length=Math.hypot(dx,dy);
    if (length<1) {
      bone(part,root,tip,width,{flip,tint,alpha});
      return;
    }
    const acrossX=flat?width:dy*width/length,acrossY=flat?0:-dx*width/length;
    const sign=flip?-1:1;
    const seam=Math.round(image.height*jointRow);
    function span(a,b,row,rows) {
      ctx.save();
      ctx.globalAlpha*=alpha;
      ctx.transform(sign*acrossX/image.width,sign*acrossY/image.width,(b[0]-a[0])/rows,(b[1]-a[1])/rows,
        ox+a[0]-sign*acrossX*pivot,oy+a[1]-sign*acrossY*pivot);
      ctx.drawImage(image,0,row,image.width,rows,0,0,image.width,rows);
      ctx.restore();
    }
    span(root,bend,0,seam);
    span(bend,tip,seam,image.height-seam);
  }
  // Anchor rotations to the attachment point in the painted cutout.
  function attach(part,[x,y],w,h,options={}) {
    const { anchor=[.5,.5], angle=0, flip=false }=options;
    const dx=(.5-anchor[0])*w*(flip?-1:1),dy=(.5-anchor[1])*h;
    const sine=Math.sin(angle),cosine=Math.cos(angle);
    layer(part,x+dx*cosine-dy*sine,y+dx*sine+dy*cosine,w,h,options);
  }
  // Cloth, fur and joint lining remain visible between the overlapping plates.
  function joint([start,...points],width,{tone='#343043',highlight='#625569',alpha=1}={}) {
    ctx.save();
    ctx.translate(ox,oy);
    ctx.globalAlpha*=alpha;
    ctx.lineJoin='round';
    ctx.lineCap='round';
    const [x,y]=start;
    const shade=ctx.createLinearGradient(x-width*.5,y-width*.5,x+width*.6,y+width*.8);
    shade.addColorStop(0,highlight);
    shade.addColorStop(.55,tone);
    shade.addColorStop(1,'#191824');
    ctx.beginPath();
    ctx.moveTo(x,y);
    for(const [px,py] of points)ctx.lineTo(px,py);
    ctx.strokeStyle=shade;
    ctx.lineWidth=width;
    ctx.stroke();
    ctx.restore();
  }
  function weapon(part,a,b,h,options={}){
    const dx=b[0]-a[0],dy=b[1]-a[1],span=Math.max(5,Math.hypot(dx,dy));
    const angle=Math.atan2(dy,dx), grip=part==='spear'||part==='staff'?.09:.16;
    if (part==='staff'||part==='spear') {
      // Keep the narrow painted shaft legible down to the logical playfield size.
      joint([a,[a[0]+dx*.83,a[1]+dy*.83]],Math.max(1.45,h*.16),
        {tone:'#564254',highlight:'#8a6c56',alpha:options.alpha??1});
    }
    attach(part,a,span,h,{...options,anchor:[options.anchor??grip,.54],angle});
  }
  return {layer,bone,bonePoint,limb,attach,joint,weapon};
}
