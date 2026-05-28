"use client";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import api from "@/lib/api";

export default function SearchPage() {
  const params = useSearchParams();
  const q = params.get("q") || "";

  const { data: results, isLoading } = useQuery({
    queryKey: ["search", q],
    queryFn: () => api.get(`/videos/search?q=${encodeURIComponent(q)}`).then(r => r.data),
    enabled: !!q,
  });

  return (
    <div className="max-w-4xl mx-auto p-6">
      <h1 className="text-xl font-semibold mb-6">
        {q ? `Results for "${q}"` : "Search for videos"}
      </h1>

      {isLoading && <p className="text-zinc-500">Searching...</p>}

      {results?.length === 0 && (
        <p className="text-zinc-500">No videos found for "{q}"</p>
      )}

      <div className="space-y-4">
        {results?.map((video: any) => (
          <Link key={video.id} href={`/watch/${video.id}`} className="flex gap-4 group">
            <div className="w-40 aspect-video rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-800 shrink-0">
              {video.thumbnail_url
                ? <img src={video.thumbnail_url} alt={video.title} className="w-full h-full object-cover" />
                : <div className="w-full h-full flex items-center justify-center text-2xl">🎥</div>
              }
            </div>
            <div>
              <p className="font-medium group-hover:text-red-600">{video.title}</p>
              <p className="text-sm text-zinc-500 mt-1">{video.username} · {video.views} views</p>
              {video.description && (
                <p className="text-sm text-zinc-500 mt-1 line-clamp-2">{video.description}</p>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
