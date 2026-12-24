import * as THREE from 'three';
import {
  CLOTHES_STYLES,
  COSMETIC_ITEMS,
  HAIR_STYLES,
  PALETTES,
  SKILLS,
  SKINS,
  WEAPONS,
} from '../config';
import type {
  AvatarId,
  ClothesId,
  CosmeticId,
  HairId,
  PaletteId,
  SkillId,
  SkinId,
  WeaponId,
} from '../types';
import { createPixelArmorTexture, createPixelToonGradient } from './pixelTextures';
import { buildVoxelAvatar, type BuiltVoxelRig } from './voxelModels';

export interface PreviewLoadout {
  avatarId: AvatarId;
  paletteId: PaletteId;
  hairId: HairId;
  clothesId: ClothesId;
  cosmeticId: CosmeticId;
  skinId: SkinId;
  weaponId: WeaponId;
  weaponLevel: number;
}

interface TempVfx {
  mesh: THREE.Object3D;
  life: number;
  maxLife: number;
  update: (dt: number, t: number) => void;
}

/**
 * Isolated 3D Character, Skin & Real-Time Weapon Preview Stage for the Armory Shop.
 * Uses the exact same `buildVoxelAvatar` 3D rigs and voxel weapons as live gameplay,
 * without ever mutating the live Arena3D character or saved PlayerProfile.
 */
export class PreviewStage3D {
  private hostEl: HTMLElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private toonGradient: THREE.DataTexture | null = null;
  private armorTex: THREE.CanvasTexture | null = null;

  private heroGroup = new THREE.Group();
  private avatarRigs: Partial<Record<AvatarId, BuiltVoxelRig>> = {};
  private activeRig: BuiltVoxelRig | null = null;
  private activeAvatarId: AvatarId | null = null;

  // Skin 3D aura
  private auraGroup = new THREE.Group();
  private auraLocator: THREE.Mesh | null = null;
  private auraRing1: THREE.Mesh | null = null;
  private auraRing2: THREE.Mesh | null = null;
  private auraRing3: THREE.Mesh | null = null;
  private auraSparks: THREE.Mesh[] = [];

  // Orbiting plasma orbs preview (for 'orbiter' weapon)
  private previewOrbs: THREE.Mesh[] = [];
  private orbiterAngle = 0;

  // Pedestal ring
  private pedestalRingMat: THREE.MeshBasicMaterial | null = null;

  // Temporary attack VFX
  private vfxGroup = new THREE.Group();
  private activeVfx: TempVfx[] = [];

  // State & Animation
  private loadout: PreviewLoadout | null = null;
  private rafId = 0;
  private running = false;
  private lastTs = 0;
  private elapsed = 0;
  private yaw = 0.42; // slight 3/4 hero angle showing weapon in right hand
  private autoRotate = true;
  private dragging = false;
  private lastPointerX = 0;
  private attackAnimTimer = 0;
  private attackAnimType: 'shoot' | 'slash' | 'slam' | 'throw' | 'cast' = 'shoot';

  // Shared unit geometries for VFX
  private boxGeo = new THREE.BoxGeometry(1, 1, 1);
  private ringGeo = new THREE.TorusGeometry(1, 0.08, 4, 14);
  private slashGeo: THREE.RingGeometry;

  constructor() {
    this.slashGeo = new THREE.RingGeometry(0.55, 1.0, 12, 1, -1.1, 2.2);
    this.slashGeo.rotateX(-Math.PI / 2);
  }

