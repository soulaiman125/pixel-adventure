import { flowSurface } from './flow-materials.js';
import { makeCanvas } from './lighting.js';
import { canvasLayer } from './projected-shadows.js';

const TILE = 144;
const PALETTES = {
  lava: ['#ffad43','#a03929','#431627','#ffcd70','#ff622c'],
  poison: ['#a1c744','#49632b','#263735','#dcf79b','#69ad5c'],
};
const assets = new WeakMap();
const HEAT_HEIGHT = 35;
const HEAT_MARGIN = 4;

function paintBackdropStrip(brush, layers, camera, left, top, right, bottom, scaleX, scaleY) {
  brush.resetTransform();
  brush.clearRect(0, 0, brush.canvas.width, brush.canvas.height);
  brush.setTransform(scaleX, 0, 0, scaleY, -left * scaleX, -top * scaleY);
  for (const layer of layers) {
    if (!layer.visible || !layer.alpha) continue;
    const { frame } = layer;
    const originX = layer.x + camera.scrollX + (frame.x - layer.displayOriginX) * layer.scaleX;
    const originY = layer.y + camera.scrollY + (frame.y - layer.displayOriginY) * layer.scaleY;
    const sourceX = frame.source.resolution / layer.scaleX;
    const sourceY = frame.source.resolution / layer.scaleY;
    const x = Math.max(left, originX), y = Math.max(top, originY);
    const width = Math.min(right, originX + frame.cutWidth / sourceX) - x;
    const height = Math.min(bottom, originY + frame.cutHeight / sourceY) - y;
    if (width <= 0 || height <= 0) continue;
    brush.globalAlpha = layer.alpha;
    brush.drawImage(frame.source.image,
      frame.canvasData.x + (x - originX) * sourceX, frame.canvasData.y + (y - originY) * sourceY,
      width * sourceX, height * sourceY, x, y, width, height);
  }
}

export function addLavaRefraction(scene) {
  const sources = scene.lightRig.heatSources;
  if (!sources.length) return;

  const layers = scene.children.list.filter(layer =>
    layer.depth <= -7 && layer.scrollFactorX === 0 && layer.scrollFactorY === 0 &&
    (layer.type === 'Image' || layer.type === 'TileSprite')).sort((a, b) => a.depth - b.depth);
  if (!layers.length) return;

  const sample = makeCanvas(480, 56);
  const brush = sample.getContext('2d');
  const handheld = matchMedia('(pointer: coarse)').matches;
  const visible = [];
  const snapshot = {time:-Infinity};

  canvasLayer(scene, -6.9, (ctx, camera) => {
    if (scene.ui.reduceMotion) return;
    const { a, b, c, d, e, f } = ctx.getTransform();
    // Camera shake can translate the sample. Leave the haze in place during camera rotation.
    if (Math.abs(b) > .001 || Math.abs(c) > .001 || a <= 0 || d <= 0) return;
    const left = Math.max(camera.scrollX, -e / a);
    const right = Math.min(camera.scrollX + camera.width, (ctx.canvas.width - e) / a);
    const top = Math.max(camera.scrollY, -f / d);
    const bottom = Math.min(camera.scrollY + camera.height, (ctx.canvas.height - f) / d);
    let minX = right, maxX = left, minY = bottom, maxY = top;
    visible.length = 0;

    for (const source of sources) {
      if (source.power <= .2 || source.right <= left || source.left >= right ||
          source.y - HEAT_HEIGHT >= bottom || source.y <= top) continue;
      minX = Math.min(minX, Math.max(left, source.left - HEAT_MARGIN));
      maxX = Math.max(maxX, Math.min(right, source.right + HEAT_MARGIN));
      minY = Math.min(minY, Math.max(top, source.y - HEAT_HEIGHT));
      maxY = Math.max(maxY, Math.min(bottom, source.y));
      visible.push(source);
    }
    if (!visible.length) return;

    const time = scene.elapsed;
    const compact = handheld || a < 1.5;
    const interval = compact ? 72 : 44;
    if (time - snapshot.time >= interval || snapshot.width !== ctx.canvas.width || snapshot.height !== ctx.canvas.height ||
        Math.abs(snapshot.left - left) > 8 || Math.abs(snapshot.top - top) > 8) {
      const width = maxX - minX;
      const height = maxY - minY;
      const sampleWidth = Math.min(sample.width, Math.ceil(width * a));
      const sampleHeight = Math.min(sample.height, Math.ceil(height * d));
      // Sample the actual backdrop textures without copying the live Canvas.
      paintBackdropStrip(brush, layers, camera, minX, minY, maxX, maxY, sampleWidth / width, sampleHeight / height);
      Object.assign(snapshot, {time, left, top, minX, maxX, minY, maxY,
        scaleX:sampleWidth / width, scaleY:sampleHeight / height,
        width:ctx.canvas.width, height:ctx.canvas.height});
    }
    const bands = compact ? 5 : 8;
    ctx.imageSmoothingEnabled = true;

    for (const source of visible) {
      const start = Math.max(left + HEAT_MARGIN, snapshot.minX + HEAT_MARGIN, source.left);
      const end = Math.min(right - HEAT_MARGIN, snapshot.maxX - HEAT_MARGIN, source.right);
      if (end - start < 2) continue;
      for (let index = 0; index < bands; index++) {
        const fraction = index / bands;
        const y = Math.max(top, snapshot.minY, source.y - HEAT_HEIGHT * (1 - fraction));
        const bandHeight = Math.min(bottom, snapshot.maxY, source.y - HEAT_HEIGHT * (1 - (index + 1) / bands)) - y;
        if (bandHeight <= 0) continue;
        const wave = Math.sin(y * .54 + time * .011) + .35 * Math.sin(y * .23 + time * .018);
        const offset = wave * (1.2 + fraction) * source.power;
        ctx.globalAlpha = (.10 + fraction * .54) * source.power;
        ctx.drawImage(sample,
          (start + offset - snapshot.minX) * snapshot.scaleX, (y - snapshot.minY) * snapshot.scaleY,
          (end - start) * snapshot.scaleX, bandHeight * snapshot.scaleY,
          start, y, end - start, bandHeight);
      }
    }
  }).setName('lava-heat-refraction');
}

