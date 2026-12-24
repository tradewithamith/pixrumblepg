import * as THREE from 'three';
import type {
  AvatarId,
  BossType,
  ClothesId,
  CosmeticId,
  EnemyType,
  HairId,
  WeaponId,
} from '../types';

export interface VoxelModelMaterials {
  gradientMap: THREE.DataTexture;
  armorTex: THREE.CanvasTexture;
}

export interface BuiltVoxelRig {
  root: THREE.Group;
  materials: THREE.MeshToonMaterial[];
  origEmissives: THREE.Color[];
  origEmissiveIntensities: number[];
  leftLeg?: THREE.Object3D;
  rightLeg?: THREE.Object3D;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  weaponHandAnchor?: THREE.Group;
  weaponModels?: Partial<Record<WeaponId, THREE.Group>>;
  hairGroups?: Record<HairId, THREE.Group>;
  clothesGroups?: Record<ClothesId, THREE.Group>;
  cosmeticGroups?: Record<CosmeticId, THREE.Group>;
  droneAnchor?: THREE.Group;
}

// Single shared unit cube geometry for all voxel characters, enemies & bosses!
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false
): THREE.Mesh {
  const m = new THREE.Mesh(UNIT_BOX, mat);
  m.scale.set(w, h, d);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

function makeToonMat(
  name: string,
  color: number,
  emissive: number,
  emissiveIntensity: number,
  shared: VoxelModelMaterials,
  useArmorTex = true
): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({
    name,
    color,
    emissive,
    emissiveIntensity,
    gradientMap: shared.gradientMap,
    map: useArmorTex ? shared.armorTex : null,
  });
}

/**
 * Builds a crisp 3D voxel weapon model positioned for attachment to `weaponHandAnchor`
 * on the character's right hand (facing -Z).
 */
export function buildVoxelWeapon(
  weaponId: WeaponId,
  shared: VoxelModelMaterials
): THREE.Group {
  const g = new THREE.Group();
  const matDark = makeToonMat('WepDark', 0x1b263b, 0x000000, 0, shared, true);
  const matMetal = makeToonMat('WepMetal', 0x4b5c6e, 0x000000, 0, shared, true);

  if (weaponId === 'pulse') {
    const matGlow = makeToonMat('WepGlow', 0x00f0ff, 0x00f0ff, 1.5, shared, false);
    addBox(g, 0.14, 0.24, 0.16, 0, -0.06, 0, matDark, true); // grip
    addBox(g, 0.22, 0.22, 0.72, 0, 0.06, -0.26, matMetal, true); // body
    addBox(g, 0.14, 0.12, 0.56, 0, 0.12, -0.34, matGlow, false); // plasma rail
    addBox(g, 0.16, 0.16, 0.2, 0, 0.06, -0.68, matGlow, false); // muzzle
  } else if (weaponId === 'scatter') {
    const matGold = makeToonMat('WepGold', 0xffb703, 0xff7b00, 1.15, shared, false);
    addBox(g, 0.16, 0.24, 0.18, 0, -0.06, 0.02, matDark, true); // grip
    addBox(g, 0.3, 0.28, 0.76, 0, 0.06, -0.26, matMetal, true); // heavy receiver
    addBox(g, 0.36, 0.16, 0.28, 0, 0.06, -0.62, matGold, false); // wide flared muzzle
    addBox(g, 0.14, 0.14, 0.44, 0, 0.2, -0.24, matGold, false); // top ammo cell
  } else if (weaponId === 'katana') {
    const matBlade = makeToonMat('WepKatana', 0xff2a85, 0xff2a85, 1.65, shared, false);
    const matGuard = makeToonMat('WepGuard', 0xffd43b, 0xff9f1c, 0.85, shared, false);
    addBox(g, 0.1, 0.1, 0.34, 0, 0, 0.06, matDark, true); // hilt
    addBox(g, 0.26, 0.26, 0.07, 0, 0, -0.12, matGuard, false); // tsuba guard
    addBox(g, 0.07, 0.14, 1.48, 0, 0.02, -0.88, matBlade, false); // glowing crimson blade
    addBox(g, 0.04, 0.08, 1.38, 0, 0.06, -0.88, makeToonMat('WepEdge', 0xffffff, 0xffffff, 1.8, shared, false), false);
  } else if (weaponId === 'boomerang') {
    const matGlaive = makeToonMat('WepBoom', 0x22f59d, 0x22f59d, 1.45, shared, false);
    const matTip = makeToonMat('WepTip', 0xffffff, 0x22f59d, 1.8, shared, false);
    addBox(g, 0.16, 0.1, 0.82, 0, 0.04, -0.34, matGlaive, false);
    addBox(g, 0.64, 0.1, 0.18, 0.26, 0.04, -0.66, matGlaive, false);
    addBox(g, 0.2, 0.12, 0.2, 0.56, 0.04, -0.66, matTip, false);
    addBox(g, 0.2, 0.12, 0.2, 0, 0.04, 0.04, matTip, false);
  } else if (weaponId === 'orbiter') {
    const matCore = makeToonMat('WepOrb', 0xc77dff, 0xc77dff, 1.6, shared, false);
    const matRing = makeToonMat('WepOrbRing', 0x00f0ff, 0x00f0ff, 1.5, shared, false);
    addBox(g, 0.14, 0.2, 0.28, 0, 0, -0.08, matDark, true); // wrist emitter
    addBox(g, 0.24, 0.24, 0.24, 0, 0.08, -0.44, matCore, false); // floating focus orb
    addBox(g, 0.42, 0.07, 0.07, 0, 0.08, -0.44, matRing, false);
    addBox(g, 0.07, 0.42, 0.07, 0, 0.08, -0.44, matRing, false);
  } else if (weaponId === 'chainvolt') {
    const matVolt = makeToonMat('WepVolt', 0x56cfe1, 0x00f0ff, 1.6, shared, false);
    const matArc = makeToonMat('WepArc', 0xffe66d, 0xffd43b, 1.8, shared, false);
    addBox(g, 0.14, 0.22, 0.18, 0, -0.06, 0, matDark, true); // grip
    addBox(g, 0.22, 0.22, 0.68, 0, 0.06, -0.26, matMetal, true); // tesla barrel
    addBox(g, 0.32, 0.1, 0.1, 0, 0.06, -0.34, matVolt, false); // coil 1
    addBox(g, 0.32, 0.1, 0.1, 0, 0.06, -0.52, matVolt, false); // coil 2
    addBox(g, 0.14, 0.14, 0.34, 0, 0.08, -0.74, matArc, false); // crackling tip
  } else if (weaponId === 'rail') {
    const matRail = makeToonMat('WepRail', 0x38ff8c, 0x38ff8c, 1.75, shared, false);
    addBox(g, 0.14, 0.24, 0.2, 0, -0.06, 0.04, matDark, true); // grip
    addBox(g, 0.24, 0.24, 1.18, 0, 0.06, -0.46, matDark, true); // long rail chassis
    addBox(g, 0.08, 0.12, 1.24, -0.13, 0.08, -0.52, matMetal, true); // left rail
    addBox(g, 0.08, 0.12, 1.24, 0.13, 0.08, -0.52, matMetal, true); // right rail
    addBox(g, 0.1, 0.1, 1.12, 0, 0.08, -0.54, matRail, false); // glowing energy core
  } else {
    // hammer: Gravity Hammer
    const matMagma = makeToonMat('WepHam', 0xff6b2b, 0xff5a36, 1.5, shared, false);
    const matGold = makeToonMat('WepHamGold', 0xffd43b, 0xff9f1c, 1.4, shared, false);
    addBox(g, 0.12, 0.12, 1.25, 0, 0.02, -0.48, matMetal, true); // heavy shaft
    addBox(g, 0.62, 0.44, 0.44, 0, 0.04, -1.04, matDark, true); // hammer head
    addBox(g, 0.68, 0.26, 0.26, 0, 0.04, -1.04, matMagma, false); // glowing gravity core
    addBox(g, 0.24, 0.48, 0.48, 0, 0.04, -1.04, matGold, false); // golden band
  }

  return g;
}

