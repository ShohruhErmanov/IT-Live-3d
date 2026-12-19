# blender/textures

Authoring textures referenced by `.blend` files. Large originals go in `source/` (git-ignored). Web-ready KTX2 textures are
produced by the optimization step, never committed here. Naming: `T_<Asset>_<Map>.png` with Map ∈
{BaseColor, Normal, ORM, Emissive}. Empty in Phase 01 by design.
