"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/store";

export default function WatchPage({ params }: { params: { id: string } }) {
  const { user } = useAuthStore();
  const qc = useQueryClient();
  const [comment, setComment] = useState("");

  const { data: video, isLoading } = useQuery({
    queryKey: ["video", params.id],
    queryFn: () => api.get(`/videos/${params.id}`).then(r => r.data),
  });

  const { data: comments } = useQuery({
    queryKey: ["comments", params.id],
    queryFn: () => api.get(`/videos/${params.id}/comments`).then(r => r.data),
  });

  const likeMutation = useMutation({
    mutationFn: () => api.post(`/videos/${params.id}/like`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["video", params.id] }),
  });

  const commentMutation = useMutation({
    mutationFn: (content: string) => api.post(`/videos/${params.id}/comments`, { content }),
    onSuccess: () => {
      setComment("");
      qc.invalidateQueries({ queryKey: ["comments", params.id] });
    },
  });

  if (isLoading) return <div className="p-6 text-center">Loading...</div>;
  if (!video) return <div className="p-6 text-center text-red-500">Video not found</div>;

  return (
    <div className="max-w-5xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left: player + info */}
      <div className="lg:col-span-2">
        {/* Video player */}
        <div className="aspect-video bg-black rounded-xl overflow-hidden">
          {video.status === "ready" && video.hls_url ? (
            <HLSPlayer src={video.hls_url} />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-white gap-2">
              <div className="animate-spin text-3xl">⚙️</div>
              <p className="text-sm">Video is still processing...</p>
              <p className="text-xs text-zinc-400">Check back in a minute</p>
            </div>
          )}
        </div>

        {/* Video info */}
        <div className="mt-4">
          <h1 className="text-xl font-bold">{video.title}</h1>
          <div className="flex items-center justify-between mt-2 flex-wrap gap-2">
            <div className="text-sm text-zinc-500">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">{video.username}</span>
              {" · "}{video.views} views
            </div>
            <button
              onClick={() => likeMutation.mutate()}
              disabled={!user}
              className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-sm font-medium disabled:opacity-50"
            >
              👍 {video.like_count || 0}
            </button>
          </div>
          {video.description && (
            <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-800 p-3 rounded-xl">
              {video.description}
            </p>
          )}
        </div>

        {/* Comments */}
        <div className="mt-6">
          <h2 className="font-semibold mb-3">{video.comment_count || 0} Comments</h2>

          {user && (
            <div className="flex gap-2 mb-4">
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Add a comment..."
                className="flex-1 px-4 py-2 rounded-full border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-sm outline-none focus:ring-2 focus:ring-red-500"
              />
              <button
                onClick={() => comment.trim() && commentMutation.mutate(comment)}
                className="px-4 py-2 bg-red-600 text-white rounded-full text-sm hover:bg-red-700"
              >
                Post
              </button>
            </div>
          )}

          <div className="space-y-3">
            {comments?.map((c: any) => (
              <div key={c.id} className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center text-sm font-bold shrink-0">
                  {c.username[0].toUpperCase()}
                </div>
                <div>
                  <span className="text-sm font-medium">{c.username} </span>
                  <span className="text-sm text-zinc-600 dark:text-zinc-400">{c.content}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: video status info */}
      <div className="lg:col-span-1">
        <div className="bg-zinc-50 dark:bg-zinc-800 rounded-xl p-4">
          <p className="text-sm font-medium mb-2">Video Status</p>
          <span className={`text-xs px-2 py-1 rounded-full ${
            video.status === "ready" ? "bg-green-100 text-green-700"
            : video.status === "failed" ? "bg-red-100 text-red-700"
            : "bg-yellow-100 text-yellow-700"
          }`}>
            {video.status}
          </span>
          {video.status === "processing" && (
            <p className="text-xs text-zinc-500 mt-2">
              FFmpeg is transcoding your video to 360p, 720p and 1080p HLS streams.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// HLS video player using Video.js
function HLSPlayer({ src }: { src: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    // Use native HLS if supported (Safari), fallback to MSE
    if (ref.current.canPlayType("application/vnd.apple.mpegurl")) {
      ref.current.src = src;
    } else {
      // For Chrome/Firefox — they need hls.js (add in Phase 2)
      ref.current.src = src;
    }
  }, [src]);

  return (
    <video
      ref={ref}
      controls
      className="w-full h-full"
      playsInline
    />
  );
}
