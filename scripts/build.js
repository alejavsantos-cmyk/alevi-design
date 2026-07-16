#!/usr/bin/env node
/**
 * build.js — Genera las páginas HTML estáticas del portafolio ALEVI Design.
 *
 * Lee scripts/projects.json (datos de cada proyecto) y assets/img/manifest.json
 * (generado por scripts/optimize-images.py) y escribe:
 *   - index.html                      → grid de proyectos
 *   - proyectos/<slug>/index.html     → página de detalle por proyecto
 *   - sitemap.xml
 *
 * Las páginas estudio/ y contacto/ son estáticas y no se tocan aquí.
 *
 * Uso:  npm run build   (o `node scripts/build.js`)
 *
 * Flujo al agregar un proyecto nuevo:
 *   1. python scripts/optimize-images.py
 *   2. node scripts/optimize-videos.js   (solo si trae videos)
 *   3. npm run build
 */

const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "projects.json"), "utf8"));
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/img/manifest.json"), "utf8"));
const SITE = DATA.site;

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Videos optimizados de un proyecto (si existen en assets/video/<slug>/). */
function videosFor(slug) {
  const dir = path.join(ROOT, "assets/video", slug);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".mp4"))
    .sort()
    .map((f) => ({ mp4: f, poster: f.replace(".mp4", "-poster.jpg") }));
}

