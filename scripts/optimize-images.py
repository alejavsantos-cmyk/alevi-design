#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
optimize-images.py — Genera las imágenes optimizadas del portafolio ALEVI Design.

Recorre las carpetas <slug>/renders/ (recursivo, ignora technical/) y genera en
assets/img/<slug>/:
  - NN-1920.webp + NN-1920.jpg  → galería / lightbox (ancho máx. 1920px)
  - cover-800.webp + cover-800.jpg → miniatura del grid (primera imagen, ancho máx. 800px)

También escribe assets/img/manifest.json, que scripts/build.js usa para generar
las páginas HTML.

Uso:
    python scripts/optimize-images.py            # procesa todo (salta lo ya generado)
    python scripts/optimize-images.py --force    # regenera todo desde cero

Requisitos: Python 3.9+ y Pillow  →  pip install Pillow

Para agregar un proyecto nuevo:
  1. Crea la carpeta <nuevo-slug>/renders/ con las imágenes (PNG/JPG).
  2. Añade el slug a la lista PROJECT_SLUGS de abajo y a scripts/projects.json.
  3. Corre este script y luego `npm run build`.
"""

import io
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT_ROOT = ROOT / "assets" / "img"

# Slugs de proyecto = nombres de carpeta en la raíz. No cambiar sin actualizar projects.json.
PROJECT_SLUGS = [
    "clinica-campo-limberg",
    "clinica-santiago-medicdent",
    "entrega-arianna",
    "hab-bianca",
    "leyi-huang",
    "mirvat",
    "villa-navona",
]

GALLERY_MAX_W = 1920
COVER_MAX_W = 800
WEBP_QUALITY = 80
JPEG_QUALITY = 82
VALID_EXT = {".png", ".jpg", ".jpeg", ".webp"}

FORCE = "--force" in sys.argv


def collect_sources(slug: str) -> list[Path]:
    """Todas las imágenes de <slug>/renders/, recursivo, orden alfabético estable."""
    renders = ROOT / slug / "renders"
    if not renders.is_dir():
        return []
    files = [p for p in renders.rglob("*") if p.is_file() and p.suffix.lower() in VALID_EXT]
    return sorted(files, key=lambda p: str(p.relative_to(renders)).lower())


def needs_build(src: Path, dest: Path) -> bool:
    return FORCE or not dest.exists() or dest.stat().st_mtime < src.stat().st_mtime


def flatten(img: Image.Image) -> Image.Image:
    """Convierte a RGB (fondo blanco si hay transparencia) para JPEG."""
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(img, mask=img.split()[-1])
        return bg
    return img.convert("RGB") if img.mode != "RGB" else img


def resize_to_width(img: Image.Image, max_w: int) -> Image.Image:
    if img.width <= max_w:
        return img
    h = round(img.height * max_w / img.width)
    return img.resize((max_w, h), Image.LANCZOS)


def save_pair(img: Image.Image, base: Path) -> dict:
    """Guarda base.webp y base.jpg; devuelve metadatos."""
    img = flatten(img)
    img.save(base.with_suffix(".webp"), "WEBP", quality=WEBP_QUALITY, method=5)
    img.save(base.with_suffix(".jpg"), "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
    return {"w": img.width, "h": img.height}


def kb(path: Path) -> int:
    return round(path.stat().st_size / 1024)


def main() -> None:
    manifest: dict[str, dict] = {}
    total_out_kb = 0

    for slug in PROJECT_SLUGS:
        sources = collect_sources(slug)
        if not sources:
            print(f"[AVISO] {slug}: sin imágenes en renders/, se omite.")
            continue

        out_dir = OUT_ROOT / slug
        out_dir.mkdir(parents=True, exist_ok=True)
        images = []

        for i, src in enumerate(sources, start=1):
            base = out_dir / f"{i:02d}-1920"
            entry = {"webp": f"{base.stem}.webp", "jpg": f"{base.stem}.jpg"}
            if needs_build(src, base.with_suffix(".webp")):
                with Image.open(src) as im:
                    meta = save_pair(resize_to_width(im, GALLERY_MAX_W), base)
                entry.update(meta)
                print(f"  {slug}/{base.stem}.webp  {kb(base.with_suffix('.webp'))} KB "
                      f"(orig: {round(src.stat().st_size / 1024 / 1024, 1)} MB)")
            else:
                with Image.open(base.with_suffix(".webp")) as im:
                    entry.update({"w": im.width, "h": im.height})
            images.append(entry)
            total_out_kb += kb(base.with_suffix(".webp")) + kb(base.with_suffix(".jpg"))

        # Portada del grid = primera imagen, reducida a 800px.
        cover_base = out_dir / "cover-800"
        if needs_build(sources[0], cover_base.with_suffix(".webp")):
            with Image.open(sources[0]) as im:
                save_pair(resize_to_width(im, COVER_MAX_W), cover_base)
            print(f"  {slug}/cover-800.webp  {kb(cover_base.with_suffix('.webp'))} KB")
        total_out_kb += kb(cover_base.with_suffix(".webp")) + kb(cover_base.with_suffix(".jpg"))

        manifest[slug] = {
            "cover": {"webp": "cover-800.webp", "jpg": "cover-800.jpg"},
            "images": images,
        }
        print(f"[OK] {slug}: {len(images)} imágenes de galería + portada")

    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    (OUT_ROOT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\nManifest: assets/img/manifest.json")
    print(f"Peso total optimizado (webp+jpg): {round(total_out_kb / 1024, 1)} MB")


if __name__ == "__main__":
    main()
