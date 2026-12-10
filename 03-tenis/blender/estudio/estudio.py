# estúdio Cycles (GPU) para o Passo: fundo transparente + sombra real no chão (shadow catcher)
import bpy, sys, math, json, mathutils, time
from mathutils import Vector
EXPO = 1.85
E = r"D:\sites-ia\03-tenis\blender\estudio" + "\\"; R = r"D:\sites-ia\03-tenis\blender\real" + "\\"

def gpu():
    pr = bpy.context.preferences.addons['cycles'].preferences
    for tipo in ('CUDA',):
        try:
            pr.compute_device_type = tipo; pr.get_devices()
            ds = [d for d in pr.devices if d.type == tipo]
            if ds:
                for d in pr.devices: d.use = (d.type == tipo)
                print('DISPOSITIVO', tipo, [d.name for d in ds]); return tipo
        except Exception as e: print('sem', tipo, e)
    return None

def cena(W=1600, H=900, amostras=128, cor='oliva', barro=False):
    bpy.ops.wm.open_mainfile(filepath=R + 'alto.blend')
    ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    for m in ob.modifiers: pass
    bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    mn = Vector([min(v[i] for v in bb) for i in range(3)]); mx = Vector([max(v[i] for v in bb) for i in range(3)])
    L = mx.y - mn.y; O = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; tipo = gpu(); sc.cycles.device = 'GPU' if tipo else 'CPU'
    sc.cycles.samples = amostras; sc.cycles.use_adaptive_sampling = True; sc.cycles.adaptive_threshold = 0.015
    sc.cycles.use_denoising = True
    try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: pass
    try: sc.cycles.denoising_use_gpu = True       # OIDN na própria GTX 1660 (Turing), livra a CPU
    except Exception as e: print('sem denoise gpu', e)
    sc.cycles.max_bounces = 8; sc.cycles.diffuse_bounces = 3; sc.cycles.glossy_bounces = 3; sc.cycles.transmission_bounces = 6
    sc.render.threads_mode = 'FIXED'; sc.render.threads = 12          # ~80% da CPU
    sc.render.use_persistent_data = True
    sc.render.film_transparent = True
    sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'AgX'
    for lk in ('AgX - Punchy', 'AgX - Medium High Contrast'):
        try: sc.view_settings.look = lk; print('LOOK', lk); break
        except Exception as e: print('sem look', lk)
    sc.view_settings.exposure = EXPO
    # material novo, a partir das texturas limpas (sem logo)
    m = bpy.data.materials.new('passo'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bs.outputs[0], out.inputs[0])
    tc = nt.nodes.new('ShaderNodeTexImage'); tc.name = 'cor'; tc.image = bpy.data.images.load(E + f'tex/cor_{cor}.png'); tc.interpolation = 'Cubic'
    tr = nt.nodes.new('ShaderNodeTexImage'); tr.image = bpy.data.images.load(E + 'tex/rough.png'); tr.image.colorspace_settings.name = 'Non-Color'
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = bpy.data.images.load(R + 'normal.png'); tn.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.0
    nt.links.new(tn.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal'])
    nt.links.new(tr.outputs[0], bs.inputs['Roughness'])
    if barro:
        bs.inputs['Base Color'].default_value = (0.55, 0.55, 0.56, 1); bs.inputs['Roughness'].default_value = 0.5
        for l in list(nt.links):
            if l.to_socket == bs.inputs['Roughness']: nt.links.remove(l)
        nm.inputs['Strength'].default_value = 1.6
    else:
        nt.links.new(tc.outputs[0], bs.inputs['Base Color'])
        bs.inputs['Sheen Weight'].default_value = 0.35; bs.inputs['Sheen Roughness'].default_value = 0.45
    bs.inputs['Specular IOR Level'].default_value = 0.4
    ob.data.materials.clear(); ob.data.materials.append(m)
    for p in ob.data.polygons: p.use_smooth = True
    # chão que só recebe sombra
    bpy.ops.mesh.primitive_plane_add(size=L * 30, location=(O.x, O.y, mn.z))
    chao = bpy.context.active_object; chao.is_shadow_catcher = True
    # luz de estúdio
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.8, 0.8, 0.82, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.16
    global LUZES
    LUZES = []
    def luz(nome, rel, tam, pot, cor=(1, 1, 1)):
        d = bpy.data.lights.new(nome, 'AREA'); d.shape = 'RECTANGLE'; d.size = tam[0] * L; d.size_y = tam[1] * L; d.energy = pot * L * L; d.color = cor
        o = bpy.data.objects.new(nome, d); sc.collection.objects.link(o); LUZES.append((o, Vector(rel)))
    # posições relativas à câmera: (para a câmera, para a direita, para cima), em comprimentos do tênis
    luz('chave', (0.7, -1.0, 1.5), (1.6, 1.0), 2.6, (1.0, 0.96, 0.9))
    luz('recorte', (-1.2, 1.0, 0.8), (0.4, 1.4), 3.2, (0.9, 0.94, 1.0))
    luz('preenche', (1.4, 1.0, 0.25), (1.2, 0.8), 0.35)
    luz('topo', (0.0, 0.0, 2.2), (1.4, 0.6), 1.0)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.sensor_width = 36
    return sc, ob, cam, O, L, m

def mira(cam, O, L, az, el, dist, alvo=(0, 0, .2), lens=70, foco=None, f=0, sx=0.0):
    # az: 0 = lado +X, 90 = bico (-Y). el em graus. dist em comprimentos do tênis. alvo em unidades L (x=lado, y=bico, z=cima)
    a = math.radians(az); e = math.radians(el)
    T = O + Vector((alvo[0], -alvo[1], alvo[2])) * L
    d = Vector((math.cos(a) * math.cos(e), -math.sin(a) * math.cos(e), math.sin(e)))
    cam.location = T + d * dist * L
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens; cam.data.shift_x = sx
    r = d.cross(Vector((0, 0, 1))).normalized() * -1
    for o, rel in LUZES:
        dh = Vector((d.x, d.y, 0)).normalized()
        o.location = T + (dh * rel[0] + r * rel[1] + Vector((0, 0, rel[2]))) * L
        o.rotation_euler = (T + Vector((0, 0, .1 * L)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.dof.use_dof = bool(f)
    if f: cam.data.dof.focus_distance = max(0.05, (dist - (foco or 0.12)) * L); cam.data.dof.aperture_fstop = f

def render(sc, caminho):
    t = time.time(); sc.render.filepath = caminho; bpy.ops.render.render(write_still=True); print('QUADRO', caminho, round(time.time() - t, 1), 's', flush=True)

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]
    modo = a[0]
    if modo == 'teste':
        sc, ob, cam, O, L, m = cena(1600, 900, 96)
        for i, (az, el) in enumerate([(0, 6), (180, 6)]):
            mira(cam, O, L, az, el, 1.75, lens=60); render(sc, E + f'teste_{i}.png')
    if modo == 'prancha':
        cor = a[1] if len(a) > 1 else 'oliva'
        sc, ob, cam, O, L, m = cena(1280, 720, 64, cor)
        vs = [(0, 6, 1.75), (180, 6, 1.75), (-40, 22, 1.9), (140, 25, 1.9), (90, 10, 1.6), (270, 14, 1.6)]
        for i, (az, el, dd) in enumerate(vs):
            mira(cam, O, L, az, el, dd, lens=60); render(sc, E + f'pr_{i}.png')

    def troca_cor(m, cor):
        n = m.node_tree.nodes['cor']; n.image = bpy.data.images.load(E + f'tex/cor_{cor}.png', check_existing=True)
    import os
    PAL = [c['id'] for c in json.load(open(E + 'paleta.json', encoding='utf-8'))]
    OUT = E + 'out\\'
    if modo == 'cores':
        sc, ob, cam, O, L, m = cena(900, 506, 48)
        for c in PAL:
            troca_cor(m, c); mira(cam, O, L, 150, 12, 1.95, lens=55); render(sc, E + f'cr_{c}.png')
    if modo in ('filme', 'filmeteste'):
        K = [(0, dict(az=180, el=3, d=2.05, a=(0, 0, .2), lens=55, f=0)),
             (32, dict(az=208, el=11, d=1.6, a=(0, 0, .2), lens=60, f=0)),
             (62, dict(az=190, el=5, d=0.85, a=(0, -.24, .1), lens=80, f=4.5)),
             (92, dict(az=145, el=30, d=1.0, a=(0, .18, .25), lens=70, f=0)),
             (122, dict(az=95, el=12, d=1.35, a=(0, 0, .2), lens=60, f=0)),
             (149, dict(az=150, el=12, d=1.95, a=(0, 0, .2), lens=55, f=0))]
        def em(i):
            for j in range(len(K) - 1):
                (f0, p0), (f1, p1) = K[j], K[j + 1]
                if f0 <= i <= f1:
                    t = (i - f0) / (f1 - f0); t = t * t * (3 - 2 * t)
                    mix = lambda x, y: x + (y - x) * t
                    fs = 0 if not (p0['f'] or p1['f']) else 1 / mix(1 / (p0['f'] or 40), 1 / (p1['f'] or 40))
                    return dict(az=mix(p0['az'], p1['az']), el=mix(p0['el'], p1['el']), d=math.exp(mix(math.log(p0['d']), math.log(p1['d']))),
                                a=tuple(mix(p0['a'][k], p1['a'][k]) for k in range(3)), lens=mix(p0['lens'], p1['lens']), f=fs)
        teste = modo == 'filmeteste'
        sc, ob, cam, O, L, m = cena(800 if teste else 1600, 450 if teste else 900, 24 if teste else 80)
        os.makedirs(OUT + 'filme', exist_ok=True)
        quadros = [0, 32, 47, 62, 92, 122, 149] if teste else range(150)
        for i in quadros:
            p = em(i); mira(cam, O, L, p['az'], p['el'], p['d'], p['a'], p['lens'], f=p['f'])
            nome = OUT + f'filme\\{"t" if teste else "f"}{i:03d}.png'
            if not teste and os.path.exists(nome): continue
            render(sc, nome)
    if modo == 'giro':
        cores = a[1:] or PAL
        sc, ob, cam, O, L, m = cena(1200, 675, 48)
        for c in cores:
            troca_cor(m, c); os.makedirs(OUT + f'giro\\{c}', exist_ok=True)
            for i in range(36):
                nome = OUT + f'giro\\{c}\\g{i:02d}.png'
                if os.path.exists(nome): continue
                mira(cam, O, L, 150 + i * 10, 12, 1.95, lens=55); render(sc, nome)
    if modo in ('macro', 'macroteste'):
        teste = modo == 'macroteste'
        sc, ob, cam, O, L, m = cena(800 if teste else 2000, 500 if teste else 1250, 24 if teste else 220)
        os.makedirs(OUT + 'macro', exist_ok=True)
        V = {'camurca': (150, 20, 0.6, (0, .36, .12), 90, 4.0),
             'ar': (198, 7, 1.0, (0, -.14, .15), 75, 5.6),
             'tela': (160, 32, 0.55, (0, .12, .33), 95, 4.0)}
        for k, (az, el, d, al, lens, f) in V.items():
            mira(cam, O, L, az, el, d, al, lens, f=f); render(sc, OUT + f'macro\\{"t_" if teste else ""}{k}.png')
    if modo == 'barro':
        os.makedirs(OUT + 'barro', exist_ok=True)
        sc, ob, cam, O, L, m = cena(1600, 900, 96, 'oliva')
        mira(cam, O, L, 150, 12, 1.95, lens=55); render(sc, OUT + 'barro\\cor.png')
        sc, ob, cam, O, L, m = cena(1600, 900, 96, 'oliva', barro=True)
        fio = ob.copy(); fio.data = ob.data.copy(); sc.collection.objects.link(fio)
        d1 = fio.modifiers.new('d', 'DECIMATE'); d1.ratio = 0.012
        wf = fio.modifiers.new('w', 'WIREFRAME'); wf.thickness = 0.0007 * L; wf.use_even_offset = True; wf.offset = 1
        mf = bpy.data.materials.new('fio'); mf.use_nodes = True; bf = mf.node_tree.nodes['Principled BSDF']
        bf.inputs['Base Color'].default_value = (0.09, 0.085, 0.08, 1); bf.inputs['Roughness'].default_value = 0.6
        fio.data.materials.clear(); fio.data.materials.append(mf)
        mira(cam, O, L, 150, 12, 1.95, lens=55); render(sc, OUT + 'barro\\barro.png')
