import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix

OUT_DIR = "/workspace/assets/models"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.55, metallic=0.1, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and emission_strength > 0:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def add_uv_and_vcol(obj, base_col=(0.8, 0.8, 0.8, 1.0), top_col=(1.0, 1.0, 1.0, 1.0), bot_col=(0.45, 0.45, 0.5, 1.0)):
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    uv_layer = bm.loops.layers.uv.verify()
    vcol_layer = bm.loops.layers.color.verify()

    xs = [v.co.x for v in bm.verts]
    ys = [v.co.y for v in bm.verts]
    zs = [v.co.z for v in bm.verts]
    min_z, max_z = (min(zs), max(zs)) if zs else (0.0, 1.0)
    span_z = max(0.001, max_z - min_z)
    min_x, max_x = (min(xs), max(xs)) if xs else (0.0, 1.0)
    span_x = max(0.001, max_x - min_x)

    for face in bm.faces:
        for loop in face.loops:
            v = loop.vert.co
            tz = (v.z - min_z) / span_z
            u = (v.x - min_x) / span_x
            loop[uv_layer].uv = (u, tz)
            # Subtle vertical ambient occlusion gradient in vertex color
            c = [
                bot_col[i] * (1.0 - tz) + top_col[i] * tz
                for i in range(4)
            ]
            loop[vcol_layer] = c

    bm.to_mesh(mesh)
    bm.free()


def create_mesh_obj(name, bm, mat, location=(0, 0, 0), rotation=(0, 0, 0), scale=(1, 1, 1), smooth=True):
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = rotation
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        for poly in obj.data.polygons:
            poly.use_smooth = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    obj.select_set(False)
    add_uv_and_vcol(obj)
    return obj


def make_tapered_prism(sides, r_bot, r_top, height, z_offset=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=sides,
        radius1=r_bot,
        radius2=r_top,
        depth=height,
        matrix=Matrix.Translation((0, 0, z_offset + height * 0.5)),
    )
    return bm


def make_bevel_box(sx, sy, sz, bevel=0.05, z_offset=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    bmesh.ops.translate(bm, vec=(0, 0, z_offset + sz * 0.5), verts=bm.verts)
    return bm


def make_ico(radius, subdiv=2, scale=(1, 1, 1), z_offset=0.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, z_offset), verts=bm.verts)
    return bm


def ground_and_export(objs, filename):
    # Compute world min_z across all objects and shift so min_z == 0
    bpy.context.view_layer.update()
    min_z = 1e9
    for o in objs:
        for corner in o.bound_box:
            wc = o.matrix_world @ Vector(corner)
            if wc.z < min_z:
                min_z = wc.z
    if abs(min_z) > 1e-5 and min_z < 1e8:
        for o in objs:
            if o.parent is None:
                o.location.z -= min_z
    bpy.context.view_layer.update()

    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)

    out_path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        use_selection=True,
        export_lights=False,
        export_cameras=False,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_vertex_color='ACTIVE',
    )
    print(f"Exported {out_path}")


