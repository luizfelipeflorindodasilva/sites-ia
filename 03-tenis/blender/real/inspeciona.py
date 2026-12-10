import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r"D:\sites-ia\03-tenis\fonte\am90.glb")
for o in bpy.data.objects:
    print("OBJ",o.name,o.type,tuple(round(v,3) for v in o.dimensions), len(o.data.vertices) if o.type=='MESH' else '', [m.name for m in getattr(o.data,'materials',[])] if o.type=='MESH' else '')
for m in bpy.data.materials:
    print("MAT",m.name,[ (n.type, n.image.name if getattr(n,'image',None) else '') for n in m.node_tree.nodes] if m.use_nodes else '')
for i in bpy.data.images:
    print("IMG",i.name,tuple(i.size))
    i.filepath_raw=r"D:\sites-ia\03-tenis\blender\real\tex_"+i.name.replace(' ','_')+".png"; i.file_format='PNG'; i.save()
