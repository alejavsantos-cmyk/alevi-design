#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
optimize-images.py — Genera imágenes y documentos optimizados del portafolio ALEVI Design.

Lee scripts/projects.json (campo `folder` = carpeta de origen, `slug` = nombre
público en URLs/assets) y para cada proyecto:

  Imágenes  — de <folder>/renders/ (recursivo) o, si no existe, de la raíz de
              <folder>/. Genera en assets/img/<slug>/:
                NN-1920.webp + .jpg   (galería / lightbox, ancho máx. 1920px)
                cover-800.webp + .jpg (miniatura del grid, primera imagen)

  Documentos — de <folder>/docs/ (los PDF que SÍ se publican; technical/ nunca):
                • PDF de 1 página (planos)  → assets/img/<slug>/plano-NN.webp/.jpg
                  (se muestran como imágenes en la galería, con lightbox)
                • PDF multipágina           → assets/docs/<slug>/doc-NN.pdf
                  re-renderizado comprimido (páginas JPEG ~1600px) + miniatura
                  de portada assets/img/<slug>/doc-NN-thumb.webp/.jpg
              El nombre del archivo (sin .pdf) se usa como etiqueta visible.

  Foto del estudio — ARCHIVOS MARCA/FOTO ALEJANDRA.jpeg → assets/img/estudio/

Escribe assets/img/manifest.json, que usa scripts/build.js.

Uso:
    python scripts/optimize-images.py            # incremental
    python scripts/optimize-images.py --force    # regenera todo

