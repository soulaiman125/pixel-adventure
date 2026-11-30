const surfaces = { lava: 0, river: 1, marsh: 2, wood: 3 };
const WIDTH = 256;
const HEIGHT = 128;

export function preloadSurfaces(scene) {
  scene.load.spritesheet('hazard-props', import.meta.env.BASE_URL + 'worlds/hazard-props.webp',
    { frameWidth: 128, frameHeight: 128 });
  scene.load.image('surface-materials', import.meta.env.BASE_URL + 'worlds/surface-materials.webp');
}

// Each strip samples a different depth and travels at a different speed.
// The atlas wraps in X so wide pools and opposing currents have no hard seam.
export function flowSurface(ctx, image, kind, left, right, top, depth, time, speed) {
  if (right <= left || depth <= 0) return;
  const width = kind === 'lava' ? 67 : 94;
  const strips = 5;
  const row = surfaces[kind] * HEIGHT;
  for (let i = 0; i < strips; i++) {
    const t = i / strips;
    const offset = time * speed * (.70 + t * .43) + Math.sin(time * .0016 + t * 7) * (1 + t);
    const origin = Math.floor((left - offset) / width) * width + offset;
    for (let x = origin; x < right; x += width) {
      const start = Math.max(x, left), end = Math.min(x + width, right);
      ctx.drawImage(image, (start - x) * WIDTH / width, row + t * HEIGHT,
        (end - start) * WIDTH / width, HEIGHT / strips,
        start, top + depth * t, end - start, depth / strips + .2);
    }
  }
}

export function grain(ctx, image, width, height) {
  ctx.drawImage(image, 0, surfaces.wood * HEIGHT + 14, WIDTH, 88, 0, 0, width, height);
}