# ============================================================
# 1. PLAYER AVATARS (Striker, Ronin, Runner) - Facing +Y in Blender -> -Z/+Z in Three
# ============================================================
def build_player_avatar(variant, filename):
    clear_scene()
    # Named materials so runtime can recolor primary/accent/glow dynamically!
    m_dark = make_mat("ArmorDark", (0.11, 0.14, 0.22), roughness=0.42, metallic=0.65)
    m_primary = make_mat("ArmorPrimary", (0.20, 0.78, 0.92), roughness=0.35, metallic=0.55)
    m_accent = make_mat("ArmorAccent", (0.95, 0.20, 0.52), roughness=0.30, metallic=0.4)
    m_glow = make_mat("ArmorGlow", (0.40, 0.96, 1.0), roughness=0.15, metallic=0.1, emission=(0.0, 0.94, 1.0), emission_strength=2.8)
    m_visor = make_mat("VisorGlow", (0.95, 0.98, 1.0), roughness=0.1, metallic=0.2, emission=(0.2, 0.95, 1.0), emission_strength=3.2)

    objs = []

    # Legs (2 sculpted boots + shins)
    for side in (-1, 1):
        leg = create_mesh_obj(
            f"Leg_{'L' if side < 0 else 'R'}",
            make_tapered_prism(8, 0.12, 0.14, 0.72, 0.0),
            m_dark,
            location=(side * 0.18, 0, 0),
        )
        knee = create_mesh_obj(
            f"Knee_{'L' if side < 0 else 'R'}",
            make_bevel_box(0.14, 0.16, 0.16, 0.03, 0.36),
            m_primary,
            location=(side * 0.18, 0.06, 0),
        )
        objs.extend([leg, knee])

    # Pelvis / waist
    objs.append(create_mesh_obj("Waist", make_bevel_box(0.46, 0.28, 0.20, 0.04, 0.68), m_dark))

    # Torso chest
    torso_w = 0.60 if variant == "ronin" else 0.48 if variant == "runner" else 0.54
    objs.append(create_mesh_obj("Torso", make_tapered_prism(8, 0.24, torso_w * 0.54, 0.58, 0.86), m_dark))
    objs.append(create_mesh_obj("ChestPlate", make_bevel_box(torso_w, 0.34, 0.42, 0.06, 0.98), m_primary))
    # Glowing core strip on back & chest (super visible from 3rd-person camera!)
    objs.append(create_mesh_obj("BackCore", make_bevel_box(0.22, 0.12, 0.34, 0.03, 1.02), m_glow, location=(0, -0.18, 0)))

    # Jetpack / thruster pack on back
    if variant == "runner":
        # Sleek twin wing fins
        for side in (-1, 1):
            objs.append(create_mesh_obj(
                f"Wing_{side}",
                make_bevel_box(0.08, 0.32, 0.62, 0.02, 1.05),
                m_accent,
                location=(side * 0.34, -0.22, 0),
                rotation=(-0.28, side * 0.35, 0),
            ))
            objs.append(create_mesh_obj(
                f"Thruster_{side}",
                make_tapered_prism(8, 0.09, 0.06, 0.28, 0.95),
                m_glow,
                location=(side * 0.16, -0.24, 0),
                rotation=(0.2, 0, 0),
            ))
    elif variant == "ronin":
        # Armored Samurai back banner / katana scabbard & heavy pauldrons
        objs.append(create_mesh_obj(
            "Scabbard",
            make_bevel_box(0.10, 0.08, 1.10, 0.02, 0.72),
            m_accent,
            location=(0.05, -0.25, 0),
            rotation=(0, 0.52, 0),
        ))
        for side in (-1, 1):
            objs.append(create_mesh_obj(
                f"Pauldron_{side}",
                make_bevel_box(0.28, 0.36, 0.24, 0.05, 1.28),
                m_accent,
                location=(side * 0.44, 0, 0),
                rotation=(0, side * 0.25, 0),
            ))
    else:
        # Striker twin jet thrusters + shoulder pads
        for side in (-1, 1):
            objs.append(create_mesh_obj(
                f"JetPod_{side}",
                make_tapered_prism(8, 0.10, 0.08, 0.34, 1.02),
                m_dark,
                location=(side * 0.16, -0.24, 0),
                rotation=(0.15, 0, 0),
            ))
            objs.append(create_mesh_obj(
                f"JetNozzle_{side}",
                make_tapered_prism(8, 0.07, 0.05, 0.10, 0.95),
                m_glow,
                location=(side * 0.16, -0.26, 0),
            ))
            objs.append(create_mesh_obj(
                f"Shoulder_{side}",
                make_bevel_box(0.22, 0.28, 0.20, 0.05, 1.28),
                m_primary,
                location=(side * 0.38, 0, 0),
            ))

    # Arms
    for side in (-1, 1):
        objs.append(create_mesh_obj(
            f"Arm_{side}",
            make_tapered_prism(8, 0.08, 0.10, 0.56, 0.80),
            m_dark,
            location=(side * 0.38, 0.05, 0),
            rotation=(-0.18, 0, 0),
        ))

    # Head & Helmet
    objs.append(create_mesh_obj("Head", make_ico(0.23, 2, (0.95, 1.05, 1.0), 1.66), m_dark))
    objs.append(create_mesh_obj("HelmetCap", make_ico(0.24, 2, (1.0, 1.1, 0.72), 1.72), m_primary))
    objs.append(create_mesh_obj("Visor", make_bevel_box(0.32, 0.18, 0.10, 0.03, 1.62), m_visor, location=(0, 0.16, 0)))

    if variant == "ronin":
        # V-shaped neon samurai crest
        for side in (-1, 1):
            objs.append(create_mesh_obj(
                f"Crest_{side}",
                make_bevel_box(0.05, 0.06, 0.32, 0.01, 1.78),
                m_glow,
                location=(side * 0.11, 0.12, 0),
                rotation=(0.15, side * -0.45, 0),
            ))
    elif variant == "runner":
        # Sleek aero fin on helmet
        objs.append(create_mesh_obj("AeroFin", make_bevel_box(0.06, 0.42, 0.14, 0.02, 1.84), m_glow, location=(0, -0.06, 0)))

    ground_and_export(objs, filename)