/**
 * Builds a chunky, expressive 3D pixel-art voxel hero rig facing -Z.
 * Pre-allocates toggleable Hair, Clothes/Armor, Cosmetic, and Weapon groups so customization
 * updates instantaneously with zero runtime allocations.
 */
export function buildVoxelAvatar(
  avatarId: AvatarId,
  shared: VoxelModelMaterials
): BuiltVoxelRig {
  const root = new THREE.Group();

  const matDark = makeToonMat('ArmorDark', 0x1b263b, 0x000000, 0, shared, true);
  const matPrimary = makeToonMat('ArmorPrimary', 0x00e5ff, 0x00e5ff, 0.2, shared, true);
  const matAccent = makeToonMat('ArmorAccent', 0xff2a85, 0xff2a85, 0.25, shared, true);
  const matGlow = makeToonMat('ArmorGlow', 0x00f0ff, 0x00f0ff, 1.35, shared, false);
  const matSkin = makeToonMat('ArmorSkin', 0xf1c29b, 0x000000, 0, shared, false);
  const matGold = makeToonMat('ArmorGold', 0xffd43b, 0xff9f1c, 0.65, shared, false);
  const materials = [matDark, matPrimary, matAccent, matGlow, matSkin, matGold];

  // Articulated leg pivots (grounded at y = 0)
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.24, 0.65, 0);
  addBox(leftLeg, 0.28, 0.65, 0.3, 0, -0.325, 0, matDark, true);
  addBox(leftLeg, 0.3, 0.18, 0.38, 0, -0.56, -0.04, matPrimary, true);
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.24, 0.65, 0);
  addBox(rightLeg, 0.28, 0.65, 0.3, 0, -0.325, 0, matDark, true);
  addBox(rightLeg, 0.3, 0.18, 0.38, 0, -0.56, -0.04, matPrimary, true);
  root.add(rightLeg);

  // Base Torso
  const torsoW = avatarId === 'ronin' ? 0.92 : avatarId === 'runner' ? 0.74 : 0.84;
  addBox(root, torsoW, 0.78, 0.48, 0, 1.04, 0, matDark, true);
  addBox(root, torsoW + 0.04, 0.14, 0.52, 0, 0.72, 0, matAccent, true);

  // Base Head (with subtle pixel face facing -Z)
  const headY = 1.72;
  addBox(root, 0.62, 0.56, 0.58, 0, headY, 0, matSkin, true);
  addBox(root, 0.64, 0.22, 0.44, 0, headY + 0.18, 0.08, matDark, true);
  // Pixel eyes
  addBox(root, 0.12, 0.12, 0.06, -0.14, headY + 0.02, -0.29, matDark, false);
  addBox(root, 0.12, 0.12, 0.06, 0.14, headY + 0.02, -0.29, matDark, false);

  // Articulated arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-(torsoW * 0.5 + 0.2), 1.32, 0);
  addBox(leftArm, 0.28, 0.64, 0.28, 0, -0.24, 0, matDark, true);
  addBox(leftArm, 0.34, 0.28, 0.34, 0, 0.04, 0, matAccent, true);
  root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(torsoW * 0.5 + 0.2, 1.32, 0);
  addBox(rightArm, 0.28, 0.64, 0.28, 0, -0.24, 0, matDark, true);
  addBox(rightArm, 0.34, 0.28, 0.34, 0, 0.04, 0, matAccent, true);
  root.add(rightArm);

  // Hand-mounted weapon anchor (shared by live Arena3D & Shop 3D Preview!)
  const weaponHandAnchor = new THREE.Group();
  weaponHandAnchor.position.set(0, -0.46, -0.16);
  rightArm.add(weaponHandAnchor);

  const weaponModels: Partial<Record<WeaponId, THREE.Group>> = {};
  const allWeaponIds: WeaponId[] = [
    'pulse',
    'scatter',
    'katana',
    'boomerang',
    'orbiter',
    'chainvolt',
    'rail',
    'hammer',
  ];
  for (const wid of allWeaponIds) {
    const wm = buildVoxelWeapon(wid, shared);
    wm.visible = wid === 'pulse';
    weaponHandAnchor.add(wm);
    weaponModels[wid] = wm;
  }

  // Runner boot thrusters
  if (avatarId === 'runner') {
    addBox(leftLeg, 0.32, 0.14, 0.4, 0, -0.6, -0.05, matGlow, false);
    addBox(rightLeg, 0.32, 0.14, 0.4, 0, -0.6, -0.05, matGlow, false);
  }

  // ==================== 6 HAIR STYLES ====================
  const hairGroups = {} as Record<HairId, THREE.Group>;
  const makeHair = (id: HairId) => {
    const g = new THREE.Group();
    g.visible = false;
    root.add(g);
    hairGroups[id] = g;
    return g;
  };

  // 1. Spiky Cyber
  const hSpiky = makeHair('spiky');
  addBox(hSpiky, 0.68, 0.2, 0.64, 0, headY + 0.32, 0.02, matAccent, true);
  addBox(hSpiky, 0.22, 0.32, 0.24, -0.22, headY + 0.46, -0.05, matAccent, true);
  addBox(hSpiky, 0.24, 0.38, 0.26, 0, headY + 0.5, 0.04, matAccent, true);
  addBox(hSpiky, 0.22, 0.3, 0.24, 0.24, headY + 0.44, -0.04, matAccent, true);

  // 2. Tactical Helmet Visor
  const hVisor = makeHair('visor');
  addBox(hVisor, 0.72, 0.62, 0.68, 0, headY + 0.04, 0.02, matPrimary, true);
  addBox(hVisor, 0.58, 0.22, 0.14, 0, headY + 0.03, -0.32, matGlow, false);
  addBox(hVisor, 0.16, 0.24, 0.48, 0, headY + 0.42, 0.04, matAccent, true);

  // 3. Blaze Mohawk
  const hMohawk = makeHair('mohawk');
  addBox(hMohawk, 0.22, 0.48, 0.76, 0, headY + 0.46, 0.02, matAccent, true);
  addBox(hMohawk, 0.14, 0.24, 0.56, 0, headY + 0.64, 0.04, matGlow, false);

  // 4. Long Flow
  const hLong = makeHair('long');
  addBox(hLong, 0.72, 0.22, 0.68, 0, headY + 0.3, 0.04, matAccent, true);
  addBox(hLong, 0.68, 0.82, 0.2, 0, headY - 0.18, 0.34, matAccent, true);
  addBox(hLong, 0.16, 0.62, 0.22, -0.34, headY - 0.05, 0.12, matAccent, true);
  addBox(hLong, 0.16, 0.62, 0.22, 0.34, headY - 0.05, 0.12, matAccent, true);

  // 5. Twin Tails
  const hTwin = makeHair('twintails');
  addBox(hTwin, 0.68, 0.22, 0.64, 0, headY + 0.3, 0.02, matAccent, true);
  addBox(hTwin, 0.22, 0.78, 0.22, -0.46, headY - 0.08, 0.14, matAccent, true);
  addBox(hTwin, 0.22, 0.78, 0.22, 0.46, headY - 0.08, 0.14, matAccent, true);
  addBox(hTwin, 0.18, 0.14, 0.18, -0.42, headY + 0.26, 0.12, matGold, false);
  addBox(hTwin, 0.18, 0.14, 0.18, 0.42, headY + 0.26, 0.12, matGold, false);

  // 6. Ronin Topknot
  const hTopknot = makeHair('topknot');
  addBox(hTopknot, 0.66, 0.22, 0.64, 0, headY + 0.3, 0.02, matDark, true);
  addBox(hTopknot, 0.24, 0.34, 0.24, 0, headY + 0.52, 0.1, matAccent, true);
  addBox(hTopknot, 0.3, 0.1, 0.3, 0, headY + 0.4, 0.1, matGold, false);

  // ==================== 6 CLOTHES / ARMOR STYLES ====================
  const clothesGroups = {} as Record<ClothesId, THREE.Group>;
  const makeClothes = (id: ClothesId) => {
    const g = new THREE.Group();
    g.visible = false;
    root.add(g);
    clothesGroups[id] = g;
    return g;
  };

  // 1. Tactical Vest
  const cTact = makeClothes('tactical');
  addBox(cTact, torsoW * 0.88, 0.52, 0.56, 0, 1.12, 0, matPrimary, true);
  addBox(cTact, 0.26, 0.26, 0.6, 0, 1.12, -0.02, matGlow, false);

  // 2. Neon Hoodie
  const cHoodie = makeClothes('hoodie');
  addBox(cHoodie, torsoW + 0.08, 0.68, 0.58, 0, 1.08, 0.02, matPrimary, true);
  addBox(cHoodie, 0.58, 0.24, 0.32, 0, 1.46, 0.28, matAccent, true); // hood resting at back
  addBox(cHoodie, 0.16, 0.42, 0.62, 0, 1.08, -0.02, matGlow, false);

  // 3. Samurai Plate
  const cSam = makeClothes('samurai');
  addBox(cSam, torsoW * 0.94, 0.58, 0.58, 0, 1.12, 0, matPrimary, true);
  addBox(cSam, 0.36, 0.28, 0.46, -(torsoW * 0.5 + 0.18), 1.46, 0, matAccent, true);
  addBox(cSam, 0.36, 0.28, 0.46, torsoW * 0.5 + 0.18, 1.46, 0, matAccent, true);
  addBox(cSam, torsoW + 0.12, 0.2, 0.58, 0, 0.72, 0, matGold, false);

  // 4. Mecha Core
  const cMecha = makeClothes('mecha');
  addBox(cMecha, torsoW + 0.14, 0.66, 0.64, 0, 1.14, 0, matPrimary, true);
  addBox(cMecha, 0.38, 0.34, 0.48, -(torsoW * 0.5 + 0.24), 1.52, 0.02, matAccent, true);
  addBox(cMecha, 0.38, 0.34, 0.48, torsoW * 0.5 + 0.24, 1.52, 0.02, matAccent, true);
  addBox(cMecha, 0.34, 0.34, 0.68, 0, 1.14, -0.02, matGlow, false);
  // Twin back thrusters
  addBox(cMecha, 0.22, 0.54, 0.28, -0.22, 1.12, 0.36, matDark, true);
  addBox(cMecha, 0.22, 0.54, 0.28, 0.22, 1.12, 0.36, matDark, true);

  // 5. Cyber Trench
  const cTrench = makeClothes('trench');
  addBox(cTrench, torsoW + 0.1, 0.72, 0.56, 0, 1.06, 0.02, matDark, true);
  addBox(cTrench, torsoW * 0.74, 0.54, 0.6, 0, 1.12, -0.02, matPrimary, true);
  // Long coat tails
  addBox(cTrench, torsoW + 0.12, 0.56, 0.16, 0, 0.56, 0.28, matPrimary, true);
  addBox(cTrench, 0.16, 0.54, 0.38, -(torsoW * 0.5 + 0.04), 0.56, 0.06, matAccent, true);
  addBox(cTrench, 0.16, 0.54, 0.38, torsoW * 0.5 + 0.04, 0.56, 0.06, matAccent, true);

  // 6. Royal Mantle
  const cRoyal = makeClothes('royal');
  addBox(cRoyal, torsoW * 0.94, 0.58, 0.58, 0, 1.12, 0, matPrimary, true);
  addBox(cRoyal, torsoW + 0.18, 0.18, 0.64, 0, 1.44, 0.02, matGold, false);
  // Flowing royal cape
  addBox(cRoyal, 0.88, 1.12, 0.12, 0, 0.88, 0.36, matAccent, true);
  addBox(cRoyal, 0.88, 0.14, 0.14, 0, 0.34, 0.36, matGold, false);

  // ==================== 6 COSMETICS / ACCESSORIES ====================
  const cosmeticGroups = {} as Record<CosmeticId, THREE.Group>;
  const makeCosmetic = (id: CosmeticId) => {
    const g = new THREE.Group();
    g.visible = false;
    root.add(g);
    cosmeticGroups[id] = g;
    return g;
  };

  makeCosmetic('none');

  // 1. Cyber Shades
  const coShades = makeCosmetic('shades');
  addBox(coShades, 0.66, 0.18, 0.14, 0, headY + 0.03, -0.31, matGlow, false);

  // 2. Star Halo
  const coHalo = makeCosmetic('halo');
  addBox(coHalo, 0.78, 0.1, 0.12, 0, headY + 0.72, -0.32, matGold, false);
  addBox(coHalo, 0.78, 0.1, 0.12, 0, headY + 0.72, 0.32, matGold, false);
  addBox(coHalo, 0.12, 0.1, 0.64, -0.34, headY + 0.72, 0, matGold, false);
  addBox(coHalo, 0.12, 0.1, 0.64, 0.34, headY + 0.72, 0, matGold, false);

  // 3. Oni Horns
  const coHorns = makeCosmetic('horns');
  addBox(coHorns, 0.14, 0.42, 0.14, -0.26, headY + 0.48, -0.14, matAccent, false);
  addBox(coHorns, 0.14, 0.42, 0.14, 0.26, headY + 0.48, -0.14, matAccent, false);
  addBox(coHorns, 0.12, 0.22, 0.12, -0.34, headY + 0.66, -0.22, matGold, false);
  addBox(coHorns, 0.12, 0.22, 0.12, 0.34, headY + 0.66, -0.22, matGold, false);

  // 4. Jet Wings
  const coWings = makeCosmetic('wings');
  addBox(coWings, 0.85, 0.22, 0.12, -0.78, 1.38, 0.36, matGlow, false);
  addBox(coWings, 0.65, 0.2, 0.12, -0.68, 1.12, 0.38, matAccent, false);
  addBox(coWings, 0.85, 0.22, 0.12, 0.78, 1.38, 0.36, matGlow, false);
  addBox(coWings, 0.65, 0.2, 0.12, 0.68, 1.12, 0.38, matAccent, false);

  // 5. Mini Shoulder Drone
  const coDrone = makeCosmetic('drone');
  const droneAnchor = new THREE.Group();
  droneAnchor.position.set(0.95, 1.95, 0.1);
  addBox(droneAnchor, 0.34, 0.34, 0.34, 0, 0, 0, matPrimary, false);
  addBox(droneAnchor, 0.2, 0.16, 0.12, 0, 0, -0.2, matGlow, false);
  addBox(droneAnchor, 0.56, 0.08, 0.08, 0, 0.22, 0, matGold, false);
  coDrone.add(droneAnchor);

  return {
    root,
    materials,
    origEmissives: materials.map((m) => m.emissive.clone()),
    origEmissiveIntensities: materials.map((m) => m.emissiveIntensity),
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    weaponHandAnchor,
    weaponModels,
    hairGroups,
    clothesGroups,
    cosmeticGroups,
    droneAnchor,
  };
}

