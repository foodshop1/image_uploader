"use client";

import { useState } from "react";

// Most browsers can't open iPhone HEIC photos, so convert them to JPEG.
async function toReadable(file: File): Promise<File> {
  const { heicTo, isHeic } = await import("heic-to");
  if (!(await isHeic(file))) return file;
  const jpg = await heicTo({ blob: file, type: "image/jpeg", quality: 0.9 });
  return new File([jpg], "photo.jpg", { type: "image/jpeg" });
}

// Phone photos are often over Vercel's 4.5 MB request limit, so shrink
// in the browser first. Keeps the whole photo, with black bars if needed.
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const W = 640;
  const H = 960;
  const scale = Math.min(W / bmp.width, H / bmp.height);
  const w = bmp.width * scale;
  const h = bmp.height * scale;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "black";
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);

  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("could not read image"))),
      "image/jpeg",
      0.9
    )
  );
}

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function pick(picked: File | undefined) {
    setFile(null);
    setStatus("");
    if (!picked) return;
    setStatus("Reading photo...");
    try {
      setFile(await toReadable(picked));
      setStatus("");
    } catch {
      setStatus("Could not read that image.");
    }
  }

  async function send() {
    if (!file) return;
    setBusy(true);
    setStatus("Uploading...");
    try {
      const small = await shrink(file);
      const form = new FormData();
      form.append("password", password);
      form.append("image", small, "photo.jpg");

      const res = await fetch("/api/upload", { method: "POST", body: form });
      if (res.ok) {
        setStatus("Done. The frame updates within a few minutes.");
      } else if (res.status === 401) {
        setStatus("Wrong password.");
      } else {
        setStatus("Upload failed.");
      }
    } catch {
      setStatus("Could not read that image.");
    }
    setBusy(false);
  }

  return (
    <main>
      <h1>Photo frame</h1>

      <input
        type="file"
        accept="image/*,.heic,.heif"
        onChange={(e) => pick(e.target.files?.[0])}
      />

      {file && (
        <p>
          <img
            src={URL.createObjectURL(file)}
            alt="preview"
            style={{
              width: "100%",
              aspectRatio: "2 / 3",
              objectFit: "contain",
              background: "black",
              borderRadius: 8,
            }}
          />
        </p>
      )}

      <p>
        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ width: "100%", padding: 8 }}
        />
      </p>

      <button onClick={send} disabled={!file || !password || busy} style={{ padding: "8px 16px" }}>
        Send to frame
      </button>

      <p>{status}</p>
    </main>
  );
}
