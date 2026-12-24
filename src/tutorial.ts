import {
  getCustomPartIcon,
  getPowerIcon,
  getSkillIcon,
  getSkinIcon,
  getWeaponIcon,
} from './pixelIcons';

export interface TutorialHighlight {
  icon?: string;
  badge?: string;
  label: string;
  desc: string;
  color?: string;
}

export interface TutorialSlide {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  body: string;
  visualHtml: string;
  highlights: TutorialHighlight[];
  tip: string;
}

function buildTutorialSlides(): TutorialSlide[] {
  return [
    // 1. Basic Gameplay
    {
      id: 'basic-gameplay',
      category: 'CORE LOOP',
      title: 'BASIC GAMEPLAY',
      subtitle: 'SURVIVE 3D PIXEL ARENAS & DEFEAT LEVEL BOSSES',
      body: 'Battle waves of enemies across shifting 3D voxel arenas. Your weapons auto-fire while you dodge attacks, collect XP gems for live combat level-ups, and face each level\'s unique Mega Boss.',
      visualHtml: `
        <div class="tut-shot-frame">
          <img class="tut-shot-img" src="assets/tutorial/slide_gameplay.png" alt="PIX RUMBLE live arena combat">
          <div class="tut-shot-badge">LIVE 3D ARENA COMBAT</div>
          <div class="tut-pickup-strip">
            <div class="tut-pickup-pill">
              <img src="assets/sprites/pickup_xp.png" alt="XP Gem">
              <span>XP GEMS</span>
            </div>
            <div class="tut-pickup-pill gold">
              <img src="assets/sprites/pickup_coin.png" alt="Pix Coin">
              <span>PIX COINS</span>
            </div>
            <div class="tut-pickup-pill green">
              <img src="assets/sprites/pickup_heal.png" alt="Medkit">
              <span>HP PACKS</span>
            </div>
          </div>
        </div>
      `,
      highlights: [
        { badge: 'AUTO-FIRE', label: 'NON-STOP ACTION', desc: 'Weapons lock on and fire automatically while you focus on dodging and positioning.', color: '#00f0ff' },
        { badge: 'XP GEMS', label: 'INSTANT LEVEL-UPS', desc: 'Collect blue XP gems to boost HP, Damage, Speed & Fire Rate with zero popup interruption.', color: '#22f59d' },
        { badge: '3 WAVES', label: 'LEVEL BOSS FIGHTS', desc: 'Survive 3 escalating waves each level to summon that arena\'s 3D Mega Boss.', color: '#ffd43b' },
      ],
      tip: 'Keep moving in wide arcs around the arena so enemy packs can\'t corner you!',
    },

    // 2. Character Controls
    {
      id: 'controls',
      category: 'MOVEMENT & CAMERA',
      title: 'CHARACTER CONTROLS',
      subtitle: 'RESPONSIVE DESKTOP & MOBILE TOUCH CONTROLS',
      body: 'Weave through enemy projectiles with 360° movement, trigger Hyper Dash for brief invulnerability, and orbit the 3D camera freely on desktop or mobile.',
      visualHtml: `
        <div class="tut-scene-stage" style="background-image:url('assets/backgrounds/arena_cyber.png')">
          <div class="tut-controls-visual">
            <div class="tut-ctrl-col">
              <div class="tut-ctrl-heading">DESKTOP</div>
              <div class="tut-key-cluster">
                <div class="tut-key-row"><span class="tut-keycap">W</span></div>
                <div class="tut-key-row"><span class="tut-keycap">A</span><span class="tut-keycap">S</span><span class="tut-keycap">D</span></div>
              </div>
              <div class="tut-ctrl-tags">
                <span>SPACE: DASH</span>
                <span>MOUSE: ORBIT</span>
                <span>Q E F R: SKILLS</span>
                <span>B / TAB: SHOP</span>
              </div>
            </div>
            <div class="tut-hero-center">
              <img class="tut-hero-art" src="assets/sprites/avatar_striker.png" alt="Cyber Striker">
              <div class="tut-hero-caption">360° DASH &amp; ORBIT</div>
            </div>
            <div class="tut-ctrl-col">
              <div class="tut-ctrl-heading">MOBILE</div>
              <div class="tut-stick-mock">
                <div class="tut-stick-ring"><div class="tut-stick-dot"></div></div>
              </div>
              <div class="tut-ctrl-tags">
                <span>LEFT STICK: MOVE</span>
                <span>RIGHT DRAG: ORBIT</span>
                <span>ACTION PAD: SKILLS</span>
              </div>
            </div>
          </div>
        </div>
      `,
      highlights: [
        { badge: 'WASD / STICK', label: '360° MOVEMENT', desc: 'Steer smoothly with WASD / Arrow Keys on desktop or the Left Thumbstick on mobile.', color: '#00f0ff' },
        { badge: 'SPACE / DASH', label: 'HYPER DASH', desc: 'Burst through danger and bullets with brief invulnerability frames.', color: '#ffd43b' },
        { badge: 'MOUSE / DRAG', label: '3D CAMERA ORBIT', desc: 'Orbit freely with the mouse (or drag right side on mobile). Press C to toggle camera view.', color: '#22f59d' },
      ],
      tip: 'Press B or TAB (or tap SHOP) anytime during combat to visit the Armory!',
    },

    // 3. Weapons
    {
      id: 'weapons',
      category: 'ARSENAL',
      title: 'WEAPONS & ARSENAL',
      subtitle: '8 DISTINCT 3D VOXEL WEAPONS',
      body: 'Unlock and carry multiple weapons at the same time! Every equipped weapon fires automatically with its own range, pattern, and elemental effect.',
      visualHtml: `
        <div class="tut-scene-stage" style="background-image:url('assets/backgrounds/arena_cyber.png')">
          <div class="tut-icon-showcase cols-4">
            <div class="tut-showcase-tile" style="border-color:#00f0ff"><img src="${getWeaponIcon('pulse')}" alt="Pulse Blaster"><span>PULSE</span></div>
            <div class="tut-showcase-tile" style="border-color:#ffb703"><img src="${getWeaponIcon('scatter')}" alt="Scatter Cannon"><span>SCATTER</span></div>
            <div class="tut-showcase-tile" style="border-color:#ff2a85"><img src="${getWeaponIcon('katana')}" alt="Cyber Katana"><span>KATANA</span></div>
            <div class="tut-showcase-tile" style="border-color:#22f59d"><img src="${getWeaponIcon('boomerang')}" alt="Aero Boomerang"><span>GLAIVE</span></div>
            <div class="tut-showcase-tile" style="border-color:#c77dff"><img src="${getWeaponIcon('orbiter')}" alt="Plasma Orbs"><span>ORBS</span></div>
            <div class="tut-showcase-tile" style="border-color:#56cfe1"><img src="${getWeaponIcon('chainvolt')}" alt="Chain Volt"><span>VOLT</span></div>
            <div class="tut-showcase-tile" style="border-color:#38ff8c"><img src="${getWeaponIcon('rail')}" alt="Rail Laser"><span>RAILGUN</span></div>
            <div class="tut-showcase-tile" style="border-color:#ff6b2b"><img src="${getWeaponIcon('hammer')}" alt="Gravity Hammer"><span>HAMMER</span></div>
          </div>
        </div>
      `,
      highlights: [
        { icon: getWeaponIcon('pulse'), label: 'STARTER TRIO', desc: 'Pulse Blaster, Scatter Cannon & Cyber Katana are unlocked from the start.', color: '#00f0ff' },
        { icon: getWeaponIcon('chainvolt'), label: 'RARE & EPIC TECH', desc: 'Unlock Aero Boomerang, Plasma Orbs, Chain Volt & piercing Rail Laser.', color: '#56cfe1' },
        { icon: getWeaponIcon('hammer'), label: 'GRAVITY HAMMER', desc: 'Legendary explosive shockwave slam that launches entire swarms back.', color: '#ff6b2b' },
      ],
      tip: 'Combine close-range cleave weapons with long-range beams for unstoppable coverage!',
    },

    // 4. Weapon Upgrades
    {
      id: 'weapon-upgrades',
      category: 'EQUIPMENT SCALING',
      title: 'WEAPON UPGRADES',
      subtitle: 'LEVEL WEAPONS FROM LV.1 UP TO LV.6',
      body: 'Invest Pix Coins in the Armory to upgrade each weapon up to LV.6. Higher levels boost damage, shorten cooldowns, and unlock multi-shot, pierce, extra orbs, and wider AoE arcs.',
      visualHtml: `
        <div class="tut-shot-frame">
          <img class="tut-shot-img" src="assets/tutorial/slide_armory.png" alt="Armory weapon upgrade screen">
          <div class="tut-shot-badge">LV.1 &rarr; LV.6 WEAPON SCALING</div>
          <div class="tut-upgrade-strip">
            <div class="tut-upg-pill"><img src="${getWeaponIcon('pulse')}" alt="Pulse"><span>3x BOLTS &bull; PIERCE</span></div>
            <div class="tut-upg-pill"><img src="${getWeaponIcon('orbiter')}" alt="Orbs"><span>UP TO 8 ORBS</span></div>
            <div class="tut-upg-pill"><img src="${getWeaponIcon('chainvolt')}" alt="Volt"><span>6x CHAIN JUMPS</span></div>
          </div>
        </div>
      `,
      highlights: [
        { icon: getWeaponIcon('pulse'), label: 'MULTI-SHOT & PIERCE', desc: 'Upgrading Pulse Blaster adds extra plasma bolts and piercing hits.', color: '#00f0ff' },
        { icon: getWeaponIcon('katana'), label: 'WIDER CLEAVE & AOE', desc: 'Cyber Katana & Gravity Hammer gain larger impact zones and heavier damage.', color: '#ff2a85' },
        { badge: 'LIVE COMPARE', label: 'PREVIEW BEFORE BUYING', desc: 'Compare current vs. next-level stats and test attacks in the 3D Armory.', color: '#ffd43b' },
      ],
      tip: 'You can inspect any weapon in the Armory and click PREVIEW ATTACK before spending coins!',
    },

    // 5. Skills and Abilities
    {
      id: 'skills',
      category: 'ACTIVE COOLDOWNS',
      title: 'SKILLS & ABILITIES',
      subtitle: '4 HIGH-IMPACT SKILLS UPGRADEABLE TO LV.8',
      body: 'Trigger devastating active skills to escape ambushes or melt Boss HP bars. Unlock all 4 abilities in the Armory and upgrade them up to LV.8 for massive damage and faster cooldowns.',
      visualHtml: `
        <div class="tut-scene-stage" style="background-image:url('assets/backgrounds/arena_void.png')">
          <div class="tut-icon-showcase cols-2">
            <div class="tut-skill-tile" style="border-color:#00f0ff">
              <img src="${getSkillIcon('nova')}" alt="Shockwave Nova">
              <div><div class="tut-tile-key">Q / 1</div><div class="tut-tile-name">SHOCKWAVE NOVA</div><div class="tut-tile-sub">Clears enemy shots</div></div>
            </div>
            <div class="tut-skill-tile" style="border-color:#ff2a85">
              <img src="${getSkillIcon('blades')}" alt="Blade Cyclone">
              <div><div class="tut-tile-key">E / 2</div><div class="tut-tile-name">BLADE CYCLONE</div><div class="tut-tile-sub">Spinning cyber-blades</div></div>
            </div>
            <div class="tut-skill-tile" style="border-color:#ffd43b">
              <img src="${getSkillIcon('strike')}" alt="Blitz Strike">
              <div><div class="tut-tile-key">F / 3</div><div class="tut-tile-name">BLITZ STRIKE</div><div class="tut-tile-sub">Teleport chain slash</div></div>
            </div>
            <div class="tut-skill-tile" style="border-color:#ff5a36">
              <img src="${getSkillIcon('meteor')}" alt="Meteor Overdrive">
              <div><div class="tut-tile-key">R / 4</div><div class="tut-tile-name">METEOR OVERDRIVE</div><div class="tut-tile-sub">Explosive meteor rain</div></div>
            </div>
          </div>
        </div>
      `,
      highlights: [
        { icon: getSkillIcon('nova'), badge: 'Q / 1', label: 'SHOCKWAVE NOVA', desc: 'Knocks nearby foes back and vaporizes incoming enemy projectiles.', color: '#00f0ff' },
        { icon: getSkillIcon('blades'), badge: 'E / 2', label: 'BLADE CYCLONE', desc: 'Surrounds your hero with a shredding storm of spinning blades.', color: '#ff2a85' },
        { icon: getSkillIcon('meteor'), badge: 'F / R', label: 'STRIKE & METEOR', desc: 'Chain-teleport through enemies or call down boss-busting pixel meteors.', color: '#ffd43b' },
      ],
      tip: 'On mobile, tap the glowing Skill buttons on the bottom-right Action Pad!',
    },

    // 6. Enemy Types
    {
      id: 'enemies',
      category: 'THREAT INTEL',
      title: 'ENEMY TYPES & BOSSES',
      subtitle: 'READ ATTACK TELEGRAPHS & TARGET ELITES',
      body: 'Each arena throws distinct enemy classes at you — culminating in a colossal 3D Mega Boss at the end of every level. Golden glowing Elites are tougher but drop bonus Pix Coins.',
      visualHtml: `
        <div class="tut-scene-stage" style="background-image:url('assets/backgrounds/arena_forge.png')">
          <div class="tut-enemy-roster">
            <div class="tut-enemy-card" style="border-color:#ff3b5c">
              <img src="assets/sprites/enemy_swarmer.png" alt="Swarmer">
              <div class="tut-enemy-name" style="color:#ff3b5c">SWARMER</div>
              <div class="tut-enemy-role">Fast Pack Rusher</div>
            </div>
            <div class="tut-enemy-card" style="border-color:#c77dff">
              <img src="assets/sprites/enemy_shooter.png" alt="Shooter">
              <div class="tut-enemy-name" style="color:#c77dff">SHOOTER</div>
              <div class="tut-enemy-role">Ranged Volley</div>
            </div>
            <div class="tut-enemy-card" style="border-color:#ff9f1c">
              <img src="assets/sprites/enemy_charger.png" alt="Charger">
              <div class="tut-enemy-name" style="color:#ff9f1c">CHARGER</div>
              <div class="tut-enemy-role">Armored Rammer</div>
            </div>
            <div class="tut-enemy-card boss" style="border-color:#ffd43b">
              <img src="assets/sprites/enemy_boss.png" alt="Mega Boss">
              <div class="tut-enemy-name" style="color:#ffd43b">MEGA BOSS</div>
              <div class="tut-enemy-role">10 Unique Bosses</div>
            </div>
          </div>
        </div>
      `,
      highlights: [
        { badge: 'SWARMERS', label: 'FAST MELEE PACKS', desc: 'Rush in numbers and leap at higher levels — kite them in circles.', color: '#ff3b5c' },
        { badge: 'CHARGERS', label: 'TELEGRAPHED RAMS', desc: 'Watch for warning lines before armored Chargers and Bosses dash or slam!', color: '#ff9f1c' },
        { badge: 'ELITES', label: 'GOLDEN BOUNTY FOES', desc: 'Glowing gold Elite enemies have extra HP and always drop bonus Pix Coins.', color: '#ffd43b' },
      ],
      tip: 'Use Shockwave Nova (Q) to erase dense Shooter bullet volleys in an emergency!',
    },

    // 7. Character Skins
    {
      id: 'skins',
      category: 'TIERED SKINS',
      title: 'CHARACTER SKINS',
      subtitle: '9 PROGRESSIVE TIER SKINS WITH 3D AURAS & STAT BOOSTS',
      body: 'Unlock 9 progressive skins from Base Cyber to Mythic Omega Chronicle. Higher-tier skins grant permanent Speed, Power, and Crit bonuses plus glowing 3D aura rings and orbiting trails.',
      visualHtml: `
        <div class="tut-scene-stage" style="background-image:url('assets/backgrounds/arena_void.png')">
          <div class="tut-icon-showcase cols-3">
            <div class="tut-showcase-tile" style="border-color:#00f0ff"><img src="${getSkinIcon('base')}" alt="Base Cyber"><span>BASE CYBER</span></div>
            <div class="tut-showcase-tile" style="border-color:#22f59d"><img src="${getSkinIcon('neon')}" alt="Neon Overdrive"><span>NEON</span></div>
            <div class="tut-showcase-tile" style="border-color:#64dfdf"><img src="${getSkinIcon('cryo')}" alt="Cryo Vanguard"><span>CRYO</span></div>
            <div class="tut-showcase-tile" style="border-color:#ff6b2b"><img src="${getSkinIcon('inferno')}" alt="Inferno Mech"><span>INFERNO</span></div>
            <div class="tut-showcase-tile" style="border-color:#ffe66d"><img src="${getSkinIcon('volt')}" alt="Volt Strider"><span>VOLT</span></div>
            <div class="tut-showcase-tile" style="border-color:#c77dff"><img src="${getSkinIcon('phantom')}" alt="Void Phantom"><span>PHANTOM</span></div>
            <div class="tut-showcase-tile" style="border-color:#ffd43b"><img src="${getSkinIcon('solar')}" alt="Solar Emperor"><span>SOLAR</span></div>
            <div class="tut-showcase-tile" style="border-color:#ff2a85"><img src="${getSkinIcon('apex')}" alt="Apex Singularity"><span>APEX</span></div>
            <div class="tut-showcase-tile" style="border-color:#ff2a85"><img src="${getSkinIcon('omega')}" alt="Omega Chronicle"><span>OMEGA</span></div>
          </div>
        </div>
      `,
      highlights: [
        { icon: getSkinIcon('neon'), label: '3D AURA RINGS', desc: 'Each skin tier upgrades your hero with rotating energy rings and dash trails.', color: '#22f59d' },
        { icon: getSkinIcon('phantom'), label: 'REAL COMBAT BONUSES', desc: 'Skins boost Movement Speed, Attack Power, Crit Chance, and Dash Cooldown.', color: '#c77dff' },
        { icon: getSkinIcon('omega'), label: 'MYTHIC ENDGAME', desc: 'Reach Level 10 to unlock Omega Chronicle with +26% Power and +18% Crit!', color: '#ff2a85' },
      ],
      tip: 'Every skin unlocked stays permanently saved in your Armory across all future runs!',
    },

    // 8. Customization
    {
      id: 'customization',
      category: 'HERO BUILDER',
      title: 'HERO CUSTOMIZATION',
      subtitle: 'MIX FRAMES, COLORS, HAIR, ARMOR & COSMETICS',
      body: 'Style your 3D voxel fighter in the Armory\'s Customize tab. Swap between 3 Hero Frames with unique base stats, plus Color Palettes, Hair, Armor Plates, Wings, Halos, and an orbiting Mini Drone.',
      visualHtml: `
        <div class="tut-scene-stage" style="background-image:url('assets/backgrounds/arena_cyber.png')">
          <div class="tut-custom-stage">
            <div class="tut-avatar-trio">
              <div class="tut-avatar-card">
                <img src="assets/sprites/avatar_striker.png" alt="Cyber Striker">
                <span>STRIKER</span>
              </div>
              <div class="tut-avatar-card">
                <img src="assets/sprites/avatar_ronin.png" alt="Neon Ronin">
                <span>RONIN</span>
              </div>
              <div class="tut-avatar-card">
                <img src="assets/sprites/avatar_runner.png" alt="Void Runner">
                <span>RUNNER</span>
              </div>
            </div>
            <div class="tut-parts-strip">
              <img src="${getCustomPartIcon('hair', 'mohawk', '#ff2a85')}" alt="Hair">
              <img src="${getCustomPartIcon('clothes', 'samurai', '#ff3b5c')}" alt="Armor">
              <img src="${getCustomPartIcon('clothes', 'royal', '#ffd43b')}" alt="Mantle">
              <img src="${getCustomPartIcon('cosmetic', 'halo', '#ffd43b')}" alt="Halo">
              <img src="${getCustomPartIcon('cosmetic', 'wings', '#c77dff')}" alt="Wings">
              <img src="${getCustomPartIcon('cosmetic', 'drone', '#22f59d')}" alt="Drone">
            </div>
          </div>
        </div>
      `,
      highlights: [
        { badge: '3 FRAMES', label: 'STRIKER, RONIN & RUNNER', desc: 'Choose balanced assault, heavy armor & power, or hyper-speed dashing.', color: '#00f0ff' },
        { icon: getCustomPartIcon('clothes', 'samurai', '#ff3b5c'), label: 'HAIR, ARMOR & PALETTES', desc: 'Combine 8 neon color palettes with Samurai Plate, Mecha Core, or Royal Mantle.', color: '#ff3b5c' },
        { icon: getCustomPartIcon('cosmetic', 'wings', '#c77dff'), label: 'COSMETICS & DRONES', desc: 'Equip Star Halos, Oni Horns, Jet Wings, or an orbiting Mini Drone.', color: '#c77dff' },
      ],
      tip: 'Drag the 3D hero model in the Armory to spin and inspect your look from any angle!',
    },

    // 9. Coins and Shop
    {
      id: 'coins-shop',
      category: 'ECONOMY & POWER',
      title: 'COINS & ARMORY SHOP',
      subtitle: 'EARN PIX COINS & BUY PERMANENT POWER UPGRADES',
      body: 'Collect Pix Coins from enemies, Elites, and huge Boss bounties. Any coins left on the ground are auto-collected when you clear a level! Spend them in the Armory on Weapons, Skills, Skins & Power Stats.',
      visualHtml: `
        <div class="tut-shot-frame">
          <img class="tut-shot-img" src="assets/tutorial/slide_armory.png" alt="PIX RUMBLE Armory Shop">
          <div class="tut-shot-badge">PERMANENT PIX COIN BANK</div>
          <div class="tut-pickup-strip">
            <div class="tut-pickup-pill gold">
              <img src="assets/sprites/pickup_coin.png" alt="Pix Coin">
              <span>BOSS BOUNTIES</span>
            </div>
            <div class="tut-pickup-pill">
              <img src="${getPowerIcon('damage')}" alt="Damage">
              <span>+DMG / RATE</span>
            </div>
            <div class="tut-pickup-pill green">
              <img src="${getPowerIcon('hp')}" alt="Armor">
              <span>+HP / REGEN</span>
            </div>
          </div>
        </div>
      `,
      highlights: [
        { icon: getPowerIcon('damage'), label: '7 POWER UPGRADES', desc: 'Permanently upgrade Damage, Fire Rate, Max HP, Speed, Crit, Magnet & Bio-Repair.', color: '#ff3b5c' },
        { icon: getPowerIcon('magnet'), label: 'AUTO-LOOT & SAFE BANK', desc: 'Your Pix Coins and all unlocked gear persist automatically between sessions.', color: '#ffd43b' },
        { badge: 'B / SHOP', label: 'OPEN SHOP ANYTIME', desc: 'Visit the Armory mid-run or between levels after defeating a Boss.', color: '#22f59d' },
      ],
      tip: 'Nano Armor (+HP) also heals you immediately when purchased during a tough run!',
    },

    // 10. Game Progression
    {
      id: 'progression',
      category: 'ENDGAME & MASTERY',
      title: 'GAME PROGRESSION',
      subtitle: 'CONQUER 10 UNIQUE MEGA BOSSES & ENDLESS MODE',
      body: 'Clear 3 escalating waves per level to challenge all 10 unique Mega Bosses — from Iron Rammer to Omega Singularity — then push your high score in Endless Mode with all unlocks saved!',
      visualHtml: `
        <div class="tut-shot-frame">
          <img class="tut-shot-img" src="assets/tutorial/slide_boss.png" alt="Mega Boss battle in PIX RUMBLE">
          <div class="tut-shot-badge">10 ARENA LEVELS &rarr; ENDLESS MODE</div>
          <div class="tut-prog-strip">
            <span class="tut-prog-step">1. WAVES 1-3</span>
            <span class="tut-prog-arrow">&rarr;</span>
            <span class="tut-prog-step gold">2. MEGA BOSS</span>
            <span class="tut-prog-arrow">&rarr;</span>
            <span class="tut-prog-step cyan">3. SHOP &amp; NEXT LVL</span>
          </div>
        </div>
      `,
      highlights: [
        { badge: '10 BOSSES', label: 'RISING ARENA LEVELS', desc: 'Each cleared level unlocks higher-tier weapons, skills, and legendary skins.', color: '#ffd43b' },
        { badge: 'ENDLESS', label: 'HIGH SCORE CHASE', desc: 'Beat Level 10 to enter Endless Mode with scaling enemies and massive coin payouts.', color: '#00f0ff' },
        { badge: 'SETTINGS', label: 'REPLAY TUTORIAL ANYTIME', desc: 'Revisit this guide anytime from SETTINGS → TUTORIAL without losing any progress.', color: '#22f59d' },
      ],
      tip: 'Ready to rumble? Hit START PLAYING to jump into Level 1 and crush Iron Rammer!',
    },
  ];
}

