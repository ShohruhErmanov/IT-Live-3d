# blender/textures

Authoring textures referenced by `.blend` files. Large originals go in `source/` (git-ignored). Web-ready KTX2 textures are
produced by the optimization step, never committed here. Naming: `T_<Asset>_<Map>.png` with Map ∈
{BaseColor, Normal, Roughness, ORM, Emissive}.

All current files are generated: tileable surfaces by `scripts/make_textures.py`, signs and logo (`branding/`) by
`scripts/make_branding.py`. The logo is traced from photos; replace it when the official vector file is available.
