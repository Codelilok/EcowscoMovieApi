import { Link, useLocation } from "wouter";
import { Search, Film, Tv, PlayCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useDebounce } from "@/hooks/use-debounce";
import { useEffect } from "react";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useLocation();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 500);

  useEffect(() => {
    if (debouncedSearch) {
      if (!location.startsWith("/search")) {
        setLocation(`/search?keyword=${encodeURIComponent(debouncedSearch)}`);
      } else {
        const url = new URL(window.location.href);
        url.searchParams.set("keyword", debouncedSearch);
        setLocation(url.pathname + url.search);
      }
    }
  }, [debouncedSearch]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      <header className="sticky top-0 z-50 w-full border-b border-border/40 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 text-primary font-bold text-xl tracking-tight">
              <PlayCircle className="h-6 w-6" />
              <span>MovieBox</span>
            </Link>
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-muted-foreground">
              <Link href="/" className={`transition-colors hover:text-foreground ${location === "/" ? "text-foreground" : ""}`}>
                Home
              </Link>
              <Link href="/search?subjectType=1" className={`transition-colors hover:text-foreground ${location.includes("subjectType=1") ? "text-foreground" : ""}`}>
                Movies
              </Link>
              <Link href="/search?subjectType=2" className={`transition-colors hover:text-foreground ${location.includes("subjectType=2") ? "text-foreground" : ""}`}>
                TV Series
              </Link>
            </nav>
          </div>
          <div className="flex flex-1 items-center justify-end max-w-sm">
            <div className="relative w-full">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search catalog..."
                className="w-full bg-muted/50 border-none pl-9 focus-visible:ring-1 focus-visible:ring-primary"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && search) {
                    setLocation(`/search?keyword=${encodeURIComponent(search)}`);
                  }
                }}
              />
            </div>
          </div>
        </div>
      </header>
      <main className="flex-1 flex flex-col relative">
        {children}
      </main>
      <footer className="border-t border-border/40 py-8 md:py-12 mt-auto bg-card">
        <div className="container mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <PlayCircle className="h-5 w-5 text-primary" />
            <span className="font-semibold text-foreground">MovieBox</span>
          </div>
          <p>Unofficial MovieBox provider client. For educational purposes.</p>
        </div>
      </footer>
    </div>
  );
}
