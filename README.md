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
│   ├── img/<slug>/               Imágenes optimizadas (WebP + JPG fallback)
│   ├── video/<slug>/             Videos comprimidos (H.264) + pósters
│   ├── css/style.css             Estilos (paleta y tipografía en :root)
│   └── js/main.js                Lightbox + menú móvil
├── scripts/
│   ├── optimize-images.py        Optimiza renders originales → assets/img/
│   ├── optimize-videos.js        Comprime videos originales → assets/video/
│   ├── projects.json             Datos de cada proyecto (título, categoría, descripción)
│   └── build.js                  Genera index.html, páginas de proyecto y sitemap.xml
├── sitemap.xml
└── <slug>/                       Carpetas con originales pesados — NO van al repo (.gitignore)
```

Las carpetas originales de proyecto (`leyi-huang/`, `mirvat/`, etc., con sus
subcarpetas `renders/`, `videos/` y `technical/`) viven en esta misma carpeta
local pero están **excluidas del repositorio** por el `.gitignore` (estrategia
de lista blanca: se ignora todo salvo los archivos del sitio). El material de
`technical/` nunca se publica.

## Requisitos

- **Node.js** 18+ (build y videos)
- **Python** 3.9+ con **Pillow** (`pip install Pillow`) (imágenes)
- **ffmpeg** solo si vas a recomprimir videos: instálalo en el sistema
  o corre `npm install ffmpeg-static` en esta carpeta.

## Flujo de trabajo

### 1. Optimizar imágenes

```bash
python scripts/optimize-images.py          # solo procesa lo nuevo
python scripts/optimize-images.py --force  # regenera todo
```

Lee `<slug>/renders/` (recursivo), redimensiona a máx. 1920px (galería) y
800px (portada del grid), y guarda WebP calidad 80 + JPG de respaldo en
`assets/img/<slug>/`. Resultado real: ~1.2 GB de PNG originales → **16 MB**
(40–160 KB por imagen). También genera `assets/img/manifest.json`, que usa el build.

### 2. Comprimir videos (solo proyectos con carpeta `videos/`)

```bash
node scripts/optimize-videos.js
```

**Decisión tomada: los videos van comprimidos dentro del repo** (no YouTube/Vimeo).
Motivo: son clips cortos (~9 s) cuyo peso venía del bitrate absurdo del render
(57 Mbps). Recodificados en H.264 CRF 26 quedaron en 0.7–4.3 MB cada uno
(302 MB → **11 MB** en total), muy por debajo de los límites de GitHub. Así el
sitio no depende de servicios externos ni muestra branding de YouTube. Si algún
día subes videos largos (>1 min), ahí sí conviene YouTube no listado + embed.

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

1. Crea la carpeta `<nuevo-slug>/renders/` con las imágenes (los planos o
   material interno van en `<nuevo-slug>/technical/`, que nunca se publica).
2. Añade el slug a `PROJECT_SLUGS` en `scripts/optimize-images.py` y una
   entrada (título, categoría, descripción) en `scripts/projects.json`.
   Si trae videos, añade el slug a `VIDEO_PROJECTS` en `scripts/optimize-videos.js`.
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