# ============================================================
# 2. ENEMIES (Swarmer, Shooter, Charger, Boss)
# ============================================================
def build_swarmer():
    clear_scene()
    m_body = make_mat("SwarmerShell", (0.85, 0.22, 0.14), roughness=0.35, metallic=0.45)
    m_dark = make_mat("SwarmerDark", (0.14, 0.10, 0.14), roughness=0.5, metallic=0.6)
    m_eye = make_mat("SwarmerGlow", (1.0, 0.85, 0.15), roughness=0.1, emission=(1.0, 0.55, 0.1), emission_strength=3.5)

    objs = []
    objs.append(create_mesh_obj("Body", make_ico(0.45, 2, (1.05, 1.35, 0.72), 0.55), m_body))
    objs.append(create_mesh_obj("Spine", make_bevel_box(0.24, 0.72, 0.18, 0.04, 0.76), m_dark))
    objs.append(create_mesh_obj("Eye", make_bevel_box(0.36, 0.16, 0.14, 0.03, 0.56), m_eye, location=(0, 0.52, 0)))

    # 4 spider-blade legs
    for sx in (-1, 1):
        for sy in (-1, 1):
            objs.append(create_mesh_obj(
                f"Leg_{sx}_{sy}",
                make_tapered_prism(6, 0.04, 0.09, 0.62, 0.0),
                m_dark,
                location=(sx * 0.46, sy * 0.28, 0.05),
                rotation=(sy * 0.35, sx * -0.42, 0),
            ))
    ground_and_export(objs, "enemy_swarmer.glb")


def build_shooter():
    clear_scene()
    m_body = make_mat("ShooterShell", (0.45, 0.18, 0.78), roughness=0.32, metallic=0.55)
    m_dark = make_mat("ShooterDark", (0.12, 0.10, 0.20), roughness=0.45, metallic=0.7)
    m_glow = make_mat("ShooterGlow", (1.0, 0.18, 0.65), roughness=0.1, emission=(1.0, 0.16, 0.55), emission_strength=3.5)

    objs = []
    # Hovering octa-core body
    objs.append(create_mesh_obj("Core", make_ico(0.48, 1, (1.0, 1.0, 1.25), 1.15), m_body))
    objs.append(create_mesh_obj("EyeRing", make_ico(0.24, 2, (1.0, 0.6, 1.0), 1.20), m_glow, location=(0, 0.36, 0)))
    # Twin side plasma cannons
    for side in (-1, 1):
        objs.append(create_mesh_obj(
            f"Cannon_{side}",
            make_tapered_prism(8, 0.11, 0.08, 0.72, 0.85),
            m_dark,
            location=(side * 0.58, 0.18, 0.30),
            rotation=(math.pi * 0.5, 0, 0),
        ))
        objs.append(create_mesh_obj(
            f"Muzzle_{side}",
            make_tapered_prism(8, 0.07, 0.07, 0.12, 0.0),
            m_glow,
            location=(side * 0.58, 0.56, 1.15),
            rotation=(math.pi * 0.5, 0, 0),
        ))
    # Hover pedestal ring
    objs.append(create_mesh_obj("HoverBase", make_tapered_prism(12, 0.42, 0.24, 0.24, 0.25), m_dark))
    ground_and_export(objs, "enemy_shooter.glb")


