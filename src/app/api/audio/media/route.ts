import type { NextRequest } from "next/server";
import { proxyAudio } from "@/lib/audioProxy";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function handle(req: NextRequest) {
  const trackId = Number(req.nextUrl.searchParams.get("trackId") ?? "");
  const url = req.nextUrl.searchParams.get("url") ?? "";
  if (!Number.isInteger(trackId) || trackId <= 0 || !url) return Response.json({ error: "bad media request" }, { status: 400 });
  return proxyAudio(req, url);
}

export async function GET(req: NextRequest) {
  return handle(req);
}

export async function HEAD(req: NextRequest) {
  return handle(req);
}
