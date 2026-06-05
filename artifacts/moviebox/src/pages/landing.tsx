import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Activity,
  Check,
  ChevronRight,
  Clapperboard,
  Code2,
  Copy,
  Database,
  Download,
  Film,
  Flame,
  Globe,
  Layers,
  ListOrdered,
  PlayCircle,
  Search,
  Server,
  Sparkles,
  Tv,
  Zap,
} from "lucide-react";

type ParamSpec = {
  name: string;
  required?: boolean;
  type: string;
  description: string;
  defaultValue?: string;
  placeholder?: string;
  example?: string;
};

type Endpoint = {
  id: string;
  method: "GET";
  path: string;
  title: string;
  shortLabel: string;
  description: string;
  icon: typeof Film;
  tag: string;
  accent: string;
  params: ParamSpec[];
  example: string;
};

const API_BASE = (() => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  return `${base}/api`;
})();

function toAbsolute(pathOrUrl: string) {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "";
  return `${origin}${pathOrUrl}`;
}

const ENDPOINTS: Endpoint[] = [
  {
    id: "homepage",
    method: "GET",
    path: "/api/homepage",
    title: "Homepage feed",
    shortLabel: "Homepage",
    description:
      "Curated banners, rails and platform metadata used to power a movie discovery home screen.",
    icon: Layers,
    tag: "catalog",
    accent: "#3b82f6",
    params: [],
    example: `${API_BASE}/homepage`,
  },
  {
    id: "search",
    method: "GET",
    path: "/api/search",
    title: "Search the catalog",
    shortLabel: "Search",
    description:
      "Search across movies, TV series, anime, music, and education titles with pagination.",
    icon: Search,
    tag: "search",
    accent: "#8b5cf6",
    params: [
      {
        name: "keyword",
        required: true,
        type: "string",
        description: "Search query",
        example: "avatar",
        placeholder: "avatar",
      },
      {
        name: "page",
        type: "integer",
        description: "Page number (≥ 1)",
        defaultValue: "1",
      },
      {
        name: "perPage",
        type: "integer",
        description: "Results per page (1–60)",
        defaultValue: "12",
      },
      {
        name: "subjectType",
        type: "integer",
        description: "0 = All, 1 = Movies, 2 = TV Series, 3 = Music, 4 = Anime, 6 = Education",
        defaultValue: "0",
      },
    ],
    example: `${API_BASE}/search?keyword=avatar&perPage=12`,
  },
  {
    id: "detail",
    method: "GET",
    path: "/api/detail",
    title: "Title details",
    shortLabel: "Detail",
    description:
      "Full metadata for a title — synopsis, cast, seasons, episodes, related titles.",
    icon: Film,
    tag: "detail",
    accent: "#f59e0b",
    params: [
      {
        name: "subjectId",
        required: true,
        type: "string",
        description: "ID of the movie / series (from /homepage or /search).",
        example: "5154075108704669480",
      },
    ],
    example: `${API_BASE}/detail?subjectId=5154075108704669480`,
  },
  {
    id: "download",
    method: "GET",
    path: "/api/download",
    title: "Stream & Download",
    shortLabel: "Download",
    description:
      "All available MP4 qualities (360p–1080p), each with a download_url and stream_url, plus a subtitles array of .srt tracks.",
    icon: Download,
    tag: "download",
    accent: "#10b981",
    params: [
      {
        name: "subjectId",
        required: true,
        type: "string",
        description: "ID of the movie / series",
        example: "5154075108704669480",
      },
      {
        name: "season",
        type: "integer",
        description: "Season number (TV). 0 for movies.",
        defaultValue: "0",
      },
      {
        name: "episode",
        type: "integer",
        description: "Episode number (TV). 0 for movies.",
        defaultValue: "0",
      },
    ],
    example: `${API_BASE}/download?subjectId=5154075108704669480`,
  },
  {
    id: "trending",
    method: "GET",
    path: "/api/trending",
    title: "Trending titles",
    shortLabel: "Trending",
    description:
      "What's trending right now — a paginated list of titles with cover art, ratings, and metadata.",
    icon: Flame,
    tag: "trending",
    accent: "#f43f5e",
    params: [
      {
        name: "page",
        type: "integer",
        description: "Page number (≥ 1)",
        defaultValue: "1",
      },
      {
        name: "perPage",
        type: "integer",
        description: "Results per page (1–60)",
        defaultValue: "12",
      },
      {
        name: "subjectType",
        type: "integer",
        description: "0 = All, 1 = Movies, 2 = TV Series, 3 = Music, 4 = Anime, 6 = Education",
        defaultValue: "0",
      },
    ],
    example: `${API_BASE}/trending?perPage=12`,
  },
  {
    id: "ranking",
    method: "GET",
    path: "/api/ranking",
    title: "Ranked catalog",
    shortLabel: "Ranking",
    description:
      "Browse the catalog ranked by hottest, newest, highest-rated, most-viewed, or most-downloaded. Scope by content type with subjectType.",
    icon: ListOrdered,
    tag: "ranking",
    accent: "#f97316",
    params: [
      {
        name: "sort",
        type: "string",
        description: "hot | new | rate | view | download",
        defaultValue: "hot",
        placeholder: "hot",
      },
      {
        name: "subjectType",
        type: "integer",
        description: "0 = All, 1 = Movies, 2 = TV Series, 3 = Music, 4 = Anime, 6 = Education",
        defaultValue: "0",
      },
      {
        name: "page",
        type: "integer",
        description: "Page number (≥ 1)",
        defaultValue: "1",
      },
      {
        name: "perPage",
        type: "integer",
        description: "Results per page (1–60)",
        defaultValue: "12",
      },
    ],
    example: `${API_BASE}/ranking?sort=hot&perPage=12`,
  },
  {
    id: "recommend",
    method: "GET",
    path: "/api/recommend",
    title: "Recommendations",
    shortLabel: "Recommend",
    description:
      "Titles similar to a given movie or series. Pass a subjectId to receive a curated list of related recommendations.",
    icon: Sparkles,
    tag: "recommend",
    accent: "#06b6d4",
    params: [
      {
        name: "subjectId",
        required: true,
        type: "string",
        description: "ID of the title (from /search or /detail)",
        example: "5154075108704669480",
      },
      {
        name: "page",
        type: "integer",
        description: "Page number (≥ 1)",
        defaultValue: "1",
      },
      {
        name: "perPage",
        type: "integer",
        description: "Results per page (1–60)",
        defaultValue: "12",
      },
    ],
    example: `${API_BASE}/recommend?subjectId=5154075108704669480`,
  },
];

