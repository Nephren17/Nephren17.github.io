// Shared layout / palette constants. The whole cockpit is drawn on a 1920x1080 virtual canvas.
export const W = 1920, H = 1080;

export const RECT = {
  main:   { x: 400,  y: 44,  w: 1120, h: 696 },
  camL:   { x: 30,   y: 44,  w: 340,  h: 236 },
  avatar: { x: 30,   y: 330, w: 340,  h: 410 },
  camR:   { x: 1550, y: 44,  w: 340,  h: 236 },
  scope:  { x: 1550, y: 330, w: 340,  h: 410 },
  comms:  { x: 30,   y: 792, w: 560,  h: 258 },
};
export const RECT_LIST = [RECT.main, RECT.camL, RECT.avatar, RECT.camR, RECT.scope, RECT.comms];

export const FONT = {
  imp: '"Impact", "Haettenschweiler", "Arial Narrow Bold", "Arial Narrow", sans-serif',   // poster caps
  gost: '"Bahnschrift","DIN Alternate","Arial Narrow","Microsoft YaHei",sans-serif',
  mono: '"Consolas","Lucida Console","Microsoft YaHei",monospace',
};

export const THEMES = {
  warm: { fg: '#ffc878', dim: '#b06a2c', hot: '#ff5533', bg: '#0d0704', sky: '#070508',
          earthA: '#3d86b8', earthB: '#0d2c44', limb: '#9fd8ff', star: '#ffe9c4' },
  cold: { fg: '#c9fff2', dim: '#4a9a90', hot: '#ffffff', bg: '#020a0a', sky: '#020506',
          earthA: '#d7dfe2', earthB: '#56636a', limb: '#f0faff', star: '#d8fff8' },
};

export const PHASE = [
  { name: 'R', col: '#ff4a3a' },
  { name: 'G', col: '#5dff7a' },
  { name: 'B', col: '#5aa0ff' },
];

export const F_MAIN = 620;   // focal length (px) of the forward optical feed
export const F_CAM = 220;    // focal length of hull cameras
