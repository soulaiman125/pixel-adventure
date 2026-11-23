import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { browserScene, openStage } from './sprite-art-fixture.mjs';
import { LEVELS } from '../src/game/levels.js';

const base=process.env.PIXEL_TEST_URL ?? 'http://127.0.0.1:4197/';
const output=resolve(process.env.PIXEL_HAZARD_REPORT ?? 'artifacts/hazard-vfx');
const capture=process.env.PIXEL_CAPTURE!=='0';
const profile=process.env.PIXEL_HAZARD_PROFILE==='1';
const profileRefraction=process.env.PIXEL_HAZARD_PROFILE==='refraction';
const browser=await chromium.launch({channel:'msedge'});
const wanted=new Set((process.env.PIXEL_HAZARD_CASES??'').split(',').filter(Boolean));
const scenarios=[
  {name:'lava',stage:13,x:279,y:181},
  {name:'ice',stage:9,x:135,y:181},
  {name:'timber-ledge',stage:15,x:321,y:181},
  {name:'wood-trap',stage:24,x:1534,y:141},
  {name:'laser',stage:27,x:146,y:181},
  {name:'rising-lava',stage:28,x:1190,y:181},
].filter(scenario=>!wanted.size||wanted.has(scenario.name));
const report=[];
await mkdir(output,{recursive:true});

function encode(args, input) {
  const ffmpeg=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{
    windowsHide:true,stdio:[input?'pipe':'ignore','ignore','inherit'],
  });
  return new Promise((yes,no)=>{
    ffmpeg.on('error',no);
    ffmpeg.on('exit',code=>code===0?yes():no(new Error('FFmpeg exited '+code)));
    if(input){
      ffmpeg.stdin.on('error',no);
      ffmpeg.stdin.end(input);
    }
  });
}

async function record(page) {
  if(!capture) return async()=>{};
  const client=await page.context().newCDPSession(page);
  const frames=[];
  client.on('Page.screencastFrame',({data,metadata,sessionId})=>{
    if(Number.isFinite(metadata.timestamp)) frames.push({jpeg:Buffer.from(data,'base64'),time:metadata.timestamp});
    client.send('Page.screencastFrameAck',{sessionId}).catch(()=>{});
  });
  await client.send('Page.startScreencast',{format:'jpeg',quality:84,maxWidth:1230,maxHeight:820,everyNthFrame:2});
  return async name=>{
    await client.send('Page.stopScreencast');
    await client.detach();
    assert(frames.length>12,name+' must contain live browser frames');
    const fps=18,start=frames[0].time;
    const count=Math.round((frames.at(-1).time-start)*fps);
    let index=0;
    const sequence=Array.from({length:count+1},(_,i)=>{
      while(index+1<frames.length && frames[index+1].time<=start+i/fps) index++;
      return frames[index].jpeg;
    });
    const video=resolve(output,name+'.mp4');
    await encode(['-f','image2pipe','-vcodec','mjpeg','-r',String(fps),'-i','pipe:0',
      '-an','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',video],Buffer.concat(sequence));
    await encode(['-i',video,'-filter_complex_threads','1','-filter_complex',
      'fps=13,scale=870:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
      '-loop','0',resolve(output,name+'.gif')]);
  };
}

async function setup(base, scenario, mobile=false) {
  const page=await browserScene(browser,base,mobile
    ? {viewport:{width:844,height:390},isMobile:true,hasTouch:true}
    : {viewport:{width:1200,height:800}});
  await openStage(page,scenario.stage);
  await page.evaluate(({x,y})=>{
    const scene=window.artScene;
    // Frame each hazard for visual QA. The regular physics update triggers the effects.
    scene.player.body.reset(x,y);
    scene.moveCamera(1);
    const emit=scene.feedback.emitHazard;
    window.hazardEvents=[];
    if(emit) scene.feedback.emitHazard=(kind,x,y)=>{
      hazardEvents.push({kind,x,y,time:scene.elapsed});
      emit(kind,x,y);
    };
  },scenario);
  return page;
}