function liquidTiles(textures, kind) {
  if (!assets.has(textures)) assets.set(textures,new Map());
  const cache = assets.get(textures);
  if (cache.has(kind)) return cache.get(kind);
  const [bright,medium,dark,shine,glow] = PALETTES[kind];
  const base = makeCanvas(TILE,34), brush = base.getContext('2d');
  const shade = brush.createLinearGradient(0,0,0,34);
  shade.addColorStop(0,bright);
  shade.addColorStop(.15,medium);
  shade.addColorStop(1,dark);
  brush.fillStyle = shade;
  brush.fillRect(0,0,TILE,34);
  for (let row=0;row<8;row++) {
    brush.beginPath();
    for (let x=0;x<=TILE;x+=3) {
      const a=x/TILE*Math.PI*2;
      const y=4+row*4+2*Math.sin(a*(1+row%3)+row*.74)+.85*Math.sin(a*5-row*.9);
      if (x===0) brush.moveTo(x,y);
      else brush.lineTo(x,y);
    }
    brush.strokeStyle = row%3===0 ? shine : glow;
    brush.globalAlpha = .26+row%2*.11;
    brush.lineWidth = row%3===0 ? .65 : 1.6;
    brush.stroke();
  }
  brush.globalAlpha=1;
  for (let i=0;i<20;i++) {
    const x=(i*43+13)%TILE, y=3+(i*17)%30;
    brush.fillStyle=i%3?bright:dark;
    brush.globalAlpha=.23;
    brush.beginPath();
    brush.ellipse(x,y,3+i%6,1+i%2*.2,.12,0,Math.PI*2);
    brush.fill();
  }
  const halo=makeCanvas(64,46), wash=halo.getContext('2d');
  const falloff=wash.createRadialGradient(32,44,0,32,44,43);
  falloff.addColorStop(0,glow);
  falloff.addColorStop(.28,glow);
  falloff.addColorStop(1,'transparent');
  wash.fillStyle=falloff;
  wash.fillRect(0,0,64,46);
  const material={base,halo,bright,shine,dark,surface:textures.get('surface-materials').getSourceImage()};
  cache.set(kind,material);
  return material;
}

