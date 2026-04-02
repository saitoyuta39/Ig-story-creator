import { aiEditSlide } from "@/lib/ai";
import type { StorySlide } from "@/types";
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
    slide?: StorySlide;
    instruction?: string;
  };

  if (!body.slide || typeof body.slide !== "object") {
    return NextResponse.json({ error: "slide が必要です。" }, { status: 400 });
  }
  const instruction =
    typeof body.instruction === "string" ? body.instruction : "";
  if (!instruction.trim()) {
    return NextResponse.json({ error: "instruction が必要です。" }, { status: 400 });
  }

  const slide = await aiEditSlide(body.slide, instruction.trim(), apiKey);
  return NextResponse.json({ slide });
}
