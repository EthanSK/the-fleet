"""Run with Blender in background mode from the repository root."""
from pathlib import Path
import bpy

source = Path(bpy.data.filepath).resolve()
if source.parent != (Path.cwd() / 'tools/Artwork').resolve() or source.stem not in {'Wildlife','Reef','Flagship','Pelagic','Wreck','Island'}:
    raise RuntimeError("Open a Fleet Blender source file to export it")
ship = source.stem == 'Flagship'
out = Path.cwd() / 'docs' / (source.stem.lower() + '.glb')
bpy.context.scene.frame_set(1)
result = bpy.ops.export_scene.gltf(
    filepath=str(out), export_format='GLB', export_yup=True,
    # WebP at 100 preserves every texel on the flagship while shrinking the
    # first download. Keep the other models' original packed images. — GPT-6.3 Astra
    export_materials='EXPORT', export_image_format='WEBP' if ship else 'AUTO',
    export_image_quality=100 if ship else 75, export_vertex_color='ACTIVE',
    export_all_vertex_colors=False, export_texcoords=True, export_normals=True,
    export_animations=True, export_animation_mode='ACTIVE_ACTIONS' if ship else 'SCENE',
    export_frame_range=True, export_force_sampling=True, export_extras=ship,
    export_morph=True, export_morph_normal=True, export_morph_animation=True)
if 'FINISHED' not in result:
    raise RuntimeError(f'Could not export {source.name}')
