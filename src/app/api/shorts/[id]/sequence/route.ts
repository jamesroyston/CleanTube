import { NextResponse } from "next/server";

import { decodeRouteToken } from "@/lib/decodeRouteToken";
import { getShortsReelSequence } from "@/lib/youtubeShorts";
import { isValidYoutubeVideoId } from "@/lib/youtubeUrl";

export const maxDuration = 60;

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { id: rawId } = await context.params;
  const id = decodeRouteToken(rawId);
  if (!isValidYoutubeVideoId(id)) {
    return NextResponse.json({ error: "Invalid video id." }, { status: 400 });
  }

  const continuation = new URL(request.url).searchParams.get("continuation") ?? undefined;

  try {
    const page = await getShortsReelSequence({ videoId: id, continuation });
    return NextResponse.json(page);
  } catch (err) {
    console.error("[api/shorts/sequence]", id, err);
    const message =
      err instanceof Error ? err.message : "Shorts could not be loaded.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
