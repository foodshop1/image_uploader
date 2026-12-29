import { list } from "@vercel/blob";

export const dynamic = "force-dynamic";

export async function GET() {
  const { blobs } = await list({ prefix: "frame/history/" });
  blobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
  console.log (blobs);
  return Response.json(blobs.map((b) => ({ url: b.url, uploadedAt: b.uploadedAt })));
}