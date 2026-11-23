export function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

const bevel = Array.from({length:51},(_,i)=>Math.sin(Math.PI*i/100)*2.5);

// Combine the alpha silhouette's bevel with luminance variations in the source.
export function reliefNormals(pixels, width, height) {
  const count = width * height;
  const distance = new Float32Array(count);
  const heights = new Float32Array(count);
  const normals = new Uint8ClampedArray(pixels.length);
  const depth = 5;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    if (!pixels[i * 4 + 3]) continue;
    let d = Math.min(depth, x + 1, y + 1, width - x, height - y);
    if (x) d = Math.min(d, distance[i - 1] + 1);
    if (y) d = Math.min(d, distance[i - width] + 1);
    if (x && y) d = Math.min(d, distance[i - width - 1] + 1.414);
    if (x + 1 < width && y) d = Math.min(d, distance[i - width + 1] + 1.414);
    distance[i] = d;
  }
  for (let y = height - 1; y >= 0; y--) for (let x = width - 1; x >= 0; x--) {
    const i = y * width + x, j = i * 4;
    if (!distance[i]) continue;
    let d = distance[i];
    if (x + 1 < width) d = Math.min(d, distance[i + 1] + 1);
    if (y + 1 < height) d = Math.min(d, distance[i + width] + 1);
    if (x && y + 1 < height) d = Math.min(d, distance[i + width - 1] + 1.414);
    if (x + 1 < width && y + 1 < height) d = Math.min(d, distance[i + width + 1] + 1.414);
    distance[i] = d;
    heights[i] = bevel[Math.round(d*10)] +
      (pixels[j] * .24 + pixels[j + 1] * .65 + pixels[j + 2] * .11) * .0033;
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, j = i * 4;
    if (!distance[i]) continue;
    const dx = (x ? heights[i - 1] : 0) - (x + 1 < width ? heights[i + 1] : 0);
    const dy = (y ? heights[i - width] : 0) - (y + 1 < height ? heights[i + width] : 0);
    const length = Math.sqrt(dx*dx+dy*dy+4.41);
    normals[j] = 128 + 127 * dx / length;
    normals[j + 1] = 128 + 127 * dy / length;
    normals[j + 2] = 128 + 127 * 2.1 / length;
    normals[j + 3] = pixels[j + 3];
  }
  return normals;
}

export function surfaceLight(rig,x,y) {
  const lamp = rig.lamps.find(light => Math.abs(x-light.x)<90);
  const influence = lamp ? Math.max(0, 1 - Math.hypot(lamp.x - x, lamp.y - y) / 115) : 0;
  const local = lamp ? Math.max(-1, Math.min(1, (lamp.x - x) / 39)) : 0;
  let heat = 0;
  for (const source of rig.heatSources) {
    const dx = Math.max(source.left-x, 0, x-source.right);
    const dy = source.y-y;
    if (dx >= 58 || dy >= 59 || dy < -12) continue;
    heat = Math.max(heat, source.power * Math.max(0, 1 - Math.hypot(dx, dy) / 60));
  }
  return { direction:rig.key+(local-rig.key)*influence, strength:.52+influence*.42, heat };
}

function finishDenseLighting(frame, field) {
  const lit = makeCanvas(frame.cutWidth, frame.cutHeight);
  const ctx = lit.getContext('2d');
  ctx.drawImage(frame.source.image, frame.canvasData.x, frame.canvasData.y, frame.cutWidth, frame.cutHeight,
    0, 0, lit.width, lit.height);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.drawImage(field, 0, 0, lit.width, lit.height);
  return lit;
}

// Encode the lighting as an overlay over the painted colors. The normal field
// can stay small without resampling the character's color or silhouette.
function writeLightOverlay(data, pixels, i, red, green, blue, ambient) {
  const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
  red = Math.max(0, Math.min(255, red));
  green = Math.max(0, Math.min(255, green));
  blue = Math.max(0, Math.min(255, blue));
  const alpha = Math.max(ambient,
    (red - r) / Math.max(1, 255 - r), (r - red) / Math.max(1, r),
    (green - g) / Math.max(1, 255 - g), (g - green) / Math.max(1, g),
    (blue - b) / Math.max(1, 255 - b), (b - blue) / Math.max(1, b));
  if (alpha <= 0) return;
  data[i] = r + (red - r) / alpha;
  data[i + 1] = g + (green - g) / alpha;
  data[i + 2] = b + (blue - b) / alpha;
  data[i + 3] = alpha * 255;
}