export interface TutorialCallbacks {
  onPlayClick: () => void;
  onFinish: (startGame: boolean) => void;
}

export class TutorialModal {
  private overlay: HTMLElement;
  private stepContentEl: HTMLElement;
  private progressTextEl: HTMLElement;
  private progressBarEl: HTMLElement;
  private pipsEl: HTMLElement;
  private prevBtn: HTMLButtonElement;
  private nextBtn: HTMLButtonElement;
  private skipBtn: HTMLButtonElement;

  private slides: TutorialSlide[];
  private callbacks: TutorialCallbacks;
  private currentStep = 0;
  private visible = false;
  private isReplay = false;

  constructor(callbacks: TutorialCallbacks) {
    this.callbacks = callbacks;
    this.slides = buildTutorialSlides();

    this.overlay = document.getElementById('tutorial-overlay')!;
    this.stepContentEl = document.getElementById('tutorial-step-content')!;
    this.progressTextEl = document.getElementById('tutorial-progress-text')!;
    this.progressBarEl = document.getElementById('tutorial-progress-fill')!;
    this.pipsEl = document.getElementById('tutorial-pips')!;
    this.prevBtn = document.getElementById('btn-tutorial-prev') as HTMLButtonElement;
    this.nextBtn = document.getElementById('btn-tutorial-next') as HTMLButtonElement;
    this.skipBtn = document.getElementById('btn-tutorial-skip') as HTMLButtonElement;

    this.preloadSlideAssets();
    this.bindEvents();
  }

