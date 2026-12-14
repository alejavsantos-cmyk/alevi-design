#!/usr/bin/env node
/**
 * build.js — Genera las páginas HTML estáticas del portafolio ALEVI Design.
 *
 * Lee scripts/projects.json (datos de cada proyecto) y assets/img/manifest.json
 * (generado por scripts/optimize-images.py) y escribe:
 *   - index.html                      → portada: hero, render vs. obra, grid de proyectos
 *   - proyectos/<slug>/index.html     → página de detalle por proyecto
 *   - sitemap.xml
 *
 * Las páginas estudio/ y contacto/ son estáticas y no se tocan aquí
 * (comparten cabecera, pie y estilos).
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
const PROJECTS = DATA.projects.filter((p) => {
  if (!MANIFEST[p.slug]) console.warn(`[AVISO] ${p.slug}: sin imágenes en el manifest, se omite.`);
  return MANIFEST[p.slug];
});

const CONTACT = {
  email: "alejas.interiordesign@gmail.com",
  whatsapp: "https://wa.me/50763418412",
  instagram: "https://instagram.com/alevidesign",
  instagramHandle: "@alevidesign",
};

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const pad = (n) => String(n).padStart(2, "0");

/** <picture> WebP + JPG de respaldo. */
function pic(base, entry, alt, { loading = "lazy", cls = "", sizes = true, fetchpriority } = {}) {
  const dims = sizes && entry.w ? ` width="${entry.w}" height="${entry.h}"` : "";
  const fp = fetchpriority ? ` fetchpriority="${fetchpriority}"` : "";
  return `<picture${cls ? ` class="${cls}"` : ""}>
            <source srcset="${base}/${entry.webp}" type="image/webp">
            <img src="${base}/${entry.jpg}" alt="${esc(alt)}" loading="${loading}"${dims}${fp}>
          </picture>`;
}

