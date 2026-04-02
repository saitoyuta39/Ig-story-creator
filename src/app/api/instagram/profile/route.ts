import {
  isInstagramGraphEnvConfigured,
  requireInstagramAccessTokenFromEnv,
  requireInstagramBusinessAccountIdFromEnv,
} from "@/lib/instagram-config";
import {
  fetchInstagramProfileViaBusinessDiscovery,
  normalizeInstagramUsername,
} from "@/lib/instagram-fetch";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isInstagramGraphEnvConfigured()) {
    return NextResponse.json(
      {
        error:
          "Instagram Graph API 用の環境変数が未設定です。.env に INSTAGRAM_ACCESS_TOKEN と INSTAGRAM_BUSINESS_ACCOUNT_ID を設定してください。",
        code: "NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const usernameParam =
    request.nextUrl.searchParams.get("username")?.trim() ?? "";
  const targetUsername = normalizeInstagramUsername(usernameParam);
  if (!targetUsername) {
    return NextResponse.json(
      {
        error:
          "分析対象の Instagram ユーザー名を指定してください（プロアカウント・公開）。",
        code: "USERNAME_REQUIRED",
      },
      { status: 400 }
    );
  }

  try {
    const token = requireInstagramAccessTokenFromEnv();
    const ownerId = requireInstagramBusinessAccountIdFromEnv();
    const payload = await fetchInstagramProfileViaBusinessDiscovery(
      token,
      ownerId,
      targetUsername
    );
    return NextResponse.json(payload);
  } catch (e) {
    const message = e instanceof Error ? e.message : "取得に失敗しました";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
