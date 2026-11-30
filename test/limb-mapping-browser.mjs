import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { browserScene, openStage } from './sprite-art-fixture.mjs';

const base=process.env.PIXEL_TEST_URL ?? 'http://127.0.0.1:4198/';
const output=resolve(process.env.PIXEL_LIMB_REPORT ?? 'artifacts/limb-mapping');
const reference=process.argv.includes('--reference');
const cases=[
  {name:'shadow-ninja',stage:1,key:'shadow-ninja',clip:'idle0',zoom:2.7,depth:4.35,
    hands:[[45,55],[72,54]],feet:[[48,75],[68,75]]},
  {name:'assassin',stage:18,key:'campaign-castle-assassin',clip:'idle0',zoom:3.5,
    hands:[[11,26],[36,26]],feet:[[16,36],[30,36]]},
  {name:'eclipse-emperor',stage:60,key:'legends-boss-emperor',clip:'waiting0',zoom:1.95,
    hands:[[22,54],[78,50]],feet:[[27,65],[60,65]]},
];

await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'msedge'});
try {
  const records=[];
  for(const subject of cases){
    const page=await browserScene(browser,base,{viewport:{width:1440,height:900},deviceScaleFactor:2});
    await openStage(page,subject.stage);
    const probes=await page.evaluate(subject=>{
      const scene=window.artScene;
      const actor=scene.children.list.find(item=>item.texture?.key===subject.key&&
        (subject.depth===undefined||item.depth===subject.depth));
      if(!actor)throw Error('Sprite not found for '+subject.key);
      scene.scene.pause();
      actor.setVisible(true).setAlpha(1).setFlipX(false).setFrame(subject.clip);
      const camera=scene.cameras.main;
      camera.removeBounds();
      camera.setZoom(subject.zoom);
      camera.centerOn(actor.x,actor.y-actor.displayHeight*.51);
      window.reviewLimbActor=actor;

      const frame=actor.frame, size=frame.source.resolution;
      const sample=document.createElement('canvas');
      sample.width=frame.cutWidth; sample.height=frame.cutHeight;
      const ctx=sample.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(frame.source.image,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,0,0,frame.cutWidth,frame.cutHeight);
      const pixels=ctx.getImageData(0,0,sample.width,sample.height).data;
      const hits=([x,y])=>{
        let covered=0;
        for(let row=(y-2)*size;row<(y+2)*size;row++){
          for(let col=(x-2)*size;col<(x+2)*size;col++){
            if(pixels[(row*sample.width+col)*4+3]>=128)covered++;
          }
        }
        return +(covered/(16*size**2)).toFixed(2);
      };
      return {frame:frame.name,hands:subject.hands.map(hits),feet:subject.feet.map(hits)};
    },subject);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    if(!reference) {
      // These idle poses leave each glove and boot visible outside the plate above it.
      assert(probes.hands.every(value=>value>=.35),subject.name+' is missing a visible idle hand');
      assert(probes.feet.every(value=>value>=.35),subject.name+' is missing a visible idle foot');
      await page.waitForFunction(()=>artScene.game.canvas.height>=artScene.scale.height*2,null,{timeout:8500})
        .catch(error=>{if(error.name!=='TimeoutError')throw error;});
    }
    const clip=await page.evaluate(()=>{
      const scene=window.artScene, actor=window.reviewLimbActor;
      const camera=scene.cameras.main, view=camera.worldView;
      const area=scene.game.canvas.getBoundingClientRect();
      const scaleX=area.width/view.width,scaleY=area.height/view.height;
      const center=area.left+(actor.x-view.x)*scaleX;
      const sole=area.top+(actor.y-view.y)*scaleY;
      const width=actor.displayWidth*scaleX*.93,height=actor.displayHeight*scaleY;
      const x=Math.ceil(Math.max(area.left,center-width/2));
      const y=Math.ceil(Math.max(area.top,sole-height-10));
      return {x,y,width:Math.floor(Math.min(width,area.right-x)),height:Math.floor(Math.min(height+22,area.bottom-y))};
    });
    await page.screenshot({path:resolve(output,subject.name+'.png'),clip});
    assert.deepEqual(page.artErrors,[]);
    records.push({subject:subject.name,...probes});
    console.log(JSON.stringify(records.at(-1)));
    await page.close();
  }
  await writeFile(resolve(output,'idle-probes.json'),JSON.stringify(records,null,2)+'\n');
}finally{await browser.close();}
