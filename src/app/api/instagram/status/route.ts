import { isInstagramGraphEnvConfigured } from "@/lib/instagram-config";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** クライアント向け: .env に Business Discovery 用の認証情報があるか */
export async function GET() {
  return NextResponse.json({
    configured: isInstagramGraphEnvConfigured(),
  });
}
