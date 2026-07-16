#!/usr/bin/env node
/**
 * optimize-videos.js — Comprime los videos del portafolio para GitHub Pages.
 *
 * Lee scripts/projects.json: cada proyecto con carpeta <folder>/videos/ se
 * procesa hacia assets/video/<slug>/NN.mp4 + NN-poster.jpg. Si el proyecto
 * define "videosKeep" (lista de nombres de archivo originales), solo esos
 * clips se publican; sin ese campo se publican todos.
 *
 * Los clips originales de D5 Render pesan 20–110 MB (bitrate ~57 Mbps). Se
 * recodifican en H.264 (CRF 26, 1080p máx., faststart) → ~1–5 MB cada uno.
 *
 * Uso:
 *   node scripts/optimize-videos.js            # salta lo ya generado
 *   node scripts/optimize-videos.js --force    # regenera todo
 *
 * Requiere ffmpeg. Se busca en este orden:
 *   1. Variable de entorno FFMPEG_PATH
 *   2. Paquete npm `ffmpeg-static` (npm install ffmpeg-static)
 *   3. `ffmpeg` en el PATH del sistema
 */

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const FORCE = process.argv.includes("--force");
const DATA = JSON.parse(fs.readFileSync(path.join(__dirname, "projects.json"), "utf8"));

function findFfmpeg() {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  try {
    return require("ffmpeg-static");
  } catch {
    /* no instalado */
  }
  return "ffmpeg"; // confiar en el PATH
}

const FFMPEG = findFfmpeg();

function run(args) {
  execFileSync(FFMPEG, args, { stdio: ["ignore", "ignore", "pipe"] });
}

function mb(file) {
  return (fs.statSync(file).size / 1024 / 1024).toFixed(1);
}

for (const project of DATA.projects) {
  const { slug, folder, videosKeep } = project;
  const srcDir = path.join(ROOT, folder, "videos");
  if (!fs.existsSync(srcDir)) continue;

  const outDir = path.join(ROOT, "assets", "video", slug);
  fs.mkdirSync(outDir, { recursive: true });

  let sources = fs
    .readdirSync(srcDir)
    .filter((f) => f.toLowerCase().endsWith(".mp4"))
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true }));

  if (Array.isArray(videosKeep)) {
    sources = sources.filter((f) => videosKeep.includes(f));
    const missing = videosKeep.filter((f) => !sources.includes(f));
    for (const m of missing) console.warn(`[AVISO] ${slug}: no se encontró "${m}" en ${folder}/videos/`);
  }

  sources.forEach((file, i) => {
    const src = path.join(srcDir, file);
    const n = String(i + 1).padStart(2, "0");
    const dest = path.join(outDir, `${n}.mp4`);
    const poster = path.join(outDir, `${n}-poster.jpg`);

    if (!FORCE && fs.existsSync(dest) && fs.existsSync(poster)) {
      console.log(`[skip] ${slug}/${n}.mp4 ya existe`);
      return;
    }
    console.log(`[...] ${slug}/${n}.mp4  (orig: ${mb(src)} MB)`);
    run([
      "-y", "-i", src,
      "-c:v", "libx264", "-crf", "26", "-preset", "medium",
      "-vf", "scale='min(1920,iw)':-2",
      "-pix_fmt", "yuv420p",
      "-movflags", "+faststart",
      "-an", // los clips de render no traen audio útil
      dest,
    ]);
    run(["-y", "-ss", "0.5", "-i", dest, "-frames:v", "1", "-vf", "scale=1280:-2", "-q:v", "4", poster]);
    console.log(`[OK]  ${slug}/${n}.mp4  → ${mb(dest)} MB`);
  });
}

console.log("\nListo. Videos optimizados en assets/video/");
