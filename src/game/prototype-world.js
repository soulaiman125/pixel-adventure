import { backdropAsset } from './rendering/painted-parts.js';
import { paintCoin } from './rendering/world-materials.js';
import { lightProp } from './rendering/light-rig.js';
import { VIEW_HEIGHT } from './level-one.js';
import { actorAtlas, pixelPen } from './prototype-sprites.js';

export const isVerdantPrototype = level => level?.name === 'Verdant Hills';

export function preloadPrototype(scene) {
  for (const [name, file] of [['field-valley','verdant-valley'], ['field-hall','titan-hall']]) {
    if (!scene.textures.exists(name)) scene.load.image(name, backdropAsset(scene, 'prototype', file));
  }
  if (!scene.textures.exists('verdant-river')) {
    scene.load.spritesheet('verdant-river', import.meta.env.BASE_URL + 'prototype/verdant-river.webp',
      { frameWidth: 248, frameHeight: 74 });
  }
  if (!scene.textures.exists('verdant-trees')) {
    scene.load.spritesheet('verdant-trees', import.meta.env.BASE_URL + 'prototype/verdant-trees.webp',
      { frameWidth: 192, frameHeight: 256 });
  }
}

function seeded(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

export function createValley(scene) {
  if (!scene.textures.exists('field-valley')) return null;
  const vista = scene.add.image(0, 0, 'field-valley').setOrigin(0).setScrollFactor(0).setDepth(-12);
  // The transparent animation follows the painted riverbanks in the 1536×1024 master.
  const river = scene.add.image(0, 0, 'verdant-river', 0)
    .setName('valley-river').setOrigin(0).setScrollFactor(0).setDepth(-11.9);
  const key = 'verdant-grove-strip';
  const period = 875;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, period * 2, 144);
    const ctx = texture.context;
    const trees = scene.textures.get('verdant-trees').getSourceImage();
    const seed = seeded(91);
    // Paint the repeating treeline once. Camera movement only scrolls the strip.
    ctx.scale(2, 2);
    for (let i = 0; i < 38; i++) {
      const x = i * 23 + Math.floor(seed() * 17);
      const foot = 65 + seed() * 8;
      const height = 27 + seed() * 29;
      const width = height * .75;
      for (const offset of [-period, 0, period]) {
        ctx.drawImage(trees, (i % 3) * 192, 0, 192, 256, x + offset - width / 2, foot - height, width, height);
      }
    }
    texture.refresh();
  }
  const mid = scene.add.tileSprite(0, VIEW_HEIGHT - 72, scene.scale.width, 72, key)
    .setOrigin(0).setScrollFactor(0).setDepth(-10).setAlpha(.77).setTileScale(.5);
  let span = 0;
  let drift = -1;
  return {
    layers: [{ image: vista }],
    resize() {
      span = Math.max(scene.scale.width + 92, 350);
      const height = Math.ceil(span * 2 / 3);
      vista.setDisplaySize(span, height).setY(Math.floor((VIEW_HEIGHT - height) * .55));
      river.setDisplaySize(span * 496/1536, height * 148/1024);
      river.y = vista.y + height * 517/1024;
      mid.setSize(scene.scale.width, 72);
      drift = -1;
    },
    setVisible(visible) {
      vista.setVisible(visible);
      river.setVisible(visible);
      mid.setVisible(visible);
    },
    scroll(position) {
      vista.x = -Math.min(span - scene.scale.width, Math.round(position * .048));
      river.x = vista.x + span * 786/1536;
      const frame = scene.ui.reduceMotion ? 0 : Math.floor(scene.elapsed / 95) % 16;
      if (river.frame.name !== frame) river.setFrame(frame);
      const offset = Math.floor(position * .18);
      if (offset === drift) return;
      drift = offset;
      mid.tilePositionX = (offset % period) * 2;
    },
  };
}