/** Cabecera + navegación compartida. `rel` = prefijo relativo a la raíz ("" o "../../"). */
function head({ title, description, rel, ogImage, canonical }) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${esc(SITE.name)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  ${ogImage ? `<meta property="og:image" content="${SITE.url}/${ogImage}">` : ""}
  ${canonical ? `<link rel="canonical" href="${SITE.url}/${canonical}">` : ""}
  <meta name="theme-color" content="#fafaf8">
  <link rel="icon" type="image/svg+xml" href="${rel}assets/favicon.svg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@500;600&family=Inter:wght@300;400;500&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${rel}assets/css/style.css">
</head>
<body>
<header class="site-header">
  <a class="wordmark" href="${rel || "./"}">
    <span class="wordmark-name">ALEVI DESIGN</span>
    <span class="wordmark-sub">${esc(SITE.tagline)}</span>
  </a>
  <nav class="site-nav" id="site-nav" aria-label="Navegación principal">
    <a href="${rel || "./"}">Proyectos</a>
    <a href="${rel}estudio/">Estudio</a>
    <a href="${rel}contacto/">Contacto</a>
  </nav>
  <button class="nav-toggle" aria-label="Abrir menú" aria-expanded="false" aria-controls="site-nav">
    <span></span><span></span>
  </button>
</header>
<main>`;
}

function foot(rel) {
  const year = new Date().getFullYear();
  return `</main>
<footer class="site-footer">
  <p>© ${year} ALEVI Design · Alejandra Santos</p>
</footer>
<script src="${rel}assets/js/main.js"></script>
</body>
</html>`;
}

/* ---------- index.html (grid de proyectos) ---------- */

function buildIndex() {
  const cards = DATA.projects
    .map((p, idx) => {
      const m = MANIFEST[p.slug];
      if (!m) {
        console.warn(`[AVISO] ${p.slug}: sin imágenes en el manifest, se omite del grid.`);
        return "";
      }
      const img = `assets/img/${p.slug}`;
      const loading = idx < 3 ? "eager" : "lazy"; // primeras tarjetas visibles sin scroll
      return `      <a class="project-card" href="proyectos/${p.slug}/">
        <picture>
          <source srcset="${img}/${m.cover.webp}" type="image/webp">
          <img src="${img}/${m.cover.jpg}" alt="${esc(p.title)}, proyecto de diseño de interiores. Imagen de portada" loading="${loading}">
        </picture>
        <span class="card-overlay">
          <span class="card-title">${esc(p.title)}</span>
          <span class="card-category">${esc(p.category)}</span>
        </span>
      </a>`;
    })
    .join("\n");

  const html = `${head({
    title: `${SITE.name} · Portafolio de Diseño de Interiores`,
    description: SITE.description,
    rel: "",
    ogImage: `assets/img/${DATA.projects[0].slug}/${MANIFEST[DATA.projects[0].slug].cover.jpg}`,
    canonical: "",
  })}
  <section class="intro">
    <h1 class="visually-hidden">ALEVI Design, portafolio de proyectos de diseño de interiores</h1>
  </section>
  <section class="project-grid" aria-label="Proyectos">
${cards}
  </section>
${foot("")}`;
  fs.writeFileSync(path.join(ROOT, "index.html"), html);
  console.log("[OK] index.html");
}

/* ---------- proyectos/<slug>/index.html ---------- */

function buildProject(p) {
  const m = MANIFEST[p.slug];
  if (!m) return;
  const rel = "../../";
  const img = `${rel}assets/img/${p.slug}`;
  const vids = videosFor(p.slug);

  const figures = m.images
    .map((im, i) => {
      const alt = `${p.title}, render de interiores, vista ${i + 1}`;
      const loading = i < 2 ? "eager" : "lazy";
      return `      <figure class="gallery-item">
        <a href="${img}/${im.webp}" class="lightbox-link" data-index="${i}">
          <picture>
            <source srcset="${img}/${im.webp}" type="image/webp">
            <img src="${img}/${im.jpg}" alt="${esc(alt)}" loading="${loading}" width="${im.w}" height="${im.h}">
          </picture>
        </a>
      </figure>`;
    })
    .join("\n");

  const plansSection = (m.plans || []).length
    ? `    <section class="plans-section" aria-label="Planos del proyecto">
      <h2>Planos</h2>
      <div class="gallery gallery-plans">
${m.plans
  .map(
    (pl, i) => `      <figure class="gallery-item">
        <a href="${img}/${pl.webp}" class="lightbox-link">
          <picture>
            <source srcset="${img}/${pl.webp}" type="image/webp">
            <img src="${img}/${pl.jpg}" alt="${esc(p.title)}, ${esc(pl.label)}" loading="lazy" width="${pl.w}" height="${pl.h}">
          </picture>
        </a>
        <figcaption>${esc(pl.label)}</figcaption>
      </figure>`
  )
  .join("\n")}
      </div>
    </section>`
    : "";

  const docsSection = (m.docs || []).length
    ? `    <section class="docs-section" aria-label="Documentos del proyecto">
      <h2>Documentos del proyecto</h2>
      <div class="doc-grid">
${m.docs
  .map(
    (d) => `        <a class="doc-card" href="${rel}assets/docs/${p.slug}/${d.pdf}" target="_blank" rel="noopener">
          <picture>
            <source srcset="${img}/${d.thumb_webp}" type="image/webp">
            <img src="${img}/${d.thumb_jpg}" alt="Portada del documento: ${esc(d.label)}" loading="lazy">
          </picture>
          <span class="doc-label">${esc(d.label)}</span>
          <span class="doc-meta">PDF · ${d.pages} páginas</span>
        </a>`
  )
  .join("\n")}
      </div>
    </section>`
    : "";

  const videoSection = vids.length
    ? `    <section class="video-section" aria-label="Videos del proyecto">
      <h2>${vids.length > 1 ? "Recorridos del proyecto" : "Recorrido del proyecto"}</h2>
      <div class="video-grid">
${vids
  .map(
    (v) => `        <video controls preload="none" poster="${rel}assets/video/${p.slug}/${v.poster}" playsinline>
          <source src="${rel}assets/video/${p.slug}/${v.mp4}" type="video/mp4">
          Tu navegador no soporta video HTML5.
        </video>`
  )
  .join("\n")}
      </div>
    </section>`
    : "";

  const html = `${head({
    title: `${p.title} · ${SITE.name}`,
    description: `${p.description} Proyecto de diseño de interiores por ALEVI Design.`,
    rel,
    ogImage: `assets/img/${p.slug}/${m.cover.jpg}`,
    canonical: `proyectos/${p.slug}/`,
  })}
  <article class="project-detail">
    <header class="project-header">
      <p class="project-category">${esc(p.category)}</p>
      <h1 class="project-title">${esc(p.title)}</h1>
      <p class="project-description">${esc(p.description)}</p>
    </header>
    <section class="gallery" aria-label="Galería del proyecto">
${figures}
    </section>
${videoSection}
${plansSection}
${docsSection}
    <p class="back-link"><a href="${rel}">← Volver a proyectos</a></p>
  </article>

  <div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Imagen ampliada" hidden>
    <button class="lightbox-close" aria-label="Cerrar (Escape)">×</button>
    <button class="lightbox-prev" aria-label="Imagen anterior">‹</button>
    <img class="lightbox-img" alt="">
    <button class="lightbox-next" aria-label="Imagen siguiente">›</button>
    <p class="lightbox-counter" aria-live="polite"></p>
  </div>
${foot(rel)}`;

  const dir = path.join(ROOT, "proyectos", p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
  console.log(`[OK] proyectos/${p.slug}/index.html (${m.images.length} imágenes, ${vids.length} videos)`);
}

/* ---------- sitemap.xml ---------- */

function buildSitemap() {
  const urls = ["", "estudio/", "contacto/", ...DATA.projects.map((p) => `proyectos/${p.slug}/`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE.url}/${u}</loc></url>`).join("\n")}
</urlset>
`;
  fs.writeFileSync(path.join(ROOT, "sitemap.xml"), xml);
  console.log("[OK] sitemap.xml");
}

buildIndex();
DATA.projects.forEach(buildProject);
buildSitemap();
console.log("\nBuild completo.");