/** Imagen grande de portada de un proyecto (la indicada en coverIndex o la primera). */
function heroImage(p) {
  const m = MANIFEST[p.slug];
  return m.images[Math.min(p.coverIndex || 1, m.images.length) - 1];
}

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
function head({ title, description, rel, ogImage, canonical, bodyClass = "" }) {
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
  ${canonical !== undefined ? `<link rel="canonical" href="${SITE.url}/${canonical}">` : ""}
  <meta name="theme-color" content="#f6f3ee">
  <link rel="icon" type="image/svg+xml" href="${rel}assets/favicon.svg">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Italiana&family=Karla:ital,wght@0,300;0,400;0,500;1,400&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="${rel}assets/css/style.css">
  <script>document.documentElement.classList.add("js")</script>
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
${header(rel)}
<main>`;
}

/** Cabecera con el logo (negro sobre fondo claro, blanco sobre fotos). */
function header(rel) {
  return `<header class="site-header">
  <div class="scroll-progress" aria-hidden="true"></div>
  <a class="wordmark" href="${rel || "./"}" aria-label="ALEVI Design, inicio">
    <img class="logo logo-dark" src="${rel}assets/img/marca/logo-negro.png" alt="ALEVI Design" width="900" height="347">
    <img class="logo logo-light" src="${rel}assets/img/marca/logo-blanco.png" alt="" width="900" height="347">
  </a>
  <nav class="site-nav" id="site-nav" aria-label="Navegación principal">
    <a href="${rel || "./"}#proyectos">Proyectos</a>
    <a href="${rel}estudio/">Estudio</a>
    <a href="${rel}contacto/">Contacto</a>
  </nav>
  <button class="nav-toggle" aria-label="Abrir menú" aria-expanded="false" aria-controls="site-nav">
    <span></span><span></span>
  </button>
</header>`;
}

function cta(rel) {
  return `  <section class="cta-band">
    <div class="cta-inner reveal">
      <span class="cue-line-wrap" aria-hidden="true"><span class="cue-line"></span></span>
      <h2 class="cta-title">¿Quieres cambiar algún espacio de tu casa?</h2>
      <p class="cta-text">Escríbeme por WhatsApp o por correo y me cuentas qué tienes en mente.</p>
      <div class="cta-actions">
        <a class="btn btn-light" href="${CONTACT.whatsapp}" target="_blank" rel="noopener">WhatsApp</a>
        <a class="btn btn-ghost-light" href="mailto:${CONTACT.email}">Correo</a>
      </div>
    </div>
  </section>`;
}

function foot(rel) {
  const year = new Date().getFullYear();
  return `</main>
<footer class="site-footer">
  <div class="footer-inner">
    <img class="footer-logo" src="${rel}assets/img/marca/logo-blanco.png" alt="ALEVI Design" width="900" height="347" loading="lazy">
    <ul class="footer-links">
      <li><a href="${CONTACT.instagram}" target="_blank" rel="noopener">Instagram ${CONTACT.instagramHandle}</a></li>
      <li><a href="mailto:${CONTACT.email}">${CONTACT.email}</a></li>
      <li><a href="${rel}estudio/">Estudio y servicios</a></li>
    </ul>
    <p class="footer-copy">© ${year} ALEVI Design · Alejandra Santos · Panamá</p>
  </div>
</footer>
<script src="${rel}assets/js/main.js"></script>
</body>
</html>`;
}

/* ---------- index.html ---------- */

function projectCard(p, idx) {
  const m = MANIFEST[p.slug];
  const img = `assets/img/${p.slug}`;
  const meta = [p.location, p.scope || p.category].filter(Boolean).join(" · ");
  return `      <a class="project-card reveal" href="proyectos/${p.slug}/">
        <span class="card-media">
          ${pic(img, m.cover, `${p.title}, proyecto de diseño de interiores`, { loading: idx < 2 ? "eager" : "lazy", sizes: false })}
          ${m.photos && m.photos.length ? `<span class="card-badge">Construido</span>` : ""}
        </span>
        <span class="card-info">
          <span class="card-text">
            <span class="card-title">${esc(p.title)}</span>
            <span class="card-meta">${esc(meta)}</span>
          </span>
          <span class="card-arrow" aria-hidden="true">→</span>
        </span>
      </a>`;
}

function builtFeature() {
  const p = PROJECTS.find((x) => x.builtPair && MANIFEST[x.slug].photos?.length);
  if (!p) return "";
  const m = MANIFEST[p.slug];
  const img = `assets/img/${p.slug}`;
  const render = m.images[p.builtPair.render - 1];
  const photo = m.photos[p.builtPair.photo - 1];
  return `  <section class="built-feature" aria-labelledby="built-title">
    <div class="built-copy reveal">
      <h2 id="built-title" class="section-title">Del render a la obra</h2>
      <p>Entre el render y la obra terminada hay un trabajo que casi no se ve, y me encargo de las dos partes. Cuando el cliente aprueba el diseño, preparo los planos de mobiliario, iluminación y revestimientos, reviso materiales y medidas con el taller y visito la obra para comprobar los acabados.</p>
      <p>Este cuarto de niñas en ${esc((p.location || "Panamá").split(",")[0])} pasó por ese proceso: el render aprobado y el cuarto ya construido.</p>
      <a class="text-link" href="proyectos/${p.slug}/#obra">Ver el proyecto completo →</a>
    </div>
    <div class="built-pair">
      <figure class="built-fig reveal">
        ${pic(img, render, `${p.title}: render del cuarto de niñas`)}
        <figcaption>Render</figcaption>
      </figure>
      <figure class="built-fig built-fig-offset reveal">
        ${pic(img, photo, `${p.title}: foto real del cuarto de niñas terminado`)}
        <figcaption>Terminado</figcaption>
      </figure>
    </div>
  </section>`;
}

function buildIndex() {
  const heroP = PROJECTS.find((p) => p.slug === SITE.hero?.slug) || PROJECTS[0];
  const heroM = MANIFEST[heroP.slug];
  const heroImg = heroM.images[(SITE.hero?.index || 1) - 1];
  const heroBase = `assets/img/${heroP.slug}`;

  const html = `${head({
    title: `${SITE.name} · Diseño de interiores`,
    description: SITE.description,
    rel: "",
    ogImage: `${heroBase}/${heroImg.jpg}`,
    canonical: "",
    bodyClass: "home",
  })}
  <section class="hero">
    <div class="hero-media">
      ${pic(heroBase, heroImg, `${heroP.title}: sala de doble altura diseñada por ALEVI Design`, { loading: "eager", sizes: false, fetchpriority: "high" })}
    </div>
    <div class="hero-content">
      <h1 class="hero-title hero-anim" style="--d:.15s">Donde el diseño encuentra su esencia.</h1>
      <p class="hero-sub hero-anim" style="--d:.35s">Diseño de interiores residencial y comercial, del primer render a la obra terminada. Estudio en Panamá, proyectos en cualquier país.</p>
      <div class="hero-actions hero-anim" style="--d:.5s">
        <a class="btn btn-light" href="#proyectos">Ver proyectos</a>
        <a class="btn btn-ghost-light" href="contacto/">Escríbeme</a>
      </div>
    </div>
    <a class="hero-caption" href="proyectos/${heroP.slug}/">
      <span>Foto:</span> ${esc(heroP.title)}${heroP.location ? `, ${esc(heroP.location)}` : ""}
    </a>
    <a class="scroll-cue" href="#manifiesto" aria-label="Bajar al contenido"><span></span></a>
  </section>

  <section class="manifesto" id="manifiesto">
    <div class="manifesto-inner">
      <h2 class="manifesto-title reveal">Primero, escucharte</h2>
      <p class="manifesto-text reveal">Antes de dibujar, te pregunto cómo usas tu casa: qué te molesta hoy, dónde te sientas al llegar, qué guardas y dónde. Con esas respuestas armo la distribución y los planos, y con esos planos cualquier taller puede construir lo que diseñamos.</p>
    </div>
  </section>

${builtFeature()}

  <section class="projects" id="proyectos" aria-labelledby="proyectos-title">
    <div class="section-head reveal">
      <h2 id="proyectos-title" class="section-title">Proyectos</h2>
      <p class="section-lead">Residenciales y comerciales, de 2024 a hoy.</p>
    </div>
    <div class="project-grid">
${PROJECTS.map(projectCard).join("\n")}
    </div>
  </section>

${cta("")}
${foot("")}`;
  fs.writeFileSync(path.join(ROOT, "index.html"), html);
  console.log("[OK] index.html");
}

/* ---------- proyectos/<slug>/index.html ---------- */

function buildProject(p, idx) {
  const m = MANIFEST[p.slug];
  const rel = "../../";
  const img = `${rel}assets/img/${p.slug}`;
  const vids = videosFor(p.slug);
  const hero = heroImage(p);
  const next = PROJECTS[(idx + 1) % PROJECTS.length];
  const nextM = MANIFEST[next.slug];

  let li = 0; // índice global para el lightbox
  const figure = (entry, alt, extraCls = "", caption = "") => `      <figure class="gallery-item ${extraCls} reveal">
        <a href="${img}/${entry.webp}" class="lightbox-link" data-index="${li++}">
          ${pic(img, entry, alt)}
        </a>${caption ? `\n        <figcaption>${esc(caption)}</figcaption>` : ""}
      </figure>`;

  const gallery = m.images
    .map((im, i) => figure(im, `${p.title}, render de interiores, vista ${i + 1}`, i === 0 ? "gallery-wide" : ""))
    .join("\n");

  const photosSection = (m.photos || []).length
    ? `    <section class="photos-section" id="obra" aria-labelledby="obra-title">
      <div class="section-head reveal">
        <h2 id="obra-title" class="section-title">Así quedó</h2>
        <p class="section-lead">Fotos del proyecto ya construido. Puedes compararlas con los renders de arriba.</p>
      </div>
      <div class="gallery">
${m.photos.map((ph, i) => figure(ph, `${p.title}, foto real de la obra terminada ${i + 1}`)).join("\n")}
      </div>
    </section>`
    : "";

  const plansSection = (m.plans || []).length
    ? `    <section class="plans-section" aria-labelledby="planos-title">
      <div class="section-head reveal">
        <h2 id="planos-title" class="section-title">Planos</h2>
      </div>
      <div class="gallery gallery-plans">
${m.plans.map((pl) => figure(pl, `${p.title}, ${pl.label}`, "", pl.label)).join("\n")}
      </div>
    </section>`
    : "";

  const docsSection = (m.docs || []).length
    ? `    <section class="docs-section" aria-labelledby="docs-title">
      <div class="section-head reveal">
        <h2 id="docs-title" class="section-title">Documentos</h2>
        <p class="section-lead">Lo que recibió el cliente. Se abren en PDF.</p>
      </div>
      <div class="doc-grid">
${m.docs
  .map(
    (d) => `        <a class="doc-card reveal" href="${rel}assets/docs/${p.slug}/${d.pdf}" target="_blank" rel="noopener">
          ${pic(img, { webp: d.thumb_webp, jpg: d.thumb_jpg }, `Portada del documento: ${d.label}`, { sizes: false })}
          <span class="doc-label">${esc(d.label)}</span>
          <span class="doc-meta">PDF · ${d.pages} páginas</span>
        </a>`
  )
  .join("\n")}
      </div>
    </section>`
    : "";

  const videoSection = vids.length
    ? `    <section class="video-section" aria-labelledby="video-title">
      <div class="section-head reveal">
        <h2 id="video-title" class="section-title">${vids.length > 1 ? "Recorridos" : "Recorrido"}</h2>
      </div>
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

  const facts = [
    ["Ubicación", p.location || "Panamá"],
    ["Alcance", p.scope],
    ["Tipo", p.category],
    ["Incluye", [
      "Renders",
      (m.plans || []).length && "planos",
      (m.docs || []).length && "shopping list",
      (m.photos || []).length && "fotos de la obra",
      vids.length && "recorrido",
    ].filter(Boolean).join(", ")],
  ].filter(([, v]) => v);

  const html = `${head({
    title: `${p.title} · ${SITE.name}`,
    description: `${p.description} Proyecto de diseño de interiores por ALEVI Design.`,
    rel,
    ogImage: `assets/img/${p.slug}/${hero.jpg}`,
    canonical: `proyectos/${p.slug}/`,
    bodyClass: "project-page",
  })}
  <article class="project-detail">
    <header class="project-hero">
      <div class="hero-media">
        ${pic(img, hero, `${p.title}, imagen principal del proyecto`, { loading: "eager", sizes: false, fetchpriority: "high" })}
      </div>
      <div class="project-hero-content">
        <h1 class="project-title hero-anim" style="--d:.15s">${esc(p.title)}</h1>
        <p class="project-place hero-anim" style="--d:.3s">${esc(p.location || "Panamá")}</p>
      </div>
    </header>

    <section class="project-intro">
      <p class="project-description reveal">${esc(p.description)}</p>
      <dl class="project-facts reveal">
${facts.map(([k, v]) => `        <div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("\n")}
      </dl>
    </section>

    <section class="gallery" aria-label="Galería del proyecto">