def build_charger():
    clear_scene()
    m_armor = make_mat("ChargerArmor", (0.95, 0.58, 0.08), roughness=0.38, metallic=0.6)
    m_dark = make_mat("ChargerDark", (0.16, 0.14, 0.16), roughness=0.5, metallic=0.65)
    m_glow = make_mat("ChargerGlow", (1.0, 0.92, 0.25), roughness=0.1, emission=(1.0, 0.72, 0.05), emission_strength=3.5)

    objs = []
    # Heavy horned bull-mech torso
    objs.append(create_mesh_obj("Hull", make_bevel_box(1.05, 1.25, 0.82, 0.10, 0.48), m_dark))
    objs.append(create_mesh_obj("BackPlate", make_bevel_box(0.92, 0.95, 0.36, 0.08, 1.12), m_armor))
    objs.append(create_mesh_obj("CoreGlow", make_bevel_box(0.46, 0.18, 0.24, 0.03, 0.82), m_glow, location=(0, 0.62, 0)))

    # Massive forward charging horns
    for side in (-1, 1):
        objs.append(create_mesh_obj(
            f"Horn_{side}",
            make_tapered_prism(6, 0.14, 0.03, 0.78, 0.0),
            m_glow,
            location=(side * 0.44, 0.65, 0.95),
            rotation=(1.25, side * 0.25, 0),
        ))
        # Thick legs
        for sy in (-0.36, 0.36):
            objs.append(create_mesh_obj(
                f"Leg_{side}_{sy}",
                make_bevel_box(0.24, 0.26, 0.52, 0.04, 0.0),
                m_dark,
                location=(side * 0.46, sy, 0),
            ))
    ground_and_export(objs, "enemy_charger.glb")