Requisitos: pip install Pillow pymupdf
"""

import io
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageOps

try:
    import fitz  # PyMuPDF — solo necesario si hay carpetas docs/
except ImportError:
    fitz = None

ROOT = Path(__file__).resolve().parent.parent
OUT_IMG = ROOT / "assets" / "img"
OUT_DOCS = ROOT / "assets" / "docs"

# Foto de la página Estudio (fuera del repo; se copia optimizada a assets/)
ESTUDIO_PHOTO = ROOT.parent.parent / "01 ALEVI DESIGN" / "03 MARCA" / "FOTOS Y FIRMA" / "FOTO ALEJANDRA.jpeg"

GALLERY_MAX_W = 1920
COVER_MAX_W = 800
DOC_PAGE_MAX_W = 1600   # ancho de página al recomprimir PDFs multipágina
WEBP_QUALITY = 80
JPEG_QUALITY = 82
VALID_EXT = {".png", ".jpg", ".jpeg", ".webp"}

FORCE = "--force" in sys.argv


def load_projects() -> list[dict]:
    data = json.loads((ROOT / "scripts" / "projects.json").read_text(encoding="utf-8"))
    return data["projects"]


def load_redactions() -> dict:
    """Nombres de clientes a censurar, por slug. Viven en scripts/redact.local.json,
    que está en .gitignore: así los nombres nunca llegan al repositorio público."""
    f = ROOT / "scripts" / "redact.local.json"
    if not f.exists():
        print("[AVISO] No existe scripts/redact.local.json: los PDF se publican sin censura.")
        return {}
    return json.loads(f.read_text(encoding="utf-8"))


def collect_sources(folder: Path) -> list[Path]:
    """Imágenes de <folder>/renders/ (recursivo) o de la raíz de <folder>/."""
    renders = folder / "renders"
    if renders.is_dir():
        files = [p for p in renders.rglob("*") if p.is_file() and p.suffix.lower() in VALID_EXT]
        base = renders
    else:
        files = [p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in VALID_EXT]
        base = folder
    return sorted(files, key=lambda p: str(p.relative_to(base)).lower())


def open_image(path: Path) -> Image.Image:
    """Abre una imagen respetando la orientación EXIF (fotos de celular/cámara)."""
    im = Image.open(path)
    return ImageOps.exif_transpose(im)


def clean_label(stem: str) -> str:
    """Quita el prefijo numérico de orden ("1 Planta..." → "Planta...")."""
    return re.sub(r"^\d+[\s._-]+", "", stem)


def needs_build(src: Path, dest: Path) -> bool:
    return FORCE or not dest.exists() or dest.stat().st_mtime < src.stat().st_mtime


def flatten(img: Image.Image) -> Image.Image:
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
    img = flatten(img)
    img.save(base.with_suffix(".webp"), "WEBP", quality=WEBP_QUALITY, method=5)
    img.save(base.with_suffix(".jpg"), "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)
    return {"w": img.width, "h": img.height}


def kb(path: Path) -> int:
    return round(path.stat().st_size / 1024)


def surrounding_color(img: Image.Image, box: list[float]) -> tuple:
    """Color más común justo afuera del rectángulo: así la censura se funde con
    el fondo (blanco en planos, gris oscuro en cabeceras de presentaciones)."""
    from collections import Counter
    x0, y0, x1, y1 = (round(v) for v in box)
    w, h = img.size
    px = img.convert("RGB").load()
    samples = []
    for x in range(max(0, x0 - 4), min(w, x1 + 5), 2):
        for y in (y0 - 4, y1 + 4):
            if 0 <= y < h:
                samples.append(px[x, y])
    for y in range(max(0, y0), min(h, y1 + 1), 2):
        for x in (x0 - 4, x1 + 4):
            if 0 <= x < w:
                samples.append(px[x, y])
    if not samples:
        return (255, 255, 255)
    # Cuantizar para que el antialiasing no reparta el voto
    q = Counter((r // 8, g // 8, b // 8) for r, g, b in samples).most_common(1)[0][0]
    match = [c for c in samples if (c[0] // 8, c[1] // 8, c[2] // 8) == q]
    return tuple(sum(c[i] for c in match) // len(match) for i in range(3))


def pdf_page_image(page, max_w: int, redact_terms: list[str] | None = None) -> Image.Image:
    """Renderiza una página de PDF como imagen PIL al ancho máximo dado.

    Si se pasan `redact_terms` (ej. nombres de clientes), cada aparición se
    cubre con un rectángulo blanco sobre la imagen renderizada. Se hace en la
    imagen (no en el PDF) para no afectar el texto vecino, y como todas las
    salidas son rasterizadas, el texto tapado no queda en ningún archivo final.
    """
    zoom = max_w / page.rect.width
    pix = page.get_pixmap(matrix=fitz.Matrix(zoom, zoom), alpha=False)
    img = Image.open(io.BytesIO(pix.tobytes("png")))
    if redact_terms:
        draw = ImageDraw.Draw(img)
        pad_x = max(2, round(2 * zoom))
        pad_y = 1  # mínimo vertical para no rozar las líneas de texto vecinas
        for term in redact_terms:
            for r in page.search_for(term):
                # search_for devuelve coordenadas sin rotar; llevarlas al
                # espacio visual de la página (páginas CAD suelen venir rotadas)
                rr = r * page.rotation_matrix
                box = [rr.x0 * zoom - pad_x, rr.y0 * zoom - pad_y, rr.x1 * zoom + pad_x, rr.y1 * zoom + pad_y]
                draw.rectangle(box, fill=surrounding_color(img, box))
    return img


def process_docs(folder: Path, slug: str, redact_terms: list[str]) -> tuple[list, list]:
    """Procesa <folder>/docs/*.pdf → (planos, documentos)."""
    docs_dir = folder / "docs"
    plans, docs = [], []
    if not docs_dir.is_dir():
        return plans, docs
    if fitz is None:
        print(f"[AVISO] {slug}: hay docs/ pero falta PyMuPDF (pip install pymupdf). Se omiten.")
        return plans, docs

    pdfs = sorted(docs_dir.glob("*.pdf"), key=lambda p: p.name.lower())
    plan_n = doc_n = 0
    for pdf_path in pdfs:
        label = clean_label(pdf_path.stem)
        with fitz.open(pdf_path) as pdf:
            if pdf.page_count == 1:
                # Plano → imagen de galería
                plan_n += 1
                base = OUT_IMG / slug / f"plano-{plan_n:02d}"
                entry = {"webp": f"{base.stem}.webp", "jpg": f"{base.stem}.jpg", "label": label}
                if needs_build(pdf_path, base.with_suffix(".webp")):
                    meta = save_pair(pdf_page_image(pdf[0], GALLERY_MAX_W, redact_terms), base)
                    entry.update(meta)
                    print(f"  {slug}/{base.stem}.webp  {kb(base.with_suffix('.webp'))} KB  ({label})")
                else:
                    with Image.open(base.with_suffix(".webp")) as im:
                        entry.update({"w": im.width, "h": im.height})
                plans.append(entry)
            else:
                # Documento multipágina → PDF recomprimido + miniatura de portada
                doc_n += 1
                out_pdf = OUT_DOCS / slug / f"doc-{doc_n:02d}.pdf"
                thumb = OUT_IMG / slug / f"doc-{doc_n:02d}-thumb"
                entry = {
                    "pdf": out_pdf.name,
                    "thumb_webp": f"{thumb.stem}.webp",
                    "thumb_jpg": f"{thumb.stem}.jpg",
                    "label": label,
                    "pages": pdf.page_count,
                }
                if needs_build(pdf_path, out_pdf):
                    out_pdf.parent.mkdir(parents=True, exist_ok=True)
                    new = fitz.open()
                    for page in pdf:
                        img = flatten(pdf_page_image(page, DOC_PAGE_MAX_W, redact_terms))
                        buf = io.BytesIO()
                        img.save(buf, "JPEG", quality=75, optimize=True)
                        p = new.new_page(width=img.width, height=img.height)
                        p.insert_image(p.rect, stream=buf.getvalue())
                    new.save(out_pdf, deflate=True, garbage=3)
                    new.close()
                    save_pair(pdf_page_image(pdf[0], COVER_MAX_W, redact_terms), thumb)
                    print(f"  {slug}/{out_pdf.name}  {round(kb(out_pdf) / 1024, 1)} MB "
                          f"({pdf.page_count} págs, orig: {round(pdf_path.stat().st_size / 1024 / 1024)} MB)  ({label})")
                docs.append(entry)
    return plans, docs


def process_photos(folder: Path, slug: str) -> list:
    """Fotos reales del proyecto construido: <folder>/fotos/ → foto-NN.webp/.jpg."""
    fotos_dir = folder / "fotos"
    if not fotos_dir.is_dir():
        return []
    out = []
    srcs = sorted(p for p in fotos_dir.iterdir() if p.suffix.lower() in VALID_EXT)
    for i, src in enumerate(srcs, start=1):
        base = OUT_IMG / slug / f"foto-{i:02d}"
        entry = {"webp": f"{base.stem}.webp", "jpg": f"{base.stem}.jpg"}
        if needs_build(src, base.with_suffix(".webp")):
            with open_image(src) as im:
                entry.update(save_pair(resize_to_width(im, GALLERY_MAX_W), base))
            print(f"  {slug}/{base.stem}.webp  {kb(base.with_suffix('.webp'))} KB")
        else:
            with Image.open(base.with_suffix(".webp")) as im:
                entry.update({"w": im.width, "h": im.height})
        out.append(entry)
    return out


def process_estudio_photo() -> None:
    if not ESTUDIO_PHOTO.exists():
        print(f"[AVISO] No se encontró la foto del estudio en {ESTUDIO_PHOTO}, se omite.")
        return
    out = OUT_IMG / "estudio"
    out.mkdir(parents=True, exist_ok=True)
    base = out / "alejandra-800"
    if needs_build(ESTUDIO_PHOTO, base.with_suffix(".webp")):
        with Image.open(ESTUDIO_PHOTO) as im:
            save_pair(resize_to_width(im, COVER_MAX_W), base)
        print(f"  estudio/alejandra-800.webp  {kb(base.with_suffix('.webp'))} KB")


def main() -> None:
    manifest: dict[str, dict] = {}
    total_out_kb = 0

    redactions = load_redactions()
    for p in load_projects():
        slug, folder = p["slug"], ROOT / p["folder"]
        if not folder.is_dir():
            print(f"[AVISO] {slug}: no existe la carpeta {p['folder']}, se omite.")
            continue
        sources = collect_sources(folder)
        if not sources:
            print(f"[AVISO] {slug}: sin imágenes, se omite.")
            continue

        out_dir = OUT_IMG / slug
        out_dir.mkdir(parents=True, exist_ok=True)
        images = []

        for i, src in enumerate(sources, start=1):
            base = out_dir / f"{i:02d}-1920"
            entry = {"webp": f"{base.stem}.webp", "jpg": f"{base.stem}.jpg"}
            if needs_build(src, base.with_suffix(".webp")):
                with open_image(src) as im:
                    meta = save_pair(resize_to_width(im, GALLERY_MAX_W), base)
                entry.update(meta)
                print(f"  {slug}/{base.stem}.webp  {kb(base.with_suffix('.webp'))} KB "
                      f"(orig: {round(src.stat().st_size / 1024 / 1024, 1)} MB)")
            else:
                with Image.open(base.with_suffix(".webp")) as im:
                    entry.update({"w": im.width, "h": im.height})
            images.append(entry)
            total_out_kb += kb(base.with_suffix(".webp")) + kb(base.with_suffix(".jpg"))

        # Portada del grid: primera imagen, o la indicada con "coverIndex" (base 1)
        cover_src = sources[min(p.get("coverIndex", 1), len(sources)) - 1]
        cover_base = out_dir / "cover-800"
        if needs_build(cover_src, cover_base.with_suffix(".webp")):
            with open_image(cover_src) as im:
                save_pair(resize_to_width(im, COVER_MAX_W), cover_base)
            print(f"  {slug}/cover-800.webp  {kb(cover_base.with_suffix('.webp'))} KB")
        total_out_kb += kb(cover_base.with_suffix(".webp")) + kb(cover_base.with_suffix(".jpg"))

        plans, docs = process_docs(folder, slug, redactions.get(slug, []))
        photos = process_photos(folder, slug)

        manifest[slug] = {
            "cover": {"webp": "cover-800.webp", "jpg": "cover-800.jpg"},
            "images": images,
            "plans": plans,
            "docs": docs,
            "photos": photos,
        }
        extras = f" + {len(plans)} planos" if plans else ""
        extras += f" + {len(docs)} documentos" if docs else ""
        extras += f" + {len(photos)} fotos de obra" if photos else ""
        print(f"[OK] {slug}: {len(images)} imágenes{extras}")

    process_estudio_photo()

    OUT_IMG.mkdir(parents=True, exist_ok=True)
    (OUT_IMG / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print("\nManifest: assets/img/manifest.json")
    print(f"Peso galerías (webp+jpg): {round(total_out_kb / 1024, 1)} MB")


if __name__ == "__main__":
    main()
