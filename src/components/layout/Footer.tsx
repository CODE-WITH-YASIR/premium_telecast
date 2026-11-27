import Link from "next/link";
import { Radio, Sparkles, Tv, Baby, ListVideo, Heart } from "lucide-react";

const FOOTER_LINKS = [
  { href: "/tamil", label: "Tamil TV", icon: Sparkles },
  { href: "/english", label: "English TV", icon: Tv },
  { href: "/tamil-movies", label: "Tamil Movies", icon: Tv },
  { href: "/english-movies", label: "English Movies", icon: Tv },
  { href: "/tamil-kids", label: "Tamil Kids", icon: Baby },
  { href: "/english-kids", label: "English Kids", icon: Baby },
  { href: "/guide", label: "Guide", icon: ListVideo },
  { href: "/favorites", label: "Favorites", icon: Heart },
];

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-400/10 bg-[#070a12]/90 backdrop-blur-xl pb-24 lg:pb-10">
      <div className="mx-auto flex max-w-[1680px] flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-cyan-400/20 via-indigo-500/20 to-cyan-400/10 border border-cyan-400/30 shadow-md shadow-cyan-500/10">
            <Radio className="h-4 w-4 text-cyan-300" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-black tracking-tight text-white">
              NIYAN{" "}
              <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-indigo-400 bg-clip-text text-transparent">
                LIVE STREAM
              </span>
            </p>
            <p className="text-[11px] text-slate-400">
              Obsidian Aurora Adaptive HLS · Public IPTV Broadcasts
            </p>
          </div>
        </div>

        <nav className="flex flex-wrap items-center gap-2 sm:gap-3" aria-label="Footer navigation">
          {FOOTER_LINKS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-400/15 bg-slate-900/50 px-3.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-400/40 hover:bg-cyan-400/10 hover:text-white"
            >
              <Icon className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
