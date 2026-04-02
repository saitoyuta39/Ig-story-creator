/**
 * Instagram Graph API（graph.facebook.com）の Business Discovery で
 * 他者の公開プロアカウントをユーザー名から取得する。
 * 送信元となる IG ユーザー ID とアクセストークンは .env で指定する。
 */

import { getFacebookGraphUrl } from "@/lib/instagram-config";

const MAX_POSTS = 6;
const MAX_IMAGE_BYTES = 2_500_000;

/** 投稿ごとのキャプションと、取得できた場合のみサムネ画像 */
export type InstagramPostSnippet = {
  caption: string;
  imageBase64?: string;
  mimeType?: string;
};

export type InstagramPublicProfilePayload = {
  username: string;
  fullName: string;
  biography: string;
  followerCount?: number;
  posts: InstagramPostSnippet[];
};

export function normalizeInstagramUsername(raw: string): string {
  return raw.replace(/^@+/, "").trim().toLowerCase();
}

function isAllowedCdnHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h.endsWith(".cdninstagram.com") ||
    h === "cdninstagram.com" ||
    h.endsWith(".fbcdn.net") ||
    h.endsWith(".instagram.com") ||
    h === "instagram.com"
  );
}

function assertGraphMediaUrl(urlString: string): URL {
  let u: URL;
  try {
    u = new URL(urlString);
  } catch {
    throw new Error("無効な画像URLです");
  }
  if (u.protocol !== "https:") throw new Error("無効な画像URLです");
  if (!isAllowedCdnHost(u.hostname)) {
    throw new Error("許可されていないホストです");
  }
  return u;
}

async function fetchImageAsBase64(imageUrl: string): Promise<{
  base64: string;
  mimeType: string;
} | null> {
  let url: URL;
  try {
    url = assertGraphMediaUrl(imageUrl);
  } catch {
    return null;
  }

  const res = await fetch(url.toString(), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    },
    cache: "no-store",
  });

  if (!res.ok) return null;

  const len = res.headers.get("content-length");
  if (len && Number(len) > MAX_IMAGE_BYTES) return null;

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_IMAGE_BYTES) return null;

  const mimeType =
    res.headers.get("content-type")?.split(";")[0]?.trim() || "image/jpeg";
  const safeMime = mimeType.startsWith("image/") ? mimeType : "image/jpeg";

  return {
    base64: buf.toString("base64"),
    mimeType: safeMime,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function graphErrorMessage(json: any): string {
  const m = json?.error?.message;
  return typeof m === "string" ? m : "Instagram Graph API エラー";
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mediaCaption(m: any): string {
  return String(m?.caption ?? "").trim();
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function pickDisplayUrlForMedia(m: any): string | null {
  const t = String(m?.media_type ?? "").toUpperCase();
  const mediaUrl = m?.media_url;
  const thumb = m?.thumbnail_url;

  if (
    t === "IMAGE" &&
    typeof mediaUrl === "string" &&
    mediaUrl.startsWith("https://")
  ) {
    return mediaUrl;
  }
  if (t === "VIDEO" && typeof thumb === "string" && thumb.startsWith("https://")) {
    return thumb;
  }
  if (t === "CAROUSEL_ALBUM") {
    const children = m?.children?.data;
    if (Array.isArray(children) && children.length > 0) {
      for (const c of children) {
        const ct = String(c?.media_type ?? "").toUpperCase();
        if (ct === "IMAGE" && typeof c?.media_url === "string") return c.media_url;
        if (typeof c?.thumbnail_url === "string") return c.thumbnail_url;
        if (typeof c?.media_url === "string") return c.media_url;
      }
    }
    if (typeof thumb === "string" && thumb.startsWith("https://")) return thumb;
    if (typeof mediaUrl === "string" && mediaUrl.startsWith("https://")) return mediaUrl;
  }
  if (typeof thumb === "string" && thumb.startsWith("https://")) return thumb;
  if (typeof mediaUrl === "string" && mediaUrl.startsWith("https://")) return mediaUrl;
  return null;
}

/**
 * Business Discovery: 送信元 IG ユーザー ID とトークンで、対象ユーザー名の公開プロアカウントを取得する。
 */
export async function fetchInstagramProfileViaBusinessDiscovery(
  accessToken: string,
  ownerIgBusinessAccountId: string,
  targetUsernameRaw: string
): Promise<InstagramPublicProfilePayload> {
  const targetUsername = normalizeInstagramUsername(targetUsernameRaw);
  if (!targetUsername || !/^[a-z0-9._]+$/.test(targetUsername)) {
    throw new Error(
      "ユーザー名は英数字・ピリオド・アンダースコアのみ入力してください（@は不要です）。"
    );
  }

  const ownerId = ownerIgBusinessAccountId.trim().replace(/\s+/g, "");
  const token = accessToken.trim();
  if (!ownerId || !token) {
    throw new Error("送信元アカウント ID またはアクセストークンが空です。");
  }

  const bdFields = [
    `business_discovery.username(${targetUsername}){`,
    "username,name,biography,followers_count,media_count,",
    "media.limit(25){caption,media_type,media_url,thumbnail_url}",
    "}",
  ].join("");

  const url = `${getFacebookGraphUrl(`/${ownerId}`)}?fields=${encodeURIComponent(bdFields)}&access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url, { cache: "no-store" });
  const json = await res.json();

  if (!res.ok) {
    throw new Error(graphErrorMessage(json));
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const bd = (json as any)?.business_discovery;
  if (!bd || typeof bd !== "object") {
    throw new Error(
      "対象アカウントを取得できませんでした。公開のプロアカウント（ビジネス／クリエイター）か、ユーザー名が正しいか確認してください。"
    );
  }

  const username = String(bd.username ?? targetUsername).trim();
  const fullName = String(bd.name ?? "").trim();
  const biography = String(bd.biography ?? "").trim();
  const followerCount =
    typeof bd.followers_count === "number" ? bd.followers_count : undefined;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mediaData: any[] = Array.isArray(bd.media?.data) ? bd.media.data : [];

  const posts: InstagramPostSnippet[] = [];
  for (let i = 0; i < mediaData.length && posts.length < MAX_POSTS; i++) {
    const m = mediaData[i];
    const caption = mediaCaption(m);
    const imgUrl = pickDisplayUrlForMedia(m);
    let imageBase64: string | undefined;
    let mimeType: string | undefined;
    if (imgUrl) {
      const img = await fetchImageAsBase64(imgUrl);
      if (img) {
        imageBase64 = img.base64;
        mimeType = img.mimeType;
      }
    }
    posts.push({ caption, imageBase64, mimeType });
  }

  if (!username) {
    throw new Error("プロフィールのユーザー名を取得できませんでした。");
  }

  return {
    username,
    fullName,
    biography,
    followerCount,
    posts,
  };
}