async function fpsFor(page, scenario, rate) {
  const client=await page.context().newCDPSession(page);
  if(rate>1) await client.send('Emulation.setCPUThrottlingRate',{rate});
  const done=page.evaluate(()=>new Promise(resolve=>{
    const frames=[]; let begin,last;
    function tick(time){
      begin??=time;
      if(last!==undefined) frames.push(time-last);
      last=time;
      if(time-begin<3600){requestAnimationFrame(tick);return;}
      frames.sort((a,b)=>a-b);
      resolve({ fps:+(frames.length*1000/(time-begin)).toFixed(1),
        p95:+frames[Math.floor((frames.length-1)*.95)].toFixed(1),
        long:frames.filter(ms=>ms>=50).length });
    }
    requestAnimationFrame(tick);
  }));
  // Exercise nearby actual input and keep the camera in the hazard group.
  await page.keyboard.press('Space',{delay:165});
  await page.keyboard.press('KeyC');
  await page.keyboard.press('KeyD',{delay:200});
  await page.keyboard.press('KeyA',{delay:200});
  if(scenario.name==='timber-ledge') {
    const ledge=LEVELS[scenario.stage-1].platforms.find(item=>item[3]==='crumble');
    await page.evaluate(([x,y,width])=>window.artScene.player.body.reset(x+width/2,y-24),ledge);
  }
  const result=await done;
  await client.detach();
  assert.deepEqual(page.artErrors,[],scenario.name);
  return result;
}

async function verifyRefraction(page) {
  const pixels = await page.evaluate(() => {
    const scene = window.artScene;
    const layer = scene.children.getByName('lava-heat-refraction');
    const camera = scene.cameras.main;
    const {renderer,canvas,context}=scene.game;
    const backdrop=scene.children.list.filter(item=>item.depth<=-7&&item.visible);
    function render(withHeat) {
      renderer.preRender();
      renderer.render(scene,withHeat?[...backdrop,layer]:backdrop,camera);
      renderer.postRender();
      return context.getImageData(0,0,canvas.width,canvas.height).data;
    }
    const before=render(false), after=render(true);
    const densityX=canvas.width/scene.scale.width, densityY=canvas.height/scene.scale.height;
    let inside = 0, outside = 0;
    for (let offset = 0; offset < before.length; offset += 4) {
      if (before[offset]===after[offset] && before[offset+1]===after[offset+1] && before[offset+2]===after[offset+2]) continue;
      const x=(offset/4)%canvas.width/densityX+camera.scrollX;
      const y=Math.floor(offset/4/canvas.width)/densityY+camera.scrollY;
      if (scene.lightRig.heatSources.some(pool=>x+1/densityX>pool.left&&x<pool.right&&
          y+1/densityY>pool.y-35&&y<pool.y)) inside++;
      else outside++;
    }
    return {inside, outside};
  });
  assert(pixels.inside > 100, 'Lava must displace the actual backdrop pixels');
  assert.equal(pixels.outside, 0, 'Heat distortion must stay above the lava');
  await page.emulateMedia({reducedMotion:'reduce'});
  const reduced = await page.evaluate(() => {
    const scene = window.artScene;
    const layer = scene.children.getByName('lava-heat-refraction');
    // Reduced motion should return before sampling or repainting the prior layers.
    let sampled = false;
    const ctx = {save(){}, setTransform(){}, translate(){}, restore(){}, getTransform(){sampled=true;}};
    layer.renderCanvas({currentContext:ctx}, layer, scene.cameras.main);
    return !sampled;
  });
  assert(reduced, 'Reduced motion must bypass lava distortion');
  await page.emulateMedia({reducedMotion:'no-preference'});
  return pixels;
}

