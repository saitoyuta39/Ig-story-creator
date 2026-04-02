import { NextResponse } from "next/server";

export function GET() {
  const ok = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  return NextResponse.json({ configured: ok });
}
