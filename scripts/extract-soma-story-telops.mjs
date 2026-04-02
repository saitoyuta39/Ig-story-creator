/**
 * 颯馬ストーリー投稿画像フォルダ内の JPG/MP4 から Tesseract (jpn+eng) でテキスト抽出し、
 * ルートに 颯馬ストーリー台本抽出.md を出力する。
 */
import { createWorker } from "tesseract.js";
import { readdir, writeFile, unlink } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { execFileSync } from "child_process";
import ffmpegStatic from "ffmpeg-static";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const IMG_DIR = path.join(ROOT, "颯馬ストーリー投稿画像");
const OUT_MD = path.join(ROOT, "颯馬ストーリー台本抽出.md");
const TMP_FRAME = path.join(ROOT, ".ocr-temp-frame.jpg");

function parseName(filename) {
  const m = filename.match(/^(\d{8})-(\d+)\.(jpe?g|mp4)$/i);
  if (!m) return null;
  return { date: m[1], ord: parseInt(m[2], 10), ext: m[3].toLowerCase(), filename };
}

async function extractVideoFrame(videoPath) {
  const ff = ffmpegStatic;
  if (!ff) throw new Error("ffmpeg-static バイナリが見つかりません");
  try {
    await unlink(TMP_FRAME);
  } catch {
    /* ignore */
  }
  execFileSync(
    ff,
    ["-y", "-ss", "0.8", "-i", videoPath, "-vframes", "1", "-q:v", "2", TMP_FRAME],
    { stdio: "ignore" }
  );
  return TMP_FRAME;
}

function formatDateYMD(ymd) {
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
}

async function main() {
  const names = await readdir(IMG_DIR);
  const parsed = [];
  for (const name of names) {
    const p = parseName(name);
    if (p) parsed.push(p);
  }
  parsed.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.ord - b.ord;
  });

  console.error(`対象: ${parsed.length} ファイル`);

  const worker = await createWorker("jpn+eng", 1, {
    logger: (m) => {
      if (m.status === "recognizing text") process.stderr.write(".");
    },
  });

  const results = [];
  let i = 0;
  for (const p of parsed) {
    i += 1;
    process.stderr.write(`\n[${i}/${parsed.length}] ${p.filename} `);
    const full = path.join(IMG_DIR, p.filename);
    let sourcePath = full;
    if (p.ext === "mp4") {
      try {
        sourcePath = await extractVideoFrame(full);
      } catch (e) {
        results.push({ ...p, text: `（動画フレーム抽出失敗: ${e.message}）`, error: true });
        continue;
      }
    }
    const {
      data: { text },
    } = await worker.recognize(sourcePath);
    const cleaned = (text || "").replace(/\r\n/g, "\n").trim();
    results.push({ ...p, text: cleaned || "（テキスト検出なし）" });
  }

  await worker.terminate();
  process.stderr.write("\n");

  const byDate = new Map();
  for (const r of results) {
    if (!byDate.has(r.date)) byDate.set(r.date, []);
    byDate.get(r.date).push(r);
  }
  for (const arr of byDate.values()) {
    arr.sort((a, b) => a.ord - b.ord);
  }

  const lines = [
    "# 颯馬ストーリー テロップ・文字起こし",
    "",
    "出典: `颯馬ストーリー投稿画像/`（ファイル名の `YYYYMMDD-N` は日付とその日の投稿順）。",
    "抽出: Tesseract.js（言語: jpn+eng）。誤認識がある場合は元画像で確認してください。",
    "",
  ];

  for (const date of [...byDate.keys()].sort()) {
    lines.push(`## ${formatDateYMD(date)}`);
    lines.push("");
    for (const r of byDate.get(date)) {
      lines.push(`### 投稿 ${r.ord}（\`${r.filename}\`）`);
      lines.push("");
      lines.push(r.text);
      lines.push("");
    }
  }

  await writeFile(OUT_MD, lines.join("\n"), "utf8");
  console.error(`出力: ${OUT_MD}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
