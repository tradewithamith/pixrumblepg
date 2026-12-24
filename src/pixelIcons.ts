import { PALETTES, SKINS } from './config';
import type {
  ClothesId,
  CosmeticId,
  HairId,
  PlayerProfile,
  PowerUpgradeId,
  SkillId,
  SkinId,
  WeaponId,
} from './types';

type PixelGrid = string[];

const iconCache = new Map<string, string>();

function renderGridToDataUrl(grid: PixelGrid, palette: Record<string, string>, scale = 4): string {
  const h = grid.length;
  const w = grid[0]?.length ?? 12;
  const canvas = document.createElement('canvas');
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < h; y++) {
    const row = grid[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const col = palette[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas.toDataURL();
}

const WEAPON_GRIDS: Record<WeaponId, { grid: PixelGrid; pal: Record<string, string> }> = {
  pulse: {
    grid: [
      '............',
      '.....cccc...',
      '....cWWWWc..',
      '..ddcccccc..',
      '.dBBBBBBBBc.',
      '.dBBBBccWWc.',
      '..ddddBB....',
      '.....dBB....',
      '....dBB.....',
      '....ddd.....',
      '............',
      '............',
    ],
    pal: { c: '#00f0ff', W: '#ffffff', B: '#2a4d69', d: '#101c2e' },
  },
  scatter: {
    grid: [
      '............',
      '.......yy...',
      '.....yyOOy..',
      '..dddOOOOy..',
      '.dGGGGGGGy..',
      '.dGGyyGGGy..',
      '.dGGGGGGd...',
      '..ddGGdd....',
      '...dGG......',
      '..dGG.......',
      '..ddd.......',
      '............',
    ],
    pal: { y: '#ffd43b', O: '#ff7b00', G: '#4a3b2c', d: '#1c1410' },
  },
  katana: {
    grid: [
      '..........W.',
      '.........mW.',
      '........mWm.',
      '.......mWm..',
      '......mWm...',
      '.....mWm....',
      '....mWm.....',
      '..ggWm......',
      '...gBg......',
      '..dB........',
      '.dB.........',
      '............',
    ],
    pal: { W: '#ffffff', m: '#ff2a85', g: '#ffd43b', B: '#232946', d: '#0f1221' },
  },
  boomerang: {
    grid: [
      '............',
      '...ggggg....',
      '..gWWWWgg...',
      '.gWWgggggg..',
      '.gWg....gg..',
      '.gg.....gW..',
      '........gW..',
      '.......gWW..',
      '......gWWg..',
      '.....gggg...',
      '............',
      '............',
    ],
    pal: { g: '#22f59d', W: '#ffffff' },
  },
  chainvolt: {
    grid: [
      '.......cc...',
      '......cWc...',
      '.....cWWc...',
      '....cWWc....',
      '...cWWWWcc..',
      '..ccWWWWWc..',
      '.....cWWc...',
      '....cWWc....',
      '...cWWc.....',
      '..cWWc......',
      '..ccc.......',
      '............',
    ],
    pal: { c: '#00f0ff', W: '#ffe66d' },
  },
  rail: {
    grid: [
      '............',
      '........gg..',
      '....ggggWWg.',
      '.dddGGGGWWg.',
      '.dGGGGGGWWg.',
      '.dGGggggWWg.',
      '.dddGGGGgg..',
      '...dGGd.....',
      '..dGGd......',
      '..dddd......',
      '............',
      '............',
    ],
    pal: { g: '#38ff8c', W: '#ffffff', G: '#1f3a32', d: '#0c1c18' },
  },
  hammer: {
    grid: [
      '....OOOOO...',
      '...OyyyyyO..',
      '..OyyWWWyyO.',
      '..OyyWWWyyO.',
      '...OyyyyyO..',
      '....OOdOO...',
      '.....dBd....',
      '.....dBd....',
      '.....dBd....',
      '.....dBd....',
      '....ddBdd...',
      '............',
    ],
    pal: { O: '#ff5a36', y: '#ffd43b', W: '#ffffff', B: '#5c677d', d: '#1b202e' },
  },
  orbiter: {
    grid: [
      '....pppp....',
      '...pWWWWp...',
      '....pppp....',
      '............',
      '.ppp....ppp.',
      'pWWp.cc.pWWp',
      'pWWp.cc.pWWp',
      '.ppp....ppp.',
      '............',
      '....pppp....',
      '...pWWWWp...',
      '....pppp....',
    ],
    pal: { p: '#c77dff', W: '#ffffff', c: '#00f0ff' },
  },
};

const SKILL_GRIDS: Record<SkillId, { grid: PixelGrid; pal: Record<string, string> }> = {
  nova: {
    grid: [
      '....cccc....',
      '..cc....cc..',
      '.c..WWWW..c.',
      '.c.WccccW.c.',
      'c.WcWWWWcW.c',
      'c.WcWWWWcW.c',
      '.c.WccccW.c.',
      '.c..WWWW..c.',
      '..cc....cc..',
      '....cccc....',
      '............',
      '............',
    ],
    pal: { c: '#00f0ff', W: '#ffffff' },
  },
  blades: {
    grid: [
      '.....WW.....',
      '....mWWm....',
      '.....mm..WW.',
      '..mm....mWWm',
      '.mWWm..mm...',
      '.WWWWmm.....',
      '....mmWWWW..',
      '...mm..mWWm.',
      '.mWWm....mm.',
      '..WW..mm....',
      '.....mWWm...',
      '......WW....',
    ],
    pal: { m: '#ff2a85', W: '#ffffff' },
  },
  strike: {
    grid: [
      '........yy..',
      '.......yWy..',
      '......yWWy..',
      '.....yWWy...',
      '..yyyWWWyy..',
      '.yWWWWWWy...',
      '....yWWy....',
      '...yWWy.....',
      '..yWWy......',
      '.yWWy.......',
      '.yyy........',
      '............',
    ],
    pal: { y: '#ffd43b', W: '#ffffff' },
  },
  meteor: {
    grid: [
      '........rr..',
      '.......rOr..',
      '......rOyr..',
      '.....rOyyr..',
      '....rOyyOr..',
      '...rOOyOOr..',
      '..rOOWWOOr..',
      '..rOWWWWr...',
      '..rOOWWOr...',
      '...rOOOOr...',
      '....rrrr....',
      '............',
    ],
    pal: { r: '#ff3b5c', O: '#ff7b00', y: '#ffd43b', W: '#ffffff' },
  },
};

const POWER_GRIDS: Record<PowerUpgradeId, { grid: PixelGrid; pal: Record<string, string> }> = {
  damage: {
    grid: [
      '.....rr.....',
      '....rWWrr...',
      '...rWWWWrr..',
      '..rrWWWWrr..',
      '..rWrrrrWr..',
      '...rWrrWr...',
      '....rrrr....',
      '.....yy.....',
      '....yyyy....',
      '.....yy.....',
      '............',
      '............',
    ],
    pal: { r: '#ff3b5c', W: '#ffffff', y: '#ffd43b' },
  },
  firerate: {
    grid: [
      '............',
      '..cc...cc...',
      '.cWWc.cWWc..',
      '..cc...cc...',
      '.....cc..cc.',
      '....cWWccWWc',
      '.....cc..cc.',
      '..cc...cc...',
      '.cWWc.cWWc..',
      '..cc...cc...',
      '............',
      '............',
    ],
    pal: { c: '#00f0ff', W: '#ffffff' },
  },
  hp: {
    grid: [
      '............',
      '..ggg..ggg..',
      '.gWWgggWWgg.',
      '.gWWWWWWWWg.',
      '.gWWWWWWWWg.',
      '..gWWWWWWg..',
      '...gWWWWg...',
      '....gWWg....',
      '.....gg.....',
      '............',
      '............',
      '............',
    ],
    pal: { g: '#22f59d', W: '#ffffff' },
  },
  speed: {
    grid: [
      '............',
      '......yyyy..',
      '.....yWWyy..',
      '...yyyWWy...',
      '..yWWWWy....',
      '.yyyyWWyy...',
      '.....yWWyy..',
      '....yWWyy...',
      '...yyyy.....',
      '............',
      '............',
      '............',
    ],
    pal: { y: '#ffd43b', W: '#ffffff' },
  },
  crit: {
    grid: [
      '.....OO.....',
      '.....OO.....',
      '..OO.yy.OO..',
      '...OyyyyO...',
      '....yWWy....',
      'OOyyWWWWyyOO',
      '....yWWy....',
      '...OyyyyO...',
      '..OO.yy.OO..',
      '.....OO.....',
      '.....OO.....',
      '............',
    ],
    pal: { O: '#ff6b2b', y: '#ffd43b', W: '#ffffff' },
  },
  magnet: {
    grid: [
      '............',
      '..pp....pp..',
      '.pWWp..pWWp.',
      '.pppp..pppp.',
      '.pBBp..pBBp.',
      '.pBBp..pBBp.',
      '.pBBppppBBp.',
      '..pBBBBBBp..',
      '...pppppp...',
      '............',
      '............',
      '............',
    ],
    pal: { p: '#c77dff', B: '#5a189a', W: '#ffffff' },
  },
  regen: {
    grid: [
      '............',
      '....gggg....',
      '....gWWg....',
      '....gWWg....',
      '.ggggWWgggg.',
      '.gWWWWWWWWg.',
      '.ggggWWgggg.',
      '....gWWg....',
      '....gWWg....',
      '....gggg....',
      '............',
      '............',
    ],
    pal: { g: '#38ff8c', W: '#ffffff' },
  },
};

const SKIN_GRIDS: Record<SkinId, { grid: PixelGrid; pal: Record<string, string> }> = {
  base: {
    grid: [
      '....cccc....',
      '...cBBBBc...',
      '...cBWWBc...',
      '....cccc....',
      '..ccBBBBcc..',
      '..cBBccBBc..',
      '..cBBBBBBc..',
      '...cBBBBc...',
      '...cB..Bc...',
      '...cc..cc...',
      '............',
      '............',
    ],
    pal: { c: '#00f0ff', B: '#1e3554', W: '#ffffff' },
  },
  neon: {
    grid: [
      '..g.cccc.g..',
      '.g.cBBBBc.g.',
      '...cBWWBc...',
      '....cccc....',
      '.gccBBBBccg.',
      '.gcBBggBBcg.',
      '..cBBBBBBc..',
      '...cBBBBc...',
      '.g.cB..Bc.g.',
      '..gcc..ccg..',
      '............',
      '............',
    ],
    pal: { c: '#00f0ff', g: '#22f59d', B: '#132a42', W: '#ffffff' },
  },
  cryo: {
    grid: [
      '..W.iiii.W..',
      '.i.iBBBBi.i.',
      '...iBWWBi...',
      '....iiii....',
      '.WiiBBBBiiW.',
      '.WiBBWWBBiW.',
      '..iBBBBBBi..',
      '...iBBBBi...',
      '.W.iB..Bi.W.',
      '..Wii..iiW..',
      '............',
      '............',
    ],
    pal: { i: '#64dfdf', B: '#102a43', W: '#e0fbff' },
  },
  inferno: {
    grid: [
      '..O.yyyy.O..',
      '.O.OrrrrO.O.',
      '...OrWWrr...',
      '....OOOO....',
      '.OrrBBBBrrO.',
      '.OrBByyBBrO.',
      '..rBBrrBBr..',
      '...rBBBBr...',
      '.y.rO..Or.y.',
      '..yOO..OOy..',
      '............',
      '............',
    ],
    pal: { O: '#ff6b2b', y: '#ffd43b', r: '#d90429', B: '#2b161b', W: '#ffffff' },
  },
  volt: {
    grid: [
      '..y.bbbb.y..',
      '.y.bBBBBb.y.',
      '...bByyBb...',
      '....yyyy....',
      '.ybbBBBBbby.',
      '.ybBBWWBBby.',
      '..bBByyBBb..',
      '...bBBBBb...',
      '.y.bB..Bb.y.',
      '..ybb..bby..',
      '............',
      '............',
    ],
    pal: { y: '#ffe66d', b: '#00b4d8', B: '#141b2d', W: '#ffffff' },
  },
  phantom: {
    grid: [
      '..m.pppp.m..',
      '.m.pBBBBp.m.',
      '...pBmmBp...',
      '....pppp....',
      '.mppBBBBppm.',
      '.mpBBWWBBpm.',
      '..pBBBBBBp..',
      '...pBBBBp...',
      '.m.pB..Bp.m.',
      '..mpp..ppm..',
      '............',
      '............',
    ],
    pal: { p: '#c77dff', m: '#ff2a85', B: '#1c1230', W: '#ffffff' },
  },
  solar: {
    grid: [
      '..y.yWWy.y..',
      '...yyyyyy...',
      '...yBWWBy...',
      '....yyyy....',
      '.OyyBBBByyO.',
      '.OyBBWWBByO.',
      '..yBByyBBy..',
      '...yBBBBy...',
      '.O.yB..By.O.',
      '..Oyy..yyO..',
      '............',
      '............',
    ],
    pal: { y: '#ffd43b', O: '#ff9f1c', B: '#3b2410', W: '#ffffff' },
  },
  apex: {
    grid: [
      '.c..mWWm..y.',
      '..m.cccc.y..',
      '...cBWWBc...',
      '.y..mmmm..c.',
      '.mccBBBBccy.',
      '.mcBBWWBBcy.',
      '..cBBmmBBc..',
      '...cBBBBc...',
      '.y.cB..Bc.m.',
      '..ycc..ccm..',
      '............',
      '............',
    ],
    pal: { c: '#00f0ff', m: '#ff2a85', y: '#ffd43b', B: '#141b30', W: '#ffffff' },
  },
  omega: {
    grid: [
      'y.c.mWWm.c.y',
      '.m.cWWWWc.m.',
      '..cWBWWBWc..',
      '.y.mmmmmm.y.',
      'ymccBBBBccmy',
      'ymcBBWWBBcmy',
      '.ycBByyBBcy.',
      '..ccBBBBcc..',
      '.y.mB..Bm.y.',
      '..ymc..cmy..',
      '............',
      '............',
    ],
    pal: { c: '#00f0ff', m: '#ff2a85', y: '#ffd43b', B: '#0e1428', W: '#ffffff' },
  },
};

const HAIR_GRIDS: Record<HairId, PixelGrid> = {
  spiky: [
    '....c..c....',
    '..c.cc.cc...',
    '..ccccccccc.',
    '.cccccccccc.',
    '.cc......cc.',
    '............',
    '............',
    '............',
  ],
  visor: [
    '....cccc....',
    '..cccccccc..',
    '.cccccccccc.',
    '.ccWWWWWWcc.',
    '.cc......cc.',
    '............',
    '............',
    '............',
  ],
  mohawk: [
    '.....cc.....',
    '....cccc....',
    '....cccc....',
    '...cccccc...',
    '...cccccc...',
    '............',
    '............',
    '............',
  ],
  long: [
    '...cccccc...',
    '..cccccccc..',
    '.cccccccccc.',
    '.cc......cc.',
    '.cc......cc.',
    '.cc......cc.',
    '..c......c..',
    '............',
  ],
  twintails: [
    '...cccccc...',
    '..cccccccc..',
    '.cc.cccc.cc.',
    'cc........cc',
    'cc........cc',
    'c..........c',
    '............',
    '............',
  ],
  topknot: [
    '....cccc....',
    '....cWWc....',
    '.....cc.....',
    '..cccccccc..',
    '.cccccccccc.',
    '............',
    '............',
    '............',
  ],
};

const CLOTHES_GRIDS: Record<ClothesId, PixelGrid> = {
  tactical: [
    '..cccccccc..',
    '.ccBBBBBBcc.',
    '.ccBBWWBBcc.',
    '.ccBBBBBBcc.',
    '..cccccccc..',
    '..cB....Bc..',
    '............',
    '............',
  ],
  hoodie: [
    '...cccccc...',
    '..cccccccc..',
    '.cccBBBBccc.',
    '.cccWWWWccc.',
    '.cccccccccc.',
    '..cccccccc..',
    '............',
    '............',
  ],
  samurai: [
    '.cc.cccc.cc.',
    'cccBBBBBBccc',
    '.ccBWWWWBcc.',
    '..cBBBBBBc..',
    '..cccccccc..',
    '..cB....Bc..',
    '............',
    '............',
  ],
  mecha: [
    'cccc....cccc',
    'ccBBBBBBBBcc',
    'ccBWWBBWWBcc',
    '.cBBBBBBBBc.',
    '..cccccccc..',
    '............',
    '............',
    '............',
  ],
  trench: [
    '..cccccccc..',
    '.ccBBBBBBcc.',
    '.ccBWWWWBcc.',
    '.ccBBBBBBcc.',
    '.ccBBBBBBcc.',
    '.ccB....Bcc.',
    '.cc......cc.',
    '............',
  ],
  royal: [
    'cc..cccc..cc',
    'cccWWWWWWccc',
    'cccBBBBBBccc',
    'cccBWWWWBccc',
    'cc.BBBBBB.cc',
    'cc........cc',
    '............',
    '............',
  ],
};

const COSMETIC_GRIDS: Record<CosmeticId, PixelGrid> = {
  none: [
    '............',
    '............',
    '...cccccc...',
    '..c......c..',
    '..c......c..',
    '...cccccc...',
    '............',
    '............',
  ],
  shades: [
    '............',
    '............',
    '.cccc..cccc.',
    'cWWWWccWWWWc',
    '.cccc..cccc.',
    '............',
    '............',
    '............',
  ],
  halo: [
    '............',
    '..cccccccc..',
    '.cWWWWWWWWc.',
    '..cccccccc..',
    '............',
    '............',
    '............',
    '............',
  ],
  horns: [
    '.cc......cc.',
    '.ccc....ccc.',
    '..ccc..ccc..',
    '...cc..cc...',
    '............',
    '............',
    '............',
    '............',
  ],
  wings: [
    'cc........cc',
    'ccc......ccc',
    'cccc....cccc',
    '.ccc....ccc.',
    '..cc....cc..',
    '............',
    '............',
    '............',
  ],
  drone: [
    '....cccc....',
    '...cWWWWc...',
    '..ccWWWWcc..',
    '...cWWWWc...',
    '....cccc....',
    '.....cc.....',
    '............',
    '............',
  ],
};

export function getWeaponIcon(id: WeaponId): string {
  const key = `w_${id}`;
  let url = iconCache.get(key);
  if (!url) {
    const def = WEAPON_GRIDS[id];
    url = renderGridToDataUrl(def.grid, def.pal, 4);
    iconCache.set(key, url);
  }
  return url;
}

export function getSkillIcon(id: SkillId): string {
  const key = `sk_${id}`;
  let url = iconCache.get(key);
  if (!url) {
    const def = SKILL_GRIDS[id];
    url = renderGridToDataUrl(def.grid, def.pal, 4);
    iconCache.set(key, url);
  }
  return url;
}

export function getPowerIcon(id: PowerUpgradeId): string {
  const key = `pw_${id}`;
  let url = iconCache.get(key);
  if (!url) {
    const def = POWER_GRIDS[id];
    url = renderGridToDataUrl(def.grid, def.pal, 4);
    iconCache.set(key, url);
  }
  return url;
}

export function getSkinIcon(id: SkinId): string {
  const key = `skin_${id}`;
  let url = iconCache.get(key);
  if (!url) {
    const def = SKIN_GRIDS[id];
    url = renderGridToDataUrl(def.grid, def.pal, 4);
    iconCache.set(key, url);
  }
  return url;
}

export function getCustomPartIcon(
  kind: 'hair' | 'clothes' | 'cosmetic',
  id: string,
  colorCss: string
): string {
  const key = `cp_${kind}_${id}_${colorCss}`;
  let url = iconCache.get(key);
  if (!url) {
    const grid =
      kind === 'hair'
        ? HAIR_GRIDS[id as HairId]
        : kind === 'clothes'
        ? CLOTHES_GRIDS[id as ClothesId]
        : COSMETIC_GRIDS[id as CosmeticId];
    url = renderGridToDataUrl(grid, { c: colorCss, B: '#1d2b44', W: '#ffffff' }, 4);
    iconCache.set(key, url);
  }
  return url;
}

/**
 * Draws a crisp live pixel-art character preview onto a 2D canvas
 * reflecting the player's exact Frame, Color Palette, Hair, Clothes, Cosmetic & Skin Aura.
 */
export function drawPixelAvatarPreview(
  ctx: CanvasRenderingContext2D,
  profile: PlayerProfile,
  time: number
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, w, h);

  const pal = PALETTES[profile.paletteId];
  const skin = SKINS[profile.skinId];
  const px = Math.floor(Math.min(w, h) / 24);
  const ox = Math.floor((w - 24 * px) / 2);
  const oy = Math.floor((h - 24 * px) / 2);

  // Subtle pixel grid backdrop
  ctx.fillStyle = '#091121';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(0, 240, 255, 0.08)';
  for (let gx = 0; gx < 24; gx += 2) {
    for (let gy = 0; gy < 24; gy += 2) {
      ctx.fillRect(ox + gx * px, oy + gy * px, px, px);
    }
  }

  // Skin aura pixel ring behind character
  if (skin.auraRings >= 1) {
    ctx.strokeStyle = skin.colorCss;
    ctx.lineWidth = Math.max(2, px * 0.7);
    ctx.setLineDash([px * 2, px]);
    ctx.beginPath();
    ctx.arc(w / 2, h / 2 + px, px * 9.2, time * 1.4, time * 1.4 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (skin.auraRings >= 2) {
    for (let i = 0; i < 4; i++) {
      const a = -time * 2.2 + (i * Math.PI) / 2;
      const sx = Math.round(w / 2 + Math.cos(a) * px * 9.5);
      const sy = Math.round(h / 2 + Math.sin(a) * px * 9.5);
      ctx.fillStyle = i % 2 === 0 ? skin.colorCss : '#ffd43b';
      ctx.fillRect(sx - px / 2, sy - px / 2, px, px);
    }
  }

  const bob = Math.round(Math.sin(time * 4) * 0.6);
  const rect = (x: number, y: number, rw: number, rh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + x * px, oy + (y + bob) * px, rw * px, rh * px);
  };

  // Cosmetics behind body (wings / royal cape)
  if (profile.cosmeticId === 'wings') {
    rect(2, 10, 4, 2, pal.accentCss);
    rect(1, 12, 5, 2, pal.primaryCss);
    rect(3, 14, 3, 2, pal.accentCss);
    rect(18, 10, 4, 2, pal.accentCss);
    rect(18, 12, 5, 2, pal.primaryCss);
    rect(18, 14, 3, 2, pal.accentCss);
  }
  if (profile.clothesId === 'royal') {
    rect(6, 11, 12, 9, '#8f1d38');
    rect(6, 19, 12, 1, '#ffd43b');
  }

  // Legs
  rect(8, 17, 3, 4, '#1b263b');
  rect(13, 17, 3, 4, '#1b263b');
  rect(8, 20, 3, 1, pal.primaryCss);
  rect(13, 20, 3, 1, pal.primaryCss);

  // Torso / Clothes
  const bodyW = profile.avatarId === 'ronin' ? 10 : profile.avatarId === 'runner' ? 8 : 9;
  const bodyX = Math.floor(12 - bodyW / 2);
  rect(bodyX, 11, bodyW, 6, '#1b263b');
  rect(bodyX + 1, 11, bodyW - 2, 5, pal.primaryCss);

  if (profile.clothesId === 'hoodie') {
    rect(bodyX, 11, bodyW, 5, pal.primaryCss);
    rect(11, 12, 2, 4, '#ffffff');
  } else if (profile.clothesId === 'samurai') {
    rect(bodyX - 1, 11, 2, 3, pal.accentCss);
    rect(bodyX + bodyW - 1, 11, 2, 3, pal.accentCss);
    rect(bodyX, 15, bodyW, 2, pal.accentCss);
  } else if (profile.clothesId === 'mecha') {
    rect(bodyX - 1, 10, 3, 3, pal.primaryCss);
    rect(bodyX + bodyW - 2, 10, 3, 3, pal.primaryCss);
    rect(10, 12, 4, 2, '#ffd43b');
  } else if (profile.clothesId === 'trench') {
    rect(bodyX, 11, bodyW, 8, '#232e47');
    rect(bodyX + 1, 11, bodyW - 2, 5, pal.primaryCss);
    rect(11, 12, 2, 6, pal.accentCss);
  } else if (profile.clothesId === 'royal') {
    rect(bodyX, 11, bodyW, 1, '#ffd43b');
    rect(11, 12, 2, 3, '#ffd43b');
  } else {
    // tactical core
    rect(11, 12, 2, 2, '#ffffff');
    rect(bodyX, 15, bodyW, 1, pal.accentCss);
  }

  // Arms
  rect(bodyX - 2, 11, 2, 5, '#1b263b');
  rect(bodyX + bodyW, 11, 2, 5, '#1b263b');
  rect(bodyX - 2, 11, 2, 2, pal.accentCss);
  rect(bodyX + bodyW, 11, 2, 2, pal.accentCss);

  // Head
  rect(8, 5, 8, 6, '#f1c29b');
  // Eyes / Visor
  if (profile.cosmeticId === 'shades' || profile.hairId === 'visor') {
    rect(8, 7, 8, 2, pal.primaryCss);
    rect(9, 7, 2, 1, '#ffffff');
    rect(13, 7, 2, 1, '#ffffff');
  } else {
    rect(9, 7, 2, 2, '#101828');
    rect(13, 7, 2, 2, '#101828');
    rect(9, 7, 1, 1, '#ffffff');
    rect(13, 7, 1, 1, '#ffffff');
  }

  // Hair styles
  const hairCol = pal.accentCss;
  if (profile.hairId === 'spiky') {
    rect(8, 4, 8, 2, hairCol);
    rect(7, 3, 2, 2, hairCol);
    rect(11, 2, 2, 2, hairCol);
    rect(15, 3, 2, 2, hairCol);
  } else if (profile.hairId === 'visor') {
    rect(7, 4, 10, 3, pal.primaryCss);
    rect(11, 2, 2, 2, pal.accentCss);
  } else if (profile.hairId === 'mohawk') {
    rect(10, 2, 4, 4, hairCol);
    rect(11, 1, 2, 2, '#ffffff');
  } else if (profile.hairId === 'long') {
    rect(7, 4, 10, 2, hairCol);
    rect(6, 6, 2, 7, hairCol);
    rect(16, 6, 2, 7, hairCol);
  } else if (profile.hairId === 'twintails') {
    rect(8, 4, 8, 2, hairCol);
    rect(5, 6, 2, 6, hairCol);
    rect(17, 6, 2, 6, hairCol);
    rect(6, 5, 2, 1, '#ffd43b');
    rect(16, 5, 2, 1, '#ffd43b');
  } else if (profile.hairId === 'topknot') {
    rect(8, 4, 8, 2, '#1b263b');
    rect(10, 2, 4, 2, hairCol);
    rect(11, 1, 2, 1, '#ffd43b');
  }

  // Cosmetics on head / shoulder
  if (profile.cosmeticId === 'halo') {
    rect(8, 1, 8, 1, '#ffd43b');
    rect(9, 1, 6, 1, '#ffffff');
  } else if (profile.cosmeticId === 'horns') {
    rect(7, 2, 2, 3, '#ff3b5c');
    rect(15, 2, 2, 3, '#ff3b5c');
    rect(6, 1, 1, 2, '#ffd43b');
    rect(17, 1, 1, 2, '#ffd43b');
  } else if (profile.cosmeticId === 'drone') {
    const dy = Math.round(Math.sin(time * 5));
    rect(18, 4 + dy, 3, 3, '#22f59d');
    rect(19, 5 + dy, 1, 1, '#ffffff');
  }
}
