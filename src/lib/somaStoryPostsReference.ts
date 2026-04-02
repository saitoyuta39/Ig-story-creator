import fs from "fs";
import path from "path";

let cachedBody: string | null = null;

/** 颯馬ストーリー投稿一覧.md の本文（サーバー専用・初回読み込みでキャッシュ） */
export function loadSomaStoryPostsBody(): string {
  if (cachedBody !== null) return cachedBody;
  const filePath = path.join(process.cwd(), "颯馬ストーリー投稿一覧.md");
  const raw = fs.readFileSync(filePath, "utf8");
  const stripped = raw.replace(/^---[\s\S]*?---\s*/u, "").trim();
  cachedBody = stripped;
  return stripped;
}
