import * as THREE from 'three';
import { setTouchControls } from '@pillowfort/web-kit/platform';
import {
  ARENA_RADIUS,
  ARENA_THEMES,
  AVATARS,
  BOSS_CONFIGS,
  BOSS_ORDER,
  CLOTHES_STYLES,
  COSMETIC_ITEMS,
  ENEMY_CONFIGS,
  HAIR_STYLES,
  MAX_SKILL_LEVEL,
  PALETTES,
  SKILLS,
  SKINS,
  WEAPONS,
  getBossForLevel,
  getLevelThreatLabel,
  getLevelWaveDuration,
  getSkillStats,
} from '../config';
import type { GameAudio } from '../audio';
import { playgama } from '../playgama';
import { warmupShaders } from '../shaderWarmup';
import type {
  AvatarId,
  BossType,
  CameraMode,
  ClothesId,
  CosmeticId,
  EnemyType,
  HairId,
  HudSnapshot,
  LevelVictorySummary,
  PlayerProfile,
  RunSummary,
  SkillId,
  WeaponId,
} from '../types';
import {
  createPixelArmorTexture,
  createPixelBarkTexture,
  createPixelFoliageTexture,
  createPixelGroundTexture,
  createPixelRockTexture,
  createPixelToonGradient,
} from './pixelTextures';
import {
  buildVoxelAvatar,
  buildVoxelBoss,
  buildVoxelEnemy,
  type BuiltVoxelRig,
} from './voxelModels';

interface Obstacle {
  x: number;
  z: number;
  radius: number;
}

interface EnemyEntity {
  active: boolean;
  uid: number;
  root: THREE.Group;
  materials: THREE.MeshToonMaterial[];
  origEmissives: THREE.Color[];
  origEmissiveIntensities: number[];
  type: EnemyType;
  bossType: BossType | null;
  bossLevel: number;
  isElite: boolean;
  baseScale: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  coinChance: number;
  scoreValue: number;
  hitRadius: number;
  flashTimer: number;
  shootTimer: number;
  specialTimer: number;
  specialPhase: number;
  chargeState: 'chase' | 'windup' | 'charging';
  chargeTimer: number;
  chargeDirX: number;
  chargeDirZ: number;
  leapTimer: number;
  bobPhase: number;
  telegraphIdx: number;
}

interface BulletSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  damage: number;
  life: number;
  pierce: number;
  fromEnemy: boolean;
  colorHex: number;
  hitIds: number[];
}

interface BoomerangSlot {
  active: boolean;
  mesh: THREE.Mesh;
  x: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  maxLife: number;
  returning: boolean;
  damage: number;
  hitCooldowns: Map<number, number>;
}

interface MeteorSlot {
  active: boolean;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vy: number;
  damage: number;
  radius: number;
}

interface PickupSlot {
  active: boolean;
  kind: 'xp' | 'coin' | 'heal';
  x: number;
  z: number;
  value: number;
  age: number;
  magnetized: boolean;
  spinOffset: number;
}

interface SparkSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  colorHex: number;
}

interface RingVfxSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  startOpacity: number;
  flat: boolean;
}

interface BeamVfxSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseRadius: number;
  len: number;
}

interface SlashVfxSlot {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface FloatingDamageSlot {
  active: boolean;
  el: HTMLDivElement;
  wx: number;
  wy: number;
  wz: number;
  life: number;
  maxLife: number;
}

export interface Arena3DHooks {
  audio: GameAudio;
  getProfile: () => PlayerProfile;
  onSceneReady: () => void;
  onScreenModeChange?: (mode: 'title' | 'playing' | 'paused' | 'shop' | 'victory' | 'gameover') => void;
  onHudUpdate: (snap: HudSnapshot) => void;
  onLevelUpToast: (level: number, boostSummary: string) => void;
  onLevelVictory: (summary: LevelVictorySummary) => void;
  onGameOver: (summary: RunSummary) => void;
  onToggleShopKey?: () => void;
  onTogglePauseKey?: () => void;
}

function faceDirYaw(dx: number, dz: number): number {
  return Math.atan2(-dx, -dz);
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function lerpAngle(a: number, b: number, t: number): number {
  return a + wrapAngle(b - a) * t;
}

const MAX_BULLETS = 320;
const MAX_XP_PICKUPS = 120;
const MAX_COIN_PICKUPS = 90;
const MAX_HEAL_PICKUPS = 24;
const MAX_SPARKS = 240;
const MAX_ENEMY_SHADOWS = 96;
const MAX_FLOATING_DMG = 28;

export class Arena3D {
  private container: HTMLElement;
  private hooks: Arena3DHooks;
  private damageLayer: HTMLElement;
  private bannerEl: HTMLElement;
  private reticleEl: HTMLElement | null;
  private touchStickZone: HTMLElement | null;
  private touchStickKnob: HTMLElement | null;
  private bannerTimeout = 0;
  private reticlePulseTimeout = 0;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private timer = new THREE.Timer();
  private rafId = 0;
  private disposed = false;
  private contextLost = false;

  // Lights & environment
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private skyMat!: THREE.ShaderMaterial;
  private boundaryRingMat!: THREE.MeshBasicMaterial;
  private pylonCrystalMat!: THREE.MeshBasicMaterial;
  private obstacles: Obstacle[] = [];

  // Shared procedural pixel-art textures
  private toonGradient!: THREE.DataTexture;
  private armorTex!: THREE.CanvasTexture;
  private groundTex!: THREE.CanvasTexture;
  private barkTex!: THREE.CanvasTexture;
  private pineFoliageTex!: THREE.CanvasTexture;
  private canopyFoliageTex!: THREE.CanvasTexture;
  private rockTex!: THREE.CanvasTexture;

  // Pre-built voxel avatar rigs
  private avatarRigs: Partial<Record<AvatarId, BuiltVoxelRig>> = {};
  private activeAvatarId: AvatarId | null = null;
  private activeRig: BuiltVoxelRig | null = null;

  // Player 3D rig & Aura
  private playerRoot = new THREE.Group();
  private playerModelHolder = new THREE.Group();
  private auraGroup = new THREE.Group();
  private auraLocator!: THREE.Mesh;
  private auraRing1!: THREE.Mesh;
  private auraRing2!: THREE.Mesh;
  private auraRing3!: THREE.Mesh;
  private auraSparks: THREE.Mesh[] = [];

  // Weapons & Skills 3D pools
  private orbiterMeshes: THREE.Mesh[] = [];
  private bladeMeshes: THREE.Mesh[] = [];
  private boomerangPool: BoomerangSlot[] = [];
  private meteorPool: MeteorSlot[] = [];

  // Instanced pools
  private bulletInst!: THREE.InstancedMesh;
  private bulletPool: BulletSlot[] = [];

  private xpInst!: THREE.InstancedMesh;
  private coinInst!: THREE.InstancedMesh;
  private healInst!: THREE.InstancedMesh;
  private pickupPool: PickupSlot[] = [];

  private sparkInst!: THREE.InstancedMesh;
  private sparkPool: SparkSlot[] = [];
  private enemyShadowInst!: THREE.InstancedMesh;

  // Enemy object pools + 10 Unique Boss pools
  private enemyPools: Record<Exclude<EnemyType, 'boss'>, EnemyEntity[]> = {
    swarmer: [],
    shooter: [],
    charger: [],
  };
  private bossPools = {} as Record<BossType, EnemyEntity>;
  private activeEnemies: EnemyEntity[] = [];

  // Pooled Temp VFX
  private ringVfxPool: RingVfxSlot[] = [];
  private beamVfxPool: BeamVfxSlot[] = [];
  private slashVfxPool: SlashVfxSlot[] = [];
  private telegraphMeshes: THREE.Mesh[] = [];
  private telegraphUsed: boolean[] = [];

  // Floating Damage DOM pool
  private damagePool: FloatingDamageSlot[] = [];

  // Player state
  private px = 0;
  private pz = 0;
  private playerYaw = 0;
  private moveBobTime = 0;
  private hp = 125;
  private maxHp = 125;
  private xp = 0;
  private xpToNext = 48;
  private level = 1;
  private runSpeedBonus = 0;
  private runDamageBonus = 0;
  private runFireRateBonus = 0;
  private runHpBonus = 0;
  private runMagnetBonus = 0;
  private speedMult = 1;
  private damageMult = 1;
  private fireRateMult = 1;
  private critChance = 0.05;
  private regenRate = 0;
  private magnetRadius = 7.5;
  private invulnTimer = 0;
  private playerFlashTimer = 0;

  // Dash
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashMaxCooldown = 1.5;
  private dashDirX = 0;
  private dashDirZ = -1;
  private afterimageTimer = 0;

  // Camera state (supports click-free 360° mouse orbit + drag fallback + wheel zoom!)
  private cameraMode: CameraMode = 'behind';
  private cameraYaw = 0;
  private cameraPitch = 0.42;
  private cameraDist = 11.4;
  private camPos = new THREE.Vector3(0, 6, 12);
  private camTarget = new THREE.Vector3(0, 1.4, 0);
  private shakeTime = 0;
  private shakeIntensity = 0;
  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private hasHoverPointer = false;
  private lastHoverX = 0;
  private lastHoverY = 0;
  private hoverEdgeDir = 0;

  // Touch controls state (multi-touch virtual thumbstick + right-side look drag)
  private isTouchMode = false;
  private touchStickPointerId: number | null = null;
  private touchStickCenterX = 0;
  private touchStickCenterY = 0;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchLookPointerId: number | null = null;
  private touchLookLastX = 0;
  private touchLookLastY = 0;
  private manualTouchFire = false;

  // Weapons & Skills
  private weaponLevels: Partial<Record<WeaponId, number>> = {};
  private weaponTimers: Partial<Record<WeaponId, number>> = {};
  private skillState: Record<SkillId, { level: number; cd: number; maxCd: number }> = {
    nova: { level: 1, cd: 0, maxCd: SKILLS.nova.baseCooldown },
    blades: { level: 0, cd: 0, maxCd: SKILLS.blades.baseCooldown },
    strike: { level: 0, cd: 0, maxCd: SKILLS.strike.baseCooldown },
    meteor: { level: 0, cd: 0, maxCd: SKILLS.meteor.baseCooldown },
  };
  private bladeSpinTimer = 0;
  private bladeSpinAngle = 0;
  private orbiterAngle = 0;
  private orbiterHitTimers = new Map<number, number>();
  private bladeHitTimers = new Map<number, number>();
  private simTime = 0;

  // Run & Level progression state
  public screenMode: 'title' | 'playing' | 'paused' | 'shop' | 'victory' | 'gameover' = 'title';
  private shopReturnMode: 'playing' | 'victory' = 'playing';
  private score = 0;
  private kills = 0;
  private runCoins = 0;
  private levelStartRunCoins = 0;
  private combo = 1.0;
  private comboTimer = 0;
  private wave = 1; // Arena Level (1..10+ Endless)
  private wavePhase = 1; // 1..3 escalating wave inside current level
  private waveTimer = 0;
  private levelBossSpawned = false;
  private spawnTimer = 0;
  private themeIndex = 0;
  private hitstopTimer = 0;
  private hudEmitTimer = 0;
  private nextEnemyUid = 1;

  // Input state
  private keysDown = new Set<string>();
  private keysJustPressed = new Set<string>();
  private pointerDown = false;
  private gpPrevButtons = [false, false, false, false, false];
  private inputResult = { mx: 0, mz: 0, dash: false, nova: false, blades: false, strike: false, meteor: false };

  // Pre-allocated scratch objects
  private tmpVec = new THREE.Vector3();
  private scratchObj = new THREE.Object3D();
  private scratchColor = new THREE.Color();
  private scratchVec1 = new THREE.Vector3();
  private scratchVec2 = new THREE.Vector3();
  private scratchDir = new THREE.Vector3();
  private scratchUp = new THREE.Vector3(0, 1, 0);
  private scratchPos = { x: 0, z: 0 };
  private strikeTargets: EnemyEntity[] = [];
  private chainHitSet = new Set<number>();

  constructor(container: HTMLElement, hooks: Arena3DHooks) {
    this.container = container;
    this.hooks = hooks;
    this.damageLayer = document.getElementById('damage-layer')!;
    this.bannerEl = document.getElementById('sector-banner')!;
    this.reticleEl = document.getElementById('pixel-reticle');
    this.touchStickZone = document.getElementById('touch-stick-zone');
    this.touchStickKnob = document.getElementById('touch-stick-knob');

    this.isTouchMode = playgama.isMobileOrTablet();
    document.body.classList.toggle('touch-mode', this.isTouchMode);

    this.initRendererAndScene();
    this.initVoxelAssetsAndPools();
    this.bindInputListeners();
    void this.warmupAndStart();
  }

  private computePixelResolution(w: number, h: number): { pw: number; ph: number } {
    const quality = this.hooks.getProfile().settings.pixelQuality;
    const targetH = quality === 'sharp' ? 320 : 224;
    const maxW = quality === 'sharp' ? 640 : 480;
    const aspect = w / Math.max(1, h);
    let ph = targetH;
    let pw = Math.round(ph * aspect);
    if (pw < 200) {
      pw = 200;
      ph = Math.round(pw / Math.max(0.45, aspect));
    } else if (pw > maxW) {
      pw = maxW;
      ph = Math.round(pw / Math.max(0.45, aspect));
    }
    return { pw: Math.max(160, pw), ph: Math.max(140, ph) };
  }

  public applySettings(): void {
    this.onResize();
  }

  private initRendererAndScene(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const { pw, ph } = this.computePixelResolution(w, h);

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(pw, ph, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored, false);

    this.scene = new THREE.Scene();
    const theme = ARENA_THEMES[0];
    this.scene.background = new THREE.Color(theme.fogColor);
    this.scene.fog = new THREE.FogExp2(theme.fogColor, 0.011);

    this.camera = new THREE.PerspectiveCamera(56, w / Math.max(1, h), 0.25, 200);
    this.camera.position.set(0, 6.2, 12.0);
    this.camera.lookAt(0, 1.5, 0);

    // Constant light rig
    this.hemiLight = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, 1.65);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(theme.sunColor, 2.5);
    this.sunLight.position.set(22, 34, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(512, 512);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 90;
    const frustum = 28;
    this.sunLight.shadow.camera.left = -frustum;
    this.sunLight.shadow.camera.right = frustum;
    this.sunLight.shadow.camera.top = frustum;
    this.sunLight.shadow.camera.bottom = -frustum;
    this.sunLight.shadow.bias = -0.001;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight(0x88ccff, 0.75);
    this.fillLight.position.set(-20, 14, -22);
    this.scene.add(this.fillLight);

    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(theme.skyTop) },
        uHorizon: { value: new THREE.Color(theme.skyHorizon) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y * 1.45, 0.0, 1.0);
          float stepped = floor(pow(h, 0.72) * 8.0) / 8.0;
          vec3 col = mix(uHorizon, uTop, stepped);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(155, 16, 10), this.skyMat);
    this.scene.add(skyDome);

    this.playerRoot.add(this.playerModelHolder);
    this.buildPlayerAuraMeshes();
    this.playerRoot.add(this.auraGroup);
    this.scene.add(this.playerRoot);
  }