/**
 * Builds standard voxel enemies (swarmer, shooter, charger).
 */
export function buildVoxelEnemy(
  type: Exclude<EnemyType, 'boss'>,
  scale: number,
  shared: VoxelModelMaterials
): BuiltVoxelRig {
  const root = new THREE.Group();
  const model = new THREE.Group();
  model.scale.setScalar(scale);
  root.add(model);

  const materials: THREE.MeshToonMaterial[] = [];
  const track = (m: THREE.MeshToonMaterial) => {
    materials.push(m);
    return m;
  };

  if (type === 'swarmer') {
    const matShell = track(makeToonMat('SwarmShell', 0xe63946, 0x701018, 0.2, shared, true));
    const matDark = track(makeToonMat('SwarmDark', 0x241623, 0x000000, 0, shared, true));
    const matEye = track(makeToonMat('SwarmEye', 0xffd166, 0xffb703, 1.5, shared, false));

    addBox(model, 0.92, 0.56, 0.96, 0, 0.62, 0, matShell);
    addBox(model, 0.68, 0.24, 0.72, 0, 0.96, 0.06, matDark);
    addBox(model, 0.22, 0.18, 0.12, -0.22, 0.66, -0.48, matEye);
    addBox(model, 0.22, 0.18, 0.12, 0.22, 0.66, -0.48, matEye);
    addBox(model, 0.22, 0.48, 0.22, -0.52, 0.26, -0.28, matDark);
    addBox(model, 0.22, 0.48, 0.22, 0.52, 0.26, -0.28, matDark);
    addBox(model, 0.22, 0.48, 0.22, -0.52, 0.26, 0.28, matDark);
    addBox(model, 0.22, 0.48, 0.22, 0.52, 0.26, 0.28, matDark);
  } else if (type === 'shooter') {
    const matBody = track(makeToonMat('ShootBody', 0x7b2cbf, 0x3c096c, 0.25, shared, true));
    const matTrim = track(makeToonMat('ShootTrim', 0x240046, 0x000000, 0, shared, true));
    const matEye = track(makeToonMat('ShootEye', 0xff2a85, 0xff2a85, 1.6, shared, false));

    addBox(model, 0.86, 0.86, 0.86, 0, 1.05, 0, matBody);
    addBox(model, 1.18, 0.22, 0.26, 0, 1.05, 0, matTrim);
    addBox(model, 0.26, 1.18, 0.26, 0, 1.05, 0, matTrim);
    addBox(model, 0.46, 0.46, 0.18, 0, 1.05, -0.44, matEye);
    addBox(model, 0.36, 0.26, 0.36, 0, 0.46, 0, matEye);
  } else {
    const matArmor = track(makeToonMat('ChrgArmor', 0xf77f00, 0x6b2c00, 0.2, shared, true));
    const matDark = track(makeToonMat('ChrgDark', 0x2b2d42, 0x000000, 0, shared, true));
    const matGlow = track(makeToonMat('ChrgGlow', 0xffd43b, 0xffb703, 1.5, shared, false));

    addBox(model, 1.38, 1.04, 1.18, 0, 0.96, 0, matDark);
    addBox(model, 1.52, 0.62, 0.86, 0, 1.12, -0.08, matArmor);
    addBox(model, 0.24, 0.26, 0.72, -0.58, 1.36, -0.68, matGlow);
    addBox(model, 0.24, 0.26, 0.72, 0.58, 1.36, -0.68, matGlow);
    addBox(model, 0.74, 0.2, 0.14, 0, 1.08, -0.6, matGlow);
    addBox(model, 0.42, 0.54, 0.46, -0.44, 0.27, 0, matDark);
    addBox(model, 0.42, 0.54, 0.46, 0.44, 0.27, 0, matDark);
  }

  return {
    root,
    materials,
    origEmissives: materials.map((m) => m.emissive.clone()),
    origEmissiveIntensities: materials.map((m) => m.emissiveIntensity),
  };
}

