// Painted spacecraft sprites (transparent PNGs in assets/craft). Every user falls back to the
// procedural vector drawing while a file is missing or still loading.
const NAMES = ['intruder', 'vesper', 'ship', 'warhead', 'drone', 'flak', 'recorder', 'wreck', 'rocket'];
const SCENERY = ['flatsat', 'station', 'powersat', 'ring', 'yard', 'dish', 'debris'];
const IMG = {};
if (typeof Image !== 'undefined') {
  for (const n of NAMES) { const im = new Image(); im.src = new URL(`../../assets/craft/${n}.png`, import.meta.url).href; IMG[n] = im; }
  for (const n of SCENERY) { const im = new Image(); im.src = new URL(`../../assets/scenery/${n}.png`, import.meta.url).href; IMG[n] = im; }
}

export function sprite(name) { const im = IMG[name]; return im && im.complete && im.naturalWidth > 0 ? im : null; }

// Draw sprite `name` centred on (x, y), `size` px across, rotated by `rot`. Returns false if not loaded.
export function drawSprite(c, name, x, y, size, rot = 0, alpha = 1) {
  const im = sprite(name);
  if (!im) return false;
  const k = size / Math.max(im.naturalWidth, im.naturalHeight);
  c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.globalAlpha *= alpha;
  c.imageSmoothingQuality = 'high';
  c.drawImage(im, -im.naturalWidth * k / 2, -im.naturalHeight * k / 2, im.naturalWidth * k, im.naturalHeight * k);
  c.restore();
  return true;
}

// Painted props and module renders (assets/strip, assets/mods). Loaded up front; `pic` returns null until ready.
const PICS = {};
export function pic(rel) {
  let im = PICS[rel];
  if (!im) { if (typeof Image === 'undefined') return null; im = PICS[rel] = new Image(); im.src = new URL(`../../assets/${rel}`, import.meta.url).href; }
  return im.complete && im.naturalWidth > 0 ? im : null;
}
const MOD_IDS = ['emp', 'burst', 'over', 'repair', 'turret', 'aim', 'armor', 'react', 'twin', 'lance', 'prism', 'cap', 'tank', 'boost', 'core', 'fgun', 'fcore', 'fsail', 'flens', 'sun', 'scope', 'fskin', 'bay_cpu', 'bay_pw', 'bay_up', 'bay_ext'];
for (const n of ['strip/hold_open.jpg', 'strip/hold_closed.jpg', 'strip/hatch.png', 'strip/crate.png', 'strip/crate_open.png', 'strip/arm.png', ...MOD_IDS.map((id) => `mods/${id}.png`)]) pic(n);
// draw a loaded picture centred on (x, y), `size` px on its longer side
export function drawPic(c, rel, x, y, size, alpha = 1) {
  const im = pic(rel); if (!im) return false;
  const k = size / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
  c.save(); c.globalAlpha *= alpha; c.imageSmoothingQuality = 'high'; c.drawImage(im, x - w / 2, y - h / 2, w, h); c.restore();
  return true;
}