  private buildPlayerAuraMeshes(): void {
    const locGeo = new THREE.RingGeometry(0.95, 1.15, 8);
    locGeo.rotateX(-Math.PI / 2);
    this.auraLocator = new THREE.Mesh(
      locGeo,
      new THREE.MeshBasicMaterial({
        color: 0x00f0ff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    this.auraLocator.position.y = 0.06;
    this.auraGroup.add(this.auraLocator);

    const ringGeo1 = new THREE.TorusGeometry(1.38, 0.065, 4, 8);
    ringGeo1.rotateX(Math.PI / 2);
    this.auraRing1 = new THREE.Mesh(ringGeo1, new THREE.MeshBasicMaterial({ color: 0x00f0ff }));
    this.auraRing1.position.y = 0.24;
    this.auraRing1.visible = false;
    this.auraGroup.add(this.auraRing1);

    const ringGeo2 = new THREE.TorusGeometry(1.62, 0.06, 4, 8);
    this.auraRing2 = new THREE.Mesh(ringGeo2, new THREE.MeshBasicMaterial({ color: 0xff2a85 }));
    this.auraRing2.position.y = 1.05;
    this.auraRing2.rotation.x = Math.PI / 2.6;
    this.auraRing2.visible = false;
    this.auraGroup.add(this.auraRing2);

    const ringGeo3 = new THREE.TorusGeometry(1.82, 0.055, 4, 8);
    this.auraRing3 = new THREE.Mesh(ringGeo3, new THREE.MeshBasicMaterial({ color: 0xffd43b }));
    this.auraRing3.position.y = 1.15;
    this.auraRing3.rotation.x = -Math.PI / 2.8;
    this.auraRing3.visible = false;
    this.auraGroup.add(this.auraRing3);

    const sparkGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffd43b }));
      sp.visible = false;
      this.auraGroup.add(sp);
      this.auraSparks.push(sp);
    }
  }

  private initVoxelAssetsAndPools(): void {
    this.toonGradient = createPixelToonGradient();
    this.armorTex = createPixelArmorTexture();
    this.groundTex = createPixelGroundTexture();
    this.barkTex = createPixelBarkTexture();
    this.pineFoliageTex = createPixelFoliageTexture(['#174d3d', '#1f6650', '#2b8266', '#123d31']);
    this.canopyFoliageTex = createPixelFoliageTexture(['#215c3a', '#2c784c', '#3d9960', '#18452c']);
    this.rockTex = createPixelRockTexture();

    const sharedVoxelMats = {
      gradientMap: this.toonGradient,
      armorTex: this.armorTex,
    };

    for (const id of ['striker', 'ronin', 'runner'] as AvatarId[]) {
      const rig = buildVoxelAvatar(id, sharedVoxelMats);
      rig.root.visible = false;
      this.playerModelHolder.add(rig.root);
      this.avatarRigs[id] = rig;
    }

    this.buildVoxelForestArena();

    // Plasma Orbiters
    const orbMat = new THREE.MeshBasicMaterial({ color: WEAPONS.orbiter.color });
    const orbGeo = new THREE.BoxGeometry(0.54, 0.54, 0.54);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(orbGeo, orbMat);
      m.visible = false;
      this.scene.add(m);
      this.orbiterMeshes.push(m);
    }

    // Blade Cyclone meshes
    const bladeMat = new THREE.MeshBasicMaterial({ color: 0xff2a85 });
    const bladeGeo = new THREE.BoxGeometry(0.22, 0.14, 1.45);
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(bladeGeo, bladeMat);
      m.visible = false;
      this.scene.add(m);
      this.bladeMeshes.push(m);
    }

    // Homing Boomerang 3D Voxel Glaives pool
    const boomGeo = new THREE.BoxGeometry(1.1, 0.16, 0.34);
    const boomMat = new THREE.MeshBasicMaterial({ color: WEAPONS.boomerang.color });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(boomGeo, boomMat);
      m.visible = false;
      this.scene.add(m);
      this.boomerangPool.push({
        active: false,
        mesh: m,
        x: 0,
        z: 0,
        vx: 0,
        vz: 0,
        life: 0,
        maxLife: 1.6,
        returning: false,
        damage: 30,
        hitCooldowns: new Map(),
      });
    }

    // Meteor Overdrive 3D Voxel Meteors pool
    const metGeo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
    const metMat = new THREE.MeshBasicMaterial({ color: 0xff5a36 });
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(metGeo, metMat);
      m.visible = false;
      this.scene.add(m);
      this.meteorPool.push({
        active: false,
        mesh: m,
        x: 0,
        y: 0,
        z: 0,
        vy: -30,
        damage: 90,
        radius: 5.5,
      });
    }

    // InstancedMesh for Bullets
    const bulletGeo = new THREE.BoxGeometry(0.32, 0.32, 0.96);
    const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.bulletInst = new THREE.InstancedMesh(bulletGeo, bulletMat, MAX_BULLETS);
    this.bulletInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bulletInst.frustumCulled = false;
    this.bulletInst.count = 0;
    this.scratchColor.setHex(0x00f0ff);
    for (let i = 0; i < MAX_BULLETS; i++) {
      this.bulletInst.setColorAt(i, this.scratchColor);
      this.bulletPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vz: 0,
        yaw: 0,
        damage: 0,
        life: 0,
        pierce: 1,
        fromEnemy: false,
        colorHex: 0x00f0ff,
        hitIds: [],
      });
    }
    this.scene.add(this.bulletInst);

    // InstancedMeshes for Pickups
    const geoXp = new THREE.OctahedronGeometry(0.36, 0);
    this.xpInst = new THREE.InstancedMesh(geoXp, new THREE.MeshBasicMaterial({ color: 0x00f0ff }), MAX_XP_PICKUPS);
    this.xpInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.xpInst.frustumCulled = false;
    this.xpInst.count = 0;
    this.scene.add(this.xpInst);

    const geoCoin = new THREE.BoxGeometry(0.52, 0.52, 0.16);
    this.coinInst = new THREE.InstancedMesh(geoCoin, new THREE.MeshBasicMaterial({ color: 0xffd43b }), MAX_COIN_PICKUPS);
    this.coinInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.coinInst.frustumCulled = false;
    this.coinInst.count = 0;
    this.scene.add(this.coinInst);

    const geoHeal = new THREE.BoxGeometry(0.56, 0.56, 0.56);
    this.healInst = new THREE.InstancedMesh(geoHeal, new THREE.MeshBasicMaterial({ color: 0x22f59d }), MAX_HEAL_PICKUPS);
    this.healInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.healInst.frustumCulled = false;
    this.healInst.count = 0;
    this.scene.add(this.healInst);

    const totalPickups = MAX_XP_PICKUPS + MAX_COIN_PICKUPS + MAX_HEAL_PICKUPS;
    for (let i = 0; i < totalPickups; i++) {
      this.pickupPool.push({
        active: false,
        kind: 'xp',
        x: 0,
        z: 0,
        value: 0,
        age: 0,
        magnetized: false,
        spinOffset: i * 0.7,
      });
    }

    // InstancedMesh for Sparks
    const sparkGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    this.sparkInst = new THREE.InstancedMesh(sparkGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_SPARKS);
    this.sparkInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkInst.frustumCulled = false;
    this.sparkInst.count = 0;
    this.scratchColor.setHex(0xffffff);
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparkInst.setColorAt(i, this.scratchColor);
      this.sparkPool.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.4,
        colorHex: 0xffffff,
      });
    }
    this.scene.add(this.sparkInst);

    // Enemy Blob Shadows
    const blobGeo = new THREE.PlaneGeometry(1, 1);
    blobGeo.rotateX(-Math.PI / 2);
    this.enemyShadowInst = new THREE.InstancedMesh(
      blobGeo,
      new THREE.MeshBasicMaterial({ color: 0x060b10, transparent: true, opacity: 0.48, depthWrite: false }),
      MAX_ENEMY_SHADOWS
    );
    this.enemyShadowInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.enemyShadowInst.frustumCulled = false;
    this.enemyShadowInst.count = 0;
    this.scene.add(this.enemyShadowInst);

    // Standard Enemy Pools (expanded for escalating multi-level swarms)
    const poolCounts: Record<Exclude<EnemyType, 'boss'>, number> = {
      swarmer: 48,
      shooter: 24,
      charger: 18,
    };
    for (const type of ['swarmer', 'shooter', 'charger'] as Array<Exclude<EnemyType, 'boss'>>) {
      const cfg = ENEMY_CONFIGS[type];
      for (let i = 0; i < poolCounts[type]; i++) {
        const rig = buildVoxelEnemy(type, cfg.scale, sharedVoxelMats);
        rig.root.visible = false;
        this.scene.add(rig.root);
        this.enemyPools[type].push(this.createEnemySlot(type, null, rig, cfg));
      }
    }

    // 10 Unique Boss Rigs pre-allocated once!
    for (const bType of BOSS_ORDER) {
      const bCfg = BOSS_CONFIGS[bType];
      const rig = buildVoxelBoss(bType, bCfg.scale, sharedVoxelMats);
      rig.root.visible = false;
      this.scene.add(rig.root);
      this.bossPools[bType] = this.createEnemySlot('boss', bType, rig, {
        baseHp: bCfg.baseHp,
        baseSpeed: bCfg.baseSpeed,
        damage: bCfg.damage,
        xpValue: 160,
        coinChance: 1.0,
        scoreValue: bCfg.scoreValue,
        hitRadius: bCfg.hitRadius,
      });
    }

    // Pooled Ring, Beam, Slash & Telegraph VFX
    const ringGeo = new THREE.TorusGeometry(1, 0.09, 4, 12);
    for (let i = 0; i < 36; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.ringVfxPool.push({ active: false, mesh, mat, life: 0, maxLife: 0.25, startScale: 1, endScale: 2, startOpacity: 0.8, flat: true });
    }

    const beamGeo = new THREE.BoxGeometry(1, 1, 1);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x22f59d, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(beamGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.beamVfxPool.push({ active: false, mesh, mat, life: 0, maxLife: 0.22, baseRadius: 0.2, len: 10 });
    }

    const slashGeo = new THREE.RingGeometry(0.55, 1.0, 10, 1, -1.0, 2.0);
    slashGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 10; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xff2a85, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(slashGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.slashVfxPool.push({ active: false, mesh, mat, life: 0, maxLife: 0.16, baseScale: 5.5 });
    }

    const teleGeo = new THREE.PlaneGeometry(0.65, 16);
    teleGeo.rotateX(-Math.PI / 2);
    const teleMat = new THREE.MeshBasicMaterial({ color: 0xffb703, transparent: true, opacity: 0.72, side: THREE.DoubleSide });
    for (let i = 0; i < 18; i++) {
      const mesh = new THREE.Mesh(teleGeo, teleMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.telegraphMeshes.push(mesh);
      this.telegraphUsed.push(false);
    }

    // Floating Damage DOM pool
    for (let i = 0; i < MAX_FLOATING_DMG; i++) {
      const el = document.createElement('div');
      el.className = 'dmg-float';
      el.style.display = 'none';
      this.damageLayer.appendChild(el);
      this.damagePool.push({ active: false, el, wx: 0, wy: 0, wz: 0, life: 0, maxLife: 0.45 });
    }

    this.applyPlayerCosmetics();
  }

  private createEnemySlot(
    type: EnemyType,
    bossType: BossType | null,
    rig: BuiltVoxelRig,
    cfg: { baseHp: number; baseSpeed: number; damage: number; xpValue: number; coinChance: number; scoreValue: number; hitRadius: number }
  ): EnemyEntity {
    return {
      active: false,
      uid: 0,
      root: rig.root,
      materials: rig.materials,
      origEmissives: rig.origEmissives,
      origEmissiveIntensities: rig.origEmissiveIntensities,
      type,
      bossType,
      bossLevel: 1,
      isElite: false,
      baseScale: rig.root.scale.x || 1,
      x: 0,
      z: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      hp: 0,
      maxHp: 1,
      speed: cfg.baseSpeed,
      damage: cfg.damage,
      xpValue: cfg.xpValue,
      coinChance: cfg.coinChance,
      scoreValue: cfg.scoreValue,
      hitRadius: cfg.hitRadius,
      flashTimer: 0,
      shootTimer: 1,
      specialTimer: 2.5,
      specialPhase: 0,
      chargeState: 'chase',
      chargeTimer: 2,
      chargeDirX: 0,
      chargeDirZ: 0,
      leapTimer: 2.2,
      bobPhase: 0,
      telegraphIdx: -1,
    };
  }

  private buildVoxelForestArena(): void {
    const groundGeo = new THREE.CircleGeometry(ARENA_RADIUS + 48, 48);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(
      groundGeo,
      new THREE.MeshToonMaterial({ map: this.groundTex, gradientMap: this.toonGradient })
    );
    ground.receiveShadow = true;
    this.scene.add(ground);

    const centerRingGeo = new THREE.RingGeometry(8.2, 8.65, 16);
    centerRingGeo.rotateX(-Math.PI / 2);
    const centerRing = new THREE.Mesh(
      centerRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.3 })
    );
    centerRing.position.y = 0.04;
    this.scene.add(centerRing);

    const bRingGeo = new THREE.TorusGeometry(ARENA_RADIUS, 0.28, 4, 48);
    bRingGeo.rotateX(Math.PI / 2);
    this.boundaryRingMat = new THREE.MeshBasicMaterial({ color: ARENA_THEMES[0].borderColor });
    const boundaryRing = new THREE.Mesh(bRingGeo, this.boundaryRingMat);
    boundaryRing.position.y = 0.28;
    this.scene.add(boundaryRing);

    const pylonCount = 20;
    const pylonPosts = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.85, 3.6, 0.85),
      new THREE.MeshToonMaterial({ color: 0x263447, map: this.armorTex, gradientMap: this.toonGradient }),
      pylonCount
    );
    pylonPosts.receiveShadow = true;

    this.pylonCrystalMat = new THREE.MeshBasicMaterial({ color: ARENA_THEMES[0].borderColor });
    const pylonCrystals = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.62, 0), this.pylonCrystalMat, pylonCount);

    for (let i = 0; i < pylonCount; i++) {
      const ang = (i / pylonCount) * Math.PI * 2;
      const px = Math.cos(ang) * (ARENA_RADIUS + 0.7);
      const pz = Math.sin(ang) * (ARENA_RADIUS + 0.7);
      this.scratchObj.position.set(px, 1.8, pz);
      this.scratchObj.rotation.set(0, -ang, 0);
      this.scratchObj.scale.set(1, 1, 1);
      this.scratchObj.updateMatrix();
      pylonPosts.setMatrixAt(i, this.scratchObj.matrix);

      this.scratchObj.position.set(px, 4.25, pz);
      this.scratchObj.updateMatrix();
      pylonCrystals.setMatrixAt(i, this.scratchObj.matrix);
    }
    pylonPosts.instanceMatrix.needsUpdate = true;
    pylonCrystals.instanceMatrix.needsUpdate = true;
    this.scene.add(pylonPosts, pylonCrystals);

    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const pinePlacements: Array<{ x: number; z: number; s: number; rot: number }> = [];
    const canopyPlacements: Array<{ x: number; z: number; s: number; rot: number }> = [];
    const rockPlacements: Array<{ x: number; z: number; s: number; rot: number }> = [];

    for (let i = 0; i < 56; i++) {
      const ang = (i / 56) * Math.PI * 2 + (rand() - 0.5) * 0.08;
      const dist = ARENA_RADIUS + 4.5 + rand() * 19;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      const usePine = i % 2 === 0;
      const s = (usePine ? 1.25 : 1.15) + rand() * 0.6;
      const rot = rand() * Math.PI * 2;
      if (usePine) pinePlacements.push({ x, z, s, rot });
      else canopyPlacements.push({ x, z, s, rot });
    }

    const interiorTrees: Array<{ x: number; z: number; r: number }> = [];
    let attempts = 0;
    while (interiorTrees.length < 16 && attempts < 220) {
      attempts++;
      const ang = rand() * Math.PI * 2;
      const dist = 17.5 + rand() * (ARENA_RADIUS - 23.5);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      if (Math.abs(x) < 6.5 && z > -24 && z < 24) continue;
      if (interiorTrees.some((o) => Math.hypot(x - o.x, z - o.z) < 12.5)) continue;

      const usePine = interiorTrees.length % 2 === 0;
      const s = 0.95 + rand() * 0.35;
      const rot = rand() * Math.PI * 2;
      if (usePine) pinePlacements.push({ x, z, s, rot });
      else canopyPlacements.push({ x, z, s, rot });
      const trunkRadius = 0.95 * s;
      interiorTrees.push({ x, z, r: trunkRadius });
      this.obstacles.push({ x, z, radius: trunkRadius });
    }

    let rockCount = 0;
    attempts = 0;
    while (rockCount < 12 && attempts < 180) {
      attempts++;
      const ang = rand() * Math.PI * 2;
      const dist = 16 + rand() * (ARENA_RADIUS - 21);
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      if (Math.abs(x) < 5.5 && z > -18 && z < 18) continue;
      if (this.obstacles.some((o) => Math.hypot(x - o.x, z - o.z) < 7.5)) continue;
      const s = 0.78 + rand() * 0.42;
      rockPlacements.push({ x, z, s, rot: rand() * Math.PI * 2 });
      this.obstacles.push({ x, z, radius: 1.55 * s });
      rockCount++;
    }

    const barkMat = new THREE.MeshToonMaterial({ map: this.barkTex, gradientMap: this.toonGradient });
    const pineMat = new THREE.MeshToonMaterial({ map: this.pineFoliageTex, gradientMap: this.toonGradient });
    const canopyMat = new THREE.MeshToonMaterial({ map: this.canopyFoliageTex, gradientMap: this.toonGradient });
    const rockMat = new THREE.MeshToonMaterial({ map: this.rockTex, gradientMap: this.toonGradient });
    const mossMat = new THREE.MeshToonMaterial({ color: 0x329c64, gradientMap: this.toonGradient });

    const pCount = pinePlacements.length;
    const pineTrunk = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 2.8, 0.9), barkMat, pCount);
    const pineTier1 = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 1.5, 3.4), pineMat, pCount);
    const pineTier2 = new THREE.InstancedMesh(new THREE.BoxGeometry(2.5, 1.4, 2.5), pineMat, pCount);
    const pineTier3 = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 1.3, 1.5), pineMat, pCount);
    pineTrunk.castShadow = true;
    pineTier1.castShadow = true;

    for (let i = 0; i < pCount; i++) {
      const p = pinePlacements[i];
      this.scratchObj.rotation.set(0, p.rot, 0);
      this.scratchObj.scale.setScalar(p.s);
      this.scratchObj.position.set(p.x, 1.4 * p.s, p.z);
      this.scratchObj.updateMatrix();
      pineTrunk.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchObj.position.set(p.x, 3.1 * p.s, p.z);
      this.scratchObj.updateMatrix();
      pineTier1.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchObj.position.set(p.x, 4.45 * p.s, p.z);
      this.scratchObj.updateMatrix();
      pineTier2.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchObj.position.set(p.x, 5.7 * p.s, p.z);
      this.scratchObj.updateMatrix();
      pineTier3.setMatrixAt(i, this.scratchObj.matrix);
    }
    pineTrunk.instanceMatrix.needsUpdate = true;
    pineTier1.instanceMatrix.needsUpdate = true;
    pineTier2.instanceMatrix.needsUpdate = true;
    pineTier3.instanceMatrix.needsUpdate = true;
    this.scene.add(pineTrunk, pineTier1, pineTier2, pineTier3);

    const cCount = canopyPlacements.length;
    const canTrunk = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 3.2, 1.0), barkMat, cCount);
    const canCrown1 = new THREE.InstancedMesh(new THREE.BoxGeometry(3.6, 1.8, 3.6), canopyMat, cCount);
    const canCrown2 = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 1.3, 2.4), canopyMat, cCount);
    canTrunk.castShadow = true;
    canCrown1.castShadow = true;

    for (let i = 0; i < cCount; i++) {
      const c = canopyPlacements[i];
      this.scratchObj.rotation.set(0, c.rot, 0);
      this.scratchObj.scale.setScalar(c.s);
      this.scratchObj.position.set(c.x, 1.6 * c.s, c.z);
      this.scratchObj.updateMatrix();
      canTrunk.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchObj.position.set(c.x, 3.8 * c.s, c.z);
      this.scratchObj.updateMatrix();
      canCrown1.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchObj.position.set(c.x, 5.15 * c.s, c.z);
      this.scratchObj.updateMatrix();
      canCrown2.setMatrixAt(i, this.scratchObj.matrix);
    }
    canTrunk.instanceMatrix.needsUpdate = true;
    canCrown1.instanceMatrix.needsUpdate = true;
    canCrown2.instanceMatrix.needsUpdate = true;
    this.scene.add(canTrunk, canCrown1, canCrown2);

    const rCount = rockPlacements.length;
    const rockBase = new THREE.InstancedMesh(new THREE.BoxGeometry(2.5, 1.3, 2.2), rockMat, rCount);
    const rockMoss = new THREE.InstancedMesh(new THREE.BoxGeometry(2.1, 0.36, 1.8), mossMat, rCount);
    const rockCrystal = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 1.15, 0.42), this.pylonCrystalMat, rCount);
    rockBase.castShadow = true;
    rockBase.receiveShadow = true;

    for (let i = 0; i < rCount; i++) {
      const r = rockPlacements[i];
      this.scratchObj.rotation.set(0, r.rot, 0);
      this.scratchObj.scale.setScalar(r.s);
      this.scratchObj.position.set(r.x, 0.65 * r.s, r.z);
      this.scratchObj.updateMatrix();
      rockBase.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchObj.position.set(r.x, 1.42 * r.s, r.z);
      this.scratchObj.updateMatrix();
      rockMoss.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchObj.position.set(r.x + 0.25 * r.s, 2.05 * r.s, r.z - 0.15 * r.s);
      this.scratchObj.rotation.set(0.18, r.rot + 0.5, -0.14);
      this.scratchObj.updateMatrix();
      rockCrystal.setMatrixAt(i, this.scratchObj.matrix);
    }
    rockBase.instanceMatrix.needsUpdate = true;
    rockMoss.instanceMatrix.needsUpdate = true;
    rockCrystal.instanceMatrix.needsUpdate = true;
    this.scene.add(rockBase, rockMoss, rockCrystal);

    const tuftCount = 96;
    const tuftInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.36, 0.32), new THREE.MeshBasicMaterial({ color: 0xffffff }), tuftCount);
    const tuftPalette = [0x2c784c, 0x3ba363, 0x226142, 0x00d4ff, 0xffb703];
    for (let i = 0; i < tuftCount; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 5 + rand() * (ARENA_RADIUS - 7);
      const gs = 0.65 + rand() * 0.7;
      this.scratchObj.position.set(Math.cos(ang) * dist, 0.16 * gs, Math.sin(ang) * dist);
      this.scratchObj.rotation.set(0, rand() * Math.PI, 0);
      this.scratchObj.scale.set(gs, gs * (0.7 + rand() * 0.7), gs);
      this.scratchObj.updateMatrix();
      tuftInst.setMatrixAt(i, this.scratchObj.matrix);
      const colHex = i % 11 === 0 ? tuftPalette[3] : i % 17 === 0 ? tuftPalette[4] : tuftPalette[i % 3];
      this.scratchColor.setHex(colHex);
      tuftInst.setColorAt(i, this.scratchColor);
    }
    tuftInst.instanceMatrix.needsUpdate = true;
    if (tuftInst.instanceColor) tuftInst.instanceColor.needsUpdate = true;
    this.scene.add(tuftInst);
  }

  private async warmupAndStart(): Promise<void> {
    await warmupShaders({
      renderer: this.renderer,
      scene: this.scene,
      camera: this.camera,
      textures: [
        this.toonGradient,
        this.armorTex,
        this.groundTex,
        this.barkTex,
        this.pineFoliageTex,
        this.canopyFoliageTex,
        this.rockTex,
      ],
    });

    if (this.disposed) return;

    this.hooks.onSceneReady();
    this.timer.reset();
    this.loop(performance.now());
  }

  private bindInputListeners(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onWindowBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    document.addEventListener('pointerleave', this.onPointerLeave);

    this.touchStickZone?.addEventListener('pointerdown', this.onTouchStickDown);
  }

  private resetHoverPointer(): void {
    this.hasHoverPointer = false;
    this.hoverEdgeDir = 0;
  }

  private resetTouchInputs(): void {
    this.touchStickPointerId = null;
    this.touchLookPointerId = null;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.manualTouchFire = false;
    if (this.touchStickKnob) {
      this.touchStickKnob.style.transform = 'translate3d(0px, 0px, 0)';
    }
    document.querySelectorAll('#touch-action-pad .touch-btn.pressed').forEach((el) => {
      el.classList.remove('pressed');
    });
  }

  public cancelTouchInputs(): void {
    this.resetTouchInputs();
  }

  public refreshTouchMode(): void {
    const mobileOrTablet = playgama.isMobileOrTablet();
    if (mobileOrTablet && !this.isTouchMode) {
      this.isTouchMode = true;
      this.syncCombatUiMode();
    } else if (!mobileOrTablet && this.isTouchMode && this.screenMode !== 'playing') {
      this.isTouchMode = false;
      this.syncCombatUiMode();
    }
  }

  public setManualFire(active: boolean): void {
    this.manualTouchFire = active && this.screenMode === 'playing' && !document.body.classList.contains('portrait-blocked');
  }

  private pulseReticle(): void {
    if (!this.reticleEl || this.isTouchMode || this.screenMode !== 'playing') return;
    this.reticleEl.classList.add('pulse');
    window.clearTimeout(this.reticlePulseTimeout);
    this.reticlePulseTimeout = window.setTimeout(() => {
      this.reticleEl?.classList.remove('pulse');
    }, 90);
  }

  private syncCombatUiMode(): void {
    const inCombat = this.screenMode === 'playing';
    document.body.classList.toggle('in-combat', inCombat && !this.isTouchMode);
    document.body.classList.toggle('touch-mode', this.isTouchMode);
    document.body.classList.toggle('touch-active', inCombat && this.isTouchMode);
    if (!inCombat || this.isTouchMode) {
      this.reticleEl?.classList.remove('visible');
    }
    if (!inCombat) {
      this.resetTouchInputs();
    }
    // Always keep the generic platform touch gamepad off so our custom virtual thumbstick + skill arc never overlap it
    setTouchControls(null);
  }

  private onTouchStickDown = (e: PointerEvent): void => {
    if (this.screenMode !== 'playing' || document.body.classList.contains('portrait-blocked')) return;
    e.preventDefault();
    e.stopPropagation();
    if (!this.isTouchMode) {
      this.isTouchMode = true;
      this.syncCombatUiMode();
    }
    if (this.touchStickPointerId !== null) return;
    this.touchStickPointerId = e.pointerId;
    const rect = this.touchStickZone!.getBoundingClientRect();
    this.touchStickCenterX = rect.left + rect.width * 0.5;
    this.touchStickCenterY = rect.top + rect.height * 0.5;
    this.updateTouchStick(e.clientX, e.clientY);
  };

  private updateTouchStick(clientX: number, clientY: number): void {
    const baseEl = this.touchStickZone?.querySelector('.touch-stick-base') as HTMLElement | null;
    const baseSize = baseEl ? baseEl.getBoundingClientRect().width : 112;
    const maxRadius = Math.max(24, Math.min(40, baseSize * 0.34));
    let dx = clientX - this.touchStickCenterX;
    let dy = clientY - this.touchStickCenterY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius && dist > 0.001) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    const deadzone = maxRadius * 0.12;
    this.touchMoveX = Math.abs(dx) < deadzone ? 0 : dx / maxRadius;
    this.touchMoveY = Math.abs(dy) < deadzone ? 0 : dy / maxRadius;
    if (this.touchStickKnob) {
      this.touchStickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
  }

  private onWindowBlur = (): void => {
    this.keysDown.clear();
    this.isDraggingCamera = false;
    this.pointerDown = false;
    this.resetHoverPointer();
    this.resetTouchInputs();
    this.reticleEl?.classList.remove('visible');
  };

  private onPointerLeave = (): void => {
    this.resetHoverPointer();
    this.reticleEl?.classList.remove('visible');
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.screenMode !== 'playing') return;
    this.cameraDist = Math.max(6.8, Math.min(18.5, this.cameraDist + e.deltaY * 0.008));
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (!this.keysDown.has(e.code)) {
      this.keysJustPressed.add(e.code);
    }
    this.keysDown.add(e.code);

    if (e.code === 'KeyC' && this.screenMode === 'playing') {
      this.toggleCameraMode();
    }
    if (
      (e.code === 'KeyB' || e.code === 'Tab') &&
      (this.screenMode === 'playing' || this.screenMode === 'shop' || this.screenMode === 'victory')
    ) {
      e.preventDefault();
      this.hooks.onToggleShopKey?.();
    }
    if (e.code === 'Escape' && (this.screenMode === 'playing' || this.screenMode === 'paused' || this.screenMode === 'shop')) {
      e.preventDefault();
      if (this.screenMode === 'shop') {
        this.hooks.onToggleShopKey?.();
      } else {
        this.hooks.onTogglePauseKey?.();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (this.screenMode !== 'playing' || document.body.classList.contains('portrait-blocked')) return;

    if (e.pointerType === 'touch') {
      if (!this.isTouchMode) {
        this.isTouchMode = true;
        this.syncCombatUiMode();
      }
      // Right-side / free-canvas touch drag orbits the 3D camera
      if (e.pointerId !== this.touchStickPointerId && this.touchLookPointerId === null) {
        this.touchLookPointerId = e.pointerId;
        this.touchLookLastX = e.clientX;
        this.touchLookLastY = e.clientY;
      }
      return;
    }

    this.pointerDown = true;
    this.isDraggingCamera = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.lastHoverX = e.clientX;
    this.lastHoverY = e.clientY;
    this.hasHoverPointer = true;
    this.pulseReticle();
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.screenMode !== 'playing') {
      this.resetHoverPointer();
      return;
    }

    const settings = this.hooks.getProfile().settings;
    const sens = settings.mouseSensitivity;

    // Multi-touch handling: thumbstick & right-side camera drag independently
    if (e.pointerType === 'touch') {
      if (e.pointerId === this.touchStickPointerId) {
        this.updateTouchStick(e.clientX, e.clientY);
        return;
      }
      if (e.pointerId === this.touchLookPointerId) {
        const dx = e.clientX - this.touchLookLastX;
        const dy = e.clientY - this.touchLookLastY;
        this.touchLookLastX = e.clientX;
        this.touchLookLastY = e.clientY;
        this.orbitCamera(dx * 0.0082 * sens, dy * 0.0052 * sens);
        return;
      }
      return;
    }

    // Update custom pixel-art combat reticle for mouse users
    if (e.pointerType === 'mouse' && this.reticleEl) {
      if (this.isTouchMode) {
        this.isTouchMode = false;
        this.syncCombatUiMode();
      }
      this.reticleEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
      this.reticleEl.classList.add('visible');
    }

    // Click-free mouse orbit (default ON): move mouse over canvas without clicking!
    if (settings.freeMouseOrbit && e.pointerType === 'mouse') {
      let dx = 0;
      let dy = 0;
      if (document.pointerLockElement === this.renderer.domElement) {
        dx = e.movementX;
        dy = e.movementY;
      } else if (this.hasHoverPointer) {
        dx = e.clientX - this.lastHoverX;
        dy = e.clientY - this.lastHoverY;
        // Guard against large re-entry jumps when cursor re-enters the viewport
        if (Math.hypot(dx, dy) > 180) {
          dx = 0;
          dy = 0;
        }
      }
      this.hasHoverPointer = true;
      this.lastHoverX = e.clientX;
      this.lastHoverY = e.clientY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      if (dx !== 0 || dy !== 0) {
        this.orbitCamera(dx * 0.0068 * sens, dy * 0.0042 * sens);
      }

      // Smooth edge-turn when cursor rests at far left/right 5% of viewport for continuous 360° orbit
      const vw = Math.max(1, window.innerWidth);
      if (e.clientX <= vw * 0.05) this.hoverEdgeDir = -1;
      else if (e.clientX >= vw * 0.95) this.hoverEdgeDir = 1;
      else this.hoverEdgeDir = 0;
      return;
    }

    // Fallback: click-and-drag orbit (when Free Mouse Orbit is OFF, or pen)
    if (!this.isDraggingCamera) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitCamera(dx * 0.0072 * sens, dy * 0.0046 * sens);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.touchStickPointerId) {
      this.touchStickPointerId = null;
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      if (this.touchStickKnob) {
        this.touchStickKnob.style.transform = 'translate3d(0px, 0px, 0)';
      }
    }
    if (e.pointerId === this.touchLookPointerId) {
      this.touchLookPointerId = null;
    }
    if (e.pointerType !== 'touch') {
      this.pointerDown = false;
      this.isDraggingCamera = false;
    }
  };

  public orbitCamera(deltaYaw: number, deltaPitch: number): void {
    this.cameraYaw -= deltaYaw;
    this.cameraPitch = Math.max(0.16, Math.min(0.95, this.cameraPitch + deltaPitch));
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'behind' ? 'side' : 'behind';
    this.emitHud();
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.keysDown.clear();
    this.resetTouchInputs();
    if (this.screenMode === 'playing') {
      this.setScreenMode('paused');
    }
  };

  private onContextRestored = (): void => {
    if (this.disposed) return;
    this.contextLost = false;
    // Re-upload all procedural textures to the restored WebGL context
    if (this.toonGradient) this.toonGradient.needsUpdate = true;
    if (this.armorTex) this.armorTex.needsUpdate = true;
    if (this.groundTex) this.groundTex.needsUpdate = true;
    if (this.barkTex) this.barkTex.needsUpdate = true;
    if (this.pineFoliageTex) this.pineFoliageTex.needsUpdate = true;
    if (this.canopyFoliageTex) this.canopyFoliageTex.needsUpdate = true;
    if (this.rockTex) this.rockTex.needsUpdate = true;
    this.onResize();
    this.timer.reset();
    if (this.rafId === 0) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  public resetFrameTimer(): void {
    this.timer.reset();
  }

  private onResize = (): void => {
    if (this.disposed || !this.renderer || !this.camera) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const { pw, ph } = this.computePixelResolution(w, h);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(pw, ph, false);
    this.resetTouchInputs();
  };

  public applyPlayerCosmetics(): void {
    const profile = this.hooks.getProfile();
    const pal = PALETTES[profile.paletteId];
    const skin = SKINS[profile.skinId];

    if (this.activeAvatarId !== profile.avatarId && this.avatarRigs[profile.avatarId]) {
      this.activeAvatarId = profile.avatarId;
      for (const id of ['striker', 'ronin', 'runner'] as AvatarId[]) {
        const rig = this.avatarRigs[id];
        if (rig) rig.root.visible = id === profile.avatarId;
      }
      this.activeRig = this.avatarRigs[profile.avatarId] ?? null;
    }

    if (this.activeRig) {
      // Toggle Hair, Clothes, Cosmetics!
      if (this.activeRig.hairGroups) {
        for (const h of Object.keys(HAIR_STYLES) as HairId[]) {
          this.activeRig.hairGroups[h].visible = h === profile.hairId;
        }
      }
      if (this.activeRig.clothesGroups) {
        for (const c of Object.keys(CLOTHES_STYLES) as ClothesId[]) {
          this.activeRig.clothesGroups[c].visible = c === profile.clothesId;
        }
      }
      if (this.activeRig.cosmeticGroups) {
        for (const co of Object.keys(COSMETIC_ITEMS) as CosmeticId[]) {
          this.activeRig.cosmeticGroups[co].visible = co === profile.cosmeticId;
        }
      }
      if (this.activeRig.weaponModels) {
        for (const wid of Object.keys(WEAPONS) as WeaponId[]) {
          const wm = this.activeRig.weaponModels[wid];
          if (wm) wm.visible = wid === profile.startingWeapon;
        }
      }

      for (const mat of this.activeRig.materials) {
        if (mat.name === 'ArmorPrimary') {
          mat.color.setHex(pal.primary);
          mat.emissive.setHex(pal.primary);
          mat.emissiveIntensity = 0.22;
        } else if (mat.name === 'ArmorAccent') {
          mat.color.setHex(pal.accent);
          mat.emissive.setHex(pal.accent);
          mat.emissiveIntensity = 0.26;
        } else if (mat.name === 'ArmorGlow') {
          mat.color.setHex(pal.glow);
          mat.emissive.setHex(pal.glow);
          mat.emissiveIntensity = 1.45;
        } else if (mat.name === 'ArmorSkin') {
          mat.color.setHex(pal.skinTone);
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        } else if (mat.name === 'ArmorGold') {
          mat.color.setHex(0xffd43b);
          mat.emissive.setHex(0xff9f1c);
          mat.emissiveIntensity = 0.65;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }

    // Update 3D Aura Ring colors from active Skin
    (this.auraLocator.material as THREE.MeshBasicMaterial).color.setHex(pal.primary);
    (this.auraRing1.material as THREE.MeshBasicMaterial).color.setHex(skin.ringColor);
    (this.auraRing2.material as THREE.MeshBasicMaterial).color.setHex(skin.accentColor);
    (this.auraRing3.material as THREE.MeshBasicMaterial).color.setHex(0xffd43b);

    for (let i = 0; i < this.auraSparks.length; i++) {
      const m = this.auraSparks[i].material as THREE.MeshBasicMaterial;
      m.color.setHex(i % 2 === 0 ? skin.ringColor : skin.accentColor);
    }
  }

  /**
   * Recomputes player combat stats from Profile (Avatar + Skin + Power Upgrades) + in-run bonuses.
   * Called at run start and whenever the player buys anything in the in-game Shop!
   */
  public syncProfileStatsToRun(healDelta = false): void {
    const profile = this.hooks.getProfile();
    const avatar = AVATARS[profile.avatarId];
    const skin = SKINS[profile.skinId];
    const pw = profile.powerLevels;

    const prevMaxHp = this.maxHp;
    this.maxHp = avatar.baseHp + pw.hp * 24 + this.runHpBonus;
    if (healDelta && this.maxHp > prevMaxHp) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMaxHp) + 20);
    } else {
      this.hp = Math.min(this.maxHp, this.hp);
    }

    this.speedMult = 1 + skin.speedBonus + pw.speed * 0.07 + this.runSpeedBonus;
    this.damageMult = avatar.damageMult * (1 + skin.damageBonus + pw.damage * 0.12 + this.runDamageBonus);
    this.fireRateMult = 1 + pw.firerate * 0.1 + this.runFireRateBonus;
    this.critChance = Math.min(0.75, 0.05 + skin.critBonus + pw.crit * 0.06);
    this.magnetRadius = 7.5 + pw.magnet * 2.5 + this.runMagnetBonus;
    this.regenRate = pw.regen * 1.5;
    this.dashMaxCooldown = Math.max(0.65, avatar.dashCooldown * (profile.skinId === 'phantom' ? 0.85 : 1));

    // Ensure unlocked weapons & skills are available if purchased in shop
    for (const wid of profile.unlockedWeapons) {
      if (wid === profile.startingWeapon && (this.weaponLevels[wid] ?? 0) === 0) {
        this.weaponLevels[wid] = 1;
        this.weaponTimers[wid] = 0.08;
      }
    }
    for (const sid of profile.unlockedSkills) {
      const targetLv = Math.max(1, profile.skillLevels?.[sid] ?? 1);
      if (this.skillState[sid].level < targetLv) {
        this.skillState[sid].level = Math.min(MAX_SKILL_LEVEL, targetLv);
        this.skillState[sid].maxCd = getSkillStats(sid, this.skillState[sid].level).cooldown;
        this.skillState[sid].cd = 0;
      }
    }

    this.applyPlayerCosmetics();
    this.emitHud();
  }

  public grantShopWeapon(wid: WeaponId): void {
    this.weaponLevels[wid] = (this.weaponLevels[wid] ?? 0) + 1;
    this.weaponTimers[wid] = 0.05;
    this.emitHud();
  }

  public grantShopSkill(sid: SkillId): void {
    const st = this.skillState[sid];
    st.level = Math.min(MAX_SKILL_LEVEL, st.level + 1);
    st.maxCd = getSkillStats(sid, st.level).cooldown;
    st.cd = 0;
    this.emitHud();
  }

  public getWeaponLevels(): Partial<Record<WeaponId, number>> {
    return this.weaponLevels;
  }

  public getSkillLevels(): Record<SkillId, number> {
    return {
      nova: this.skillState.nova.level,
      blades: this.skillState.blades.level,
      strike: this.skillState.strike.level,
      meteor: this.skillState.meteor.level,
    };
  }

  private setScreenMode(mode: 'title' | 'playing' | 'paused' | 'shop' | 'victory' | 'gameover'): void {
    const prev = this.screenMode;
    this.screenMode = mode;
    this.syncCombatUiMode();
    if (prev !== mode) {
      this.hooks.onScreenModeChange?.(mode);
    }
  }

  public openShop(): boolean {
    if (this.screenMode !== 'playing' && this.screenMode !== 'victory' && this.screenMode !== 'paused') return false;
    this.shopReturnMode = this.screenMode === 'victory' ? 'victory' : 'playing';
    this.keysDown.clear();
    this.resetHoverPointer();
    this.setScreenMode('shop');
    return true;
  }

  public closeShop(): boolean {
    if (this.screenMode !== 'shop') return false;
    this.resetHoverPointer();
    const targetMode = this.shopReturnMode;
    this.setScreenMode(targetMode);
    if (targetMode === 'playing') {
      this.invulnTimer = Math.max(this.invulnTimer, 0.45);
    }
    this.emitHud();
    return true;
  }

  public startNewRun(): void {
    this.clearRunEntities();

    const profile = this.hooks.getProfile();
    this.xp = 0;
    this.xpToNext = 48;
    this.level = 1;
    this.runSpeedBonus = 0;
    this.runDamageBonus = 0;
    this.runFireRateBonus = 0;
    this.runHpBonus = 0;
    this.runMagnetBonus = 0;
    this.invulnTimer = 0.7;
    this.playerFlashTimer = 0;

    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.dashDirX = 0;
    this.dashDirZ = -1;

    this.weaponLevels = { [profile.startingWeapon]: 1 };
    this.weaponTimers = { [profile.startingWeapon]: 0.08 };

    const initSkill = (sid: SkillId) => {
      const unlocked = sid === 'nova' || profile.unlockedSkills.includes(sid);
      const lv = unlocked ? Math.max(1, Math.min(MAX_SKILL_LEVEL, profile.skillLevels?.[sid] ?? 1)) : 0;
      const maxCd = lv > 0 ? getSkillStats(sid, lv).cooldown : SKILLS[sid].baseCooldown;
      return { level: lv, cd: 0, maxCd };
    };

    this.skillState = {
      nova: initSkill('nova'),
      blades: initSkill('blades'),
      strike: initSkill('strike'),
      meteor: initSkill('meteor'),
    };
    this.bladeSpinTimer = 0;
    this.orbiterHitTimers.clear();
    this.bladeHitTimers.clear();

    this.score = 0;
    this.kills = 0;
    this.runCoins = 0;
    this.levelStartRunCoins = 0;
    this.combo = 1.0;
    this.comboTimer = 0;
    this.wave = 1;
    this.wavePhase = 1;
    this.waveTimer = 0;
    this.levelBossSpawned = false;
    this.spawnTimer = 0.45;
    this.themeIndex = 0;
    this.hitstopTimer = 0;

    this.px = 0;
    this.pz = 0;
    this.playerYaw = 0;
    this.cameraYaw = 0;
    this.cameraPitch = 0.42;
    this.cameraDist = 11.4;
    this.playerRoot.position.set(0, 0, 0);
    this.playerModelHolder.rotation.set(0, 0, 0);
    this.resetHoverPointer();

    this.syncProfileStatsToRun(false);
    this.hp = this.maxHp;

    const lvBoss = getBossForLevel(1);
    this.applyTheme(lvBoss.themeIndex);

    this.shopReturnMode = 'playing';
    this.setScreenMode('playing');
    this.showSectorBanner(`LEVEL 1 • ${ARENA_THEMES[lvBoss.themeIndex].name}`, '#00f0ff');

    for (let i = 0; i < 6; i++) {
      this.spawnEnemy('swarmer');
    }
    this.emitHud();
  }

  public startNextLevel(): void {
    if (this.screenMode !== 'victory' && this.screenMode !== 'shop') return;
    this.clearRunEntities();

    this.wave += 1;
    this.wavePhase = 1;
    this.waveTimer = 0;
    this.levelBossSpawned = false;
    this.spawnTimer = 0.4;
    this.levelStartRunCoins = this.runCoins;
    this.invulnTimer = 0.85;
    this.bladeSpinTimer = 0;

    // Between-level armor recovery (+30% Max HP)
    this.hp = Math.min(this.maxHp, this.hp + Math.round(this.maxHp * 0.3));

    const nextBoss = getBossForLevel(this.wave);
    this.themeIndex = nextBoss.themeIndex;
    this.applyTheme(this.themeIndex);

    this.shopReturnMode = 'playing';
    this.resetHoverPointer();
    this.setScreenMode('playing');

    const theme = ARENA_THEMES[this.themeIndex] ?? ARENA_THEMES[0];
    this.showSectorBanner(`LEVEL ${this.wave} • ${theme.name}`, '#00f0ff');
    this.hooks.audio.playSfx('levelup', { volume: 0.72, rate: 1.08 });

    // Escalating opening wave count and mix for the new level
    const openingCount = 6 + Math.min(14, (this.wave - 1) * 2);
    for (let i = 0; i < openingCount; i++) {
      this.spawnEnemy(this.rollEnemyType());
    }
    this.emitHud();
  }

  public returnToHub(): void {
    this.clearRunEntities();
    this.resetHoverPointer();
    this.setScreenMode('title');
    this.px = 0;
    this.pz = 0;
    this.playerRoot.position.set(0, 0, 0);
    this.applyPlayerCosmetics();
  }

  public togglePause(): boolean {
    if (this.screenMode === 'playing') {
      this.resetHoverPointer();
      this.setScreenMode('paused');
      return true;
    } else if (this.screenMode === 'paused') {
      this.resetHoverPointer();
      this.setScreenMode('playing');
      return false;
    }
    return false;
  }

  public revivePlayer(): boolean {
    if (this.screenMode !== 'gameover') return false;
    this.hp = Math.max(1, Math.round(this.maxHp * 0.5));
    this.invulnTimer = 2.5;
    this.playerFlashTimer = 0.25;
    this.dashTimer = 0;

    // Clear nearby enemy projectiles and push nearby enemies back so revive feels fair
    const safeRadius = 9.0;
    for (let i = 0; i < this.bulletPool.length; i++) {
      const b = this.bulletPool[i];
      if (b.active && b.fromEnemy && Math.hypot(b.x - this.px, b.z - this.pz) <= safeRadius) {
        this.spawnBurst(b.x, b.y, b.z, 0x00f0ff, 3, 5);
        b.active = false;
      }
    }
    for (let i = 0; i < this.activeEnemies.length; i++) {
      const e = this.activeEnemies[i];
      if (!e || !e.active) continue;
      const dist = Math.hypot(e.x - this.px, e.z - this.pz);
      if (dist < 6.5) {
        const nx = dist > 0.01 ? (e.x - this.px) / dist : 1;
        const nz = dist > 0.01 ? (e.z - this.pz) / dist : 0;
        const push = Math.max(2.5, 6.8 - dist);
        this.resolveObstacles(e.x + nx * push, e.z + nz * push, e.hitRadius);
        e.x = this.scratchPos.x;
        e.z = this.scratchPos.z;
      }
    }

    this.keysDown.clear();
    this.resetHoverPointer();
    this.resetFrameTimer();
    this.setScreenMode('playing');
    this.showSectorBanner('REVIVED!', '#22f59d');
    this.hooks.audio.playSfx('levelup', { volume: 0.8, rate: 1.05 });
    this.emitHud();
    return true;
  }

  private clearRunEntities(): void {
    for (let i = 0; i < this.activeEnemies.length; i++) {
      const e = this.activeEnemies[i];
      if (!e) continue;
      this.releaseTelegraph(e);
      e.active = false;
      e.root.visible = false;
    }
    this.activeEnemies.length = 0;
    this.enemyShadowInst.count = 0;
    this.orbiterHitTimers.clear();
    this.bladeHitTimers.clear();

    for (let i = 0; i < this.bulletPool.length; i++) this.bulletPool[i].active = false;
    this.bulletInst.count = 0;

    for (let i = 0; i < this.boomerangPool.length; i++) {
      this.boomerangPool[i].active = false;
      this.boomerangPool[i].mesh.visible = false;
      this.boomerangPool[i].hitCooldowns.clear();
    }
    for (let i = 0; i < this.meteorPool.length; i++) {
      this.meteorPool[i].active = false;
      this.meteorPool[i].mesh.visible = false;
    }

    for (let i = 0; i < this.pickupPool.length; i++) this.pickupPool[i].active = false;
    this.xpInst.count = 0;
    this.coinInst.count = 0;
    this.healInst.count = 0;

    for (let i = 0; i < this.sparkPool.length; i++) this.sparkPool[i].active = false;
    this.sparkInst.count = 0;

    for (let i = 0; i < this.ringVfxPool.length; i++) {
      this.ringVfxPool[i].active = false;
      this.ringVfxPool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.beamVfxPool.length; i++) {
      this.beamVfxPool[i].active = false;
      this.beamVfxPool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.slashVfxPool.length; i++) {
      this.slashVfxPool[i].active = false;
      this.slashVfxPool[i].mesh.visible = false;
    }
    for (let i = 0; i < this.telegraphMeshes.length; i++) {
      this.telegraphMeshes[i].visible = false;
      this.telegraphUsed[i] = false;
    }
    for (let i = 0; i < this.damagePool.length; i++) {
      this.damagePool[i].active = false;
      this.damagePool[i].el.style.display = 'none';
    }
    for (const m of this.orbiterMeshes) m.visible = false;
    for (const m of this.bladeMeshes) m.visible = false;
  }

  public triggerSlot(slot: 'dash' | SkillId): void {
    if (this.screenMode !== 'playing') return;
    if (slot === 'dash') this.tryDash();
    else this.trySkill(slot);
  }

  public getEffectiveSkinTier(): number {
    const base = SKINS[this.hooks.getProfile().skinId]?.tier ?? 1;
    return Math.min(6, base);
  }

  public getPublicState() {
    const boss = this.findActiveBoss();
    return {
      screen: this.screenMode,
      score: this.score,
      lives: this.hp > 0 ? 1 : 0,
      hp: Math.ceil(this.hp),
      maxHp: Math.ceil(this.maxHp),
      level: this.level,
      wave: this.wave,
      kills: this.kills,
      coins: this.hooks.getProfile().coins,
      cameraMode: this.cameraMode,
      bossActive: !!boss,
      bossType: boss?.bossType ?? null,
      freeMouseOrbit: this.hooks.getProfile().settings.freeMouseOrbit,
      player: {
        x: Math.round(this.px * 10) / 10,
        y: Math.round(this.pz * 10) / 10,
        z: Math.round(this.pz * 10) / 10,
      },
    };
  }

  private loop = (time: number): void => {
    if (this.disposed || this.contextLost) {
      this.rafId = 0;
      return;
    }
    this.rafId = requestAnimationFrame(this.loop);
    this.timer.update(time);
    const dt = Math.min(0.05, Math.max(0.001, this.timer.getDelta()));
    this.stepSimulation(dt);
    this.updateFloatingDamages(dt);
    this.renderer.render(this.scene, this.camera);
  };

  public stepSimulation(dt: number): void {
    this.simTime += dt;

    if (this.screenMode === 'title') {
      const orbitAng = this.simTime * 0.28;
      this.playerRoot.position.set(0, 0, 0);
      this.playerModelHolder.position.y = Math.sin(this.simTime * 2.5) * 0.06;
      this.playerModelHolder.rotation.set(0, Math.sin(this.simTime * 0.6) * 0.35, 0);
      this.updatePlayerAura(this.simTime);

      const camDist = 9.5;
      this.camera.position.set(Math.sin(orbitAng) * camDist, 3.8, Math.cos(orbitAng) * camDist);
      this.camera.lookAt(0, 1.35, 0);
      this.keysJustPressed.clear();
      return;
    }

    if (this.screenMode === 'shop' || this.screenMode === 'victory') {
      // Gently spin player hero in background so player sees live 3D customization & victory celebration!
      this.playerModelHolder.rotation.y = lerpAngle(this.playerModelHolder.rotation.y, this.cameraYaw + Math.PI + Math.sin(this.simTime * 0.9) * 0.5, dt * 4);
      this.updatePlayerAura(this.simTime);
      this.keysJustPressed.clear();
      return;
    }

    if (this.screenMode !== 'playing') {
      this.keysJustPressed.clear();
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.keysJustPressed.clear();
      return;
    }

    // Continuous edge-orbit when Free Mouse Orbit is ON and cursor rests near left/right screen edge
    const settings = this.hooks.getProfile().settings;
    if (settings.freeMouseOrbit && !this.isTouchMode && this.hasHoverPointer && this.hoverEdgeDir !== 0) {
      this.orbitCamera(this.hoverEdgeDir * 2.4 * settings.mouseSensitivity * dt, 0);
    }

    this.updateTimers(dt);
    this.updatePlayerMovement(dt);
    if (this.screenMode !== 'playing') {
      this.keysJustPressed.clear();
      return;
    }
    this.updateWeapons(dt);
    if (this.screenMode !== 'playing') {
      this.keysJustPressed.clear();
      return;
    }
    this.updateBoomerangs(dt);
    if (this.screenMode !== 'playing') {
      this.keysJustPressed.clear();
      return;
    }
    this.updateActiveSkills(dt);
    if (this.screenMode !== 'playing') {
      this.keysJustPressed.clear();
      return;
    }
    this.updateMeteors(dt);
    if (this.screenMode !== 'playing') {
      this.keysJustPressed.clear();
      return;
    }
    this.updateWaveSpawner(dt);
    this.updateEnemies(dt);
    if (this.screenMode !== 'playing') {
      this.keysJustPressed.clear();
      return;
    }
    this.updateBullets(dt);
    if (this.screenMode !== 'playing') {
      this.keysJustPressed.clear();
      return;
    }
    this.updatePickups(dt);
    this.updateSparksAndVfx(dt);
    this.updatePlayerAura(this.simTime);
    this.updateCamera(dt);

    const snapX = Math.round(this.px * 2) * 0.5;
    const snapZ = Math.round(this.pz * 2) * 0.5;
    this.sunLight.position.set(snapX + 22, 34, snapZ + 18);
    this.sunLight.target.position.set(snapX, 0, snapZ);

    this.keysJustPressed.clear();

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateTimers(dt: number): void {
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1.0;
    }
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);

    if (this.regenRate > 0 && this.hp > 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + this.regenRate * dt);
    }

    if (this.playerFlashTimer > 0) {
      this.playerFlashTimer -= dt;
      if (this.playerFlashTimer <= 0) {
        this.applyPlayerCosmetics();
      }
    }

    if (this.skillState.nova.cd > 0) this.skillState.nova.cd = Math.max(0, this.skillState.nova.cd - dt);
    if (this.skillState.blades.cd > 0) this.skillState.blades.cd = Math.max(0, this.skillState.blades.cd - dt);
    if (this.skillState.strike.cd > 0) this.skillState.strike.cd = Math.max(0, this.skillState.strike.cd - dt);
    if (this.skillState.meteor.cd > 0) this.skillState.meteor.cd = Math.max(0, this.skillState.meteor.cd - dt);
  }

  private readInput(dt: number): void {
    let forward = 0;
    let right = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) forward += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) forward -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) right += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) right -= 1;

    // Virtual mobile thumbstick input
    if (this.touchMoveX !== 0 || this.touchMoveY !== 0) {
      right += this.touchMoveX;
      forward -= this.touchMoveY;
    }

    let dash =
      this.keysJustPressed.has('Space') ||
      this.keysJustPressed.has('ShiftLeft') ||
      this.keysJustPressed.has('ShiftRight');
    let nova = this.keysJustPressed.has('KeyQ') || this.keysJustPressed.has('Digit1');
    let blades = this.keysJustPressed.has('KeyE') || this.keysJustPressed.has('Digit2');
    let strike = this.keysJustPressed.has('KeyF') || this.keysJustPressed.has('Digit3');
    let meteor = this.keysJustPressed.has('KeyR') || this.keysJustPressed.has('Digit4');

    const pads = navigator.getGamepads?.();
    if (pads) {
      for (let i = 0; i < pads.length; i++) {
        const pad = pads[i];
        if (!pad) continue;
        const ax = pad.axes[0] ?? 0;
        const ay = pad.axes[1] ?? 0;
        if (Math.hypot(ax, ay) > 0.2) {
          right += ax;
          forward -= ay;
        }
        const rx = pad.axes[2] ?? 0;
        if (Math.abs(rx) > 0.22) {
          this.cameraYaw -= rx * 2.7 * dt;
        }
        const b0 = !!pad.buttons[0]?.pressed;
        const b1 = !!pad.buttons[1]?.pressed;
        const b2 = !!pad.buttons[2]?.pressed;
        const b3 = !!pad.buttons[3]?.pressed;
        const b4 = !!pad.buttons[4]?.pressed || !!pad.buttons[5]?.pressed;
        if (b0 && !this.gpPrevButtons[0]) dash = true;
        if (b1 && !this.gpPrevButtons[1]) nova = true;
        if (b2 && !this.gpPrevButtons[2]) blades = true;
        if (b3 && !this.gpPrevButtons[3]) strike = true;
        if (b4 && !this.gpPrevButtons[4]) meteor = true;
        this.gpPrevButtons[0] = b0;
        this.gpPrevButtons[1] = b1;
        this.gpPrevButtons[2] = b2;
        this.gpPrevButtons[3] = b3;
        this.gpPrevButtons[4] = b4;
      }
    }

    const effectiveCamYaw = this.cameraYaw + (this.cameraMode === 'side' ? 0.82 : 0);
    const camFwdX = -Math.sin(effectiveCamYaw);
    const camFwdZ = -Math.cos(effectiveCamYaw);
    const camRightX = Math.cos(effectiveCamYaw);
    const camRightZ = -Math.sin(effectiveCamYaw);

    let mx = camFwdX * forward + camRightX * right;
    let mz = camFwdZ * forward + camRightZ * right;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }

    this.inputResult.mx = mx;
    this.inputResult.mz = mz;
    this.inputResult.dash = dash;
    this.inputResult.nova = nova;
    this.inputResult.blades = blades;
    this.inputResult.strike = strike;
    this.inputResult.meteor = meteor;
  }

  private resolveObstacles(x: number, z: number, entityRadius: number): void {
    let rx = x;
    let rz = z;
    const distFromCenter = Math.hypot(rx, rz);
    const maxR = ARENA_RADIUS - entityRadius - 0.3;
    if (distFromCenter > maxR && distFromCenter > 0.001) {
      const scale = maxR / distFromCenter;
      rx *= scale;
      rz *= scale;
    }

    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      const dx = rx - obs.x;
      const dz = rz - obs.z;
      const minD = obs.radius + entityRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD && dSq > 0.00001) {
        const d = Math.sqrt(dSq);
        const push = minD - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
      }
    }
    this.scratchPos.x = rx;
    this.scratchPos.z = rz;
  }

  private updatePlayerMovement(dt: number): void {
    const profile = this.hooks.getProfile();
    const avatar = AVATARS[profile.avatarId];
    this.readInput(dt);
    const { mx, mz, dash, nova, blades, strike, meteor } = this.inputResult;

    const moveLen = Math.hypot(mx, mz);
    const isMoving = moveLen > 0.05;
    if (isMoving) {
      this.dashDirX = mx / moveLen;
      this.dashDirZ = mz / moveLen;
    }

    if (dash) this.tryDash();
    if (nova) this.trySkill('nova');
    if (blades) this.trySkill('blades');
    if (strike) this.trySkill('strike');
    if (meteor) this.trySkill('meteor');

    let vx = 0;
    let vz = 0;
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const dashSpeed = 36 * Math.sqrt(this.speedMult);
      vx = this.dashDirX * dashSpeed;
      vz = this.dashDirZ * dashSpeed;
      this.afterimageTimer -= dt;
      if (this.afterimageTimer <= 0) {
        this.afterimageTimer = 0.036;
        this.spawnDashAfterimage(0.6);
      }
    } else {
      const moveSpeed = avatar.baseSpeed * this.speedMult;
      vx = mx * moveSpeed;
      vz = mz * moveSpeed;

      const skin = SKINS[profile.skinId];
      if (isMoving && skin.tier >= 2) {
        this.afterimageTimer -= dt;
        if (this.afterimageTimer <= 0) {
          this.afterimageTimer = Math.max(0.08, 0.2 / skin.trailRate);
          this.spawnDashAfterimage(0.32);
        }
      }
    }

    this.resolveObstacles(this.px + vx * dt, this.pz + vz * dt, 0.72);
    this.px = this.scratchPos.x;
    this.pz = this.scratchPos.z;
    this.playerRoot.position.set(this.px, 0, this.pz);

    // Smoothly turn player character to face the direction of movement when Arrow/WASD pressed!
    let targetYaw = this.playerYaw;
    if (isMoving) {
      targetYaw = faceDirYaw(mx, mz);
    } else if (profile.settings.autoFire) {
      const nearest = this.findNearestEnemy(this.px, this.pz, 28);
      if (nearest) {
        targetYaw = faceDirYaw(nearest.x - this.px, nearest.z - this.pz);
      }
    }

    this.playerYaw = lerpAngle(this.playerYaw, targetYaw, Math.min(1, dt * 15));
    this.playerModelHolder.rotation.y = this.playerYaw;

    // Snappy voxel limb stride & run bob
    if (isMoving || this.dashTimer > 0) {
      this.moveBobTime += dt * (this.dashTimer > 0 ? 22 : 14);
      const swing = Math.sin(this.moveBobTime);
      this.playerModelHolder.position.y = Math.abs(swing) * 0.14;
      this.playerModelHolder.rotation.x = this.dashTimer > 0 ? -0.32 : -0.12;
      if (this.activeRig?.leftLeg && this.activeRig?.rightLeg) {
        this.activeRig.leftLeg.rotation.x = swing * 0.65;
        this.activeRig.rightLeg.rotation.x = -swing * 0.65;
      }
      if (this.activeRig?.leftArm && this.activeRig?.rightArm) {
        this.activeRig.leftArm.rotation.x = -swing * 0.45;
        this.activeRig.rightArm.rotation.x = swing * 0.25 - 0.35;
      }
    } else {
      const bodyDamp = Math.exp(-dt * 10);
      const limbDamp = Math.exp(-dt * 13);
      this.playerModelHolder.position.y *= bodyDamp;
      this.playerModelHolder.rotation.x *= bodyDamp;
      if (this.activeRig?.leftLeg && this.activeRig?.rightLeg) {
        this.activeRig.leftLeg.rotation.x *= limbDamp;
        this.activeRig.rightLeg.rotation.x *= limbDamp;
      }
      if (this.activeRig?.leftArm && this.activeRig?.rightArm) {
        this.activeRig.leftArm.rotation.x *= limbDamp;
        this.activeRig.rightArm.rotation.x *= limbDamp;
      }
    }
  }

  private updateCamera(dt: number): void {
    const isSide = this.cameraMode === 'side';
    const yawOffset = isSide ? 0.82 : 0;
    const yaw = this.cameraYaw + yawOffset;
    const dist = this.cameraDist + (isSide ? 1.2 : 0);
    const horizDist = Math.cos(this.cameraPitch) * dist;
    const height = Math.max(2.6, Math.sin(this.cameraPitch) * dist + 1.4);

    const desiredX = this.px + Math.sin(yaw) * horizDist;
    const desiredZ = this.pz + Math.cos(yaw) * horizDist;
    const desiredY = height;

    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const lookX = this.px + fwdX * 1.6;
    const lookZ = this.pz + fwdZ * 1.6;

    const smooth = 1 - Math.exp(-dt * 10);
    this.camPos.x += (desiredX - this.camPos.x) * smooth;
    this.camPos.y += (desiredY - this.camPos.y) * smooth;
    this.camPos.z += (desiredZ - this.camPos.z) * smooth;

    this.camTarget.x += (lookX - this.camTarget.x) * smooth;
    this.camTarget.y += (1.55 - this.camTarget.y) * smooth;
    this.camTarget.z += (lookZ - this.camTarget.z) * smooth;

    const targetFov = this.dashTimer > 0 ? 64 : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
      this.camera.updateProjectionMatrix();
    }

    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      const mag = this.shakeIntensity * (this.shakeTime / 0.22);
      sx = (Math.random() - 0.5) * mag;
      sy = (Math.random() - 0.5) * mag;
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camTarget);
  }

  private triggerShake(duration: number, intensity: number): void {
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private tryDash(): void {
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;
    this.dashTimer = 0.17;
    this.dashCooldown = this.dashMaxCooldown;
    this.invulnTimer = Math.max(this.invulnTimer, 0.28);
    this.hooks.audio.playSfx('dash', { volume: 0.75 });
    navigator.vibrate?.(15);

    const pal = PALETTES[this.hooks.getProfile().paletteId];
    this.spawnBurst(this.px, 1.0, this.pz, pal.primary, 10, 9);
  }

  private spawnRingVfx(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    opacity: number,
    duration: number,
    flat: boolean,
    yaw = 0
  ): void {
    for (let i = 0; i < this.ringVfxPool.length; i++) {
      const slot = this.ringVfxPool[i];
      if (!slot.active) {
        slot.active = true;
        slot.life = duration;
        slot.maxLife = duration;
        slot.startScale = startScale;
        slot.endScale = endScale;
        slot.startOpacity = opacity;
        slot.flat = flat;
        slot.mat.color.setHex(colorHex);
        slot.mat.opacity = opacity;
        slot.mesh.position.set(x, y, z);
        if (flat) {
          slot.mesh.rotation.set(Math.PI / 2, 0, 0);
          slot.mesh.scale.set(startScale, startScale, 1);
        } else {
          slot.mesh.rotation.set(0, yaw, 0);
          slot.mesh.scale.setScalar(startScale);
        }
        slot.mesh.visible = true;
        return;
      }
    }
  }

  private spawnDashAfterimage(opacity = 0.55): void {
    const pal = PALETTES[this.hooks.getProfile().paletteId];
    this.spawnRingVfx(this.px, 0.95, this.pz, pal.accent, 0.68, 1.18, opacity, 0.22, false, this.playerYaw);
  }

  private trySkill(sid: SkillId): void {
    const st = this.skillState[sid];
    if (st.level <= 0 || st.cd > 0) return;

    const stats = getSkillStats(sid, st.level);
    st.maxCd = stats.cooldown;
    st.cd = stats.cooldown;
    const pal = PALETTES[this.hooks.getProfile().paletteId];

    if (sid === 'nova') {
      this.hooks.audio.playSfx('skill_nova', { volume: 0.85 });
      this.triggerShake(0.2, 0.55);
      const radius = stats.radius;
      const dmg = stats.damage * this.damageMult;

      this.spawnRingVfx(this.px, 0.45, this.pz, pal.primary, 0.8, radius, 0.95, 0.34, true);

      for (let i = 0; i < this.bulletPool.length; i++) {
        const b = this.bulletPool[i];
        if (b.active && b.fromEnemy && Math.hypot(b.x - this.px, b.z - this.pz) <= radius) {
          this.spawnBurst(b.x, b.y, b.z, 0xff2a85, 4, 6);
          b.active = false;
        }
      }

      for (let i = this.activeEnemies.length - 1; i >= 0; i--) {
        if (this.screenMode !== 'playing') break;
        if (i >= this.activeEnemies.length) continue;
        const e = this.activeEnemies[i];
        if (!e || !e.active) continue;
        const dist = Math.hypot(e.x - this.px, e.z - this.pz);
        if (dist <= radius) {
          const nx = dist > 0.01 ? (e.x - this.px) / dist : 1;
          const nz = dist > 0.01 ? (e.z - this.pz) / dist : 0;
          const kb = e.type === 'boss' ? 1.8 : 4.8;
          this.resolveObstacles(e.x + nx * kb, e.z + nz * kb, e.hitRadius);
          e.x = this.scratchPos.x;
          e.z = this.scratchPos.z;
          this.damageEnemy(e, dmg, true);
        }
      }
    } else if (sid === 'blades') {
      this.hooks.audio.playSfx('skill_blade', { volume: 0.8 });
      this.bladeSpinTimer = stats.duration;
    } else if (sid === 'strike') {
      this.hooks.audio.playSfx('fire_katana', { volume: 0.9, rate: 0.85 });
      this.triggerShake(0.18, 0.45);
      this.invulnTimer = Math.max(this.invulnTimer, 0.48);

      this.strikeTargets.length = 0;
      for (let i = 0; i < this.activeEnemies.length; i++) {
        const e = this.activeEnemies[i];
        if (e && e.active && e.hp > 0) this.strikeTargets.push(e);
      }
      this.strikeTargets.sort(
        (a, b) =>
          (a.x - this.px) * (a.x - this.px) +
          (a.z - this.pz) * (a.z - this.pz) -
          ((b.x - this.px) * (b.x - this.px) + (b.z - this.pz) * (b.z - this.pz))
      );

      const maxTargets = Math.min(this.strikeTargets.length, stats.count);
      const dmg = stats.damage * this.damageMult;
      let prevX = this.px;
      let prevZ = this.pz;

      for (let i = 0; i < maxTargets; i++) {
        if (this.screenMode !== 'playing') break;
        const target = this.strikeTargets[i];
        if (!target || !target.active || target.hp <= 0) continue;
        this.spawnBeam3D(prevX, 1.15, prevZ, target.x, 1.15, target.z, 0xffd43b, 0.24, 0.28);
        prevX = target.x;
        prevZ = target.z;
        this.spawnBurst(target.x, 1.1, target.z, 0xffd43b, 7, 9);
        this.damageEnemy(target, dmg, true);
      }
      if (maxTargets > 0) {
        this.resolveObstacles(prevX, prevZ, 0.72);
        this.px = this.scratchPos.x;
        this.pz = this.scratchPos.z;
        this.playerRoot.position.set(this.px, 0, this.pz);
      }
    } else if (sid === 'meteor') {
      this.hooks.audio.playSfx('skill_nova', { volume: 0.85, rate: 0.7 });
      this.triggerShake(0.24, 0.5);
      const count = stats.count;
      const dmg = stats.damage * this.damageMult;
      const radius = stats.radius;

      for (let k = 0; k < count; k++) {
        let tx = this.px + (Math.random() - 0.5) * 18;
        let tz = this.pz + (Math.random() - 0.5) * 18;
        if (this.activeEnemies.length > 0) {
          const target = this.activeEnemies[k % this.activeEnemies.length];
          if (target && target.active) {
            tx = target.x + (Math.random() - 0.5) * 2.5;
            tz = target.z + (Math.random() - 0.5) * 2.5;
          }
        }
        this.spawnMeteor(tx, tz, 14 + k * 2.2, dmg, radius);
      }
    }
  }

  private spawnMeteor(x: number, z: number, startY: number, damage: number, radius: number): void {
    for (let i = 0; i < this.meteorPool.length; i++) {
      const m = this.meteorPool[i];
      if (!m.active) {
        m.active = true;
        m.x = x;
        m.y = startY;
        m.z = z;
        m.vy = -34;
        m.damage = damage;
        m.radius = radius;
        m.mesh.position.set(x, startY, z);
        m.mesh.visible = true;
        // Landing ring telegraph
        this.spawnRingVfx(x, 0.12, z, 0xff5a36, 0.6, radius, 0.65, 0.45, true);
        return;
      }
    }
  }

  private updateMeteors(dt: number): void {
    for (let i = 0; i < this.meteorPool.length; i++) {
      if (this.screenMode !== 'playing') return;
      const m = this.meteorPool[i];
      if (!m.active) continue;
      m.y += m.vy * dt;
      m.mesh.position.set(m.x, m.y, m.z);
      m.mesh.rotation.x += dt * 9;
      m.mesh.rotation.y += dt * 7;

      if (m.y <= 0.5) {
        m.active = false;
        m.mesh.visible = false;
        this.hooks.audio.playSfx('kill', { volume: 0.6, rate: 0.72 });
        this.triggerShake(0.16, 0.45);
        this.spawnRingVfx(m.x, 0.35, m.z, 0xffd43b, 0.8, m.radius, 0.95, 0.28, true);
        this.spawnBurst(m.x, 0.8, m.z, 0xff5a36, 12, 11);

        for (let j = this.activeEnemies.length - 1; j >= 0; j--) {
          if (this.screenMode !== 'playing') break;
          if (j >= this.activeEnemies.length) continue;
          const e = this.activeEnemies[j];
          if (!e || !e.active) continue;
          if (Math.hypot(e.x - m.x, e.z - m.z) <= m.radius + e.hitRadius) {
            this.damageEnemy(e, m.damage, true);
          }
        }
      }
    }
  }

  private updateWeapons(dt: number): void {
    const profile = this.hooks.getProfile();
    const shouldFire = profile.settings.autoFire || this.pointerDown || this.manualTouchFire;

    // 1. Autonomous 3D Plasma Orbiters
    const orbLvl = this.weaponLevels.orbiter ?? 0;
    const orbCount = orbLvl > 0 ? Math.min(this.orbiterMeshes.length, 1 + orbLvl) : 0;
    if (orbCount > 0) {
      this.orbiterAngle += dt * (3.8 + orbLvl * 0.45);
      const radius = 3.2 + orbLvl * 0.35;
      const dmg = (WEAPONS.orbiter.baseDamage + orbLvl * 8) * this.damageMult;
      for (let i = 0; i < this.orbiterMeshes.length; i++) {
        if (this.screenMode !== 'playing') return;
        const mesh = this.orbiterMeshes[i];
        if (i >= orbCount) {
          mesh.visible = false;
          continue;
        }
        const ang = this.orbiterAngle + (i * Math.PI * 2) / orbCount;
        const ox = this.px + Math.cos(ang) * radius;
        const oz = this.pz + Math.sin(ang) * radius;
        mesh.visible = true;
        mesh.position.set(ox, 1.15 + Math.sin(this.simTime * 6 + i) * 0.15, oz);
        mesh.rotation.y = this.simTime * 4;

        for (let j = this.activeEnemies.length - 1; j >= 0; j--) {
          if (this.screenMode !== 'playing') return;
          if (j >= this.activeEnemies.length) continue;
          const e = this.activeEnemies[j];
          if (!e || !e.active) continue;
          const r = e.hitRadius + 0.65;
          const dx = ox - e.x;
          const dz = oz - e.z;
          if (dx * dx + dz * dz < r * r) {
            const last = this.orbiterHitTimers.get(e.uid) ?? 0;
            if (this.simTime - last > 0.28) {
              this.orbiterHitTimers.set(e.uid, this.simTime);
              this.applyCritAndDamage(e, dmg);
            }
          }
        }
      }
    } else {
      for (let i = 0; i < this.orbiterMeshes.length; i++) this.orbiterMeshes[i].visible = false;
    }

    if (!shouldFire || this.screenMode !== 'playing') return;

    // Independent auto-fire target aim (so player can run in any Arrow/WASD direction while weapons track foes!)
    const nearest = this.findNearestEnemy(this.px, this.pz, 28);
    const aimYaw = nearest ? faceDirYaw(nearest.x - this.px, nearest.z - this.pz) : this.playerYaw;
    const aimX = -Math.sin(aimYaw);
    const aimZ = -Math.cos(aimYaw);

    const weaponOrder: WeaponId[] = ['pulse', 'scatter', 'katana', 'boomerang', 'chainvolt', 'rail', 'hammer'];
    for (let wIdx = 0; wIdx < weaponOrder.length; wIdx++) {
      if (this.screenMode !== 'playing') return;
      const wid = weaponOrder[wIdx];
      const lvl = this.weaponLevels[wid] ?? 0;
      if (lvl <= 0) continue;

      const nextTimer = (this.weaponTimers[wid] ?? 0) - dt;
      if (nextTimer > 0) {
        this.weaponTimers[wid] = nextTimer;
        continue;
      }

      const cfg = WEAPONS[wid];
      const cd = Math.max(0.09, (cfg.baseCooldown * Math.pow(0.91, lvl - 1)) / this.fireRateMult);
      this.weaponTimers[wid] = cd;
      const dmg = cfg.baseDamage * (1 + (lvl - 1) * 0.28) * this.damageMult;

      if (wid === 'pulse') {
        this.hooks.audio.playSfx('fire_pulse', { volume: 0.4 });
        const shots = lvl >= 4 ? 3 : lvl >= 2 ? 2 : 1;
        const spread = 0.08;
        for (let i = 0; i < shots; i++) {
          const offset = (i - (shots - 1) / 2) * spread;
          const yw = aimYaw + offset;
          this.spawnBullet(
            this.px - Math.sin(yw) * 0.9,
            1.15,
            this.pz - Math.cos(yw) * 0.9,
            -Math.sin(yw) * 35,
            -Math.cos(yw) * 35,
            dmg,
            cfg.color,
            0.9,
            lvl >= 3 ? 2 : 1,
            false
          );
        }
      } else if (wid === 'scatter') {
        this.hooks.audio.playSfx('fire_scatter', { volume: 0.46 });
        this.spawnRingVfx(this.px + aimX * 1.1, 1.1, this.pz + aimZ * 1.1, cfg.color, 0.3, 1.8, 0.75, 0.14, false, aimYaw);
        const pellets = 4 + lvl;
        const arc = 0.56;
        for (let i = 0; i < pellets; i++) {
          const offset = -arc / 2 + (arc * i) / (pellets - 1);
          const yw = aimYaw + offset;
          this.spawnBullet(
            this.px - Math.sin(yw) * 0.8,
            1.15,
            this.pz - Math.cos(yw) * 0.8,
            -Math.sin(yw) * 28,
            -Math.cos(yw) * 28,
            dmg,
            cfg.color,
            0.46,
            1,
            false
          );
        }
      } else if (wid === 'katana') {
        this.hooks.audio.playSfx('fire_katana', { volume: 0.52 });
        const reach = 5.6 + lvl * 0.7;
        const halfArc = 1.05;
        this.spawnSlashVfx(this.px, 1.05, this.pz, Math.atan2(-aimZ, aimX), reach, cfg.color);

        for (let j = this.activeEnemies.length - 1; j >= 0; j--) {
          if (this.screenMode !== 'playing') return;
          if (j >= this.activeEnemies.length) continue;
          const e = this.activeEnemies[j];
          if (!e || !e.active) continue;
          const dist = Math.hypot(e.x - this.px, e.z - this.pz);
          if (dist <= reach + e.hitRadius) {
            const angTo = faceDirYaw(e.x - this.px, e.z - this.pz);
            if (Math.abs(wrapAngle(angTo - aimYaw)) <= halfArc + 0.28) {
              this.applyCritAndDamage(e, dmg);
            }
          }
        }
      } else if (wid === 'boomerang') {
        this.hooks.audio.playSfx('skill_blade', { volume: 0.45, rate: 1.35 });
        const count = lvl >= 4 ? 3 : lvl >= 2 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const offset = (i - (count - 1) / 2) * 0.35;
          const yw = aimYaw + offset;
          this.spawnBoomerang(-Math.sin(yw), -Math.cos(yw), dmg);
        }
      } else if (wid === 'chainvolt') {
        if (!nearest || !nearest.active) continue;
        this.hooks.audio.playSfx('fire_pulse', { volume: 0.55, rate: 1.45 });
        const jumps = Math.min(6, 2 + lvl);
        const hitSet = this.chainHitSet;
        hitSet.clear();
        let curX = this.px;
        let curZ = this.pz;
        let currentTarget: EnemyEntity | null = nearest;

        for (let hop = 0; hop < jumps && currentTarget; hop++) {
          if (this.screenMode !== 'playing') return;
          if (!currentTarget.active) break;
          hitSet.add(currentTarget.uid);
          this.spawnBeam3D(curX, 1.25, curZ, currentTarget.x, 1.25, currentTarget.z, cfg.color, 0.16, 0.18);
          this.spawnBurst(currentTarget.x, 1.2, currentTarget.z, 0xffe66d, 5, 8);
          curX = currentTarget.x;
          curZ = currentTarget.z;
          this.applyCritAndDamage(currentTarget, dmg * Math.pow(0.88, hop));
          if (this.screenMode !== 'playing') return;

          // Find next closest unhit enemy within 11m
          let nextBest: EnemyEntity | null = null;
          let bestD2 = 11 * 11;
          for (let k = 0; k < this.activeEnemies.length; k++) {
            const cand = this.activeEnemies[k];
            if (!cand || !cand.active || cand.hp <= 0 || hitSet.has(cand.uid)) continue;
            const d2 = (cand.x - curX) * (cand.x - curX) + (cand.z - curZ) * (cand.z - curZ);
            if (d2 < bestD2) {
              bestD2 = d2;
              nextBest = cand;
            }
          }
          currentTarget = nextBest;
        }
      } else if (wid === 'rail') {
        this.hooks.audio.playSfx('fire_pulse', { volume: 0.6, rate: 0.65 });
        const beamLen = 32;
        const ex = this.px + aimX * beamLen;
        const ez = this.pz + aimZ * beamLen;
        this.spawnBeam3D(this.px + aimX * 0.8, 1.15, this.pz + aimZ * 0.8, ex, 1.15, ez, cfg.color, 0.24 + lvl * 0.04, 0.24);

        for (let j = this.activeEnemies.length - 1; j >= 0; j--) {
          if (this.screenMode !== 'playing') return;
          if (j >= this.activeEnemies.length) continue;
          const e = this.activeEnemies[j];
          if (!e || !e.active) continue;
          const t = Math.max(0, Math.min(1, ((e.x - this.px) * aimX + (e.z - this.pz) * aimZ) / beamLen));
          const cx = this.px + aimX * beamLen * t;
          const cz = this.pz + aimZ * beamLen * t;
          if (Math.hypot(e.x - cx, e.z - cz) <= e.hitRadius + 0.65) {
            this.damageEnemy(e, dmg, true);
          }
        }
      } else if (wid === 'hammer') {
        const cx = nearest && nearest.active ? nearest.x : this.px + aimX * 4;
        const cz = nearest && nearest.active ? nearest.z : this.pz + aimZ * 4;
        const slamR = 4.8 + lvl * 0.65;
        this.hooks.audio.playSfx('skill_nova', { volume: 0.65, rate: 0.78 });
        this.triggerShake(0.14, 0.38);
        // Dramatic vertical voxel slam pillar + expanding explosive ring!
        this.spawnBeam3D(cx, 0.2, cz, cx, 6.5, cz, 0xffd43b, 0.55, 0.24);
        this.spawnRingVfx(cx, 0.35, cz, cfg.color, 0.6, slamR, 0.95, 0.3, true);
        this.spawnBurst(cx, 0.8, cz, 0xff6b2b, 12, 10);

        for (let j = this.activeEnemies.length - 1; j >= 0; j--) {
          if (this.screenMode !== 'playing') return;
          if (j >= this.activeEnemies.length) continue;
          const e = this.activeEnemies[j];
          if (!e || !e.active) continue;
          const d = Math.hypot(e.x - cx, e.z - cz);
          if (d <= slamR + e.hitRadius) {
            const nx = d > 0.01 ? (e.x - cx) / d : 1;
            const nz = d > 0.01 ? (e.z - cz) / d : 0;
            const kb = e.type === 'boss' ? 1.2 : 3.5;
            this.resolveObstacles(e.x + nx * kb, e.z + nz * kb, e.hitRadius);
            e.x = this.scratchPos.x;
            e.z = this.scratchPos.z;
            this.applyCritAndDamage(e, dmg);
          }
        }
      }
    }
  }

  private spawnBoomerang(dirX: number, dirZ: number, damage: number): void {
    for (let i = 0; i < this.boomerangPool.length; i++) {
      const b = this.boomerangPool[i];
      if (!b.active) {
        b.active = true;
        b.x = this.px + dirX * 0.9;
        b.z = this.pz + dirZ * 0.9;
        b.vx = dirX * 26;
        b.vz = dirZ * 26;
        b.life = 1.6;
        b.maxLife = 1.6;
        b.returning = false;
        b.damage = damage;
        b.hitCooldowns.clear();
        b.mesh.position.set(b.x, 1.15, b.z);
        b.mesh.visible = true;
        return;
      }
    }
  }

  private updateBoomerangs(dt: number): void {
    for (let i = 0; i < this.boomerangPool.length; i++) {
      if (this.screenMode !== 'playing') return;
      const b = this.boomerangPool[i];
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        b.mesh.visible = false;
        b.hitCooldowns.clear();
        continue;
      }

      if (b.life < b.maxLife * 0.55) {
        b.returning = true;
      }

      if (b.returning) {
        const dx = this.px - b.x;
        const dz = this.pz - b.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.25) {
          b.active = false;
          b.mesh.visible = false;
          b.hitCooldowns.clear();
          continue;
        }
        const spd = 29;
        b.vx += ((dx / dist) * spd - b.vx) * Math.min(1, dt * 8);
        b.vz += ((dz / dist) * spd - b.vz) * Math.min(1, dt * 8);
      } else {
        // Gentle homing steer toward nearest enemy while outbound
        const target = this.findNearestEnemy(b.x, b.z, 12);
        if (target) {
          const dx = target.x - b.x;
          const dz = target.z - b.z;
          const d = Math.max(0.01, Math.hypot(dx, dz));
          b.vx += ((dx / d) * 26 - b.vx) * Math.min(1, dt * 4.5);
          b.vz += ((dz / d) * 26 - b.vz) * Math.min(1, dt * 4.5);
        }
      }

      b.x += b.vx * dt;
      b.z += b.vz * dt;
      b.mesh.position.set(b.x, 1.15, b.z);
      b.mesh.rotation.y += dt * 18;

      for (let j = this.activeEnemies.length - 1; j >= 0; j--) {
        if (this.screenMode !== 'playing') return;
        if (j >= this.activeEnemies.length) continue;
        const e = this.activeEnemies[j];
        if (!e || !e.active) continue;
        const r = e.hitRadius + 0.85;
        const dx = b.x - e.x;
        const dz = b.z - e.z;
        if (dx * dx + dz * dz < r * r) {
          const last = b.hitCooldowns.get(e.uid) ?? 0;
          if (this.simTime - last > 0.28) {
            b.hitCooldowns.set(e.uid, this.simTime);
            this.applyCritAndDamage(e, b.damage);
          }
        }
      }
    }
  }

  private applyCritAndDamage(e: EnemyEntity, baseDmg: number): void {
    const isCrit = Math.random() < this.critChance;
    this.damageEnemy(e, isCrit ? baseDmg * 1.9 : baseDmg, isCrit);
  }

  private spawnSlashVfx(x: number, y: number, z: number, rotY: number, scale: number, colorHex: number): void {
    for (let i = 0; i < this.slashVfxPool.length; i++) {
      const slot = this.slashVfxPool[i];
      if (!slot.active) {
        slot.active = true;
        slot.life = 0.16;
        slot.maxLife = 0.16;
        slot.baseScale = scale;
        slot.mat.color.setHex(colorHex);
        slot.mat.opacity = 0.85;
        slot.mesh.position.set(x, y, z);
        slot.mesh.rotation.set(0, rotY, 0);
        slot.mesh.scale.setScalar(scale);
        slot.mesh.visible = true;
        return;
      }
    }
  }

  private updateActiveSkills(dt: number): void {
    if (this.bladeSpinTimer > 0) {
      this.bladeSpinTimer -= dt;
      this.bladeSpinAngle += dt * 11.5;
      const lvl = Math.max(1, this.skillState.blades.level);
      const stats = getSkillStats('blades', lvl);
      const count = Math.min(this.bladeMeshes.length, stats.count);
      const radius = stats.radius;
      const dmg = stats.damage * this.damageMult;

      for (let i = 0; i < this.bladeMeshes.length; i++) {
        if (this.screenMode !== 'playing') return;
        const m = this.bladeMeshes[i];
        if (i >= count) {
          m.visible = false;
          continue;
        }
        const ang = this.bladeSpinAngle + (i * Math.PI * 2) / count;
        const bx = this.px + Math.cos(ang) * radius;
        const bz = this.pz + Math.sin(ang) * radius;
        m.visible = true;
        m.position.set(bx, 1.05, bz);
        m.rotation.y = -ang;

        for (let j = this.activeEnemies.length - 1; j >= 0; j--) {
          if (this.screenMode !== 'playing') return;
          if (j >= this.activeEnemies.length) continue;
          const e = this.activeEnemies[j];
          if (!e || !e.active) continue;
          const r = e.hitRadius + 0.9;
          const dx = bx - e.x;
          const dz = bz - e.z;
          if (dx * dx + dz * dz < r * r) {
            const last = this.bladeHitTimers.get(e.uid) ?? 0;
            if (this.simTime - last > 0.18) {
              this.bladeHitTimers.set(e.uid, this.simTime);
              this.applyCritAndDamage(e, dmg);
            }
          }
        }
      }
    } else {
      for (let i = 0; i < this.bladeMeshes.length; i++) this.bladeMeshes[i].visible = false;
    }
  }

  private spawnBeam3D(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    colorHex: number,
    radius: number,
    duration: number
  ): void {
    for (let i = 0; i < this.beamVfxPool.length; i++) {
      const slot = this.beamVfxPool[i];
      if (!slot.active) {
        this.scratchVec1.set(x1, y1, z1);
        this.scratchVec2.set(x2, y2, z2);
        const len = Math.max(0.1, this.scratchVec1.distanceTo(this.scratchVec2));
        this.scratchDir.copy(this.scratchVec2).sub(this.scratchVec1).normalize();

        slot.active = true;
        slot.life = duration;
        slot.maxLife = duration;
        slot.baseRadius = radius;
        slot.len = len;
        slot.mat.color.setHex(colorHex);
        slot.mat.opacity = 0.95;
        slot.mesh.position.set((x1 + x2) * 0.5, (y1 + y2) * 0.5, (z1 + z2) * 0.5);
        slot.mesh.quaternion.setFromUnitVectors(this.scratchUp, this.scratchDir);
        slot.mesh.scale.set(radius, len, radius);
        slot.mesh.visible = true;
        return;
      }
    }
  }

  private spawnBullet(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    colorHex: number,
    life: number,
    pierce: number,
    fromEnemy: boolean
  ): void {
    for (let i = 0; i < this.bulletPool.length; i++) {
      const b = this.bulletPool[i];
      if (!b.active) {
        b.active = true;
        b.x = x;
        b.y = y;
        b.z = z;
        b.vx = vx;
        b.vz = vz;
        b.yaw = fromEnemy ? 0 : faceDirYaw(vx, vz);
        b.damage = damage;
        b.life = life;
        b.pierce = pierce;
        b.fromEnemy = fromEnemy;
        b.colorHex = fromEnemy ? colorHex : colorHex;
        b.hitIds.length = 0;
        return;
      }
    }
  }

  private updateBullets(dt: number): void {
    const maxR2 = (ARENA_RADIUS + 2) * (ARENA_RADIUS + 2);
    let visibleCount = 0;

    for (let i = 0; i < this.bulletPool.length; i++) {
      const b = this.bulletPool[i];
      if (!b.active) continue;

      b.life -= dt;
      b.x += b.vx * dt;
      b.z += b.vz * dt;

      if (b.life <= 0 || b.x * b.x + b.z * b.z > maxR2) {
        b.active = false;
        continue;
      }

      if (b.fromEnemy) {
        const dx = b.x - this.px;
        const dz = b.z - this.pz;
        if (dx * dx + dz * dz < 1.05 * 1.05) {
          this.damagePlayer(b.damage);
          b.active = false;
          continue;
        }
      } else {
        for (let j = this.activeEnemies.length - 1; j >= 0; j--) {
          if (this.screenMode !== 'playing') break;
          if (j >= this.activeEnemies.length) continue;
          const e = this.activeEnemies[j];
          if (!e || !e.active) continue;
          if (b.hitIds.includes(e.uid)) continue;
          const r = e.hitRadius + 0.45;
          const dx = b.x - e.x;
          const dz = b.z - e.z;
          if (dx * dx + dz * dz < r * r) {
            b.hitIds.push(e.uid);
            this.applyCritAndDamage(e, b.damage);
            b.pierce -= 1;
            if (b.pierce <= 0) {
              b.active = false;
              break;
            }
          }
        }
        if (this.screenMode !== 'playing') break;
        if (!b.active) continue;
      }

      this.scratchObj.position.set(b.x, b.y, b.z);
      if (b.fromEnemy) {
        this.scratchObj.rotation.set(this.simTime * 6, this.simTime * 6, 0);
        this.scratchObj.scale.set(1.45, 1.45, 0.5);
      } else {
        this.scratchObj.rotation.set(0, b.yaw, 0);
        this.scratchObj.scale.set(1, 1, 1);
      }
      this.scratchObj.updateMatrix();
      this.bulletInst.setMatrixAt(visibleCount, this.scratchObj.matrix);
      this.scratchColor.setHex(b.colorHex);
      this.bulletInst.setColorAt(visibleCount, this.scratchColor);
      visibleCount++;
    }

    this.bulletInst.count = visibleCount;
    if (visibleCount > 0) {
      this.bulletInst.instanceMatrix.needsUpdate = true;
      if (this.bulletInst.instanceColor) this.bulletInst.instanceColor.needsUpdate = true;
    }
  }

  private updateWaveSpawner(dt: number): void {
    const activeBoss = this.findActiveBoss();
    const levelDuration = getLevelWaveDuration(this.wave);

    if (!this.levelBossSpawned) {
      this.waveTimer += dt;
      const progress = Math.min(1, this.waveTimer / levelDuration);

      if (progress >= 0.33 && this.wavePhase < 2) {
        this.wavePhase = 2;
        this.showSectorBanner(`LEVEL ${this.wave} • WAVE 2/3 REINFORCEMENTS!`, '#ffd43b');
        this.hooks.audio.playSfx('ui', { volume: 0.6, rate: 1.15 });
        for (let i = 0; i < 3; i++) this.spawnEnemy(this.rollEnemyType());
      } else if (progress >= 0.67 && this.wavePhase < 3) {
        this.wavePhase = 3;
        this.showSectorBanner(`LEVEL ${this.wave} • FINAL WAVE 3/3 — BOSS SOON!`, '#ff3b5c');
        this.hooks.audio.playSfx('ui', { volume: 0.65, rate: 0.9 });
        for (let i = 0; i < 4; i++) this.spawnEnemy(this.rollEnemyType());
      }

      if (this.waveTimer >= levelDuration) {
        this.levelBossSpawned = true;
        this.spawnBossForCurrentLevel();
      }
    }

    this.spawnTimer -= dt;
    // Escalating enemy density across the 3 wave phases and across levels
    const phaseBonus = (this.wavePhase - 1) * 6;
    const maxEnemies = activeBoss
      ? Math.min(28, 10 + this.wave * 2)
      : Math.min(72, 16 + this.wave * 5 + phaseBonus);
    if (this.spawnTimer <= 0 && this.activeEnemies.length < maxEnemies) {
      const phaseRateMult = this.wavePhase === 3 ? 0.8 : this.wavePhase === 2 ? 0.9 : 1.05;
      const spawnInterval =
        Math.max(0.32, (1.18 - this.wave * 0.06) * phaseRateMult) * (activeBoss ? 1.75 : 1.0);
      this.spawnTimer = spawnInterval;

      const packSize = activeBoss
        ? this.wave >= 4
          ? 2
          : 1
        : Math.min(5, 1 + Math.floor((this.wave + this.wavePhase) / 2));
      for (let i = 0; i < packSize; i++) {
        this.spawnEnemy(this.rollEnemyType());
      }
    }
  }

  public spawnBossForTest(levelNum?: number): void {
    if (typeof levelNum === 'number' && levelNum >= 1) {
      this.wave = Math.floor(levelNum);
    }
    this.levelBossSpawned = true;
    this.spawnBossForCurrentLevel();
  }

  public triggerVictoryForTest(): void {
    const bossCfg = getBossForLevel(this.wave);
    this.completeCurrentLevelVictory(bossCfg);
  }

  private spawnBossForCurrentLevel(): void {
    const bossCfg = getBossForLevel(this.wave);
    const slot = this.bossPools[bossCfg.type];
    if (!slot || slot.active) return;

    const ang = Math.random() * Math.PI * 2;
    const dist = 20;
    this.resolveObstacles(this.px + Math.cos(ang) * dist, this.pz + Math.sin(ang) * dist, bossCfg.hitRadius);

    // Stronger scaling across levels + Endless scaling for levels 11+
    const loopTier = Math.floor((this.wave - 1) / BOSS_ORDER.length);
    const hpScale = (1 + (this.wave - 1) * 0.22) * Math.pow(1.75, loopTier);
    const spdScale = 1 + Math.min(0.75, (this.wave - 1) * 0.055);
    const dmgScale = 1 + (this.wave - 1) * 0.14;

    slot.active = true;
    slot.uid = this.nextEnemyUid++;
    slot.bossLevel = this.wave;
    slot.isElite = false;
    slot.root.scale.setScalar(slot.baseScale);
    slot.x = this.scratchPos.x;
    slot.z = this.scratchPos.z;
    slot.vx = 0;
    slot.vz = 0;
    slot.yaw = 0;
    slot.hp = bossCfg.baseHp * hpScale;
    slot.maxHp = slot.hp;
    slot.speed = bossCfg.baseSpeed * spdScale;
    slot.damage = bossCfg.damage * dmgScale;
    slot.scoreValue = Math.round(bossCfg.scoreValue * (1 + loopTier * 0.8));
    slot.flashTimer = 0;
    slot.shootTimer = 1.3;
    slot.specialTimer = 2.4;
    slot.specialPhase = 0;
    slot.chargeState = 'chase';
    slot.chargeTimer = 1.7;
    slot.telegraphIdx = -1;

    for (let m = 0; m < slot.materials.length; m++) {
      slot.materials[m].emissive.copy(slot.origEmissives[m]);
      slot.materials[m].emissiveIntensity = slot.origEmissiveIntensities[m];
    }

    slot.root.position.set(slot.x, 0, slot.z);
    slot.root.visible = true;
    this.activeEnemies.push(slot);

    const prefix = loopTier > 0 ? `APEX ` : '';
    this.showSectorBanner(`BOSS LV.${this.wave} • ${prefix}${bossCfg.name}`, bossCfg.colorCss);
    this.hooks.audio.playSfx('levelup', { volume: 0.7, rate: 0.72 });
    this.triggerShake(0.25, 0.5);
    this.emitHud();
  }

  private onBossDefeated(boss: EnemyEntity): void {
    const bossCfg = boss.bossType ? BOSS_CONFIGS[boss.bossType] : getBossForLevel(this.wave);
    this.completeCurrentLevelVictory(bossCfg);
  }

  private completeCurrentLevelVictory(bossCfg: ReturnType<typeof getBossForLevel>): void {
    const profile = this.hooks.getProfile();
    const loopTier = Math.floor((this.wave - 1) / BOSS_ORDER.length);
    const coinBounty = Math.round(bossCfg.coinReward * (1 + loopTier * 0.5));

    // Auto-collect any uncollected coins/xp/heals on the arena floor so nothing is lost on Victory
    let floorCoins = 0;
    for (let i = 0; i < this.pickupPool.length; i++) {
      const p = this.pickupPool[i];
      if (!p.active) continue;
      p.active = false;
      if (p.kind === 'coin') {
        floorCoins += p.value;
      } else if (p.kind === 'xp') {
        this.xp += p.value;
      } else if (p.kind === 'heal') {
        this.hp = Math.min(this.maxHp, this.hp + p.value);
      }
    }
    this.xpInst.count = 0;
    this.coinInst.count = 0;
    this.healInst.count = 0;

    // Apply any level-ups earned from auto-collected floor XP so XP bar never overflows
    while (this.xp >= this.xpToNext) {
      this.triggerLevelUp();
    }

    const totalAddedCoins = coinBounty + floorCoins;
    this.runCoins += totalAddedCoins;
    profile.coins += totalAddedCoins;

    const clearedLevel = this.wave;
    const nextLevelNum = clearedLevel + 1;
    const levelCoinsEarned = Math.max(coinBounty, this.runCoins - this.levelStartRunCoins);

    // Clear remaining minions, enemy bullets, and telegraphs so the Victory screen is clean & safe
    for (let i = 0; i < this.activeEnemies.length; i++) {
      const e = this.activeEnemies[i];
      if (!e) continue;
      this.releaseTelegraph(e);
      e.active = false;
      e.root.visible = false;
    }
    this.activeEnemies.length = 0;
    this.enemyShadowInst.count = 0;
    for (let i = 0; i < this.bulletPool.length; i++) this.bulletPool[i].active = false;
    this.bulletInst.count = 0;
    this.bladeSpinTimer = 0;
    for (const m of this.bladeMeshes) m.visible = false;

    profile.bestWave = Math.max(profile.bestWave, nextLevelNum);
    profile.highestCompletedLevel = Math.max(profile.highestCompletedLevel ?? 0, clearedLevel);
    profile.highScore = Math.max(profile.highScore, this.score);

    this.resetHoverPointer();
    this.keysDown.clear();
    this.setScreenMode('victory');

    this.hooks.audio.playSfx('levelup', { volume: 0.9, rate: 1.08 });
    this.showSectorBanner(`LEVEL ${clearedLevel} VICTORY!`, '#22f59d');

    const nextBoss = getBossForLevel(nextLevelNum);
    const nextTheme = ARENA_THEMES[nextBoss.themeIndex] ?? ARENA_THEMES[0];
    const nextLoopTier = Math.floor((nextLevelNum - 1) / BOSS_ORDER.length);
    const nextBossLabel = `${nextLoopTier > 0 ? 'APEX ' : ''}${nextBoss.name}`;

    this.emitHud();
    this.hooks.onLevelVictory({
      clearedLevel,
      nextLevel: nextLevelNum,
      bossName: `${loopTier > 0 ? 'APEX ' : ''}${bossCfg.name}`,
      bossColorCss: bossCfg.colorCss,
      levelCoinsEarned,
      bossBounty: coinBounty,
      totalCoins: profile.coins,
      score: this.score,
      kills: this.kills,
      nextThemeName: nextTheme.name,
      nextBossName: nextBossLabel,
      nextThreatLabel: getLevelThreatLabel(nextLevelNum),
    });
  }

  private applyTheme(index: number): void {
    const theme = ARENA_THEMES[index] ?? ARENA_THEMES[0];
    if (this.scene.background instanceof THREE.Color) this.scene.background.setHex(theme.fogColor);
    if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.color.setHex(theme.fogColor);
    this.hemiLight.color.setHex(theme.hemiSky);
    this.hemiLight.groundColor.setHex(theme.hemiGround);
    this.sunLight.color.setHex(theme.sunColor);
    this.skyMat.uniforms.uTop.value.setHex(theme.skyTop);
    this.skyMat.uniforms.uHorizon.value.setHex(theme.skyHorizon);
    if (this.boundaryRingMat) this.boundaryRingMat.color.setHex(theme.borderColor);
    if (this.pylonCrystalMat) this.pylonCrystalMat.color.setHex(theme.borderColor);
  }

  private rollEnemyType(): Exclude<EnemyType, 'boss'> {
    const r = Math.random();
    const chargerChance = this.wave >= 3 ? Math.min(0.34, 0.22 + (this.wave - 3) * 0.03) : 0;
    const shooterChance = this.wave >= 2 ? Math.min(0.36, 0.28 + (this.wave - 2) * 0.02) : 0;
    if (r < chargerChance) return 'charger';
    if (r < chargerChance + shooterChance) return 'shooter';
    return 'swarmer';
  }

  private acquireTelegraph(x: number, z: number, nx: number, nz: number): number {
    for (let i = 0; i < this.telegraphMeshes.length; i++) {
      if (!this.telegraphUsed[i]) {
        this.telegraphUsed[i] = true;
        const m = this.telegraphMeshes[i];
        m.position.set(x + nx * 8, 0.09, z + nz * 8);
        m.rotation.set(0, faceDirYaw(nx, nz), 0);
        m.visible = true;
        return i;
      }
    }
    return -1;
  }

  private releaseTelegraph(e: EnemyEntity): void {
    if (e.telegraphIdx >= 0) {
      this.telegraphMeshes[e.telegraphIdx].visible = false;
      this.telegraphUsed[e.telegraphIdx] = false;
      e.telegraphIdx = -1;
    }
  }

  private spawnEnemy(type: Exclude<EnemyType, 'boss'>, nearX?: number, nearZ?: number): void {
    const pool = this.enemyPools[type];
    let slot: EnemyEntity | null = null;
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) {
        slot = pool[i];
        break;
      }
    }
    if (!slot) return;

    const cfg = ENEMY_CONFIGS[type];
    const eliteChance = this.wave >= 2 ? Math.min(0.45, (this.wave - 1) * 0.08) : 0;
    const isElite = Math.random() < eliteChance;

    const hitRadius = cfg.hitRadius * (isElite ? 1.2 : 1.0);
    if (nearX !== undefined && nearZ !== undefined) {
      this.resolveObstacles(nearX, nearZ, hitRadius);
    } else {
      const ang = Math.random() * Math.PI * 2;
      const dist = 19 + Math.random() * 11;
      this.resolveObstacles(this.px + Math.cos(ang) * dist, this.pz + Math.sin(ang) * dist, hitRadius);
    }

    const hpScale =
      (1 + (this.wave - 1) * 0.42 + Math.pow(Math.max(0, this.wave - 1), 1.35) * 0.12) *
      (1 + (this.level - 1) * 0.04) *
      (isElite ? 1.65 : 1.0);
    const speedScale = (1 + Math.min(1.15, (this.wave - 1) * 0.085)) * (isElite ? 1.14 : 1.0);
    const dmgScale = (1 + (this.wave - 1) * 0.18) * (isElite ? 1.25 : 1.0);

    slot.active = true;
    slot.uid = this.nextEnemyUid++;
    slot.isElite = isElite;
    slot.hitRadius = hitRadius;
    slot.x = this.scratchPos.x;
    slot.z = this.scratchPos.z;
    slot.vx = 0;
    slot.vz = 0;
    slot.yaw = 0;
    slot.hp = cfg.baseHp * hpScale;
    slot.maxHp = slot.hp;
    slot.speed = cfg.baseSpeed * speedScale;
    slot.damage = cfg.damage * dmgScale;
    slot.xpValue = Math.round(cfg.xpValue * (isElite ? 1.8 : 1.0));
    slot.coinChance = isElite ? 1.0 : cfg.coinChance;
    slot.scoreValue = Math.round(cfg.scoreValue * (isElite ? 2.0 : 1.0));
    slot.flashTimer = 0;
    slot.shootTimer = Math.max(0.75, 1.3 + Math.random() * 0.9 - (this.wave - 1) * 0.05);
    slot.specialTimer = 2.4 + Math.random() * 1.4;
    slot.chargeState = 'chase';
    slot.chargeTimer = Math.max(1.2, 2.0 + Math.random() * 1.2 - (this.wave - 1) * 0.08);
    slot.chargeDirX = 0;
    slot.chargeDirZ = 0;
    slot.leapTimer = 1.4 + Math.random() * 1.5;
    slot.bobPhase = Math.random() * Math.PI * 2;
    slot.telegraphIdx = -1;

    slot.root.scale.setScalar(slot.baseScale * (isElite ? 1.25 : 1.0));

    for (let m = 0; m < slot.materials.length; m++) {
      if (isElite) {
        slot.materials[m].emissive.setHex(0xff9f1c);
        slot.materials[m].emissiveIntensity = 0.65;
      } else {
        slot.materials[m].emissive.copy(slot.origEmissives[m]);
        slot.materials[m].emissiveIntensity = slot.origEmissiveIntensities[m];
      }
    }

    slot.root.position.set(slot.x, 0, slot.z);
    slot.root.visible = true;
    this.activeEnemies.push(slot);
  }

  private updateBossAI(e: EnemyEntity, dt: number, nx: number, nz: number, dist: number): void {
    const bt = e.bossType ?? 'boss_overlord';
    e.yaw = faceDirYaw(nx, nz);

    if (bt === 'boss_rammer') {
      // Triple-charge siege rammer with shockwave impact!
      if (e.chargeState === 'chase') {
        e.vx = nx * e.speed;
        e.vz = nz * e.speed;
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0 && dist < 24) {
          e.chargeState = 'windup';
          e.chargeTimer = 0.55;
          e.chargeDirX = nx;
          e.chargeDirZ = nz;
          e.vx = 0;
          e.vz = 0;
          e.telegraphIdx = this.acquireTelegraph(e.x, e.z, nx, nz);
        }
      } else if (e.chargeState === 'windup') {
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0) {
          this.releaseTelegraph(e);
          e.chargeState = 'charging';
          e.chargeTimer = 0.65;
          const dashSpd = e.speed * 3.3;
          e.vx = e.chargeDirX * dashSpd;
          e.vz = e.chargeDirZ * dashSpd;
        }
      } else {
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0) {
          e.chargeState = 'chase';
          e.chargeTimer = 1.85;
          this.spawnRingVfx(e.x, 0.35, e.z, 0xff9f1c, 1.0, 6.2, 0.9, 0.32, true);
          if (dist < 6.2) this.damagePlayer(e.damage * 0.85);
        }
      }
      return;
    }

    if (bt === 'boss_overlord') {
      // Bullet-hell rotating ring + aimed twin plasma volleys
      e.vx = nx * e.speed;
      e.vz = nz * e.speed;
      e.shootTimer -= dt;
      if (e.shootTimer <= 0) {
        e.shootTimer = Math.max(1.1, 1.9 - this.wave * 0.04);
        e.specialPhase = (e.specialPhase + 1) % 2;
        const count = 10;
        const baseAng = Math.atan2(nz, nx) + e.specialPhase * 0.31;
        const spd = 14 + this.wave * 0.4;
        for (let k = 0; k < count; k++) {
          const a = baseAng + (k * Math.PI * 2) / count;
          this.spawnBullet(e.x, 1.7, e.z, Math.cos(a) * spd, Math.sin(a) * spd, e.damage * 0.8, 0xff3b5c, 2.8, 1, true);
        }
      }
      return;
    }

    if (bt === 'boss_crusher') {
      // Seismic ground slammer: creates huge expanding golden shockwave rings + debris bullets
      e.vx = nx * e.speed;
      e.vz = nz * e.speed;
      e.specialTimer -= dt;
      if (e.specialTimer <= 0) {
        e.specialTimer = 2.6;
        const slamR = 8.5;
        this.spawnRingVfx(e.x, 0.35, e.z, 0xffd43b, 1.0, slamR, 0.95, 0.38, true);
        this.spawnBurst(e.x, 0.8, e.z, 0xffd43b, 12, 10);
        this.triggerShake(0.18, 0.45);
        if (dist <= slamR) this.damagePlayer(e.damage);
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI * 2) / 8;
          this.spawnBullet(e.x, 1.2, e.z, Math.cos(a) * 14, Math.sin(a) * 14, e.damage * 0.7, 0xffd43b, 2.2, 1, true);
        }
      }
      return;
    }

    if (bt === 'boss_summoner') {
      // Hive Matriarch: keeps distance, summons swarmers & shoots purple spread
      if (dist > 15) {
        e.vx = nx * e.speed;
        e.vz = nz * e.speed;
      } else {
        e.vx = -nz * e.speed * 0.8;
        e.vz = nx * e.speed * 0.8;
      }
      e.specialTimer -= dt;
      if (e.specialTimer <= 0) {
        e.specialTimer = 4.2;
        this.spawnRingVfx(e.x, 0.6, e.z, 0xc77dff, 1.0, 5.2, 0.85, 0.35, true);
        if (this.activeEnemies.length < 24) {
          this.spawnEnemy('swarmer', e.x + 2.5, e.z);
          this.spawnEnemy('swarmer', e.x - 2.5, e.z);
        }
      }
      e.shootTimer -= dt;
      if (e.shootTimer <= 0) {
        e.shootTimer = 1.75;
        const base = Math.atan2(nz, nx);
        for (let k = -2; k <= 2; k++) {
          const a = base + k * 0.24;
          this.spawnBullet(e.x, 1.8, e.z, Math.cos(a) * 15, Math.sin(a) * 15, e.damage * 0.75, 0xc77dff, 2.5, 1, true);
        }
      }
      return;
    }

    if (bt === 'boss_laser') {
      // Solar Prism: telegraphs and fires a piercing 3D solar laser beam!
      if (e.chargeState === 'chase') {
        e.vx = nx * e.speed * 0.85;
        e.vz = nz * e.speed * 0.85;
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0) {
          e.chargeState = 'windup';
          e.chargeTimer = 0.75;
          e.chargeDirX = nx;
          e.chargeDirZ = nz;
          e.vx = 0;
          e.vz = 0;
          e.telegraphIdx = this.acquireTelegraph(e.x, e.z, nx, nz);
        }
      } else if (e.chargeState === 'windup') {
        e.chargeTimer -= dt;
        if (e.chargeTimer <= 0) {
          this.releaseTelegraph(e);
          e.chargeState = 'chase';
          e.chargeTimer = 2.2;
          const beamLen = 28;
          const bx = e.x + e.chargeDirX * beamLen;
          const bz = e.z + e.chargeDirZ * beamLen;
          this.spawnBeam3D(e.x, 1.6, e.z, bx, 1.6, bz, 0x00f0ff, 0.55, 0.36);
          this.hooks.audio.playSfx('fire_pulse', { volume: 0.75, rate: 0.55 });
          // Line-circle hit check vs player
          const t = Math.max(0, Math.min(1, ((this.px - e.x) * e.chargeDirX + (this.pz - e.z) * e.chargeDirZ) / beamLen));
          const cx = e.x + e.chargeDirX * beamLen * t;
          const cz = e.z + e.chargeDirZ * beamLen * t;
          if (Math.hypot(this.px - cx, this.pz - cz) <= 1.35) {
            this.damagePlayer(e.damage * 1.15);
          }
        }
      }
      return;
    }

    if (bt === 'boss_frost') {
      // Frost Vanguard: spinning spiral ice shards + dash blink
      e.vx = nx * e.speed;
      e.vz = nz * e.speed;
      e.shootTimer -= dt;
      if (e.shootTimer <= 0) {
        e.shootTimer = 0.85;
        e.specialPhase += 1;
        const count = 6;
        const rot = e.specialPhase * 0.42;
        for (let k = 0; k < count; k++) {
          const a = rot + (k * Math.PI * 2) / count;
          this.spawnBullet(e.x, 1.5, e.z, Math.cos(a) * 16, Math.sin(a) * 16, e.damage * 0.7, 0x64dfdf, 2.4, 1, true);
        }
      }
      return;
    }

    if (bt === 'boss_volt') {
      // Volt Phantom: teleports around player leaving lightning arc beams + fast triple shots
      e.vx = nx * e.speed;
      e.vz = nz * e.speed;
      e.specialTimer -= dt;
      if (e.specialTimer <= 0) {
        e.specialTimer = 2.8;
        const oldX = e.x;
        const oldZ = e.z;
        const a = Math.random() * Math.PI * 2;
        this.resolveObstacles(this.px + Math.cos(a) * 11, this.pz + Math.sin(a) * 11, e.hitRadius);
        e.x = this.scratchPos.x;
        e.z = this.scratchPos.z;
        this.spawnBeam3D(oldX, 1.6, oldZ, e.x, 1.6, e.z, 0xffe66d, 0.35, 0.35);
        this.spawnBurst(e.x, 1.5, e.z, 0xffe66d, 8, 9);
        const base = Math.atan2(this.pz - e.z, this.px - e.x);
        for (let k = -1; k <= 1; k++) {
          this.spawnBullet(e.x, 1.5, e.z, Math.cos(base + k * 0.22) * 19, Math.sin(base + k * 0.22) * 19, e.damage * 0.8, 0xffe66d, 2.2, 1, true);
        }
      }
      return;
    }

    if (bt === 'boss_magma') {
      // Magma Behemoth: erupts fiery shockwave rings + radial lava bursts
      e.vx = nx * e.speed;
      e.vz = nz * e.speed;
      e.specialTimer -= dt;
      if (e.specialTimer <= 0) {
        e.specialTimer = 2.4;
        this.spawnRingVfx(e.x, 0.35, e.z, 0xff5a36, 1.2, 9.2, 0.95, 0.38, true);
        if (dist < 9.2) this.damagePlayer(e.damage);
        for (let k = 0; k < 10; k++) {
          const a = (k * Math.PI * 2) / 10 + this.simTime;
          this.spawnBullet(e.x, 1.8, e.z, Math.cos(a) * 15, Math.sin(a) * 15, e.damage * 0.8, 0xff5a36, 2.6, 1, true);
        }
      }
      return;
    }

    if (bt === 'boss_reaper') {
      // Void Reaper: shadow stride + sweeping scythe crescent waves
      e.vx = nx * e.speed * 1.1;
      e.vz = nz * e.speed * 1.1;
      e.shootTimer -= dt;
      if (e.shootTimer <= 0) {
        e.shootTimer = 1.45;
        this.spawnSlashVfx(e.x, 1.4, e.z, Math.atan2(-nz, nx), 6.5, 0xff2a85);
        if (dist < 6.5) this.damagePlayer(e.damage);
        const base = Math.atan2(nz, nx);
        for (let k = -3; k <= 3; k++) {
          const a = base + k * 0.16;
          this.spawnBullet(e.x, 1.4, e.z, Math.cos(a) * 18, Math.sin(a) * 18, e.damage * 0.78, 0xff2a85, 2.2, 1, true);
        }
      }
      return;
    }

    // LEVEL 10: OMEGA SINGULARITY — Combines bullet-hell spiral, beam, shockwave & minions!
    e.vx = nx * e.speed;
    e.vz = nz * e.speed;
    e.specialTimer -= dt;
    if (e.specialTimer <= 0) {
      e.specialTimer = 1.9;
      e.specialPhase = (e.specialPhase + 1) % 3;
      if (e.specialPhase === 0) {
        // 12-way chromatic bullet-hell burst
        for (let k = 0; k < 12; k++) {
          const a = this.simTime + (k * Math.PI * 2) / 12;
          this.spawnBullet(e.x, 1.8, e.z, Math.cos(a) * 16.5, Math.sin(a) * 16.5, e.damage * 0.8, k % 2 === 0 ? 0x00f0ff : 0xff2a85, 2.8, 1, true);
        }
      } else if (e.specialPhase === 1) {
        // Hyper beam strike
        const beamLen = 28;
        this.spawnBeam3D(e.x, 1.8, e.z, e.x + nx * beamLen, 1.8, e.z + nz * beamLen, 0xffd43b, 0.52, 0.34);
        const t = Math.max(0, Math.min(1, ((this.px - e.x) * nx + (this.pz - e.z) * nz) / beamLen));
        const cx = e.x + nx * beamLen * t;
        const cz = e.z + nz * beamLen * t;
        if (Math.hypot(this.px - cx, this.pz - cz) <= 1.4) this.damagePlayer(e.damage);
      } else {
        // Shockwave + summon
        this.spawnRingVfx(e.x, 0.4, e.z, 0x00f0ff, 1.2, 9.5, 0.95, 0.36, true);
        if (dist < 9.5) this.damagePlayer(e.damage);
        if (this.activeEnemies.length < 22) this.spawnEnemy('swarmer', e.x + 3, e.z);
      }
    }
  }

  private updateEnemies(dt: number): void {
    let shadowCount = 0;

    for (let i = 0; i < this.activeEnemies.length; i++) {
      const e = this.activeEnemies[i];
      if (!e.active) continue;

      if (e.flashTimer > 0) {
        e.flashTimer -= dt;
        if (e.flashTimer <= 0) {
          for (let m = 0; m < e.materials.length; m++) {
            if (e.isElite) {
              e.materials[m].emissive.setHex(0xff9f1c);
              e.materials[m].emissiveIntensity = 0.65;
            } else {
              e.materials[m].emissive.copy(e.origEmissives[m]);
              e.materials[m].emissiveIntensity = e.origEmissiveIntensities[m];
            }
          }
        }
      }

      const dx = this.px - e.x;
      const dz = this.pz - e.z;
      const dist = Math.max(0.001, Math.hypot(dx, dz));
      const nx = dx / dist;
      const nz = dz / dist;

      if (e.type === 'swarmer') {
        e.yaw = faceDirYaw(nx, nz);
        // Level 2+ or Elite Swarmers gain a Leap Lunge burst skill!
        if (this.wave >= 2 || e.isElite) {
          e.leapTimer -= dt;
          if (e.chargeState === 'charging') {
            e.chargeTimer -= dt;
            if (e.chargeTimer <= 0) {
              e.chargeState = 'chase';
              e.leapTimer = Math.max(1.4, 2.8 - this.wave * 0.14);
            }
          } else if (e.leapTimer <= 0 && dist < 10.5 && dist > 2.2) {
            e.chargeState = 'charging';
            e.chargeTimer = 0.24;
            const lungeSpd = e.speed * (e.isElite ? 2.45 : 2.15);
            e.vx = nx * lungeSpd;
            e.vz = nz * lungeSpd;
            this.spawnBurst(e.x, 0.7, e.z, e.isElite ? 0xffd43b : 0xff5a36, 4, 6);
          } else {
            e.vx = nx * e.speed;
            e.vz = nz * e.speed;
          }
        } else {
          e.vx = nx * e.speed;
          e.vz = nz * e.speed;
        }
      } else if (e.type === 'shooter') {
        e.yaw = faceDirYaw(nx, nz);
        if (dist > 14) {
          e.vx = nx * e.speed;
          e.vz = nz * e.speed;
        } else if (dist < 8.5) {
          e.vx = -nx * e.speed * 0.85;
          e.vz = -nz * e.speed * 0.85;
        } else {
          e.vx = -nz * e.speed * 0.85;
          e.vz = nx * e.speed * 0.85;
        }
        e.shootTimer -= dt;
        if (e.shootTimer <= 0 && dist < 28) {
          e.shootTimer = Math.max(0.85, 1.95 - this.wave * 0.08);
          const spd = 15 + this.wave * 0.75;
          const baseAng = Math.atan2(nz, nx);
          // Escalating Shooter skill: 1 shot (LV1) -> 3-way fan (LV2-3) -> 5-way fan (LV4+ or Elite)
          const fanHalf = this.wave >= 4 || e.isElite ? 2 : this.wave >= 2 ? 1 : 0;
          const spreadStep = fanHalf === 2 ? 0.17 : 0.22;
          const bulletCol = e.isElite ? 0xffd43b : 0xff2a85;
          for (let k = -fanHalf; k <= fanHalf; k++) {
            const a = baseAng + k * spreadStep;
            this.spawnBullet(e.x, 1.25, e.z, Math.cos(a) * spd, Math.sin(a) * spd, e.damage, bulletCol, 2.3, 1, true);
          }
        }
        // Level 4+ or Elite Shooters release a defensive Plasma Nova Ring if player closes in!
        if (this.wave >= 4 || e.isElite) {
          e.specialTimer -= dt;
          if (e.specialTimer <= 0 && dist < 6.2) {
            e.specialTimer = 3.2;
            const novaR = 5.4;
            this.spawnRingVfx(e.x, 0.45, e.z, 0xc77dff, 0.8, novaR, 0.9, 0.3, true);
            if (dist <= novaR) {
              this.damagePlayer(e.damage * 0.9);
            }
          }
        }
      } else if (e.type === 'charger') {
        if (e.chargeState === 'chase') {
          e.vx = nx * e.speed;
          e.vz = nz * e.speed;
          e.yaw = faceDirYaw(nx, nz);
          e.chargeTimer -= dt;
          if (e.chargeTimer <= 0 && dist < 19) {
            e.chargeState = 'windup';
            e.chargeTimer = Math.max(0.32, 0.52 - (this.wave - 1) * 0.03);
            e.chargeDirX = nx;
            e.chargeDirZ = nz;
            e.vx = 0;
            e.vz = 0;
            e.telegraphIdx = this.acquireTelegraph(e.x, e.z, nx, nz);
          }
        } else if (e.chargeState === 'windup') {
          e.chargeTimer -= dt;
          if (e.chargeTimer <= 0) {
            this.releaseTelegraph(e);
            e.chargeState = 'charging';
            e.chargeTimer = 0.55;
            const dashSpd = e.speed * (3.1 + Math.min(0.6, (this.wave - 1) * 0.08));
            e.vx = e.chargeDirX * dashSpd;
            e.vz = e.chargeDirZ * dashSpd;
          }
        } else {
          e.chargeTimer -= dt;
          if (e.chargeTimer <= 0) {
            e.chargeState = 'chase';
            e.chargeTimer = Math.max(1.3, 2.35 - this.wave * 0.1);
            // Level 3+ or Elite Chargers slam a Shockwave AoE at the end of their dash!
            if (this.wave >= 3 || e.isElite) {
              const slamR = e.isElite ? 5.2 : 4.4;
              this.spawnRingVfx(e.x, 0.35, e.z, 0xffb703, 0.8, slamR, 0.88, 0.3, true);
              if (dist <= slamR) {
                this.damagePlayer(e.damage * 0.85);
              }
              // Level 5+ or Elite Chargers also blast 4-way radial shock bolts
              if (this.wave >= 5 || e.isElite) {
                const boltSpd = 13.5 + this.wave * 0.5;
                for (let k = 0; k < 4; k++) {
                  const a = (k * Math.PI) / 2 + Math.PI / 4;
                  this.spawnBullet(e.x, 1.15, e.z, Math.cos(a) * boltSpd, Math.sin(a) * boltSpd, e.damage * 0.7, 0xffb703, 1.9, 1, true);
                }
              }
            }
          }
        }
      } else if (e.type === 'boss') {
        this.updateBossAI(e, dt, nx, nz, dist);
      }

      this.resolveObstacles(e.x + e.vx * dt, e.z + e.vz * dt, e.hitRadius);
      e.x = this.scratchPos.x;
      e.z = this.scratchPos.z;

      for (let j = i + 1; j < this.activeEnemies.length; j++) {
        const other = this.activeEnemies[j];
        if (!other.active) continue;
        const sdx = e.x - other.x;
        const sdz = e.z - other.z;
        const minD = (e.hitRadius + other.hitRadius) * 0.85;
        const dSq = sdx * sdx + sdz * sdz;
        if (dSq > 0.001 && dSq < minD * minD) {
          const d = Math.sqrt(dSq);
          const push = (minD - d) * 0.25;
          e.x += (sdx / d) * push;
          e.z += (sdz / d) * push;
          other.x -= (sdx / d) * push;
          other.z -= (sdz / d) * push;
        }
      }

      const hoverY =
        e.type === 'shooter' || e.bossType === 'boss_laser' || e.bossType === 'boss_summoner' || e.bossType === 'boss_omega'
          ? 0.35 + Math.sin(this.simTime * 4 + e.bobPhase) * 0.2
          : Math.abs(Math.sin(this.simTime * 10 + e.bobPhase)) * 0.1;
      e.root.position.set(e.x, hoverY, e.z);
      e.root.rotation.y = e.yaw;

      if (shadowCount < MAX_ENEMY_SHADOWS) {
        const s = e.hitRadius * 1.65;
        this.scratchObj.position.set(e.x, 0.05, e.z);
        this.scratchObj.rotation.set(0, e.yaw, 0);
        this.scratchObj.scale.set(s, 1, s);
        this.scratchObj.updateMatrix();
        this.enemyShadowInst.setMatrixAt(shadowCount, this.scratchObj.matrix);
        shadowCount++;
      }

      if (dist < e.hitRadius + 0.72) {
        this.damagePlayer(e.damage);
      }
    }

    this.enemyShadowInst.count = shadowCount;
    if (shadowCount > 0) this.enemyShadowInst.instanceMatrix.needsUpdate = true;
  }

  private damageEnemy(e: EnemyEntity, amount: number, isCrit: boolean): void {
    if (!e.active || e.hp <= 0) return;
    e.hp -= amount;
    e.flashTimer = 0.09;
    for (let m = 0; m < e.materials.length; m++) {
      e.materials[m].emissive.setHex(0xffffff);
      e.materials[m].emissiveIntensity = 1.8;
    }

    this.hooks.audio.playSfx('hit', { volume: isCrit ? 0.55 : 0.35 });
    this.spawnFloatingDamage(e.x, e.type === 'boss' ? 3.6 : 1.9, e.z, Math.round(amount), isCrit);

    if (e.hp <= 0) {
      this.killEnemy(e);
    }
  }

  private killEnemy(e: EnemyEntity): void {
    const x = e.x;
    const z = e.z;
    const wasBoss = e.type === 'boss';
    const wasElite = e.isElite;
    const wasSwarmer = e.type === 'swarmer';
    const enemyDmg = e.damage;
    this.releaseTelegraph(e);
    this.orbiterHitTimers.delete(e.uid);
    this.bladeHitTimers.delete(e.uid);
    e.active = false;
    e.root.visible = false;

    const idx = this.activeEnemies.indexOf(e);
    if (idx !== -1) {
      const last = this.activeEnemies[this.activeEnemies.length - 1];
      this.activeEnemies[idx] = last;
      this.activeEnemies.pop();
    }

    this.kills += 1;
    this.combo = Math.min(5.0, this.combo + 0.15);
    this.comboTimer = 3.2;
    this.score += Math.round(e.scoreValue * this.combo);

    this.hooks.audio.playSfx('kill', { volume: wasBoss ? 0.9 : 0.55 });
    const burstColor =
      wasBoss ? 0xffd43b : wasElite ? 0xff9f1c : e.type === 'charger' ? 0xffb703 : e.type === 'shooter' ? 0xc77dff : 0xff5a36;
    this.spawnBurst(x, 1.0, z, burstColor, wasBoss ? 22 : wasElite ? 12 : 8, wasBoss ? 14 : 8.5);

    // Level 4+ or Elite Swarmers trigger a Volatile Death Burst ring!
    if (wasSwarmer && (this.wave >= 4 || wasElite)) {
      const blastR = 3.4;
      this.spawnRingVfx(x, 0.4, z, 0xff3b5c, 0.5, blastR, 0.9, 0.26, true);
      if (Math.hypot(this.px - x, this.pz - z) <= blastR) {
        this.damagePlayer(enemyDmg * 0.75);
      }
    }

    if (wasBoss || e.type === 'charger' || wasElite) {
      this.triggerShake(wasBoss ? 0.28 : 0.1, wasBoss ? 0.8 : 0.28);
      this.hitstopTimer = wasBoss ? 0.045 : 0.018;
    }

    this.spawnPickup(x, z, 'xp', e.xpValue);
    if (!wasBoss && Math.random() < e.coinChance) {
      const coinVal = Math.round((18 + (this.wave - 1) * 14) * (wasElite ? 2.5 : 1));
      this.spawnPickup(x + (Math.random() - 0.5) * 1.4, z + (Math.random() - 0.5) * 1.4, 'coin', coinVal);
    }
    if (Math.random() < (wasBoss ? 1.0 : wasElite ? 0.14 : 0.06)) {
      this.spawnPickup(x + 0.9, z - 0.9, 'heal', 28);
    }

    if (wasBoss) {
      this.onBossDefeated(e);
    }
  }

  private damagePlayer(amount: number): void {
    if (this.invulnTimer > 0 || this.screenMode !== 'playing') return;
    this.hp = Math.max(0, this.hp - amount);
    this.invulnTimer = 0.58;
    this.playerFlashTimer = 0.16;
    if (this.activeRig) {
      for (let i = 0; i < this.activeRig.materials.length; i++) {
        this.activeRig.materials[i].emissive.setHex(0xff2040);
        this.activeRig.materials[i].emissiveIntensity = 2.0;
      }
    }
    this.triggerShake(0.18, 0.55);
    this.hooks.audio.playSfx('hurt', { volume: 0.78 });
    navigator.vibrate?.(30);
    this.emitHud();

    if (this.hp <= 0) {
      this.triggerGameOver();
    }
  }

  private triggerGameOver(): void {
    this.resetHoverPointer();
    this.keysDown.clear();
    this.setScreenMode('gameover');

    const profile = this.hooks.getProfile();
    const isNewBest = this.score > profile.highScore;
    profile.highScore = Math.max(profile.highScore, this.score);
    profile.bestWave = Math.max(profile.bestWave, this.wave);

    this.hooks.onGameOver({
      score: this.score,
      highScore: profile.highScore,
      isNewBest,
      wave: this.wave,
      kills: this.kills,
      level: this.level,
      coinsEarned: this.runCoins,
      totalCoins: profile.coins,
    });
  }

  private spawnPickup(x: number, z: number, kind: 'xp' | 'coin' | 'heal', value: number): void {
    for (let i = 0; i < this.pickupPool.length; i++) {
      const p = this.pickupPool[i];
      if (!p.active) {
        p.active = true;
        p.kind = kind;
        p.x = x;
        p.z = z;
        p.value = value;
        p.age = 0;
        p.magnetized = false;
        return;
      }
    }
  }

  private updatePickups(dt: number): void {
    let xpCount = 0;
    let coinCount = 0;
    let healCount = 0;

    for (let i = 0; i < this.pickupPool.length; i++) {
      const p = this.pickupPool[i];
      if (!p.active) continue;

      p.age += dt;
      const dx = this.px - p.x;
      const dz = this.pz - p.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < this.magnetRadius * this.magnetRadius) p.magnetized = true;
      if (p.magnetized && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const pull = 25 * dt;
        p.x += (dx / dist) * pull;
        p.z += (dz / dist) * pull;
      }

      if (distSq < 1.35 * 1.35) {
        p.active = false;
        if (p.kind === 'xp') {
          this.xp += p.value;
          this.hooks.audio.playSfx('xp', { volume: 0.36 });
          while (this.xp >= this.xpToNext) {
            this.triggerLevelUp();
          }
        } else if (p.kind === 'coin') {
          this.runCoins += p.value;
          this.hooks.getProfile().coins += p.value; // Immediately spendable in In-Game Shop!
          this.score += 25;
          this.hooks.audio.playSfx('coin', { volume: 0.55 });
        } else if (p.kind === 'heal') {
          this.hp = Math.min(this.maxHp, this.hp + p.value);
          this.hooks.audio.playSfx('coin', { volume: 0.5, rate: 0.85 });
          this.spawnFloatingDamage(this.px, 2.3, this.pz, p.value, false, '#22f59d');
        }
        continue;
      }

      if (p.age > 26) {
        p.active = false;
        continue;
      }

      this.scratchObj.position.set(p.x, 0.72 + Math.sin(this.simTime * 5 + p.spinOffset) * 0.16, p.z);
      this.scratchObj.rotation.set(0, this.simTime * 3.2 + p.spinOffset, 0);
      this.scratchObj.scale.set(1, 1, 1);
      this.scratchObj.updateMatrix();

      if (p.kind === 'xp' && xpCount < MAX_XP_PICKUPS) this.xpInst.setMatrixAt(xpCount++, this.scratchObj.matrix);
      else if (p.kind === 'coin' && coinCount < MAX_COIN_PICKUPS) this.coinInst.setMatrixAt(coinCount++, this.scratchObj.matrix);
      else if (p.kind === 'heal' && healCount < MAX_HEAL_PICKUPS) this.healInst.setMatrixAt(healCount++, this.scratchObj.matrix);
    }

    this.xpInst.count = xpCount;
    this.coinInst.count = coinCount;
    this.healInst.count = healCount;
    if (xpCount > 0) this.xpInst.instanceMatrix.needsUpdate = true;
    if (coinCount > 0) this.coinInst.instanceMatrix.needsUpdate = true;
    if (healCount > 0) this.healInst.instanceMatrix.needsUpdate = true;
  }

  public triggerLevelUp(): void {
    this.xp = Math.max(0, this.xp - this.xpToNext);
    this.level += 1;
    this.xpToNext = Math.round(this.xpToNext * 1.32 + 28);

    // Seamless automatic stat boost — never interrupts or pauses combat!
    this.runHpBonus += 12;
    this.runDamageBonus += 0.06;
    this.runSpeedBonus += 0.025;
    this.runFireRateBonus += 0.04;
    this.syncProfileStatsToRun(false);
    this.hp = Math.min(this.maxHp, this.hp + 22);

    this.spawnRingVfx(this.px, 0.35, this.pz, 0xffd43b, 0.7, 5.4, 0.9, 0.34, true);
    this.spawnBurst(this.px, 1.1, this.pz, 0xffd43b, 16, 10);
    this.hooks.audio.playSfx('levelup', { volume: 0.65, rate: 1.05 });

    this.hooks.onLevelUpToast(this.level, '+12 MAX HP • +6% DMG • +2.5% SPD • +4% RATE');
    this.emitHud();
  }

  private updatePlayerAura(t: number): void {
    const skin = SKINS[this.hooks.getProfile().skinId];
    const rings = skin.auraRings;
    this.auraRing1.visible = rings >= 1;
    this.auraRing2.visible = rings >= 2;
    this.auraRing3.visible = rings >= 4;

    if (rings >= 1) this.auraRing1.rotation.z = t * 2.2;
    if (rings >= 2) {
      this.auraRing2.rotation.y = -t * 2.8;
      this.auraRing2.rotation.z = t * 1.4;
    }
    if (rings >= 4) {
      this.auraRing3.rotation.y = t * 3.4;
      this.auraRing3.rotation.z = -t * 1.9;
    }

    const sparkCount = rings >= 4 ? 5 : rings >= 3 ? 4 : rings >= 2 ? 2 : 0;
    for (let i = 0; i < this.auraSparks.length; i++) {
      const sp = this.auraSparks[i];
      const show = i < sparkCount;
      sp.visible = show;
      if (show) {
        const ang = t * 3.8 + (i * Math.PI * 2) / sparkCount;
        sp.position.set(Math.cos(ang) * 1.75, 1.15 + Math.sin(t * 5 + i) * 0.35, Math.sin(ang) * 1.75);
        sp.rotation.y = t * 4;
      }
    }

    // Animate shoulder drone cosmetic if active
    if (this.activeRig?.droneAnchor) {
      this.activeRig.droneAnchor.position.y = 1.95 + Math.sin(t * 4.5) * 0.14;
      this.activeRig.droneAnchor.rotation.y = t * 2.2;
    }
  }

  private spawnBurst(x: number, y: number, z: number, colorHex: number, count: number, maxSpeed: number): void {
    let spawned = 0;
    for (let i = 0; i < this.sparkPool.length && spawned < count; i++) {
      const s = this.sparkPool[i];
      if (!s.active) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 2.5 + Math.random() * maxSpeed;
        s.active = true;
        s.x = x;
        s.y = y;
        s.z = z;
        s.vx = Math.cos(ang) * spd;
        s.vy = 2.5 + Math.random() * 5.2;
        s.vz = Math.sin(ang) * spd;
        s.life = 0.25 + Math.random() * 0.16;
        s.maxLife = 0.4;
        s.colorHex = colorHex;
        spawned++;
      }
    }
  }

  private updateSparksAndVfx(dt: number): void {
    let sparkCount = 0;
    for (let i = 0; i < this.sparkPool.length; i++) {
      const s = this.sparkPool[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        continue;
      }
      s.vy -= 18 * dt;
      s.x += s.vx * dt;
      s.y = Math.max(0.1, s.y + s.vy * dt);
      s.z += s.vz * dt;
      const sc = Math.max(0.1, s.life / s.maxLife);

      this.scratchObj.position.set(s.x, s.y, s.z);
      this.scratchObj.rotation.set(s.life * 8, s.life * 6, 0);
      this.scratchObj.scale.setScalar(sc);
      this.scratchObj.updateMatrix();
      this.sparkInst.setMatrixAt(sparkCount, this.scratchObj.matrix);
      this.scratchColor.setHex(s.colorHex);
      this.sparkInst.setColorAt(sparkCount, this.scratchColor);
      sparkCount++;
    }
    this.sparkInst.count = sparkCount;
    if (sparkCount > 0) {
      this.sparkInst.instanceMatrix.needsUpdate = true;
      if (this.sparkInst.instanceColor) this.sparkInst.instanceColor.needsUpdate = true;
    }

    for (let i = 0; i < this.ringVfxPool.length; i++) {
      const r = this.ringVfxPool[i];
      if (!r.active) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = 1 - r.life / r.maxLife;
      const s = r.startScale + (r.endScale - r.startScale) * t;
      if (r.flat) r.mesh.scale.set(s, s, 1);
      else r.mesh.scale.setScalar(s);
      r.mat.opacity = r.startOpacity * (1 - t);
    }

    for (let i = 0; i < this.beamVfxPool.length; i++) {
      const b = this.beamVfxPool[i];
      if (!b.active) continue;
      b.life -= dt;
      if (b.life <= 0) {
        b.active = false;
        b.mesh.visible = false;
        continue;
      }
      const t = 1 - b.life / b.maxLife;
      const rad = b.baseRadius * (1 - t * 0.55);
      b.mesh.scale.set(rad, b.len, rad);
      b.mat.opacity = 0.95 * (1 - t);
    }

    for (let i = 0; i < this.slashVfxPool.length; i++) {
      const sl = this.slashVfxPool[i];
      if (!sl.active) continue;
      sl.life -= dt;
      if (sl.life <= 0) {
        sl.active = false;
        sl.mesh.visible = false;
        continue;
      }
      const t = 1 - sl.life / sl.maxLife;
      sl.mesh.scale.setScalar(sl.baseScale * (1 + t * 0.14));
      sl.mat.opacity = 0.85 * (1 - t);
    }
  }

  private spawnFloatingDamage(wx: number, wy: number, wz: number, val: number, isCrit: boolean, color?: string): void {
    let slot: FloatingDamageSlot | null = null;
    for (let i = 0; i < this.damagePool.length; i++) {
      if (!this.damagePool[i].active) {
        slot = this.damagePool[i];
        break;
      }
    }
    if (!slot) {
      slot = this.damagePool[0];
      for (let i = 1; i < this.damagePool.length; i++) {
        if (this.damagePool[i].life < slot.life) slot = this.damagePool[i];
      }
    }

    slot.active = true;
    slot.wx = wx + (Math.random() - 0.5) * 0.5;
    slot.wy = wy;
    slot.wz = wz + (Math.random() - 0.5) * 0.5;
    slot.life = 0.46;
    slot.maxLife = 0.46;

    slot.el.textContent = `${color ? '+' : ''}${val}${isCrit && !color ? '!' : ''}`;
    slot.el.style.fontSize = isCrit ? '20px' : '15px';
    slot.el.style.color = color ?? (isCrit ? '#ffd43b' : '#ffffff');
    slot.el.style.display = 'block';
  }

  private updateFloatingDamages(dt: number): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    for (let i = 0; i < this.damagePool.length; i++) {
      const d = this.damagePool[i];
      if (!d.active) continue;
      d.life -= dt;
      d.wy += dt * 2.2;
      if (d.life <= 0) {
        d.active = false;
        d.el.style.display = 'none';
        continue;
      }
      this.tmpVec.set(d.wx, d.wy, d.wz).project(this.camera);
      if (this.tmpVec.z > 1) {
        d.el.style.opacity = '0';
        continue;
      }
      const sx = Math.round((this.tmpVec.x * 0.5 + 0.5) * w);
      const sy = Math.round((-this.tmpVec.y * 0.5 + 0.5) * h);
      d.el.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
      d.el.style.opacity = String(Math.min(1, (d.life / d.maxLife) * 1.4));
    }
  }

  private showSectorBanner(label: string, colorHex: string): void {
    this.bannerEl.textContent = label;
    this.bannerEl.style.color = colorHex;
    this.bannerEl.style.borderColor = colorHex;
    this.bannerEl.classList.add('show');
    window.clearTimeout(this.bannerTimeout);
    this.bannerTimeout = window.setTimeout(() => {
      this.bannerEl.classList.remove('show');
    }, 2200);
  }

  private findNearestEnemy(x: number, z: number, maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxRange * maxRange;
    for (let i = 0; i < this.activeEnemies.length; i++) {
      const e = this.activeEnemies[i];
      if (!e || !e.active) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestD) {
        bestD = dSq;
        best = e;
      }
    }
    return best;
  }

  private findActiveBoss(): EnemyEntity | null {
    for (let i = 0; i < this.activeEnemies.length; i++) {
      const e = this.activeEnemies[i];
      if (e && e.active && e.type === 'boss') {
        return e;
      }
    }
    return null;
  }

  private buildHudSnapshot(): HudSnapshot {
    const profile = this.hooks.getProfile();
    const boss = this.findActiveBoss();
    const theme = ARENA_THEMES[this.themeIndex] ?? ARENA_THEMES[0];
    const bossCfg = boss?.bossType ? BOSS_CONFIGS[boss.bossType] : null;
    const loopTier = boss ? Math.floor((boss.bossLevel - 1) / BOSS_ORDER.length) : 0;
    const levelDuration = getLevelWaveDuration(this.wave);

    return {
      hp: this.hp,
      maxHp: this.maxHp,
      xp: this.xp,
      xpToNext: this.xpToNext,
      level: this.level,
      wave: this.wave,
      wavePhase: this.wavePhase,
      waveProgress: Math.min(1, this.waveTimer / levelDuration),
      bossEtaSeconds: Math.max(0, levelDuration - this.waveTimer),
      bossIncoming: this.levelBossSpawned,
      themeName: theme.name,
      score: this.score,
      kills: this.kills,
      coins: profile.coins,
      runCoins: this.runCoins,
      combo: this.combo,
      effectiveSkinTier: this.getEffectiveSkinTier(),
      autoFire: profile.settings.autoFire,
      muted: this.hooks.audio.isMuted(),
      cameraMode: this.cameraMode,
      dashCd: this.dashCooldown,
      dashMaxCd: this.dashMaxCooldown,
      skills: {
        nova: { ...this.skillState.nova },
        blades: { ...this.skillState.blades },
        strike: { ...this.skillState.strike },
        meteor: { ...this.skillState.meteor },
      },
      weaponLevels: { ...this.weaponLevels },
      boss:
        boss && bossCfg
          ? {
              name: `${loopTier > 0 ? 'APEX ' : ''}${bossCfg.name} (LV.${boss.bossLevel})`,
              subtitle: bossCfg.subtitle,
              hp: boss.hp,
              maxHp: boss.maxHp,
              colorCss: bossCfg.colorCss,
            }
          : null,
    };
  }

  private emitHud(): void {
    this.hooks.onHudUpdate(this.buildHudSnapshot());
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    window.clearTimeout(this.bannerTimeout);
    window.clearTimeout(this.reticlePulseTimeout);
    document.body.classList.remove('in-combat', 'touch-active');
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onWindowBlur);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    document.removeEventListener('pointerleave', this.onPointerLeave);
    this.touchStickZone?.removeEventListener('pointerdown', this.onTouchStickDown);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('contextmenu', this.onContextMenu);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (obj.geometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const mat of mats) {
          if (mat && !disposedMats.has(mat)) {
            disposedMats.add(mat);
            mat.dispose();
          }
        }
      }
    });

    this.toonGradient?.dispose();
    this.armorTex?.dispose();
    this.groundTex?.dispose();
    this.barkTex?.dispose();
    this.pineFoliageTex?.dispose();
    this.canopyFoliageTex?.dispose();
    this.rockTex?.dispose();
    this.renderer.dispose();
  }
}