function CopyButton({ value, label = "Copy" }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch { /* noop */ }
      }}
      data-testid={`button-copy-${label.toLowerCase().replace(/\s+/g, "-")}`}
    >
      {copied ? <><Check className="size-3.5" />Copied</> : <><Copy className="size-3.5" />{label}</>}
    </Button>
  );
}

function CopyIconButton({ value, testId }: { value: string; testId: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-7 text-muted-foreground hover:text-foreground"
      title={copied ? "Copied" : "Copy"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch { /* noop */ }
      }}
      data-testid={testId}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </Button>
  );
}

function Terminal({
  code,
  lang = "js",
  testId,
}: {
  code: string;
  lang?: string;
  testId: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <div className="flex items-center gap-1.5 border-b border-border bg-muted px-4 py-2.5">
        <span className="size-3 rounded-full bg-red-500/70" />
        <span className="size-3 rounded-full bg-yellow-500/70" />
        <span className="size-3 rounded-full bg-green-500/70" />
        <span className="ml-3 flex-1 font-mono text-[11px] text-muted-foreground">{lang}</span>
        <CopyIconButton value={code} testId={testId} />
      </div>
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words bg-card p-4 font-mono text-xs leading-relaxed text-foreground/90">
        {code}
      </pre>
    </div>
  );
}

function MethodPill({ method }: { method: string }) {
  return (
    <span className="inline-flex items-center rounded px-2 py-0.5 font-mono text-[11px] font-bold text-emerald-400 ring-1 ring-emerald-500/30 bg-emerald-500/10">
      {method}
    </span>
  );
}