export function createNormalLighting(scene,rig) {
  const maps = new WeakMap(), variants = new Map();
  let serial = 0, bytes = 0, remaining = 0;
  const isTouch = matchMedia('(pointer: coarse)').matches;
  function beginFrame() { remaining=isTouch?2:5; }
  scene.events.on('prerender',beginFrame);
  scene.events.once('shutdown',()=>scene.events.off('prerender',beginFrame));
  const maxBytes = (isTouch ? 18 : 26) * 1024 * 1024;
  const tone = rig.color.map(channel=>.88+channel/1800);
  function mapFor(frame, entry) {
    if (entry.albedo) return entry;
    const canvas = makeCanvas(frame.realWidth, frame.realHeight);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(frame.source.image, frame.canvasData.x, frame.canvasData.y, frame.cutWidth, frame.cutHeight,
      0, 0, canvas.width, canvas.height);
    const albedo = ctx.getImageData(0, 0, canvas.width, canvas.height);
    entry.albedo = albedo;
    entry.normals = reliefNormals(albedo.data,canvas.width,canvas.height);
    return entry;
  }

  function shadeFrame(frame, light, mirrored) {
    const painted = Boolean(frame.texture?.paintedClips);
    const lowResolution = scene.game.canvas.height <= scene.scale.height;
    // The phone's lowest render tier can use the painted material lighting
    // directly, avoiding a new pixel readback for each animated pose.
    if (isTouch && painted && lowResolution) return frame;
    const direction = Math.round(light.direction*(mirrored?-4:4))/4;
    const strength = Math.round(light.strength*4)/4;
    const heat = Math.round(light.heat * 3);
    let entry=maps.get(frame);
    if (!entry) { entry={id:serial++}; maps.set(frame,entry); }
    const dense = painted && !lowResolution;
    const key = entry.id+':'+direction+':'+strength+':'+Number(dense)+':'+heat;
    if (variants.has(key)) {
      const cached=variants.get(key);
      variants.delete(key);
      variants.set(key,cached);
      return cached;
    }
    if (remaining<=0) return variants.get(entry.last) ?? frame;
    remaining-=1+Math.floor(frame.realWidth*frame.realHeight/18000);
    const {albedo,normals}=mapFor(frame,entry);
    const field = makeCanvas(albedo.width, albedo.height);
    const ctx = field.getContext('2d',{willReadFrequently:true});
    const image = ctx.createImageData(field.width, field.height);
    const scale = 127 * Math.hypot(direction, .65, .72);
    const { data } = image;
    for (let i = 0; i < normals.length; i += 4) {
      if (!normals[i + 3]) continue;
      const incident = Math.max(0, ((normals[i] - 128) * direction - (normals[i + 1] - 128) * .65 +
        (normals[i + 2] - 128) * .72) / scale);
      const diffuse = .62 + incident * (.54 + strength * .38);
      const rim = Math.max(0, incident - .72) ** 2 * 68;
      const bounce = heat ? heat * (.26 + Math.max(0, (normals[i+1]-124)/152)) : 0;
      const red = (albedo.data[i]*diffuse+rim)*tone[0] + bounce*25;
      const green = (albedo.data[i+1]*diffuse+rim*.88)*tone[1] + bounce*9;
      const blue = (albedo.data[i+2]*diffuse+rim*.72)*tone[2] - bounce*4;
      if (dense) {
        writeLightOverlay(data, albedo.data, i, red, green, blue, 1 - diffuse);
      } else {
        data[i] = red;
        data[i + 1] = green;
        data[i + 2] = blue;
        data[i + 3] = normals[i + 3];
      }
    }
    ctx.putImageData(image, 0, 0);
    const canvas = dense ? finishDenseLighting(frame, field) : field;
    const { customPivot, realWidth, realHeight, x, y } = frame;
    const lit = { cutWidth:canvas.width, cutHeight:canvas.height, customPivot, realWidth, realHeight, x, y,
      canvasData: { x: 0, y: 0 },
      source: { image: canvas, resolution: dense ? frame.source.resolution : 1, scaleMode: frame.source.scaleMode },
    };
    const footprint = canvas.width*canvas.height*4;
    while (variants.size && bytes+footprint>maxBytes) {
      const oldest=variants.keys().next().value;
      const {cutWidth,cutHeight}=variants.get(oldest);
      bytes-=cutWidth*cutHeight*4;
      variants.delete(oldest);
    }
    bytes+=footprint;
    variants.set(key,lit);
    entry.last=key;
    return lit;
  }

  return sprite => {
    if (!sprite.frame || sprite.type === 'TileSprite') return;
    sprite.renderCanvas = (renderer, source, camera, parent) => {
      const x = source.x + (source.parentContainer?.x ?? 0);
      const y = source.y + (source.parentContainer?.y ?? 0);
      if (!source.alpha || (source.scrollFactorX === 1 &&
        (x + source.displayWidth < camera.scrollX - 24 ||
          x - source.displayWidth > camera.scrollX + camera.width + 24))) return;
      camera.addToRenderList(source);
      const light = surfaceLight(rig,x+source.displayWidth*(.5-source.originX),y-source.displayHeight*.5);
      const frame = source.isCropped ? source.frame : shadeFrame(source.frame, light, source.flipX);
      renderer.batchSprite(source, frame, camera, parent);
    };
  };
}
