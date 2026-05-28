"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import api from "@/lib/api";

interface Video {
  id: string; title: string; thumbnail_url: string;
  views: number; username: string; created_at: string; status: string;
}

export default function HomePage() {
  const { data: videos, isLoading } = useQuery<Video[]>({
    queryKey: ["videos"],
    queryFn: () => api.get("/videos").then((r) => r.data),
  });

  if (isLoading) return (
    <div className="p-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="animate-pulse">
          <div className="bg-zinc-200 dark:bg-zinc-800 rounded-xl aspect-video mb-2" />
          <div className="bg-zinc-200 dark:bg-zinc-800 h-4 rounded w-3/4 mb-1" />
          <div className="bg-zinc-200 dark:bg-zinc-800 h-3 rounded w-1/2" />
        </div>
      ))}
    </div>
  );

  if (!videos?.length) return (
    <div className="flex flex-col items-center justify-center h-96 text-zinc-500">
      <p className="text-5xl mb-4">🎬</p>
      <p className="text-lg">No videos yet.</p>
      <Link href="/upload" className="mt-4 text-red-600 hover:underline">Upload the first one!</Link>
    </div>
  );

  return (
    <div className="p-6 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
      {videos.map((video) => (
        <Link key={video.id} href={`/watch/${video.id}`} className="group">
          <div className="relative aspect-video rounded-xl overflow-hidden bg-zinc-200 dark:bg-zinc-800">
            {video.thumbnail_url ? (
              <img src={video.thumbnail_url} alt={video.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-4xl">🎥</div>
            )}
          </div>
          <div className="mt-2 px-1">
            <p className="font-medium text-sm line-clamp-2 leading-snug">{video.title}</p>
            <p className="text-xs text-zinc-500 mt-1">
              {video.username} · {video.views} views
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}
