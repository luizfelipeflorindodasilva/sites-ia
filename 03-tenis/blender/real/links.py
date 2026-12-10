import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r"D:\sites-ia\03-tenis\fonte\am90.glb")
m=bpy.data.materials['defaultMat']
for l in m.node_tree.links:
    a=l.from_node; print("LINK",a.type,getattr(getattr(a,'image',None),'name',''),l.from_socket.name,'->',l.to_node.type,l.to_socket.name)