/**
 * Builds 10 completely distinct 3D pixel-art Boss models, each with its own
 * silhouette, color scheme, and iconic weaponry/crown/wings!
 */
export function buildVoxelBoss(
  bossType: BossType,
  scale: number,
  shared: VoxelModelMaterials
): BuiltVoxelRig {
  const root = new THREE.Group();
  const model = new THREE.Group();
  model.scale.setScalar(scale);
  root.add(model);

  const materials: THREE.MeshToonMaterial[] = [];
  const track = (m: THREE.MeshToonMaterial) => {
    materials.push(m);
    return m;
  };

  if (bossType === 'boss_rammer') {
    // LEVEL 1: IRON RAMMER — Armored siege bull-tank with twin blazing plow horns
    const matIron = track(makeToonMat('RamIron', 0x3b4252, 0x10141c, 0.1, shared, true));
    const matOrange = track(makeToonMat('RamOrg', 0xff7b00, 0x6b2800, 0.3, shared, true));
    const matGlow = track(makeToonMat('RamGlow', 0xffd43b, 0xff9f1c, 1.8, shared, false));

    addBox(model, 0.65, 0.85, 0.75, -0.68, 0.42, 0, matIron);
    addBox(model, 0.65, 0.85, 0.75, 0.68, 0.42, 0, matIron);
    addBox(model, 2.0, 1.25, 1.55, 0, 1.38, 0, matIron);
    addBox(model, 2.25, 0.76, 0.9, 0, 1.5, -0.35, matOrange);
    // Massive front ramming plow + twin horns
    addBox(model, 2.4, 0.55, 0.45, 0, 1.12, -0.96, matGlow);
    addBox(model, 0.34, 0.38, 1.25, -0.92, 1.85, -1.0, matGlow);
    addBox(model, 0.34, 0.38, 1.25, 0.92, 1.85, -1.0, matGlow);
    addBox(model, 0.9, 0.62, 0.85, 0, 2.25, -0.2, matIron);
    addBox(model, 0.72, 0.24, 0.16, 0, 2.22, -0.65, matGlow);
  } else if (bossType === 'boss_overlord') {
    // LEVEL 2: CRIMSON OVERLORD — Crowned twin-cannon bullet-hell dreadnought
    const matBody = track(makeToonMat('OvBody', 0x1a1423, 0x10051a, 0.15, shared, true));
    const matCrimson = track(makeToonMat('OvCrim', 0xd90429, 0x660014, 0.3, shared, true));
    const matCore = track(makeToonMat('OvCore', 0xff3b5c, 0xff1e4d, 1.8, shared, false));
    const matGold = track(makeToonMat('OvGold', 0xffd43b, 0xff9f1c, 1.2, shared, false));

    addBox(model, 0.56, 0.95, 0.62, -0.58, 0.475, 0, matBody);
    addBox(model, 0.56, 0.95, 0.62, 0.58, 0.475, 0, matBody);
    addBox(model, 1.78, 1.35, 1.18, 0, 1.55, 0, matBody);
    addBox(model, 1.48, 0.96, 1.24, 0, 1.62, 0, matCrimson);
    addBox(model, 0.62, 0.62, 1.32, 0, 1.62, -0.04, matCore);
    addBox(model, 0.66, 0.74, 0.92, -1.16, 2.02, -0.08, matCrimson);
    addBox(model, 0.66, 0.74, 0.92, 1.16, 2.02, -0.08, matCrimson);
    addBox(model, 0.28, 0.28, 0.85, -1.16, 2.12, -0.68, matGold);
    addBox(model, 0.28, 0.28, 0.85, 1.16, 2.12, -0.68, matGold);
    addBox(model, 0.92, 0.76, 0.86, 0, 2.55, -0.05, matBody);
    addBox(model, 0.76, 0.24, 0.16, 0, 2.54, -0.48, matCore);
    addBox(model, 0.22, 0.56, 0.22, -0.44, 3.05, -0.05, matGold);
    addBox(model, 0.22, 0.56, 0.22, 0.44, 3.05, -0.05, matGold);
  } else if (bossType === 'boss_crusher') {
    // LEVEL 3: TITAN CRUSHER — Colossal stone/gold golem with huge hammer fists
    const matStone = track(makeToonMat('CrStone', 0x3f4c59, 0x121820, 0.1, shared, true));
    const matGold = track(makeToonMat('CrGold', 0xffd43b, 0xff9f1c, 1.3, shared, false));
    const matDark = track(makeToonMat('CrDark', 0x202833, 0x000000, 0, shared, true));

    addBox(model, 0.78, 0.9, 0.82, -0.65, 0.45, 0, matDark);
    addBox(model, 0.78, 0.9, 0.82, 0.65, 0.45, 0, matDark);
    addBox(model, 2.1, 1.65, 1.45, 0, 1.65, 0, matStone);
    addBox(model, 0.8, 0.8, 1.55, 0, 1.72, -0.02, matGold);
    // Colossal hammer-fists
    addBox(model, 0.96, 1.45, 1.05, -1.52, 1.18, -0.25, matStone);
    addBox(model, 1.04, 0.42, 1.12, -1.52, 0.62, -0.25, matGold);
    addBox(model, 0.96, 1.45, 1.05, 1.52, 1.18, -0.25, matStone);
    addBox(model, 1.04, 0.42, 1.12, 1.52, 0.62, -0.25, matGold);
    // Recessed golem head
    addBox(model, 1.0, 0.72, 0.92, 0, 2.68, -0.08, matDark);
    addBox(model, 0.72, 0.22, 0.18, 0, 2.68, -0.54, matGold);
  } else if (bossType === 'boss_summoner') {
    // LEVEL 4: HIVE MATRIARCH — Tall floating violet brood spire with 4 halo pods
    const matVoid = track(makeToonMat('SumVoid', 0x240046, 0x100020, 0.2, shared, true));
    const matViolet = track(makeToonMat('SumVio', 0x9d4edd, 0x5a189a, 0.5, shared, true));
    const matEye = track(makeToonMat('SumEye', 0xe0aaff, 0xc77dff, 1.8, shared, false));

    // Floating crystalline robe spire
    addBox(model, 1.3, 1.4, 1.3, 0, 1.1, 0, matVoid);
    addBox(model, 1.65, 0.9, 1.1, 0, 2.05, 0, matViolet);
    addBox(model, 0.85, 0.85, 0.85, 0, 2.95, 0, matVoid);
    addBox(model, 0.52, 0.52, 0.2, 0, 2.95, -0.45, matEye);
    // Tall crown spire
    addBox(model, 0.28, 0.8, 0.28, 0, 3.65, 0, matEye);
    // 4 floating brood pods
    addBox(model, 0.48, 0.48, 0.48, -1.45, 2.2, 0.2, matEye);
    addBox(model, 0.48, 0.48, 0.48, 1.45, 2.2, 0.2, matEye);
    addBox(model, 0.42, 0.42, 0.42, -1.1, 3.1, 0.35, matViolet);
    addBox(model, 0.42, 0.42, 0.42, 1.1, 3.1, 0.35, matViolet);
  } else if (bossType === 'boss_laser') {
    // LEVEL 5: SOLAR PRISM — Floating golden-cyan geometric sentinel with 4 prism wings
    const matWhite = track(makeToonMat('LasWht', 0xe6f4ff, 0x336688, 0.2, shared, true));
    const matGold = track(makeToonMat('LasGold', 0xffd43b, 0xff9f1c, 1.0, shared, false));
    const matBeam = track(makeToonMat('LasBeam', 0x00f0ff, 0x00f0ff, 2.0, shared, false));

    // Central floating diamond obelisk
    addBox(model, 1.2, 2.1, 1.2, 0, 1.85, 0, matWhite);
    addBox(model, 1.5, 0.4, 1.5, 0, 1.85, 0, matGold);
    addBox(model, 0.65, 0.65, 0.35, 0, 1.85, -0.62, matBeam);
    // 4 geometric prism wings
    addBox(model, 0.42, 1.55, 0.32, -1.35, 2.15, 0.1, matGold);
    addBox(model, 0.42, 1.55, 0.32, 1.35, 2.15, 0.1, matGold);
    addBox(model, 0.32, 1.15, 0.32, -1.95, 2.45, 0.25, matBeam);
    addBox(model, 0.32, 1.15, 0.32, 1.95, 2.45, 0.25, matBeam);
    addBox(model, 0.55, 0.55, 0.55, 0, 3.35, 0, matBeam);
  } else if (bossType === 'boss_frost') {
    // LEVEL 6: FROST VANGUARD — Spiky glacial knight with twin ice lances
    const matIce = track(makeToonMat('FrIce', 0x64dfdf, 0x0096c7, 0.5, shared, true));
    const matDeep = track(makeToonMat('FrDeep', 0x102a43, 0x000000, 0, shared, true));
    const matWhite = track(makeToonMat('FrWht', 0xe0fbff, 0x90e0ef, 1.6, shared, false));

    addBox(model, 0.54, 0.9, 0.58, -0.5, 0.45, 0, matDeep);
    addBox(model, 0.54, 0.9, 0.58, 0.5, 0.45, 0, matDeep);
    addBox(model, 1.65, 1.35, 1.1, 0, 1.55, 0, matIce);
    addBox(model, 0.72, 0.72, 0.72, 0, 2.55, 0, matDeep);
    addBox(model, 0.6, 0.22, 0.18, 0, 2.55, -0.4, matWhite);
    // Ice crystal crown spikes
    addBox(model, 0.2, 0.78, 0.2, -0.32, 3.18, 0, matWhite);
    addBox(model, 0.24, 0.98, 0.24, 0, 3.32, 0, matWhite);
    addBox(model, 0.2, 0.78, 0.2, 0.32, 3.18, 0, matWhite);
    // Twin forward frost lances
    addBox(model, 0.34, 0.34, 2.1, -1.15, 1.65, -0.8, matWhite);
    addBox(model, 0.34, 0.34, 2.1, 1.15, 1.65, -0.8, matWhite);
  } else if (bossType === 'boss_volt') {
    // LEVEL 7: VOLT PHANTOM — Sleek winged lightning wraith with Tesla coils
    const matDark = track(makeToonMat('VtDark', 0x141b2d, 0x080c18, 0.1, shared, true));
    const matBlue = track(makeToonMat('VtBlue', 0x00b4d8, 0x0077b6, 0.55, shared, true));
    const matBolt = track(makeToonMat('VtBolt', 0xffe66d, 0xffd43b, 1.9, shared, false));

    addBox(model, 1.25, 1.45, 0.95, 0, 1.65, 0, matDark);
    addBox(model, 0.5, 1.1, 1.05, 0, 1.65, 0, matBlue);
    addBox(model, 0.78, 0.72, 0.78, 0, 2.68, 0, matDark);
    addBox(model, 0.64, 0.22, 0.16, 0, 2.68, -0.42, matBolt);
    // Crackling lightning wings
    addBox(model, 1.45, 0.34, 0.2, -1.35, 2.25, 0.25, matBolt);
    addBox(model, 1.15, 0.28, 0.2, -1.2, 1.7, 0.28, matBlue);
    addBox(model, 1.45, 0.34, 0.2, 1.35, 2.25, 0.25, matBolt);
    addBox(model, 1.15, 0.28, 0.2, 1.2, 1.7, 0.28, matBlue);
    // Shoulder Tesla coils
    addBox(model, 0.34, 0.78, 0.34, -0.92, 2.7, -0.1, matBolt);
    addBox(model, 0.34, 0.78, 0.34, 0.92, 2.7, -0.1, matBolt);
  } else if (bossType === 'boss_magma') {
    // LEVEL 8: MAGMA BEHEMOTH — Volcano-backed lava colossus
    const matObs = track(makeToonMat('MgObs', 0x1c1417, 0x080204, 0.1, shared, true));
    const matLava = track(makeToonMat('MgLava', 0xff5a36, 0xff2a00, 1.85, shared, false));
    const matGold = track(makeToonMat('MgGold', 0xffd43b, 0xff9f1c, 1.5, shared, false));

    addBox(model, 0.76, 0.95, 0.85, -0.72, 0.47, 0, matObs);
    addBox(model, 0.76, 0.95, 0.85, 0.72, 0.47, 0, matObs);
    addBox(model, 2.2, 1.65, 1.65, 0, 1.65, 0, matObs);
    addBox(model, 1.4, 0.95, 1.72, 0, 1.65, 0, matLava);
    // Volcano chimney vents on back
    addBox(model, 0.65, 1.05, 0.65, -0.62, 2.85, 0.35, matObs);
    addBox(model, 0.42, 0.25, 0.42, -0.62, 3.42, 0.35, matGold);
    addBox(model, 0.65, 1.05, 0.65, 0.62, 2.85, 0.35, matObs);
    addBox(model, 0.42, 0.25, 0.42, 0.62, 3.42, 0.35, matGold);
    // Lava jaw head
    addBox(model, 1.05, 0.78, 0.95, 0, 2.65, -0.32, matObs);
    addBox(model, 0.8, 0.28, 0.18, 0, 2.68, -0.82, matGold);
  } else if (bossType === 'boss_reaper') {
    // LEVEL 9: VOID REAPER — Hooded neon-pink scythe titan
    const matCloak = track(makeToonMat('RpCloak', 0x160f29, 0x0a0414, 0.15, shared, true));
    const matNeon = track(makeToonMat('RpNeon', 0xff2a85, 0xff1e6b, 1.8, shared, false));
    const matEdge = track(makeToonMat('RpEdge', 0x00f0ff, 0x00f0ff, 1.6, shared, false));

    addBox(model, 1.35, 2.2, 1.1, 0, 1.35, 0, matCloak);
    addBox(model, 1.7, 0.48, 1.2, 0, 2.2, 0, matCloak);
    // Hooded head with glowing visor eyes
    addBox(model, 0.98, 0.92, 1.02, 0, 2.88, -0.05, matCloak);
    addBox(model, 0.22, 0.16, 0.12, -0.22, 2.88, -0.58, matNeon);
    addBox(model, 0.22, 0.16, 0.12, 0.22, 2.88, -0.58, matNeon);
    // Giant pixel scythe held at right side
    addBox(model, 0.18, 3.2, 0.18, 1.28, 1.85, -0.35, matCloak);
    addBox(model, 1.45, 0.28, 0.22, 0.75, 3.35, -0.55, matNeon);
    addBox(model, 0.85, 0.2, 0.2, 0.12, 3.1, -0.62, matEdge);
  } else {
    // LEVEL 10: OMEGA SINGULARITY — Ultimate multi-winged chromatic star-emperor
    const matObs = track(makeToonMat('OmObs', 0x0f1626, 0x060b16, 0.2, shared, true));
    const matCyan = track(makeToonMat('OmCyan', 0x00f0ff, 0x00e5ff, 1.85, shared, false));
    const matPink = track(makeToonMat('OmPink', 0xff2a85, 0xff2a85, 1.75, shared, false));
    const matGold = track(makeToonMat('OmGold', 0xffd43b, 0xffb703, 1.75, shared, false));

    addBox(model, 1.8, 1.8, 1.35, 0, 1.75, 0, matObs);
    addBox(model, 0.85, 0.85, 1.48, 0, 1.75, 0, matCyan);
    addBox(model, 1.05, 0.95, 1.0, 0, 3.0, 0, matObs);
    addBox(model, 0.85, 0.28, 0.18, 0, 3.0, -0.52, matGold);
    // Triple imperial crown
    addBox(model, 0.22, 0.85, 0.22, 0, 3.85, 0, matGold);
    addBox(model, 0.2, 0.65, 0.2, -0.46, 3.72, 0, matCyan);
    addBox(model, 0.2, 0.65, 0.2, 0.46, 3.72, 0, matPink);
    // 6-wing chromatic star array
    addBox(model, 1.85, 0.38, 0.24, -1.75, 2.55, 0.3, matCyan);
    addBox(model, 1.85, 0.38, 0.24, 1.75, 2.55, 0.3, matCyan);
    addBox(model, 1.55, 0.34, 0.24, -1.55, 1.85, 0.35, matPink);
    addBox(model, 1.55, 0.34, 0.24, 1.55, 1.85, 0.35, matPink);
    addBox(model, 1.25, 0.3, 0.24, -1.35, 1.15, 0.4, matGold);
    addBox(model, 1.25, 0.3, 0.24, 1.35, 1.15, 0.4, matGold);
  }

  return {
    root,
    materials,
    origEmissives: materials.map((m) => m.emissive.clone()),
    origEmissiveIntensities: materials.map((m) => m.emissiveIntensity),
  };
}