def build_boss():
    clear_scene()
    m_crimson = make_mat("BossCrimson", (0.86, 0.10, 0.24), roughness=0.32, metallic=0.65)
    m_dark = make_mat("BossDark", (0.10, 0.10, 0.16), roughness=0.45, metallic=0.75)
    m_gold = make_mat("BossGold", (1.0, 0.78, 0.18), roughness=0.28, metallic=0.8)
    m_glow = make_mat("BossGlow", (1.0, 0.22, 0.38), roughness=0.1, emission=(1.0, 0.15, 0.30), emission_strength=4.0)

    objs = []
    # Towering Dreadnought Legs
    for side in (-1, 1):
        objs.append(create_mesh_obj(f"Leg_{side}", make_bevel_box(0.42, 0.48, 1.15, 0.06, 0.0), m_dark, location=(side * 0.52, 0, 0)))
        objs.append(create_mesh_obj(f"Shin_{side}", make_bevel_box(0.32, 0.24, 0.65, 0.05, 0.20), m_crimson, location=(side * 0.52, 0.20, 0)))

    # Massive Torso & Reactor
    objs.append(create_mesh_obj("Torso", make_bevel_box(1.55, 1.05, 1.35, 0.12, 1.10), m_dark))
    objs.append(create_mesh_obj("ChestArmor", make_bevel_box(1.42, 0.42, 1.05, 0.08, 1.25), m_crimson, location=(0, 0.38, 0)))
    objs.append(create_mesh_obj("Reactor", make_ico(0.32, 2, (1.0, 0.5, 1.0), 1.75), m_glow, location=(0, 0.60, 0)))

    # Giant Shoulder Pauldrons & Cannons
    for side in (-1, 1):
        objs.append(create_mesh_obj(f"Pauldron_{side}", make_bevel_box(0.68, 0.82, 0.68, 0.08, 2.05), m_crimson, location=(side * 1.12, 0, 0)))
        objs.append(create_mesh_obj(f"Trim_{side}", make_bevel_box(0.72, 0.24, 0.20, 0.04, 2.55), m_gold, location=(side * 1.12, 0, 0)))
        objs.append(create_mesh_obj(
            f"ArmCannon_{side}",
            make_tapered_prism(8, 0.22, 0.16, 1.25, 0.0),
            m_dark,
            location=(side * 1.15, 0.35, 1.55),
            rotation=(math.pi * 0.5, 0, 0),
        ))
        objs.append(create_mesh_obj(
            f"CannonGlow_{side}",
            make_tapered_prism(8, 0.14, 0.14, 0.20, 0.0),
            m_glow,
            location=(side * 1.15, 0.98, 1.55),
            rotation=(math.pi * 0.5, 0, 0),
        ))

    # Crowned Head
    objs.append(create_mesh_obj("Head", make_bevel_box(0.58, 0.58, 0.52, 0.07, 2.42), m_dark))
    objs.append(create_mesh_obj("Visor", make_bevel_box(0.46, 0.16, 0.14, 0.03, 2.60), m_glow, location=(0, 0.26, 0)))
    for side in (-1, 1):
        objs.append(create_mesh_obj(
            f"CrownHorn_{side}",
            make_tapered_prism(6, 0.10, 0.02, 0.55, 2.75),
            m_gold,
            location=(side * 0.26, 0.05, 0),
            rotation=(0, side * -0.35, 0),
        ))

    ground_and_export(objs, "enemy_boss.glb")


# ============================================================
# 3. ENVIRONMENT PROPS: Stylized 3D Trees, Rocks & Cyber-Ruins
# ============================================================
def build_tree_pine():
    clear_scene()
    m_bark = make_mat("TreeBark", (0.28, 0.18, 0.12), roughness=0.88, metallic=0.0)
    m_leaf1 = make_mat("PineFoliageDark", (0.08, 0.34, 0.22), roughness=0.72, metallic=0.0)
    m_leaf2 = make_mat("PineFoliageLight", (0.13, 0.48, 0.28), roughness=0.68, metallic=0.0)
    m_rune = make_mat("TreeRuneGlow", (0.0, 0.90, 0.85), roughness=0.2, emission=(0.0, 0.85, 0.95), emission_strength=1.8)

    objs = []
    # Tapered trunk with root flare
    objs.append(create_mesh_obj("Roots", make_tapered_prism(7, 0.72, 0.36, 0.75, 0.0), m_bark))
    objs.append(create_mesh_obj("Trunk", make_tapered_prism(7, 0.38, 0.18, 3.2, 0.65), m_bark))
    # Subtle glowing cyber-forest band on trunk
    objs.append(create_mesh_obj("TrunkBand", make_tapered_prism(8, 0.33, 0.31, 0.16, 1.45), m_rune))

    # 3 tiered lush pine canopy cones
    objs.append(create_mesh_obj("Canopy_Bot", make_tapered_prism(8, 2.15, 0.55, 2.35, 2.45), m_leaf1))
    objs.append(create_mesh_obj("Canopy_Mid", make_tapered_prism(8, 1.68, 0.35, 2.15, 4.05), m_leaf2))
    objs.append(create_mesh_obj("Canopy_Top", make_tapered_prism(8, 1.12, 0.06, 1.85, 5.55), m_leaf1))

    ground_and_export(objs, "tree_pine.glb")


