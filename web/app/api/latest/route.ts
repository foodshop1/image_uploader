import { head } from "@vercel/blob";

export const dynamic = "force-dynamic";

// The ESP calls this. If it already has the newest image it sends the
// ETag back in If-None-Match and we answer 304 with no body.
export async function GET(req: Request) {
  let meta;
  try {
    meta = await head("frame/latest.jpg");
  } catch {
    return new Response("no image yet", { status: 404 });
  }

  const stamp = meta.uploadedAt.getTime();
  const etag = `"${stamp}"`;

  if (req.headers.get("if-none-match") === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag } });
  }

  // ?v= makes sure the blob CDN doesn't hand back an old copy
  const r = await fetch(`${meta.url}?v=${stamp}`, { cache: "no-store" });
  const bytes = await r.arrayBuffer();

  return new Response(bytes, {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(bytes.byteLength),
      ETag: etag,
      "Cache-Control": "no-cache",
    },
  });
}
