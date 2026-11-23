import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { browserScene, openStage } from './sprite-art-fixture.mjs';
import { HEROES } from '../src/game/legends-heroes.js';
import { LEVELS } from '../src/game/levels.js';

const url = process.env.PIXEL_TEST_URL ?? 'http://127.0.0.1:4194/';
const folder = resolve(process.env.PIXEL_COMPOSITION_REPORT ?? 'artifacts/composition');
const baseline = process.argv.includes('--baseline');
const focus = process.argv.find(argument => argument.startsWith('--focus='))?.slice(8);
const representative = process.argv.includes('--representative');
const browser = await chromium.launch({channel:'msedge'});
await mkdir(folder, {recursive:true});
try {
  const page = await browserScene(browser,url);
  await openStage(page,1);
  const enemies = [...new Set(LEVELS.flatMap(stage => stage.enemies.map(enemy => enemy[3] ?? 'slime')))];
  const bosses = LEVELS.filter(stage => stage.boss).map(stage => [stage.boss.kind, stage.realm ?? stage.theme]);
  const skins = {
    shadow:['scout','ember','frost','storm','jade','plum','dawn','silver'],
    flame:['scout','silver'], frost:['scout','silver'], thunder:['scout','silver'], ranger:['scout','silver'],
  };
  const result = await page.evaluate(async ({enemies, bosses, heroes, skins, baseline, focus, representative}) => {
    const scene = window.artScene, {textures} = scene;
    const {loadShadowArt} = await import('/src/game/shadow-art.js');
    const {paintedAtlas,expandedClips} = await import('/src/game/rendering/painted-atlas.js');
    const {paintEnemy} = await import('/src/game/rendering/painted-enemy.js');
    const {paintBoss} = await import('/src/game/rendering/painted-boss.js');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    const checks = [], images = {};
    function measure(frame) {
      const width = frame.realWidth, height = frame.realHeight, size = width * height;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.clearRect(0,0,width,height);
      ctx.drawImage(frame.source.image,0,0,width,height);
      const rgba = ctx.getImageData(0,0,width,height).data;
      const alpha = new Uint8Array(size);
      let total = 0;
      for (let i=0;i<size;i++) if (rgba[i*4+3]>=112) { alpha[i]=1; total++; }
      const queue = new Int32Array(size);
      let largest = 0;
      const pieces = [];
      for (let i=0;i<size;i++) {
        if (!alpha[i]) continue;
        let head=0, tail=1, left=width, right=0, top=height, bottom=0;
        queue[0]=i; alpha[i]=0;
        while(head<tail) {
          const pos=queue[head++], x=pos%width, y=Math.floor(pos/width);
          left=Math.min(left,x); right=Math.max(right,x);
          top=Math.min(top,y); bottom=Math.max(bottom,y);
          for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++) {
            if(x+dx<0||x+dx>=width||y+dy<0||y+dy>=height)continue;
            const next=pos+dx+dy*width;
            if(!alpha[next])continue;
            queue[tail++]=next; alpha[next]=0;
          }
        }
        if (tail>=3) pieces.push({area:tail,box:[left,top,right,bottom]});
        largest=Math.max(largest,tail);
      }
      return {ratio:total?largest/total:0,total,pieces};
    }
    function inspect(group,key,texture,example) {
      let worst, frames=0;
      for(const [clip,count] of Object.entries(texture.paintedClips)) {
        const selected=representative ? [...new Set([0,Math.floor(count/2),count-1])] : Array.from({length:count},(_,i)=>i);
        for(const n of selected) {
          const name=clip+n;
          const frame=texture.get(name);
          const data={name,...measure(frame)};
          if(!worst||data.ratio<worst.ratio)worst=data;
          frames++;
        }
      }
      checks.push({group,key,frames,worst});
      if (!example) return;
      for (const name of new Set([example,worst.name])) {
        const sample=texture.get(name);
        const image=document.createElement('canvas');
        image.width=sample.cutWidth; image.height=sample.cutHeight;
        image.getContext('2d').drawImage(sample.source.image,0,0);
        images[key+'-'+name]=image.toDataURL('image/png').split(',')[1];
      }
    }
    for(const id of heroes) for(const alternate of [false,true]) for(const skin of skins[id]) {
      if(baseline&&skin!=='scout')continue;
      const variant=id+'-'+Number(alternate)+'-'+skin;
      if(focus&&focus!==variant)continue;
      const key=loadShadowArt(scene,skin,{id,alternate});
      inspect('hero',variant,textures.get(key),focus||id==='shadow'&&!alternate&&skin==='scout'?'run5':null);
    }
    const loops=new Set(['idle','patrol']);
    const enemyClips=expandedClips({idle:5,patrol:8,air:4,prepare:4,strike:4,hurt:3,death:5},loops);
    for(const id of [...enemies,'brambleback','shadowRival','ironGuardian','nightHunter']) {
      if(focus&&focus!==id)continue;
      const [width,height]=id==='brambleback'?[42,29]:[44,40];
      const key='composition-check-'+id;
      const texture=paintedAtlas(scene,key,width,height,enemyClips,(ctx,x,y,clip,n,count,palette)=>
        paintEnemy(palette,ctx,x,y,width,height,id,clip,n,count));
      inspect('enemy',id,texture,['brambleback','golem','harpy','robot'].includes(id)?'strike3':null);
    }
    const bossClips=expandedClips({waiting:3,warn:4,attack:4,open:3,hurt:3,defeated:4},new Set(['waiting']));
    for(const [id,biome] of bosses) {
      if(focus&&focus!==id)continue;
      const [width,height]=id==='queen'||id==='crown'?[80,88]:id==='titan'?[96,82]:[96,73];
      const key='composition-boss-'+id;
      const texture=paintedAtlas({textures,level:{theme:biome}},key,width,height,bossClips,(ctx,x,y,clip,n,count,palette)=>
        paintBoss(palette,ctx,x,y,width,height,id,clip,n,count));
      inspect('boss',id,texture,['emperor','dragon','titan'].includes(id)?'attack3':null);
    }
    return {checks,images};
  },{enemies,bosses,heroes:Object.keys(HEROES),skins,baseline,focus,representative});
  for(const [name,png] of Object.entries(result.images))await writeFile(resolve(folder,name+'.png'),Buffer.from(png,'base64'));
  await writeFile(resolve(folder,'composition.json'),JSON.stringify(result.checks,null,2)+'\n');
  assert.deepEqual(page.artErrors,[]);
  console.log(JSON.stringify({
    roster:result.checks.length, frames:result.checks.reduce((total,entry)=>total+entry.frames,0),
    worst:result.checks.slice().sort((a,b)=>a.worst.ratio-b.worst.ratio).slice(0,16),
  }));
}finally{await browser.close();}