export function createTitanHall(scene) {
  if (!scene.textures.exists('field-hall')) return null;
  const image = scene.add.image(0, 0, 'field-hall').setScrollFactor(0).setDepth(-6).setOrigin(0);
  const floor = scene.add.graphics().setDepth(.2);
  const left = scene.level.ground.at(-1)[0];
  const right = scene.level.width;
  let previousWidth;
  floor.fillStyle(0x24213f).fillRect(left,184,right-left,36);
  for (let x=left;x<right;x+=23) {
    const width = Math.min(22,right-x);
    floor.fillStyle(0x464963).fillRect(x,184,width,4).fillRect(x+2,191,Math.max(0,width-4),2);
    floor.fillStyle(0x323950).fillRect(x+1,188,Math.max(0,width-2),11);
    floor.fillStyle(0xaa8b69).fillRect(x,184,Math.min(width,5),2);
    if (width > 15) floor.fillStyle(0x66b6bf).fillRect(x+8,192,7,1);
  }
  return {
    update() {
      const width = scene.scale.width;
      if (width !== previousWidth) {
        previousWidth = width;
        const cover = Math.max(width, 330);
        const height = Math.ceil(cover * 2 / 3);
        image.setDisplaySize(cover,height).setPosition(Math.round((width-cover)/2),Math.round((VIEW_HEIGHT-height)*.56));
      }
      const alpha = Math.max(0, Math.min(1, (scene.player.x - left + 20)/76));
      image.setAlpha(alpha).setVisible(alpha > 0);
      scene.backdrop.setVisible(alpha < 1);
    },
  };
}

function foliage(context,x,y,kind) {
  const {rect:r,shape:s} = pixelPen(context,x,y);
  if (kind === 'shrub') {
    s('#24493c',[0,18],[3,11],[8,10],[10,6],[15,4],[18,7],[22,7],[26,12],[28,18]);
    s('#4d814c',[3,14],[8,12],[10,8],[15,5],[19,8],[22,8],[24,13],[16,11],[11,13]);
    r('#abc76c',12,7,4,1);
    r('#dfae84',19,11,2,2);
    r('#dfae84',8,12,2,2);
  } else {
    for (let i=0;i<4;i++) {
      const dx = 2+i*4;
      const height = [8,13,10,6][i];
      r('#497a47',dx,18-height,1,height);
      r(i%2?'#e3a860':'#e3babb',dx-1,18-height,3,2);
      r('#eee0ab',dx,17-height,1,1);
    }
  }
}

export function valleyProps(scene) {
  actorAtlas(scene, 'field-flora',64,63,{ shrub:1,flowers:1 },foliage);
  const branches = [];
  for (const [x, scale] of scene.level.trees) {
    const image = lightProp(scene,scene.add.image(x,184,'verdant-trees',branches.length % 3)
      .setOrigin(.5,1).setDepth(-3).setDisplaySize(68*scale,90*scale),'fixed');
    branches.push(image);
  }
  const random=seeded(436);
  for (const [left,right] of scene.level.ground) {
    for (let x=left+14;x<right-14;x+=25+Math.floor(random()*38)) {
      lightProp(scene,scene.add.image(x,229,'field-flora',random()>.45?'shrub0':'flowers0').setOrigin(.25,1).setDepth(-2),false);
    }
  }
  return {
    update(time) {
      for (const [index, tree] of branches.entries()) {
        tree.setRotation(Math.round(Math.sin(time/1050+index)*2)*.011);
      }
    },
  };
}

export function valleyObjects(scene) {
  actorAtlas(scene,'field-coins',20,20,{spin:6},(ctx,x,y,_pose,frame)=>
    paintCoin(ctx,x,y,20,[6,5,3,1,3,5][frame]));
  actorAtlas(scene,'field-signs',38,42,{ checkpoint:1,active:1,exit:1 },(ctx,x,y,pose)=>{
    const {rect:r,shape:s}=pixelPen(ctx,x,y);
    const lit=pose!=='checkpoint';
    s('#263333',[3,42],[3,35],[7,30],[7,10],[13,4],[24,4],[30,10],[30,30],[34,35],[34,42]);
    r('#6c7864',6,37,26,3);
    r('#9f9973',8,34,22,2);
    r('#908561',8,12,4,20);
    r('#556054',25,12,4,20);
    r('#525e58',12,13,13,19);
    s(lit?'#c3ba71':'#7d8567',[18,9],[24,16],[18,25],[13,16]);
    s(lit?'#f8ec9b':'#a7a17f',[18,11],[22,16],[18,21],[15,16]);
    r('#b28c5e',12,7,12,2);
    if (pose==='exit') {
      s('#454e39',[15,3],[36,6],[29,13],[37,19],[14,17]);
      s('#d6b273',[16,4],[34,7],[28,13],[33,17],[16,16]);
      r('#fff0b2',17,5,1,10);
    }
  });
}
