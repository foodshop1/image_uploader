import { put } from "@vercel/blob";
import sharp from "sharp";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const form = await req.formData();

  if (form.get("password") !== process.env.UPLOAD_PASSWORD) {
    return NextResponse.json({ error: "wrong password" }, { status: 401 });
  }

  const file = form.get("image");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "no image" }, { status: 400 });
  }

  // Final size for the display. Baseline (not progressive) JPEG,
  // because the ESP's decoder can't read progressive ones.
  const input = Buffer.from(await file.arrayBuffer());
  // Turn sideways photos upright-long to match the screen, then fit all of it in.
  const { width = 0, height = 0 } = await sharp(input).metadata();
  const jpg = await sharp(input)
    .rotate(width > height ? 90 : 0)
    .resize(240, 320, { fit: "contain", background: "#000" })
    .jpeg({ quality: 85, progressive: false })
    .toBuffer();

  // Same path every time, so "latest" is always this one file.
  await put("frame/latest.jpg", jpg, {
    access: "public",
    contentType: "image/jpeg",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
  });

  return NextResponse.json({ ok: true });
}
