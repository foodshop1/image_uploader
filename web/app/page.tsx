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
// in the browser first. No cropping or padding here; the server does that.
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);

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
  const [tab, setTab] = useState('upload');
  const [history, setHistory] = useState<{ url: string; uploadedAt: string }[]>([]);

  async function openHistory() {
    setTab('history');
    const res = await fetch("/api/history");
    if (res.ok) setHistory(await res.json());
  }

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
      <button onClick={() => setTab('upload')} disabled={tab === 'upload'}>
        Upload
      </button>
      <button onClick={openHistory} disabled={tab === 'history'}>
        History
      </button>

      {tab === 'upload' && (
        <>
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
              maxWidth: "100%",
              maxHeight: 400,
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
        </>
      )}

      {tab === 'history' && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 16 }}>
          {history.map((h) => (
            <figure key={h.url} style={{ margin: 0 }}>
              <img src={h.url} alt={h.uploadedAt} style={{ width: "100%", borderRadius: 8 }} />
              <figcaption style={{ fontSize: 14 }}>
                {new Date(h.uploadedAt).toLocaleDateString(undefined, { dateStyle: "medium" })}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

    </main>
  );
}