  private preloadSlideAssets(): void {
    const urls = [
      'assets/tutorial/slide_gameplay.png',
      'assets/tutorial/slide_armory.png',
      'assets/tutorial/slide_boss.png',
      'assets/backgrounds/arena_cyber.png',
      'assets/backgrounds/arena_forge.png',
      'assets/backgrounds/arena_void.png',
      'assets/sprites/avatar_striker.png',
      'assets/sprites/avatar_ronin.png',
      'assets/sprites/avatar_runner.png',
      'assets/sprites/enemy_swarmer.png',
      'assets/sprites/enemy_shooter.png',
      'assets/sprites/enemy_charger.png',
      'assets/sprites/enemy_boss.png',
      'assets/sprites/pickup_xp.png',
      'assets/sprites/pickup_coin.png',
      'assets/sprites/pickup_heal.png',
    ];
    for (const url of urls) {
      const img = new Image();
      img.src = url;
    }
  }

  private bindEvents(): void {
    this.prevBtn.addEventListener('click', () => {
      this.callbacks.onPlayClick();
      if (this.currentStep > 0) {
        this.goToStep(this.currentStep - 1, 'prev');
      }
    });

    this.nextBtn.addEventListener('click', () => {
      this.callbacks.onPlayClick();
      if (this.currentStep < this.slides.length - 1) {
        this.goToStep(this.currentStep + 1, 'next');
      } else {
        // Completing the last slide: on first-time visit, start playing or enter game; on replay, return cleanly.
        this.close(!this.isReplay);
      }
    });

    this.skipBtn.addEventListener('click', () => {
      this.callbacks.onPlayClick();
      // Skipping saves completion state and returns cleanly to the normal game menu (or previous overlay on replay).
      this.close(false);
    });

    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.visible) return;
        if (e.code === 'ArrowRight' || e.code === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          this.callbacks.onPlayClick();
          if (this.currentStep < this.slides.length - 1) {
            this.goToStep(this.currentStep + 1, 'next');
          } else {
            this.close(!this.isReplay);
          }
        } else if (e.code === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          if (this.currentStep > 0) {
            this.callbacks.onPlayClick();
            this.goToStep(this.currentStep - 1, 'prev');
          }
        } else if (e.code === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.callbacks.onPlayClick();
          this.close(false);
        }
      },
      true
    );
  }

  public isOpen(): boolean {
    return this.visible;
  }

  public getCurrentStep(): number {
    return this.currentStep;
  }

  public getTotalSteps(): number {
    return this.slides.length;
  }

  public open(isReplay = false): void {
    this.isReplay = isReplay;
    this.currentStep = 0;
    this.visible = true;
    this.overlay.classList.remove('hidden');
    this.renderStep('none');
  }

  public close(startGame: boolean): void {
    if (!this.visible) return;
    this.visible = false;
    this.overlay.classList.add('hidden');
    this.callbacks.onFinish(startGame && !this.isReplay);
  }

  public goToStep(index: number, dir: 'next' | 'prev' | 'none' = 'next'): void {
    this.currentStep = Math.max(0, Math.min(this.slides.length - 1, index));
    this.renderStep(dir);
  }

  private renderStep(dir: 'next' | 'prev' | 'none'): void {
    const slide = this.slides[this.currentStep];
    const total = this.slides.length;
    const slideNum = this.currentStep + 1;

    this.progressTextEl.textContent = `SLIDE ${slideNum} OF ${total} • ${slide.category}`;
    this.progressBarEl.style.width = `${(slideNum / total) * 100}%`;

    // Render clickable slide progress pips
    this.pipsEl.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const pip = document.createElement('button');
      pip.type = 'button';
      pip.className = `tut-pip ${i === this.currentStep ? 'active' : i < this.currentStep ? 'done' : ''}`;
      pip.title = `Slide ${i + 1}: ${this.slides[i].title}`;
      pip.setAttribute('aria-label', `Go to Slide ${i + 1}: ${this.slides[i].title}`);
      pip.addEventListener('click', () => {
        this.callbacks.onPlayClick();
        this.goToStep(i, i >= this.currentStep ? 'next' : 'prev');
      });
      this.pipsEl.appendChild(pip);
    }

    const cardsHtml = slide.highlights
      .map(
        (h) => `
      <div class="tut-card" style="border-color:${h.color ? `${h.color}66` : 'rgba(0,240,255,0.35)'}">
        ${
          h.icon
            ? `<img class="tut-card-icon" src="${h.icon}" alt="${h.label}">`
            : `<div class="tut-card-badge" style="color:${h.color ?? '#00f0ff'};border-color:${h.color ?? '#00f0ff'}">${h.badge ?? ''}</div>`
        }
        <div class="tut-card-text">
          <div class="tut-card-label" style="color:${h.color ?? '#fff'}">
            ${h.icon && h.badge ? `<span class="key-badge">${h.badge}</span>` : ''}${h.label}
          </div>
          <div class="tut-card-desc">${h.desc}</div>
        </div>
      </div>
    `
      )
      .join('');

    this.stepContentEl.classList.remove('tut-anim-next', 'tut-anim-prev');
    void this.stepContentEl.offsetWidth;
    if (dir === 'next') this.stepContentEl.classList.add('tut-anim-next');
    else if (dir === 'prev') this.stepContentEl.classList.add('tut-anim-prev');

    this.stepContentEl.innerHTML = `
      <div class="tut-slide-grid">
        <div class="tut-visual-col">
          ${slide.visualHtml}
        </div>
        <div class="tut-info-col">
          <div class="tut-step-head">
            <h2 class="tut-step-title">${slide.title}</h2>
            <div class="tut-step-sub">${slide.subtitle}</div>
          </div>
          <p class="tut-step-body">${slide.body}</p>
          <div class="tut-points-list">${cardsHtml}</div>
          <div class="tut-tip-bar"><span class="tut-tip-tag">PRO TIP</span> ${slide.tip}</div>
        </div>
      </div>
    `;

    // Scroll body back to top on slide switch for mobile viewports
    const bodyEl = this.stepContentEl.parentElement;
    if (bodyEl) bodyEl.scrollTop = 0;

    this.prevBtn.disabled = this.currentStep === 0;
    this.prevBtn.style.visibility = this.currentStep === 0 ? 'hidden' : 'visible';
    if (this.currentStep === total - 1) {
      this.nextBtn.textContent = this.isReplay ? 'FINISH' : 'START PLAYING';
    } else {
      this.nextBtn.textContent = 'NEXT →';
    }
    this.skipBtn.textContent = 'SKIP';
  }
}
