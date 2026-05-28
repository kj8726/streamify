"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuthStore } from "@/lib/store";

export default function Navbar() {
  const { user, logout } = useAuthStore();
  const router = useRouter();
  const [search, setSearch] = useState("");

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (search.trim()) router.push(`/search?q=${encodeURIComponent(search)}`);
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-white dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 h-16 flex items-center px-4 gap-4">
      {/* Logo */}
      <Link href="/" className="font-bold text-xl text-red-600 shrink-0">
        ▶ Streamify
      </Link>

      {/* Search bar */}
      <form onSubmit={handleSearch} className="flex flex-1 max-w-xl mx-auto">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search videos..."
          className="flex-1 px-4 py-2 rounded-l-full border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 outline-none text-sm"
        />
        <button
          type="submit"
          className="px-4 py-2 rounded-r-full bg-zinc-100 dark:bg-zinc-700 border border-l-0 border-zinc-300 dark:border-zinc-600 hover:bg-zinc-200 dark:hover:bg-zinc-600"
        >
          🔍
        </button>
      </form>

      {/* Auth buttons */}
      <div className="flex items-center gap-3 shrink-0">
        {user ? (
          <>
            <Link
              href="/upload"
              className="text-sm px-3 py-1.5 bg-zinc-100 dark:bg-zinc-800 rounded-full hover:bg-zinc-200 dark:hover:bg-zinc-700"
            >
              + Upload
            </Link>
            <span className="text-sm font-medium">{user.username}</span>
            <button
              onClick={() => { logout(); router.push("/"); }}
              className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-white"
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <Link href="/login" className="text-sm hover:text-red-600">Sign in</Link>
            <Link
              href="/register"
              className="text-sm px-3 py-1.5 bg-red-600 text-white rounded-full hover:bg-red-700"
            >
              Register
            </Link>
          </>
        )}
      </div>
    </nav>
  );
}
