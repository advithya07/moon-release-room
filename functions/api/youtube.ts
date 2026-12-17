import { fetchYouTubeWatchMetadata } from "../lib/youtubeWatchParser";

export const onRequestGet = async ({ request }: { request: Request }): Promise<Response> => {
  const url = new URL(request.url);
  const rawId = url.searchParams.get("id")?.trim() || "";
  if (!/^[a-zA-Z0-9_-]{11}$/.test(rawId)) {
    return new Response(JSON.stringify({ error: "Invalid YouTube video id" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const meta = await fetchYouTubeWatchMetadata(rawId);
  if (!meta) {
    return new Response(JSON.stringify({ error: "Metadata unavailable" }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(JSON.stringify(meta), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
};