  private ensureInitialized(): void {
    if (this.renderer) return;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.imageRendering = 'pixelated';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.cursor = 'grab';

    this.bindPointerEvents(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    this.camera.position.set(0, 2.05, 5.1);
    this.camera.lookAt(0, 1.12, 0);

    const hemi = new THREE.HemisphereLight(0x9be8ff, 0x162442, 1.75);
    const key = new THREE.DirectionalLight(0xffffff, 2.35);
    key.position.set(4, 7, 5);
    const rim = new THREE.DirectionalLight(0x00f0ff, 1.05);
    rim.position.set(-4, 3, -5);
    this.scene.add(hemi, key, rim);

    // Cyber pedestal
    const pedGeo = new THREE.CylinderGeometry(1.42, 1.62, 0.22, 12);
    const pedMat = new THREE.MeshToonMaterial({ color: 0x101c34 });
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.11;
    this.scene.add(ped);

    const pedRingGeo = new THREE.TorusGeometry(1.48, 0.05, 4, 16);
    pedRingGeo.rotateX(Math.PI / 2);
    this.pedestalRingMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
    const pedRing = new THREE.Mesh(pedRingGeo, this.pedestalRingMat);
    pedRing.position.y = 0.02;
    this.scene.add(pedRing);

    this.toonGradient = createPixelToonGradient();
    this.armorTex = createPixelArmorTexture();
    const shared = { gradientMap: this.toonGradient, armorTex: this.armorTex };

    for (const id of ['striker', 'ronin', 'runner'] as AvatarId[]) {
      const rig = buildVoxelAvatar(id, shared);
      rig.root.visible = false;
      this.heroGroup.add(rig.root);
      this.avatarRigs[id] = rig;
    }

    // Rotate hero so -Z faces camera (+Z) at yaw = 0
    this.heroGroup.rotation.y = Math.PI + this.yaw;
    this.scene.add(this.heroGroup);

    // Build skin 3D aura
    const locGeo = new THREE.RingGeometry(0.95, 1.12, 12);
    locGeo.rotateX(-Math.PI / 2);
    this.auraLocator = new THREE.Mesh(
      locGeo,
      new THREE.MeshBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    this.auraLocator.position.y = 0.05;
    this.auraGroup.add(this.auraLocator);

    const r1Geo = new THREE.TorusGeometry(1.32, 0.055, 4, 10);
    r1Geo.rotateX(Math.PI / 2);
    this.auraRing1 = new THREE.Mesh(r1Geo, new THREE.MeshBasicMaterial({ color: 0x00f0ff }));
    this.auraRing1.position.y = 0.22;
    this.auraRing1.visible = false;
    this.auraGroup.add(this.auraRing1);

    const r2Geo = new THREE.TorusGeometry(1.52, 0.05, 4, 10);
    this.auraRing2 = new THREE.Mesh(r2Geo, new THREE.MeshBasicMaterial({ color: 0xff2a85 }));
    this.auraRing2.position.y = 1.05;
    this.auraRing2.rotation.x = Math.PI / 2.6;
    this.auraRing2.visible = false;
    this.auraGroup.add(this.auraRing2);

    const r3Geo = new THREE.TorusGeometry(1.7, 0.045, 4, 10);
    this.auraRing3 = new THREE.Mesh(r3Geo, new THREE.MeshBasicMaterial({ color: 0xffd43b }));
    this.auraRing3.position.y = 1.15;
    this.auraRing3.rotation.x = -Math.PI / 2.8;
    this.auraRing3.visible = false;
    this.auraGroup.add(this.auraRing3);

    const spGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    for (let i = 0; i < 6; i++) {
      const sp = new THREE.Mesh(spGeo, new THREE.MeshBasicMaterial({ color: 0xffd43b }));
      sp.visible = false;
      this.auraGroup.add(sp);
      this.auraSparks.push(sp);
    }
    this.scene.add(this.auraGroup);

    // Orbiting plasma orbs for Orbiter weapon preview
    const orbMat = new THREE.MeshBasicMaterial({ color: WEAPONS.orbiter.color });
    const orbGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(orbGeo, orbMat);
      m.visible = false;
      this.scene.add(m);
      this.previewOrbs.push(m);
    }

    this.scene.add(this.vfxGroup);
  }

  private bindPointerEvents(dom: HTMLCanvasElement): void {
    dom.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.autoRotate = false;
      this.lastPointerX = e.clientX;
      dom.style.cursor = 'grabbing';
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastPointerX;
      this.lastPointerX = e.clientX;
      this.yaw += dx * 0.012;
    });
    const endDrag = (e: PointerEvent) => {
      if (!this.dragging) return;
      this.dragging = false;
      dom.style.cursor = 'grab';
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };
    dom.addEventListener('pointerup', endDrag);
    dom.addEventListener('pointercancel', endDrag);
  }

  public mount(container: HTMLElement): void {
    this.ensureInitialized();
    this.hostEl = container;
    if (this.renderer && this.renderer.domElement.parentElement !== container) {
      container.innerHTML = '';
      container.appendChild(this.renderer.domElement);
    }
    this.resize();
    this.start();
  }

  public unmount(): void {
    this.stop();
    this.clearVfx();
    this.hostEl = null;
  }

  public resize(): void {
    if (!this.renderer || !this.camera || !this.hostEl) return;
    const w = Math.max(120, this.hostEl.clientWidth || 240);
    const h = Math.max(120, this.hostEl.clientHeight || 220);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  public resetCameraAngle(): void {
    this.yaw = 0.42;
    this.autoRotate = true;
  }

  public setLoadout(loadout: PreviewLoadout): void {
    this.ensureInitialized();
    this.loadout = { ...loadout };

    const pal = PALETTES[loadout.paletteId];
    const skin = SKINS[loadout.skinId];
    const wep = WEAPONS[loadout.weaponId];

    if (this.activeAvatarId !== loadout.avatarId && this.avatarRigs[loadout.avatarId]) {
      this.activeAvatarId = loadout.avatarId;
      for (const id of ['striker', 'ronin', 'runner'] as AvatarId[]) {
        const rig = this.avatarRigs[id];
        if (rig) rig.root.visible = id === loadout.avatarId;
      }
      this.activeRig = this.avatarRigs[loadout.avatarId] ?? null;
    }

    if (this.activeRig) {
      if (this.activeRig.hairGroups) {
        for (const h of Object.keys(HAIR_STYLES) as HairId[]) {
          this.activeRig.hairGroups[h].visible = h === loadout.hairId;
        }
      }
      if (this.activeRig.clothesGroups) {
        for (const c of Object.keys(CLOTHES_STYLES) as ClothesId[]) {
          this.activeRig.clothesGroups[c].visible = c === loadout.clothesId;
        }
      }
      if (this.activeRig.cosmeticGroups) {
        for (const co of Object.keys(COSMETIC_ITEMS) as CosmeticId[]) {
          this.activeRig.cosmeticGroups[co].visible = co === loadout.cosmeticId;
        }
      }
      if (this.activeRig.weaponModels) {
        for (const wid of Object.keys(WEAPONS) as WeaponId[]) {
          const wm = this.activeRig.weaponModels[wid];
          if (wm) wm.visible = wid === loadout.weaponId;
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
        }
      }
    }

    if (this.auraLocator) {
      (this.auraLocator.material as THREE.MeshBasicMaterial).color.setHex(pal.primary);
    }
    if (this.auraRing1) {
      (this.auraRing1.material as THREE.MeshBasicMaterial).color.setHex(skin.ringColor);
      this.auraRing1.visible = skin.auraRings >= 1;
    }
    if (this.auraRing2) {
      (this.auraRing2.material as THREE.MeshBasicMaterial).color.setHex(skin.accentColor);
      this.auraRing2.visible = skin.auraRings >= 2;
    }
    if (this.auraRing3) {
      (this.auraRing3.material as THREE.MeshBasicMaterial).color.setHex(0xffd43b);
      this.auraRing3.visible = skin.auraRings >= 3;
    }
    const sparkCount = skin.auraRings >= 4 ? (skin.id === 'omega' ? 6 : 5) : skin.auraRings >= 2 ? 3 : 0;
    for (let i = 0; i < this.auraSparks.length; i++) {
      const sp = this.auraSparks[i];
      sp.visible = i < sparkCount;
      (sp.material as THREE.MeshBasicMaterial).color.setHex(i % 2 === 0 ? skin.ringColor : skin.accentColor);
    }

    if (this.pedestalRingMat) {
      this.pedestalRingMat.color.setHex(wep.color);
    }
  }

  /**
   * Plays a safe, real-time 3D attack animation & authentic visual effect for the previewed weapon.
   */
  public triggerWeaponDemo(wid: WeaponId, level = 1): void {
    this.ensureInitialized();
    const lv = Math.max(1, Math.min(6, level));
    const cfg = WEAPONS[wid];
    this.clearVfx();

    // Face forward-right slightly so the player clearly sees the weapon & effect
    this.yaw = 0.35;
    this.autoRotate = false;

    const fwdX = -Math.sin(this.heroGroup.rotation.y);
    const fwdZ = -Math.cos(this.heroGroup.rotation.y);
    const muzzleX = fwdX * 0.85;
    const muzzleZ = fwdZ * 0.85;

    if (wid === 'pulse') {
      this.attackAnimType = 'shoot';
      this.attackAnimTimer = 0.35;
      const shots = lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
      for (let i = 0; i < shots; i++) {
        const spread = (i - (shots - 1) / 2) * 0.16;
        const ang = this.heroGroup.rotation.y + spread;
        const dx = -Math.sin(ang);
        const dz = -Math.cos(ang);
        const mat = new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 1 });
        const bolt = new THREE.Mesh(this.boxGeo, mat);
        bolt.scale.set(0.14, 0.14, 0.58);
        bolt.position.set(muzzleX + dx * 0.2, 1.05, muzzleZ + dz * 0.2);
        bolt.rotation.y = ang;
        this.addTempVfx(bolt, 0.48, (dt, t) => {
          bolt.position.x += dx * 8.5 * dt;
          bolt.position.z += dz * 8.5 * dt;
          mat.opacity = 1 - t;
        });
      }
      this.spawnPreviewSparks(muzzleX, 1.05, muzzleZ, cfg.color, 6);
    } else if (wid === 'scatter') {
      this.attackAnimType = 'shoot';
      this.attackAnimTimer = 0.4;
      const pellets = Math.min(8, 4 + lv);
      const arc = 0.65;
      for (let i = 0; i < pellets; i++) {
        const off = -arc / 2 + (arc * i) / Math.max(1, pellets - 1);
        const ang = this.heroGroup.rotation.y + off;
        const dx = -Math.sin(ang);
        const dz = -Math.cos(ang);
        const mat = new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 1 });
        const p = new THREE.Mesh(this.boxGeo, mat);
        p.scale.set(0.14, 0.14, 0.36);
        p.position.set(muzzleX, 1.05, muzzleZ);
        p.rotation.y = ang;
        this.addTempVfx(p, 0.42, (dt, t) => {
          p.position.x += dx * 7.2 * dt;
          p.position.z += dz * 7.2 * dt;
          mat.opacity = 1 - t;
        });
      }
      this.spawnPreviewRing(muzzleX, 1.05, muzzleZ, cfg.color, 0.2, 1.25, 0.3, false, this.heroGroup.rotation.y);
    } else if (wid === 'katana') {
      this.attackAnimType = 'slash';
      this.attackAnimTimer = 0.42;
      const mat = new THREE.MeshBasicMaterial({
        color: cfg.color,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
      });
      const slash = new THREE.Mesh(this.slashGeo, mat);
      const reach = 1.65 + lv * 0.16;
      slash.position.set(0, 1.05, 0);
      slash.rotation.y = Math.atan2(-fwdZ, fwdX);
      slash.scale.setScalar(reach * 0.5);
      this.addTempVfx(slash, 0.36, (_dt, t) => {
        slash.scale.setScalar(reach * (0.6 + t * 0.55));
        mat.opacity = 1 - t;
      });
      this.spawnPreviewSparks(muzzleX * 1.4, 1.05, muzzleZ * 1.4, cfg.color, 8);
    } else if (wid === 'boomerang') {
      this.attackAnimType = 'throw';
      this.attackAnimTimer = 0.45;
      const count = lv >= 4 ? 3 : lv >= 2 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const off = (i - (count - 1) / 2) * 0.4;
        const ang = this.heroGroup.rotation.y + off;
        const dx = -Math.sin(ang);
        const dz = -Math.cos(ang);
        const mat = new THREE.MeshBasicMaterial({ color: cfg.color });
        const g = new THREE.Mesh(this.boxGeo, mat);
        g.scale.set(0.75, 0.12, 0.26);
        g.position.set(muzzleX, 1.1, muzzleZ);
        this.addTempVfx(g, 0.95, (dt, t) => {
          const dist = Math.sin(t * Math.PI) * 2.4;
          g.position.set(dx * (0.6 + dist), 1.1, dz * (0.6 + dist));
          g.rotation.y += dt * 20;
        });
      }
    } else if (wid === 'orbiter') {
      this.attackAnimType = 'cast';
      this.attackAnimTimer = 0.4;
      this.spawnPreviewRing(0, 1.05, 0, cfg.color, 0.6, 1.9, 0.45, true, 0);
      this.spawnPreviewSparks(0, 1.1, 0, cfg.color, 10);
    } else if (wid === 'chainvolt') {
      this.attackAnimType = 'shoot';
      this.attackAnimTimer = 0.4;
      const jumps = Math.min(5, 2 + lv);
      let prev = new THREE.Vector3(muzzleX, 1.12, muzzleZ);
      for (let h = 0; h < jumps; h++) {
        const angle = this.heroGroup.rotation.y + (h % 2 === 0 ? 0.35 : -0.35) * (h * 0.4 + 0.5);
        const next = new THREE.Vector3(
          prev.x - Math.sin(angle) * 0.95,
          1.05 + (Math.sin(h * 2.1) * 0.28),
          prev.z - Math.cos(angle) * 0.95
        );
        this.spawnPreviewBeam(prev, next, cfg.color, 0.11, 0.42);
        this.spawnPreviewSparks(next.x, next.y, next.z, 0xffe66d, 4);
        prev = next;
      }
    } else if (wid === 'rail') {
      this.attackAnimType = 'shoot';
      this.attackAnimTimer = 0.45;
      const start = new THREE.Vector3(muzzleX, 1.08, muzzleZ);
      const end = new THREE.Vector3(muzzleX + fwdX * 4.5, 1.08, muzzleZ + fwdZ * 4.5);
      this.spawnPreviewBeam(start, end, cfg.color, 0.16 + lv * 0.025, 0.45);
      this.spawnPreviewSparks(muzzleX, 1.08, muzzleZ, cfg.color, 10);
    } else {
      // hammer
      this.attackAnimType = 'slam';
      this.attackAnimTimer = 0.52;
      const cx = fwdX * 1.4;
      const cz = fwdZ * 1.4;
      this.spawnPreviewBeam(new THREE.Vector3(cx, 0.05, cz), new THREE.Vector3(cx, 2.8, cz), 0xffd43b, 0.28, 0.4);
      this.spawnPreviewRing(cx, 0.14, cz, cfg.color, 0.3, 1.85 + lv * 0.12, 0.48, true, 0);
      this.spawnPreviewSparks(cx, 0.4, cz, 0xff6b2b, 12);
    }
  }

  /**
   * Plays a safe 3D preview effect for an active skill on the Skills tab.
   */
  public triggerSkillDemo(sid: SkillId, level = 1): void {
    this.ensureInitialized();
    const lv = Math.max(1, Math.min(8, level));
    const sk = SKILLS[sid];
    this.clearVfx();
    this.attackAnimType = 'cast';
    this.attackAnimTimer = 0.48;

    if (sid === 'nova') {
      this.spawnPreviewRing(0, 0.35, 0, sk.color, 0.3, 2.1 + lv * 0.08, 0.5, true, 0);
      this.spawnPreviewRing(0, 1.0, 0, 0xffffff, 0.2, 1.7, 0.38, true, 0);
      this.spawnPreviewSparks(0, 0.9, 0, sk.color, 14);
    } else if (sid === 'blades') {
      const count = Math.min(8, 3 + lv);
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: sk.color, transparent: true, opacity: 0.95 });
        const b = new THREE.Mesh(this.boxGeo, mat);
        b.scale.set(0.14, 0.09, 0.85);
        const baseA = (i * Math.PI * 2) / count;
        this.addTempVfx(b, 1.0, (_dt, t) => {
          const a = baseA + t * 11;
          const r = 1.55;
          b.position.set(Math.cos(a) * r, 1.05, Math.sin(a) * r);
          b.rotation.y = -a;
          mat.opacity = t > 0.75 ? (1 - t) * 4 : 0.95;
        });
      }
    } else if (sid === 'strike') {
      let prev = new THREE.Vector3(0, 1.15, 0);
      const pts = [
        new THREE.Vector3(1.2, 1.2, 0.9),
        new THREE.Vector3(-1.3, 1.35, 0.7),
        new THREE.Vector3(0.9, 1.1, -1.2),
        new THREE.Vector3(-1.0, 1.2, -1.0),
      ];
      for (const pt of pts) {
        this.spawnPreviewBeam(prev, pt, sk.color, 0.12, 0.5);
        this.spawnPreviewSparks(pt.x, pt.y, pt.z, 0xffffff, 5);
        prev = pt;
      }
    } else {
      // meteor
      const drops = [
        { x: 1.1, z: 0.8, delay: 0 },
        { x: -1.1, z: 0.6, delay: 0.1 },
        { x: 0.3, z: -1.1, delay: 0.18 },
      ];
      for (const d of drops) {
        const mat = new THREE.MeshBasicMaterial({ color: sk.color });
        const m = new THREE.Mesh(this.boxGeo, mat);
        m.scale.setScalar(0.55);
        m.position.set(d.x, 4.2, d.z);
        let exploded = false;
        this.addTempVfx(m, 0.62 + d.delay, (dt, t) => {
          if (t < d.delay) return;
          m.position.y = Math.max(0.25, m.position.y - dt * 11);
          m.rotation.x += dt * 8;
          m.rotation.y += dt * 6;
          if (!exploded && m.position.y <= 0.35) {
            exploded = true;
            this.spawnPreviewRing(d.x, 0.15, d.z, 0xffd43b, 0.2, 1.35, 0.35, true, 0);
            this.spawnPreviewSparks(d.x, 0.4, d.z, sk.color, 8);
          }
        });
      }
    }
  }

  private addTempVfx(mesh: THREE.Object3D, maxLife: number, update: (dt: number, t: number) => void): void {
    this.vfxGroup.add(mesh);
    this.activeVfx.push({ mesh, life: maxLife, maxLife, update });
  }

  private spawnPreviewRing(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startS: number,
    endS: number,
    dur: number,
    flat: boolean,
    yaw: number
  ): void {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(flat ? Math.PI / 2 : 0, yaw, 0);
    mesh.scale.setScalar(startS);
    this.addTempVfx(mesh, dur, (_dt, t) => {
      mesh.scale.setScalar(startS + (endS - startS) * t);
      mat.opacity = 0.9 * (1 - t);
    });
  }

  private spawnPreviewBeam(a: THREE.Vector3, b: THREE.Vector3, colorHex: number, radius: number, dur: number): void {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = Math.max(0.1, dir.length());
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.95 });
    const mesh = new THREE.Mesh(this.boxGeo, mat);
    mesh.position.copy(a).add(b).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.scale.set(radius, len, radius);
    this.addTempVfx(mesh, dur, (_dt, t) => {
      const r = radius * (1 - t * 0.65);
      mesh.scale.set(r, len, r);
      mat.opacity = 1 - t;
    });
  }

  private spawnPreviewSparks(x: number, y: number, z: number, colorHex: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const m = new THREE.Mesh(this.boxGeo, mat);
      m.scale.setScalar(0.12);
      m.position.set(x, y, z);
      const vx = (Math.random() - 0.5) * 4.2;
      const vy = 1.0 + Math.random() * 2.8;
      const vz = (Math.random() - 0.5) * 4.2;
      this.addTempVfx(m, 0.35 + Math.random() * 0.15, (dt, t) => {
        m.position.x += vx * dt;
        m.position.y += (vy - t * 5) * dt;
        m.position.z += vz * dt;
        mat.opacity = 1 - t;
      });
    }
  }

  private clearVfx(): void {
    for (const v of this.activeVfx) {
      this.vfxGroup.remove(v.mesh);
      if (v.mesh instanceof THREE.Mesh && v.mesh.material instanceof THREE.Material) {
        v.mesh.material.dispose();
      }
    }
    this.activeVfx.length = 0;
  }

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTs = performance.now();
    const tick = (ts: number) => {
      if (!this.running) {
        this.rafId = 0;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) * 0.001));
      this.lastTs = ts;
      this.update(dt);
      if (this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private update(dt: number): void {
    this.elapsed += dt;
    if (this.autoRotate && !this.dragging) {
      this.yaw += dt * 0.52;
    }
    this.heroGroup.rotation.y = Math.PI + this.yaw;
    this.heroGroup.position.y = Math.sin(this.elapsed * 2.8) * 0.04;

    if (this.activeRig) {
      // Idle breathing & subtle limb poise
      const breath = Math.sin(this.elapsed * 3.0) * 0.06;
      if (this.activeRig.leftArm) {
        this.activeRig.leftArm.rotation.x = breath;
      }
      if (this.activeRig.rightArm) {
        if (this.attackAnimTimer > 0) {
          this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
          const p = Math.sin((this.attackAnimTimer / 0.45) * Math.PI);
          if (this.attackAnimType === 'slash') {
            this.activeRig.rightArm.rotation.x = -0.95 - p * 0.6;
            this.activeRig.rightArm.rotation.y = (p - 0.5) * 1.4;
          } else if (this.attackAnimType === 'slam') {
            this.activeRig.rightArm.rotation.x = -2.1 + (1 - p) * 1.6;
            this.activeRig.rightArm.rotation.y = 0;
          } else if (this.attackAnimType === 'throw') {
            this.activeRig.rightArm.rotation.x = -1.2 - p * 0.5;
            this.activeRig.rightArm.rotation.y = -p * 0.7;
          } else {
            this.activeRig.rightArm.rotation.x = -0.85 + p * 0.35;
            this.activeRig.rightArm.rotation.y = 0;
          }
        } else {
          // Hold weapon ready forward
          this.activeRig.rightArm.rotation.x = -0.58 - breath;
          this.activeRig.rightArm.rotation.y = 0;
        }
      }
      if (this.activeRig.droneAnchor) {
        this.activeRig.droneAnchor.position.y = 1.95 + Math.sin(this.elapsed * 4.5) * 0.12;
        this.activeRig.droneAnchor.rotation.y = this.elapsed * 2.2;
      }
    }

    // Skin 3D aura animations
    if (this.auraRing1?.visible) this.auraRing1.rotation.z = this.elapsed * 1.6;
    if (this.auraRing2?.visible) this.auraRing2.rotation.y = -this.elapsed * 1.9;
    if (this.auraRing3?.visible) this.auraRing3.rotation.y = this.elapsed * 2.3;
    for (let i = 0; i < this.auraSparks.length; i++) {
      const sp = this.auraSparks[i];
      if (!sp.visible) continue;
      const a = this.elapsed * 2.4 + (i * Math.PI * 2) / 5;
      sp.position.set(Math.cos(a) * 1.45, 0.95 + Math.sin(this.elapsed * 4 + i) * 0.35, Math.sin(a) * 1.45);
      sp.rotation.y = this.elapsed * 4;
    }

    // Orbiting plasma spheres when previewing 'orbiter' weapon
    const showOrbs = this.loadout?.weaponId === 'orbiter';
    const orbCount = showOrbs ? Math.min(8, 1 + Math.max(1, this.loadout?.weaponLevel ?? 1)) : 0;
    this.orbiterAngle += dt * 3.2;
    for (let i = 0; i < this.previewOrbs.length; i++) {
      const m = this.previewOrbs[i];
      if (i < orbCount) {
        m.visible = true;
        const a = this.orbiterAngle + (i * Math.PI * 2) / orbCount;
        m.position.set(Math.cos(a) * 1.55, 1.05 + Math.sin(this.elapsed * 5 + i) * 0.12, Math.sin(a) * 1.55);
        m.rotation.y = this.elapsed * 4;
      } else {
        m.visible = false;
      }
    }

    // Update temp VFX
    for (let i = this.activeVfx.length - 1; i >= 0; i--) {
      const v = this.activeVfx[i];
      v.life -= dt;
      if (v.life <= 0) {
        this.vfxGroup.remove(v.mesh);
        if (v.mesh instanceof THREE.Mesh && v.mesh.material instanceof THREE.Material) {
          v.mesh.material.dispose();
        }
        this.activeVfx.splice(i, 1);
      } else {
        const t = 1 - v.life / v.maxLife;
        v.update(dt, t);
      }
    }
  }

  public dispose(): void {
    this.stop();
    this.clearVfx();
    this.boxGeo.dispose();
    this.ringGeo.dispose();
    this.slashGeo.dispose();
    this.toonGradient?.dispose();
    this.armorTex?.dispose();
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.hostEl = null;
  }
}
