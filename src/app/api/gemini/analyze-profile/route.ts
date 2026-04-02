import { analyzeInstagramProfileWithGemini } from "@/lib/ai";
import type { InstagramPublicProfilePayload } from "@/lib/instagram-fetch";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        error:
          "サーバーに GEMINI_API_KEY が設定されていません。.env.local を確認してください。",
        code: "NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const body = (await request.json()) as {
    payload?: InstagramPublicProfilePayload;
    userNotes?: string;
  };

  if (!body.payload || typeof body.payload !== "object") {
    return NextResponse.json(
      { error: "payload が必要です。" },
      { status: 400 }
    );
  }

  const userNotes =
    typeof body.userNotes === "string" ? body.userNotes : "";

  const profile = await analyzeInstagramProfileWithGemini(
    body.payload,
    userNotes,
    apiKey
  );

  return NextResponse.json({ profile });
}