export function addLiquidArt(scene, kind, depth, left, width) {
  const state={top:0,height:30,time:0,phase:'idle',warning:0};
  const heat={left,right:left+width,y:0,power:0};
  if (kind==='lava') scene.lightRig?.heatSources.push(heat);
  let nextEmber=0;
  const art=canvasLayer(scene,depth,(ctx,camera)=>{
    const right=left+width;
    const first=Math.max(left, camera.scrollX-4);
    const last=Math.min(right, camera.scrollX+camera.width+4);
    if (first>=last) return;
    const {base,halo,bright,shine,dark,surface}=liquidTiles(scene.textures,kind);
    const {top,height,phase,warning}=state;
    const mobileLow=scene.game.canvas.height<=220;
    const reduced=scene.ui.reduceMotion;
    const time=reduced?0:state.time;
    const strength=phase==='active'?1:phase==='warning'?.39+warning*.46:.31;
    ctx.imageSmoothingEnabled=true;
    ctx.globalAlpha=(kind==='lava'?.43:.19)*strength;
    ctx.drawImage(halo,first-14,top-39,last-first+28,44);
    if (!reduced && kind==='lava') {
      // Wisps make the rising heat visible against low-contrast scenery.
      const stride=mobileLow?44:30;
      for (let x=first+8;x<=last-4;x+=stride) {
        const drift=((time*.031+x*.67)%29)/29;
        const sway=Math.sin(time*.007+x*.32+drift*4)*4;
        ctx.globalAlpha=.18*strength*(1-drift);
        ctx.drawImage(halo,x+sway,top-11-drift*30,12+drift*9,16);
      }
    }
    ctx.globalAlpha=1;
    const ripple=x=>Math.sin((x-time*.04)*.16)*.85+Math.sin((x-time*.027)*.09)*1.05;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(first,top+ripple(first));
    for (let x=first+6;x<last;x+=6) ctx.lineTo(x,top+ripple(x));
    ctx.lineTo(last,top+ripple(last));
    ctx.lineTo(last,top+height);
    ctx.lineTo(first,top+height);
    ctx.closePath();
    ctx.clip();
    const flow=(time*(kind==='lava'?.046:.028))%TILE;
    const start=left+flow+Math.floor((first-left-flow)/TILE)*TILE;
    for (let x=start;x<last;x+=TILE) ctx.drawImage(base,x,top-2,TILE,height+4);
    // Keep the bright moving boundary readable above the darker basalt or duckweed.
    ctx.globalAlpha = kind === 'lava' ? .94 : .83;
    flowSurface(ctx, surface, kind === 'lava' ? 'lava' : 'marsh', first, last,
      top - 2, height + 4, time, kind === 'lava' ? .013 : .006);
    if (strength<1) {
      ctx.fillStyle=dark;
      ctx.globalAlpha=1-strength;
      ctx.fillRect(first,top-2,last-first,height+2);
    }
    ctx.globalAlpha=.89*strength;
    ctx.strokeStyle=bright;
    ctx.lineWidth=kind==='lava'?1.25:1.65;
    ctx.beginPath();
    for (let x=first;x<last+6;x+=6) ctx.lineTo(Math.min(last,x),top+ripple(x)+1);
    ctx.stroke();
    ctx.strokeStyle=shine;
    ctx.lineWidth=.9;
    for (let x=start+((time*.023)%19);x<last;x+=19) {
      if (x<first) continue;
      ctx.beginPath();
      ctx.moveTo(x,top+ripple(x)+1);
      ctx.lineTo(Math.min(last,x+6),top+ripple(x+6)+1);
      ctx.stroke();
    }
    if (kind==='poison' && !reduced) {
      for (let x=first+7;x<last;x+=19) {
        const life=((time*.0021+x*.17)%1);
        ctx.globalAlpha=(1-life)*.55;
        ctx.beginPath();
        ctx.arc(x+2*Math.sin(time*.005+x),top+height*(.88-life*.75),.7+life*2,0,Math.PI*2);
        ctx.stroke();
      }
    }
    ctx.restore();
  });
  art.setName(kind==='lava'?'lava-current':'poison-current');
  return (time,top,height,phase='active',warning=0)=>{
    Object.assign(state,{top,height,time,phase,warning});
    heat.y=top;
    heat.power=phase==='active'?1:phase==='warning'?.45+warning*.35:.19;
    const player=scene.player.x;
    if (kind==='lava' && time>=nextEmber && player>=left-120 && player<=left+width+120) {
      nextEmber=time+255;
      const drift=.13+((Math.sin(time*.0031+left)*.5+.5)*.74);
      scene.feedback?.emitHazard('ember',left+width*drift,top);
    }
  };
}
