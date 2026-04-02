const rawVer = process.env.INSTAGRAM_GRAPH_API_VERSION?.trim();

/** Meta Graph API バージョン（Facebook・Instagram Graph 共通） */
export const INSTAGRAM_GRAPH_VERSION = rawVer
  ? rawVer.startsWith("v")
    ? rawVer
    : `v${rawVer}`
  : "v21.0";

export const FACEBOOK_GRAPH_BASE = "https://graph.facebook.com";

export function getFacebookGraphUrl(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${FACEBOOK_GRAPH_BASE}/${INSTAGRAM_GRAPH_VERSION}${p}`;
}

/**
 * Business Discovery 用の認証情報が .env に揃っているか。
 * （自分のプロアカウントの IG ユーザー ID ＋ Graph API 用アクセストークン）
 */
export function isInstagramGraphEnvConfigured(): boolean {
  return Boolean(
    process.env.INSTAGRAM_ACCESS_TOKEN?.trim() &&
      process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID?.trim()
  );
}

export function requireInstagramAccessTokenFromEnv(): string {
  const t = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  if (!t) {
    throw new Error("環境変数 INSTAGRAM_ACCESS_TOKEN が未設定です。");
  }
  return t;
}

export function requireInstagramBusinessAccountIdFromEnv(): string {
  const id = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID?.trim();
  if (!id) {
    throw new Error("環境変数 INSTAGRAM_BUSINESS_ACCOUNT_ID が未設定です。");
  }
  return id;
}