async function evidence(scenario) {
  const page=await setup(base,scenario);
  const refraction=scenario.name==='lava' ? await verifyRefraction(page) : undefined;
  if(scenario.name==='laser'){
    await page.waitForFunction(()=>{
      const t=window.artScene.elapsed%3100;
      return t>=2350 && t<2650;
    });
  }else if(scenario.name==='ice'){
    await page.waitForFunction(()=>{
      const scene=window.artScene;
      const [, x]=scene.level.hazards.find(hazard=>hazard[0]==='icicle');
      const t=(scene.elapsed+x*11)%2700;
      return t>=2200 && t<2420;
    });
  }else if(scenario.name==='rising-lava'){
    await page.waitForFunction(()=>{
      const scene=window.artScene;
      const lava=scene.level.hazards.find(hazard=>hazard.kind==='risingLava');
      const t=(scene.elapsed+(lava.offset ?? (lava.x * 3) % 850))%3100;
      return t>=2420 && t<2680;
    });
  }else if(scenario.name==='wood-trap'){
    await page.waitForFunction(()=>{
      const scene=window.artScene;
      const trap=scene.level.hazards.find(hazard=>hazard.kind==='piston');
      const t=(scene.elapsed+trap.offset)%3100;
      return t>=2450 && t<2670;
    });
  }
  const stop=await record(page);
  if(scenario.name==='lava'){
    await page.waitForFunction(()=>hazardEvents.filter(e=>e.kind==='ember').length>=4);
    await page.keyboard.press('KeyD',{delay:65});
    await page.waitForTimeout(1700);
  }else if(scenario.name==='rising-lava'){
    await page.waitForFunction(()=>window.artScene.lightRig.heatSources.some(pool=>pool.power>.5&&pool.power<.8));
    await page.waitForFunction(()=>window.artScene.lightRig.heatSources.some(pool=>pool.power===1&&pool.y<=188));
    await page.waitForFunction(()=>window.artScene.lightRig.heatSources.every(pool=>pool.power<.2));
    await page.waitForTimeout(500);
  }else if(scenario.name==='ice'){
    const since=await page.evaluate(()=>window.artScene.elapsed);
    await page.waitForFunction(since=>['ice','frost'].every(kind=>
      hazardEvents.some(e=>e.kind===kind&&e.time>=since)),since);
    await page.waitForTimeout(1050);
  }else if(scenario.name==='timber-ledge'){
    const ledge=LEVELS[scenario.stage-1].platforms.find(item=>item[3]==='crumble');
    await page.waitForTimeout(500);
    await page.evaluate(([x,y,w])=>window.artScene.player.body.reset(x+w/2,y-24),ledge);
    await page.waitForFunction(()=>hazardEvents.some(e=>e.kind==='splinter'));
    await page.waitForTimeout(1420);
  }else if(scenario.name==='wood-trap'){
    const since=await page.evaluate(()=>window.artScene.elapsed);
    await page.waitForFunction(since=>hazardEvents.some(e=>e.kind==='splinter'&&e.x===1580&&e.time>=since),since);
    await page.waitForTimeout(970);
  }else{
    // Give one complete charge telegraph time to play, then test real beam contact.
    await page.waitForFunction(()=>{
      const t=window.artScene.elapsed%3100;
      return t>=90 && t<155;
    });
    await page.waitForFunction(()=>{
      const t=window.artScene.elapsed%3100;
      return t>=940 && t<1010;
    });
    await page.evaluate(()=>{
      const scene=window.artScene;
      const trap=scene.level.hazards[0];
      const x=trap.x+trap.dx*Math.sin(scene.elapsed/3100*Math.PI*2);
      scene.player.body.reset(x,162);
    });
    await page.waitForFunction(()=>hazardEvents.some(e=>e.kind==='laserHit'));
    await page.waitForFunction(()=>{
      const hit=hazardEvents.find(e=>e.kind==='laserHit');
      return window.artScene.elapsed>=hit.time+760;
    });
  }
  await stop(scenario.name);
  const events=await page.evaluate(()=>hazardEvents);
  assert.deepEqual(page.artErrors,[],scenario.name);
  console.log(JSON.stringify({clip:scenario.name,stage:scenario.stage,refraction,bursts:[...new Set(events.map(e=>e.kind))]}));
  report.push({scenario:scenario.name,stage:scenario.stage,refraction,events});
  await page.close();
}

try{
  if(profileRefraction){
    const scenario=scenarios.find(item=>item.name==='lava');
    assert(scenario, 'Select the lava scenario to profile refraction');
    for(const mobile of [false,true]){
      const page=await setup(base,scenario,mobile);
      for(const enabled of [false,true,true,false]){
        await page.evaluate(({enabled,x,y})=>{
          const scene=window.artScene;
          scene.children.getByName('lava-heat-refraction').setVisible(enabled);
          scene.player.body.reset(x,y);
          scene.moveCamera(1);
        },{...scenario,enabled});
        const result={mobile,enabled,...await fpsFor(page,scenario,mobile?4:1)};
        console.log(JSON.stringify(result));
        report.push(result);
      }
      await page.close();
    }
    await writeFile(resolve(output,'refraction-profile.json'),JSON.stringify(report,null,2)+'\n');
  }else if(profile){
    for(const scenario of scenarios){
      for(const mobile of [false,true]){
        const page=await setup(base,scenario,mobile);
        const result={stage:scenario.stage,scenario:scenario.name,mobile,...await fpsFor(page,scenario,mobile?4:1)};
        console.log(JSON.stringify(result));
        report.push(result);
        await page.close();
      }
    }
    await writeFile(resolve(output,'profile.json'),JSON.stringify(report,null,2)+'\n');
  }else{
    for(const scenario of scenarios) await evidence(scenario);
    await writeFile(resolve(output,'captured-events.json'),JSON.stringify(report,null,2)+'\n');
  }
}finally{
  await browser.close();
}
