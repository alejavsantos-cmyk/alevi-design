#!/usr/bin/env node
/**
 * optimize-videos.js — Comprime los videos del portafolio para GitHub Pages.
 *
 * Los clips originales de D5 Render pesan 20–110 MB (bitrate ~57 Mbps). Este
 * script los recodifica en H.264 (CRF 26, 1080p máx., faststart) — quedan en
 * ~2–6 MB cada uno — y genera un póster JPG por video para el atributo
 * `poster` del reproductor.
 *
 * Salida: assets/video/<slug>/NN.mp4 + NN-poster.jpg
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

// Proyectos con carpeta videos/ — añade aquí si un proyecto nuevo trae videos.
const VIDEO_PROJECTS = ["entrega-arianna"];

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

for (const slug of VIDEO_PROJECTS) {
  const srcDir = path.join(ROOT, slug, "videos");
  if (!fs.existsSync(srcDir)) {
    console.warn(`[AVISO] ${slug}: no existe ${slug}/videos/, se omite.`);
    continue;
  }
  const outDir = path.join(ROOT, "assets", "video", slug);
  fs.mkdirSync(outDir, { recursive: true });

  const sources = fs
    .readdirSync(srcDir)
    .filter((f) => f.toLowerCase().endsWith(".mp4"))
    .sort((a, b) => a.localeCompare(b, "es", { numeric: true }));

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
