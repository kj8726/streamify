"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";

export default function UploadPage() {
  const { user } = useAuthStore();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({ title: "", description: "" });
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  if (!user) return (
    <div className="flex items-center justify-center h-96">
      <p className="text-zinc-500">Please <a href="/login" className="text-red-600">sign in</a> to upload.</p>
    </div>
  );

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !form.title) return;

    setUploading(true);
    setError("");

    const data = new FormData();
    data.append("video", file);
    data.append("title", form.title);
    data.append("description", form.description);

    try {
      await api.post("/videos/upload", data, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (e) => {
          setProgress(Math.round((e.loaded * 100) / (e.total || 1)));
        },
      });
      router.push("/");
    } catch (err: any) {
      setError(err.response?.data?.error || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-6">Upload Video</h1>

      {error && <p className="text-red-500 text-sm mb-4 p-3 bg-red-50 dark:bg-red-950 rounded-lg">{error}</p>}

      <form onSubmit={handleUpload} className="space-y-5">
        {/* File drop zone */}
        <div
          onClick={() => fileRef.current?.click()}
          className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-xl p-10 text-center cursor-pointer hover:border-red-400 transition-colors"
        >
          {file ? (
            <p className="text-green-600 font-medium">✓ {file.name} ({(file.size / 1024 / 1024).toFixed(1)} MB)</p>
          ) : (
            <>
              <p className="text-4xl mb-2">🎬</p>
              <p className="font-medium">Click to select a video</p>
              <p className="text-sm text-zinc-500 mt-1">MP4, WebM — up to 500MB</p>
            </>
          )}
          <input
            ref={fileRef} type="file" accept="video/*" className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </div>

        <input
          placeholder="Title *" required
          value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
          className="w-full px-4 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 outline-none focus:ring-2 focus:ring-red-500 text-sm"
        />

        <textarea
          placeholder="Description"
          rows={3}
          value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="w-full px-4 py-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 outline-none focus:ring-2 focus:ring-red-500 text-sm resize-none"
        />

        {uploading && (
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span>Uploading...</span>
              <span>{progress}%</span>
            </div>
            <div className="w-full bg-zinc-200 dark:bg-zinc-700 rounded-full h-2">
              <div className="bg-red-600 h-2 rounded-full transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        <button
          type="submit" disabled={!file || !form.title || uploading}
          className="w-full py-3 bg-red-600 hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg font-medium"
        >
          {uploading ? `Uploading ${progress}%...` : "Upload Video"}
        </button>
      </form>

      {uploading && (
        <p className="mt-4 text-sm text-zinc-500 text-center">
          After upload, transcoding will run in the background (1–3 min).
        </p>
      )}
    </div>
  );
}
