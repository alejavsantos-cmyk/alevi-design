# ALEVI DESIGN — Portafolio web

Sitio estático de portafolio de **Alejandra Santos — Diseñadora de Interiores**.
HTML + CSS + JavaScript vanilla, sin frameworks, listo para GitHub Pages.

## Estructura

```
/
├── index.html                    Grid de proyectos (b/n → color al hover)
├── proyectos/<slug>/index.html   Detalle por proyecto (galería + lightbox + videos)
├── estudio/index.html            Sobre mí (bio + foto — pendiente de completar)
├── contacto/index.html           Contacto (placeholders [EMAIL], [TELÉFONO], [INSTAGRAM])
├── assets/
│   ├── img/<slug>/               Imágenes optimizadas (WebP + JPG fallback) + planos
│   ├── video/<slug>/             Videos comprimidos (H.264) + pósters
│   ├── docs/<slug>/              PDFs multipágina recomprimidos (cotizaciones, presentaciones)
│   ├── css/style.css             Estilos (paleta y tipografía en :root)
│   └── js/main.js                Lightbox + menú móvil
├── scripts/
│   ├── optimize-images.py        Optimiza renders, planos y documentos → assets/
│   ├── optimize-videos.js        Comprime videos originales → assets/video/
│   ├── projects.json             Datos de cada proyecto (título, ubicación, alcance, descripción)
│   ├── redact.local.json         Nombres de clientes a censurar en PDFs (solo local, NO va al repo)
│   └── build.js                  Genera index.html, páginas de proyecto y sitemap.xml
├── sitemap.xml
└── <carpeta>/                    Carpetas con originales pesados — NO van al repo (.gitignore)
```

### Carpeta de origen vs. slug público

En `scripts/projects.json` cada proyecto tiene dos identificadores: `folder`
(la carpeta local con los originales, p. ej. `cliente-x/`) y `slug` (el nombre
público que aparece en URLs y assets, p. ej. `condado-gardens`). Así los
nombres de clientes no aparecen en ninguna URL ni archivo publicado.

### Qué se publica de cada carpeta de proyecto

- `<carpeta>/renders/` (o imágenes en la raíz de la carpeta) → galería.
- `<carpeta>/videos/` → recorridos (todos, o solo los listados en `videosKeep`).
- `<carpeta>/docs/` → **lo único en PDF que se publica**: planos de 1 página se
  muestran como imágenes en la sección "Planos"; PDFs multipágina se recomprimen
  (97 MB → ~2.6 MB) y aparecen como tarjetas en "Documentos del proyecto". El
  nombre del archivo se usa como etiqueta visible — ponles nombres presentables.
- `<carpeta>/fotos/` → fotos reales de la obra terminada. Aparecen en la
  sección "Así quedó" del proyecto, y el proyecto lleva la etiqueta
  "Construido" en la portada. La rotación de fotos de celular se corrige sola.
- `<carpeta>/technical/` → **nunca se publica** (material interno).

### Censura de nombres de clientes

Los nombres que no deben verse en planos y PDFs se listan por slug en
`scripts/redact.local.json` (está en `.gitignore`, así los nombres no quedan
en el código público). El optimizador tapa cada aparición con el color del
fondo que la rodea, así que la censura no se nota. Si agregas un proyecto con
PDFs, añade ahí sus nombres **antes** de correr el optimizador.

Las carpetas originales viven en esta misma carpeta local pero están
**excluidas del repositorio** por el `.gitignore` (lista blanca: se ignora todo
salvo los archivos del sitio).

## Requisitos

- **Node.js** 18+ (build y videos)
- **Python** 3.9+ con **Pillow** y **PyMuPDF** (`pip install Pillow pymupdf`)
  (imágenes y PDFs)
- **ffmpeg** solo si vas a recomprimir videos: instálalo en el sistema
  o corre `npm install ffmpeg-static` en esta carpeta.

## Flujo de trabajo

### 1. Optimizar imágenes

```bash
python scripts/optimize-images.py          # solo procesa lo nuevo
python scripts/optimize-images.py --force  # regenera todo
```

Lee las imágenes de cada proyecto (recursivo), redimensiona a máx. 1920px
(galería) y 800px (portada del grid), y guarda WebP calidad 80 + JPG de
respaldo en `assets/img/<slug>/`. También procesa `<carpeta>/docs/` (planos →
imágenes; PDFs multipágina → PDF recomprimido + miniatura), la foto de la
página Estudio, y genera `assets/img/manifest.json`, que usa el build.
Resultado real: ~1.2 GB de PNG originales → **~19 MB**.

### 2. Comprimir videos (solo proyectos con carpeta `videos/`)

```bash
node scripts/optimize-videos.js
```

**Decisión tomada: los videos van comprimidos dentro del repo** (no YouTube/Vimeo).
Motivo: son clips cortos (~9 s) cuyo peso venía del bitrate absurdo del render
(57 Mbps). Recodificados en H.264 CRF 26 quedan en 1–5 MB cada uno, muy por
debajo de los límites de GitHub. Así el sitio no depende de servicios externos
ni muestra branding de YouTube. Si algún día subes videos largos (>1 min), ahí
sí conviene YouTube no listado + embed.

Para publicar solo algunos clips de un proyecto, lista sus nombres de archivo
originales en el campo `videosKeep` del proyecto en `scripts/projects.json`
(así está configurado Versalles I, que publica 1 de sus 7 clips).

### 3. Generar las páginas

```bash
npm run build
```

Regenera `index.html`, `proyectos/*/index.html` y `sitemap.xml` a partir de
`scripts/projects.json` + el manifest de imágenes.

### 4. Previsualizar en local

```bash
npm run preview     # sirve el sitio en http://localhost:3000 (npx serve)
```

O simplemente abre `index.html` en el navegador (todo usa rutas relativas).

## Agregar un proyecto nuevo

1. Crea la carpeta del proyecto con sus imágenes en `renders/` (o directo en la
   raíz de la carpeta). Material interno → `technical/` (nunca se publica);
   PDFs que sí quieras mostrar (planos, cotizaciones) → `docs/`.
2. Añade la entrada en `scripts/projects.json`: `slug` (nombre público),
   `folder` (nombre de la carpeta), título, categoría y descripción.
   Si trae videos y no quieres todos, usa `videosKeep`.
3. Corre los pasos 1–3 de arriba. Listo.

## Publicar en GitHub Pages

1. Crea un repositorio en GitHub (por ejemplo `alevi-design`).
2. Desde esta carpeta:
   ```bash
   git remote add origin https://github.com/TU-USUARIO/alevi-design.git
   git push -u origin main
   ```
3. En GitHub: **Settings → Pages → Build and deployment**:
   - Source: *Deploy from a branch*
   - Branch: `main` — Folder: `/ (root)` — **Save**
4. En 1–2 minutos el sitio queda en `https://TU-USUARIO.github.io/alevi-design/`.
5. **Importante**: actualiza `site.url` en `scripts/projects.json` con esa URL
   real y corre `npm run build` de nuevo (corrige Open Graph y sitemap), luego
   haz commit y push.

## Personalización rápida

- **Colores y tipografía**: variables en `:root` de `assets/css/style.css`.
- **Orden del grid**: orden de los proyectos en `scripts/projects.json`.
- **Portada de un proyecto**: es la primera imagen alfabética de su `renders/`;
  renombra el archivo que prefieras (ej. `00-portada.png`) y recorre el paso 1.