${gallery}
    </section>
${photosSection}
${videoSection}
${plansSection}
${docsSection}
  </article>

  <a class="next-project" href="${rel}proyectos/${next.slug}/">
    <span class="next-media">${pic(`${rel}assets/img/${next.slug}`, nextM.cover, "", { sizes: false })}</span>
    <span class="next-content">
      <span class="cue-line-wrap eyebrow eyebrow-light"><span class="cue-line" aria-hidden="true"></span>Siguiente proyecto</span>
      <span class="next-title">${esc(next.title)} <span aria-hidden="true">→</span></span>
    </span>
  </a>

  <div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Imagen ampliada" hidden>
    <button class="lightbox-close" aria-label="Cerrar (Escape)">×</button>
    <button class="lightbox-prev" aria-label="Imagen anterior">‹</button>
    <img class="lightbox-img" alt="">
    <button class="lightbox-next" aria-label="Imagen siguiente">›</button>
    <p class="lightbox-counter" aria-live="polite"></p>
  </div>
${cta(rel)}
${foot(rel)}`;

  const dir = path.join(ROOT, "proyectos", p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), html);
  console.log(`[OK] proyectos/${p.slug}/index.html (${m.images.length} imágenes, ${(m.photos || []).length} fotos, ${vids.length} videos)`);
}

/* ---------- Pie y fuentes de las páginas estáticas (estudio, contacto) ---------- */

function syncStaticPages() {
  for (const page of ["estudio", "contacto"]) {
    const file = path.join(ROOT, page, "index.html");
    if (!fs.existsSync(file)) continue;
    let html = fs.readFileSync(file, "utf8");
    const rel = "../";
    // Cabecera con logo
    html = html.replace(/<header class="site-header">[\s\S]*?<\/header>/, header(rel));
    // Pie: todo desde </main> hasta el final
    html = html.replace(/<\/main>[\s\S]*$/, foot(rel));
    // Fuentes y clase js, igual que en las páginas generadas
    html = html.replace(/<link href="https:\/\/fonts\.googleapis\.com\/css2[^"]*" rel="stylesheet">/,
      `<link href="https://fonts.googleapis.com/css2?family=Italiana&family=Karla:ital,wght@0,300;0,400;0,500;1,400&display=swap" rel="stylesheet">`);
    if (!html.includes('classList.add("js")')) {
      html = html.replace("</head>", `  <script>document.documentElement.classList.add("js")</script>\n</head>`);
    }
    html = html.replace(/<a href="\.\.\/">Proyectos<\/a>/, `<a href="../#proyectos">Proyectos</a>`);
    html = html.replace(/<meta name="theme-color" content="[^"]*">/, `<meta name="theme-color" content="#f6f3ee">`);
    fs.writeFileSync(file, html);
    console.log(`[OK] ${page}/index.html (pie y fuentes sincronizados)`);
  }
}

/* ---------- sitemap.xml ---------- */

function buildSitemap() {
  const urls = ["", "estudio/", "contacto/", ...PROJECTS.map((p) => `proyectos/${p.slug}/`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE.url}/${u}</loc></url>`).join("\n")}
</urlset>
`;
  fs.writeFileSync(path.join(ROOT, "sitemap.xml"), xml);
  console.log("[OK] sitemap.xml");
}

buildIndex();
PROJECTS.forEach(buildProject);
syncStaticPages();
buildSitemap();
console.log("\nBuild completo.");