def build_tree_canopy():
    clear_scene()
    m_bark = make_mat("CanopyBark", (0.30, 0.20, 0.14), roughness=0.88, metallic=0.0)
    m_leaf1 = make_mat("LeafEmerald", (0.12, 0.46, 0.26), roughness=0.70, metallic=0.0)
    m_leaf2 = make_mat("LeafTeal", (0.10, 0.54, 0.38), roughness=0.65, metallic=0.0)
    m_blossom = make_mat("LeafGlow", (0.20, 0.92, 0.72), roughness=0.35, emission=(0.12, 0.82, 0.65), emission_strength=1.2)

    objs = []
    # Sturdy trunk + split branches
    objs.append(create_mesh_obj("Roots", make_tapered_prism(8, 0.78, 0.42, 0.85, 0.0), m_bark))
    objs.append(create_mesh_obj("Trunk", make_tapered_prism(8, 0.44, 0.26, 2.8, 0.75), m_bark))
    for ang_deg in (0, 120, 240):
        ang = math.radians(ang_deg)
        objs.append(create_mesh_obj(
            f"Branch_{ang_deg}",
            make_tapered_prism(6, 0.20, 0.10, 1.5, 0.0),
            m_bark,
            location=(math.cos(ang) * 0.35, math.sin(ang) * 0.35, 2.9),
            rotation=(math.sin(ang) * 0.55, -math.cos(ang) * 0.55, 0),
        ))

    # Multi-cluster sculpted foliage crown
    clusters = [
        (0.0, 0.0, 4.75, 1.65, (1.15, 1.15, 0.85), m_leaf1),
        (1.15, 0.45, 4.10, 1.20, (1.1, 1.0, 0.82), m_leaf2),
        (-1.10, 0.55, 4.15, 1.25, (1.05, 1.1, 0.82), m_leaf1),
        (0.10, -1.15, 4.05, 1.18, (1.1, 1.05, 0.80), m_leaf2),
        (0.45, 0.30, 5.55, 0.92, (1.0, 1.0, 0.78), m_blossom),
    ]
    for idx, (cx, cy, cz, rad, sc, mat) in enumerate(clusters):
        objs.append(create_mesh_obj(f"Crown_{idx}", make_ico(rad, 1, sc, cz), mat, location=(cx, cy, 0)))

    ground_and_export(objs, "tree_canopy.glb")


def build_rock_ruin():
    clear_scene()
    m_stone = make_mat("RuinStone", (0.24, 0.28, 0.34), roughness=0.82, metallic=0.1)
    m_moss = make_mat("RuinMoss", (0.14, 0.42, 0.26), roughness=0.78, metallic=0.0)
    m_glow = make_mat("RuinCrystal", (0.0, 0.90, 1.0), roughness=0.15, metallic=0.2, emission=(0.0, 0.85, 1.0), emission_strength=2.8)

    objs = []
    # Main sculpted boulder + mossy cap + glowing obelisk shard
    objs.append(create_mesh_obj("BoulderMain", make_ico(1.35, 1, (1.25, 1.05, 0.72), 0.72), m_stone))
    objs.append(create_mesh_obj("BoulderSide", make_ico(0.85, 1, (1.1, 0.9, 0.65), 0.45), m_stone, location=(1.05, 0.45, 0)))
    objs.append(create_mesh_obj("MossCap", make_ico(0.95, 1, (1.15, 0.95, 0.32), 1.38), m_moss))
    objs.append(create_mesh_obj("CrystalShard", make_tapered_prism(6, 0.28, 0.04, 1.65, 0.75), m_glow, location=(-0.35, 0.15, 0), rotation=(0.12, -0.18, 0)))

    ground_and_export(objs, "rock_ruin.glb")


def main():
    build_player_avatar("striker", "player_striker.glb")
    build_player_avatar("ronin", "player_ronin.glb")
    build_player_avatar("runner", "player_runner.glb")
    build_swarmer()
    build_shooter()
    build_charger()
    build_boss()
    build_tree_pine()
    build_tree_canopy()
    build_rock_ruin()
    print("All Hyper Blitz 3D models exported cleanly.")


if __name__ == "__main__":
    main()