function buildUrl(endpoint: Endpoint, values: Record<string, string>) {
  const usp = new URLSearchParams();
  for (const p of endpoint.params) {
    const v = values[p.name];
    if (v !== undefined && v !== "") usp.append(p.name, v);
  }
  const qs = usp.toString();
  const base = `${API_BASE}${endpoint.path.replace("/api", "")}`;
  return qs ? `${base}?${qs}` : base;
}

function EndpointCard({ endpoint }: { endpoint: Endpoint }) {
  const initial = useMemo(() => {
    const acc: Record<string, string> = {};
    for (const p of endpoint.params) {
      acc[p.name] = p.defaultValue ?? p.example ?? "";
    }
    return acc;
  }, [endpoint]);

  const [values, setValues] = useState<Record<string, string>>(initial);
  const [response, setResponse] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const [latency, setLatency] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const url = buildUrl(endpoint, values);
  const Icon = endpoint.icon;

  const tryIt = async () => {
    setLoading(true);
    setError(null);
    setResponse(null);
    const started = performance.now();
    try {
      const res = await fetch(url, { redirect: "manual" });
      setStatus(res.status);
      setLatency(Math.round(performance.now() - started));
      const text = await res.text();
      try {
        setResponse(JSON.stringify(JSON.parse(text), null, 2));
      } catch {
        setResponse(text);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card
      className="overflow-hidden border-border bg-card"
      style={{ borderLeftWidth: 3, borderLeftColor: endpoint.accent }}
      id={endpoint.id}
      data-testid={`card-endpoint-${endpoint.id}`}
    >
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-start gap-3">
          <div
            className="flex size-10 shrink-0 items-center justify-center rounded-lg ring-1"
            style={{
              backgroundColor: `${endpoint.accent}18`,
              color: endpoint.accent,
              outline: `1px solid ${endpoint.accent}30`,
            }}
          >
            <Icon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <CardTitle className="flex flex-wrap items-center gap-2 text-base">
              <span className="truncate">{endpoint.title}</span>
              <span
                className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide"
                style={{ backgroundColor: `${endpoint.accent}18`, color: endpoint.accent }}
              >
                {endpoint.tag}
              </span>
            </CardTitle>
            <CardDescription className="mt-1 text-sm leading-relaxed">
              {endpoint.description}
            </CardDescription>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 font-mono text-sm">
          <MethodPill method={endpoint.method} />
          <code className="flex-1 truncate text-foreground/90 text-xs">{endpoint.path}</code>
          <CopyButton value={endpoint.path} label="Path" />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {endpoint.params.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {endpoint.params.map((p) => (
              <div key={p.name} className="space-y-1.5">
                <Label
                  htmlFor={`${endpoint.id}-${p.name}`}
                  className="flex flex-wrap items-center gap-1.5 text-xs"
                >
                  <code className="font-mono font-semibold text-foreground">{p.name}</code>
                  <span className="text-muted-foreground">{p.type}</span>
                  {p.required ? (
                    <span className="rounded bg-destructive/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-destructive">
                      required
                    </span>
                  ) : null}
                </Label>
                <Input
                  id={`${endpoint.id}-${p.name}`}
                  value={values[p.name] ?? ""}
                  placeholder={p.placeholder ?? p.defaultValue ?? p.example ?? ""}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [p.name]: e.target.value }))
                  }
                  className="h-8 border-border bg-background font-mono text-xs"
                  data-testid={`input-${endpoint.id}-${p.name}`}
                />
                <p className="text-[11px] leading-snug text-muted-foreground">{p.description}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No parameters required.</p>
        )}

        <div className="space-y-1.5">
          <Label className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            Request URL
          </Label>
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted px-3 py-2">
            <code className="flex-1 break-all font-mono text-xs text-foreground/90">{url}</code>
            <CopyButton value={toAbsolute(url)} label="URL" />
          </div>
        </div>

        <Tabs defaultValue="response">
          <TabsList className="h-9 w-full bg-muted">
            <TabsTrigger value="response" className="text-xs" data-testid={`tab-response-${endpoint.id}`}>
              Response
            </TabsTrigger>
            <TabsTrigger value="curl" className="text-xs" data-testid={`tab-curl-${endpoint.id}`}>
              cURL
            </TabsTrigger>
            <TabsTrigger value="js" className="text-xs" data-testid={`tab-js-${endpoint.id}`}>
              JavaScript
            </TabsTrigger>
          </TabsList>

          <TabsContent value="response" className="space-y-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={tryIt}
                disabled={loading}
                data-testid={`button-try-${endpoint.id}`}
              >
                <Zap className="size-3.5" />
                {loading ? "Sending…" : "Try it"}
              </Button>
              {status !== null ? (
                <Badge
                  variant="outline"
                  className={
                    status >= 200 && status < 300
                      ? "border-emerald-500/40 text-emerald-400"
                      : "border-destructive/40 text-destructive"
                  }
                >
                  {status}
                </Badge>
              ) : null}
              {latency !== null ? (
                <span className="text-xs tabular-nums text-muted-foreground">{latency} ms</span>
              ) : null}
              {response ? (
                <div className="ml-auto">
                  <CopyIconButton value={response} testId={`copy-response-${endpoint.id}`} />
                </div>
              ) : null}
            </div>
            <pre
              className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted p-4 font-mono text-xs leading-relaxed text-foreground/90"
              data-testid={`response-${endpoint.id}`}
            >
              {error ? `Error: ${error}` : response ?? '// Click "Try it" to see a live response.'}
            </pre>
          </TabsContent>

          <TabsContent value="curl" className="pt-1">
            <Terminal
              code={`curl "${toAbsolute(url)}"`}
              lang="bash"
              testId={`copy-curl-${endpoint.id}`}
            />
          </TabsContent>

          <TabsContent value="js" className="pt-1">
            <Terminal
              code={`const res = await fetch("${toAbsolute(url)}");\nconst data = await res.json();\nconsole.log(data);`}
              lang="javascript"
              testId={`copy-js-${endpoint.id}`}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function HealthBadge() {
  const [health, setHealth] = useState<"unknown" | "ok" | "down">("unknown");
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/healthz`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => { if (!cancelled) setHealth(j?.status === "ok" ? "ok" : "down"); })
      .catch(() => { if (!cancelled) setHealth("down"); });
    return () => { cancelled = true; };
  }, []);

  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs text-muted-foreground">
      <span
        className={
          "size-2 rounded-full " +
          (health === "ok" ? "bg-emerald-400" : health === "down" ? "bg-destructive" : "bg-muted-foreground")
        }
      />
      API status:{" "}
      <span
        className={
          health === "ok" ? "font-medium text-emerald-400" :
          health === "down" ? "font-medium text-destructive" : ""
        }
      >
        {health === "ok" ? "operational" : health === "down" ? "unreachable" : "checking…"}
      </span>
    </span>
  );
}

function Header() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4">
        <a href="#top" onClick={close} className="flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/25">
            <Clapperboard className="size-4" />
          </span>
          <span className="text-sm sm:text-base">
            ECOWSCO <span className="text-primary">MOVIES API</span>
          </span>
        </a>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          <a href="#endpoints" className="transition-colors hover:text-foreground" data-testid="link-endpoints">Endpoints</a>
          <a href="#quickstart" className="transition-colors hover:text-foreground" data-testid="link-quickstart">Quickstart</a>
          <a href="#about" className="transition-colors hover:text-foreground" data-testid="link-about">About</a>
        </nav>

        <div className="flex items-center gap-2">
          <Button asChild size="sm" className="hidden md:inline-flex">
            <a href="#endpoints" data-testid="button-get-started">
              Get started <ChevronRight className="size-3.5" />
            </a>
          </Button>
          {/* Mobile hamburger */}
          <button
            className="flex size-9 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:text-foreground md:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? (
              <svg className="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="2" y1="2" x2="14" y2="14" /><line x1="14" y1="2" x2="2" y2="14" />
              </svg>
            ) : (
              <svg className="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="2" y1="4" x2="14" y2="4" /><line x1="2" y1="8" x2="14" y2="8" /><line x1="2" y1="12" x2="14" y2="12" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile dropdown */}
      {open && (
        <div className="border-t border-border bg-background px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1">
            {[
              { href: "#endpoints", label: "Endpoints" },
              { href: "#quickstart", label: "Quickstart" },
              { href: "#about", label: "About" },
            ].map(({ href, label }) => (
              <a
                key={href}
                href={href}
                onClick={close}
                className="rounded-md px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {label}
              </a>
            ))}
            <a
              href="#endpoints"
              onClick={close}
              className="mt-2 flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground"
            >
              Get started <ChevronRight className="size-3.5" />
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}

const HERO_STATS = [
  { value: "7", label: "Endpoints" },
  { value: "Free", label: "Forever" },
  { value: "No", label: "Auth needed" },
  { value: "JSON", label: "Always" },
] as const;

function Hero() {
  return (
    <section
      id="top"
      className="border-b border-border"
      style={{
        background: [
          "radial-gradient(60% 55% at 50% 0%, hsl(var(--primary) / 0.10) 0%, transparent 70%)",
          "radial-gradient(40% 40% at 85% 25%, hsl(0 75% 55% / 0.06) 0%, transparent 65%)",
          "radial-gradient(circle, rgba(255,255,255,0.035) 1px, transparent 1px)",
        ].join(", "),
        backgroundSize: "auto, auto, 24px 24px",
      }}
    >
      <div className="mx-auto w-full max-w-6xl px-4 pb-12 pt-14 sm:pb-20 sm:pt-24">
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl md:text-6xl">
          Build apps with<br />
          <span className="bg-gradient-to-r from-primary via-amber-300 to-primary bg-clip-text text-transparent">
            real movie data.
          </span>
        </h1>

        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted-foreground sm:text-xl">
          ECOWSCO MOVIES API gives you instant access to a massive catalog of
          movies and TV: search, metadata, streams, and downloads, through a
          clean REST interface. No keys, no setup, just{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground/90">
            fetch()
          </code>{" "}
          and go.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Button asChild size="lg" className="w-full justify-center sm:w-auto" data-testid="button-explore">
            <a href="#endpoints">
              Explore endpoints <ChevronRight className="size-4" />
            </a>
          </Button>
          <Button asChild size="lg" variant="outline" className="w-full justify-center sm:w-auto" data-testid="button-quickstart">
            <a href="#quickstart">
              <Code2 className="size-4" /> Quickstart
            </a>
          </Button>
          <div className="flex justify-center sm:justify-start">
            <HealthBadge />
          </div>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-4">
          {HERO_STATS.map(({ value, label }) => (
            <div key={label} className="flex flex-col items-center gap-1 bg-card px-4 py-6">
              <span className="text-3xl font-bold tabular-nums text-foreground">{value}</span>
              <span className="text-sm text-muted-foreground">{label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Quickstart() {
  const sample = `// Search the catalog and get the first result
const res = await fetch("${API_BASE}/search?keyword=avatar");
const { data } = await res.json();
const movie = data.items[0];

// Fetch all available streams + subtitles
const dl = await fetch(\`${API_BASE}/download?subjectId=\${movie.subjectId}\`);
const { data: streams } = await dl.json();
console.log(streams.results[0].stream_url);`;

  return (
    <section id="quickstart" className="border-b border-border">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:py-16">
        <div className="mb-6 sm:mb-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Quickstart</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Live in two requests.
          </h2>
          <p className="mt-2 max-w-xl text-base text-muted-foreground sm:text-lg">
            No SDK, no auth, no setup. Copy this into any JS console or server.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-5">
          <div className="md:col-span-3">
            <Terminal code={sample} lang="javascript" testId="copy-quickstart" />
          </div>

          <div className="md:col-span-2 flex flex-col gap-3">
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Common flows</p>
            {[
              {
                icon: Layers,
                step: "1",
                title: "Discover",
                body: "Call /homepage or /trending for a ready-made discovery feed.",
              },
              {
                icon: Search,
                step: "2",
                title: "Find",
                body: "Use /search to locate a title and capture its subjectId.",
              },
              {
                icon: Film,
                step: "3",
                title: "Inspect",
                body: "Pull cast, seasons & episodes from /detail.",
              },
              {
                icon: PlayCircle,
                step: "4",
                title: "Play or save",
                body: "Resolve streams and .srt subtitles via /download.",
              },
            ].map(({ icon: Icon, step, title, body }) => (
              <div key={step} className="flex gap-3 rounded-lg border border-border bg-card p-4">
                <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary text-xs font-bold ring-1 ring-primary/20">
                  {step}
                </div>
                <div>
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Endpoints() {
  return (
    <section id="endpoints" className="border-b border-border">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:py-16">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-primary">Reference</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">API endpoints</h2>
            <p className="mt-2 max-w-xl text-base text-muted-foreground sm:text-lg">
              Seven focused endpoints. All return JSON. Hit{" "}
              <span className="font-medium text-foreground">Try it</span> on any card to fire a
              live request from your browser.
            </p>
          </div>
        </div>

        <div className="mb-8 flex flex-wrap gap-2">
          {ENDPOINTS.map((e) => (
            <a
              key={e.id}
              href={`#${e.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs transition-colors hover:border-primary/40"
              style={{ "--accent": e.accent } as React.CSSProperties}
              data-testid={`chip-${e.id}`}
            >
              <e.icon className="size-3" style={{ color: e.accent }} />
              <span className="font-mono text-foreground/80">{e.path.replace("/api", "")}</span>
            </a>
          ))}
        </div>

        <div className="grid gap-6">
          {ENDPOINTS.map((e) => (
            <EndpointCard key={e.id} endpoint={e} />
          ))}
        </div>
      </div>
    </section>
  );
}

function About() {
  return (
    <section id="about" className="border-b border-border">
      <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:py-16">
        <div className="mb-6 sm:mb-10">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">About</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
            Built so others can build too.
          </h2>
          <p className="mt-2 max-w-xl text-base text-muted-foreground sm:text-lg">
            A lightweight, developer-friendly service that delivers normalized movie and TV data
            through a simple REST interface — so you can focus on your product, not the plumbing.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Zap,
              title: "Cached for speed",
              body: "Responses are cached server-side with sensible TTLs so repeated requests stay snappy.",
              accent: "#f59e0b",
            },
            {
              icon: Server,
              title: "Stable JSON contract",
              body: "Every endpoint is described by an OpenAPI schema and validated with Zod before it leaves the server.",
              accent: "#3b82f6",
            },
            {
              icon: PlayCircle,
              title: "Stream or download",
              body: "Get a single best-quality playable URL from /stream, or all variants from /download.",
              accent: "#10b981",
            },
            {
              icon: Globe,
              title: "No keys, no auth",
              body: "All endpoints are public — no signup, no API key. Fair-use rate limits may be added later.",
              accent: "#8b5cf6",
            },
          ].map(({ icon: Icon, title, body, accent }) => (
            <div key={title} className="rounded-xl border border-border bg-card p-4 sm:p-5">
              <div
                className="mb-3 flex size-10 items-center justify-center rounded-lg ring-1"
                style={{ backgroundColor: `${accent}18`, color: accent, outline: `1px solid ${accent}30` }}
              >
                <Icon className="size-5" />
              </div>
              <h3 className="text-base font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-col gap-4 rounded-xl border border-primary/20 bg-primary/5 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold">Ready to build?</p>
            <p className="text-sm text-muted-foreground">
              Start with <code className="font-mono text-foreground/90">/api/trending</code> or{" "}
              <code className="font-mono text-foreground/90">/api/search?keyword=...</code>
            </p>
          </div>
          <Button asChild className="w-full justify-center sm:w-auto">
            <a href="#endpoints">
              View all endpoints <ChevronRight className="size-4" />
            </a>
          </Button>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-4 py-10 text-xs text-muted-foreground sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md bg-primary/15 text-primary">
            <Clapperboard className="size-3.5" />
          </span>
          <span className="font-medium text-foreground">ECOWSCO MOVIES API</span>
        </div>
        <p>Provided as-is for research and tinkering. Respect content rights in your region.</p>
      </div>
    </footer>
  );
}

export default function Landing() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main>
        <Hero />
        <Quickstart />
        <Endpoints />
        <About />
      </main>
      <Footer />
    </div>
  );
}
