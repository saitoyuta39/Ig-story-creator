import fs from "fs";
import path from "path";

let cachedBody: string | null = null;

/** story-launch-advice.md から YAML frontmatter を除いた本文（サーバー専用・初回読み込みでキャッシュ） */
export function loadStoryLaunchAdviceBody(): string {
  if (cachedBody !== null) return cachedBody;
  const filePath = path.join(process.cwd(), "story-launch-advice.md");
  const raw = fs.readFileSync(filePath, "utf8");
  const stripped = raw.replace(/^---[\s\S]*?---\s*/u, "").trim();
  cachedBody = stripped;
  return stripped;
}
