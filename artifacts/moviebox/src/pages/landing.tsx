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
        description: "Page number (>= 1)",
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
        description:
          "0 = All, 1 = Movies, 2 = TV Series, 3 = Music, 4 = Anime, 6 = Education",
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
      "Get the full metadata for a title — synopsis, cast, seasons, episodes, related titles.",
    icon: Film,
    tag: "detail",
    params: [
      {
        name: "subjectId",
        required: true,
        type: "string",
        description:
          "ID of the movie / series (returned by /homepage or /search).",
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
    shortLabel: "Stream & Download",
    description:
      "Returns a results array of all available MP4 qualities (360p – 1080p), each with a download_url (triggers browser file-save) and stream_url (302 redirect for playback), plus a subtitles array of .srt tracks. For TV series include season and episode numbers.",
    icon: Download,
    tag: "download",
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
        description: "Season number (TV series). 0 for movies.",
        defaultValue: "0",
      },
      {
        name: "episode",
        type: "integer",
        description: "Episode number (TV series). 0 for movies.",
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
      "Returns what's trending right now — a paginated list of titles with cover art, ratings, and metadata. Optionally filter by content type.",
    icon: Flame,
    tag: "trending",
    params: [
      {
        name: "page",
        type: "integer",
        description: "Page number (>= 1)",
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
        description:
          "0 = All, 1 = Movies, 2 = TV Series, 3 = Music, 4 = Anime, 6 = Education",
        defaultValue: "0",
      },
      {
        name: "tabId",
        type: "string",
        description: "Optional tab identifier for category-scoped trending lists",
        placeholder: "(optional)",
      },
      {
        name: "minYear",
        type: "integer",
        description:
          "Minimum release year (e.g. 2024). Defaults to current year − 2. Pass 0 for all years.",
        defaultValue: String(new Date().getFullYear() - 2),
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
      "Browse the catalog ranked by a sort criterion — hottest, newest, highest-rated, most-viewed, or most-downloaded titles. Combine with subjectType to scope by content category.",
    icon: ListOrdered,
    tag: "ranking",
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
        description:
          "0 = All, 1 = Movies, 2 = TV Series, 3 = Music, 4 = Anime, 6 = Education",
        defaultValue: "0",
      },
      {
        name: "page",
        type: "integer",
        description: "Page number (>= 1)",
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
      "Get titles similar to a given movie or series. Pass a subjectId (from search or detail) to receive a curated list of related recommendations.",
    icon: Sparkles,
    tag: "recommend",
    params: [
      {
        name: "subjectId",
        required: true,
        type: "string",
        description:
          "ID of the title to get recommendations for (from /search or /detail)",
        example: "5154075108704669480",
      },
      {
        name: "page",
        type: "integer",
        description: "Page number (>= 1)",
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
        } catch {
          /* noop */
        }
      }}
      data-testid={`button-copy-${label.toLowerCase().replace(/\s+/g, "-")}`}
    >
      {copied ? (
        <>
          <Check className="size-3.5" />
          Copied
        </>
      ) : (
        <>
          <Copy className="size-3.5" />
          {label}
        </>
      )}
    </Button>
  );
}

function CopyIconButton({
  value,
  testId,
}: {
  value: string;
  testId: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="size-8"
      title={copied ? "Copied" : "Copy to clipboard"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          /* noop */
        }
      }}
      data-testid={testId}
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </Button>
  );
}

function CodeBlock({ code, testId }: { code: string; testId: string }) {
  return (
    <div className="relative">
      <pre className="max-h-80 overflow-auto rounded-md border border-border/60 bg-background/80 p-3 pr-12 font-mono text-xs leading-relaxed text-foreground/90">
        {code}
      </pre>
      <div className="absolute right-2 top-2">
        <CopyIconButton value={code} testId={testId} />
      </div>
    </div>
  );
}

function MethodPill({ method }: { method: string }) {
  return (
    <span className="inline-flex items-center rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-400 ring-1 ring-emerald-500/30">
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
        const json = JSON.parse(text);
        setResponse(JSON.stringify(json, null, 2));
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
      className="overflow-hidden border-border/60 bg-card/60 backdrop-blur"
      id={endpoint.id}
      data-testid={`card-endpoint-${endpoint.id}`}
    >
      <CardHeader>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary ring-1 ring-primary/20">
            <Icon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <span className="truncate">{endpoint.title}</span>
              <Badge variant="outline" className="font-mono text-[10px] uppercase">
                {endpoint.tag}
              </Badge>
            </CardTitle>
            <CardDescription className="mt-1">{endpoint.description}</CardDescription>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-md border border-border/60 bg-background/60 px-3 py-2 font-mono text-sm">
          <MethodPill method={endpoint.method} />
          <code className="flex-1 truncate text-foreground/90">{endpoint.path}</code>
          <CopyButton value={endpoint.path} label="Path" />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {endpoint.params.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {endpoint.params.map((p) => (
              <div key={p.name} className="space-y-1.5">
                <Label
                  htmlFor={`${endpoint.id}-${p.name}`}
                  className="flex items-center gap-2 text-xs"
                >
                  <span className="font-mono text-foreground">{p.name}</span>
                  <span className="text-muted-foreground">{p.type}</span>
                  {p.required ? (
                    <span className="rounded bg-destructive/15 px-1 text-[10px] font-medium uppercase text-destructive ring-1 ring-destructive/30">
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
                  className="h-9 font-mono text-xs"
                  data-testid={`input-${endpoint.id}-${p.name}`}
                />
                <p className="text-[11px] text-muted-foreground">{p.description}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No parameters required.</p>
        )}

        <div className="space-y-2">
          <Label className="text-xs uppercase tracking-wide text-muted-foreground">
            Request URL
          </Label>
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 bg-background/60 px-3 py-2">
            <code className="flex-1 break-all font-mono text-xs text-foreground/90">
              {url}
            </code>
            <CopyButton value={toAbsolute(url)} label="URL" />
          </div>
        </div>

        <Tabs defaultValue="response">
          <TabsList>
            <TabsTrigger value="response" data-testid={`tab-response-${endpoint.id}`}>
              Response
            </TabsTrigger>
            <TabsTrigger value="curl" data-testid={`tab-curl-${endpoint.id}`}>
              cURL
            </TabsTrigger>
            <TabsTrigger value="js" data-testid={`tab-js-${endpoint.id}`}>
              JavaScript
            </TabsTrigger>
          </TabsList>

          <TabsContent value="response" className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={tryIt}
                disabled={loading}
                data-testid={`button-try-${endpoint.id}`}
              >
                <Zap className="size-3.5" />
                {loading ? "Sending..." : "Try it"}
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
                <span className="text-xs text-muted-foreground">{latency} ms</span>
              ) : null}
              <div className="ml-auto">
                {response ? (
                  <CopyIconButton
                    value={response}
                    testId={`copy-response-${endpoint.id}`}
                  />
                ) : null}
              </div>
            </div>
            <pre
              className="max-h-80 overflow-auto rounded-md border border-border/60 bg-background/80 p-3 font-mono text-xs leading-relaxed text-foreground/90"
              data-testid={`response-${endpoint.id}`}
            >
              {error
                ? `Error: ${error}`
                : response ?? '// Click "Try it" to see a live response.'}
            </pre>
          </TabsContent>

          <TabsContent value="curl">
            <CodeBlock
              code={`curl "${toAbsolute(url)}"`}
              testId={`copy-curl-${endpoint.id}`}
            />
          </TabsContent>

          <TabsContent value="js">
            <CodeBlock
              code={`const res = await fetch("${toAbsolute(url)}");
const data = await res.json();
console.log(data);`}
              testId={`copy-js-${endpoint.id}`}
            />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function Header() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4">
        <a href="#top" className="flex items-center gap-2 font-semibold tracking-tight">
          <span className="flex size-8 items-center justify-center rounded-md bg-primary/15 text-primary ring-1 ring-primary/30">
            <Clapperboard className="size-4" />
          </span>
          <span className="text-sm sm:text-base">
            ECOWSCO <span className="text-primary">MOVIES API</span>
          </span>
        </a>
        <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          <a href="#endpoints" className="hover:text-foreground" data-testid="link-endpoints">
            Endpoints
          </a>
          <a href="#quickstart" className="hover:text-foreground" data-testid="link-quickstart">
            Quickstart
          </a>
          <a href="#about" className="hover:text-foreground" data-testid="link-about">
            About
          </a>
        </nav>
        <div className="flex items-center gap-2">
          <Button asChild size="sm">
            <a href="#endpoints" data-testid="button-get-started">
              Get started
              <ChevronRight className="size-4" />
            </a>
          </Button>
        </div>
      </div>
    </header>
  );
}

function HealthBadge() {
  const [health, setHealth] = useState<"unknown" | "ok" | "down">("unknown");
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/healthz`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => {
        if (!cancelled) setHealth(j?.status === "ok" ? "ok" : "down");
      })
      .catch(() => {
        if (!cancelled) setHealth("down");
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <span className="ml-1 inline-flex items-center gap-2 text-xs text-muted-foreground">
      <Activity
        className={
          "size-3.5 " +
          (health === "ok"
            ? "text-emerald-400"
            : health === "down"
              ? "text-destructive"
              : "text-muted-foreground")
        }
      />
      API status:{" "}
      <span
        className={
          health === "ok"
            ? "text-emerald-400"
            : health === "down"
              ? "text-destructive"
              : ""
        }
      >
        {health === "ok" ? "operational" : health === "down" ? "unreachable" : "checking…"}
      </span>
    </span>
  );
}

const HERO_PILLS = [
  { icon: Globe, label: "No API key required" },
  { icon: Server, label: "Hosted REST endpoints" },
  { icon: Database, label: "JSON responses, fully typed" },
] as const;

function Hero() {
  return (
    <section
      id="top"
      className="relative overflow-hidden border-b border-border/60"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            "radial-gradient(60% 60% at 50% 0%, hsl(var(--primary) / 0.18) 0%, transparent 70%), radial-gradient(40% 40% at 80% 30%, hsl(0 80% 60% / 0.12) 0%, transparent 70%)",
        }}
      />
      <div className="relative mx-auto w-full max-w-6xl px-4 py-16 sm:py-20">
        <h1 className="max-w-3xl text-balance text-4xl font-bold leading-tight tracking-tight sm:text-5xl md:text-6xl">
          A free movies & TV API
          <br />
          <span className="bg-gradient-to-r from-primary via-amber-300 to-primary bg-clip-text text-transparent">
            built for builders.
          </span>
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          ECOWSCO MOVIES API lets you browse a huge movies and TV catalog,
          search across titles, fetch metadata, and resolve playable streams or
          downloadable files — all from a clean REST API. No keys, no setup,
          just <code className="rounded bg-muted px-1 py-0.5 font-mono text-sm">fetch()</code>{" "}
          and go.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button asChild size="lg">
            <a href="#endpoints" data-testid="button-explore">
              Explore endpoints
              <ChevronRight className="size-4" />
            </a>
          </Button>
          <Button asChild size="lg" variant="outline">
            <a href="#quickstart" data-testid="button-quickstart">
              <Code2 className="size-4" />
              Quickstart
            </a>
          </Button>
          <HealthBadge />
        </div>

        <div className="mt-10 grid gap-3 sm:grid-cols-3">
          {HERO_PILLS.map(({ icon: Icon, label }) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-lg border border-border/60 bg-card/40 p-3 text-sm"
            >
              <span className="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary ring-1 ring-primary/20">
                <Icon className="size-4" />
              </span>
              {label}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Quickstart() {
  const sample = `// One-liner: search the catalog
const res = await fetch("${API_BASE}/search?keyword=avatar");
const { items } = await res.json();
console.log(items[0].title);`;

  return (
    <section id="quickstart" className="border-b border-border/60">
      <div className="mx-auto w-full max-w-6xl px-4 py-16">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-primary">
              Quickstart
            </p>
            <h2 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
              Fetch a movie in 4 lines
            </h2>
            <p className="mt-2 max-w-xl text-muted-foreground">
              Every endpoint speaks JSON over plain HTTPS. No SDK, no auth — paste this into a console.
            </p>
          </div>
          <CopyButton value={sample} label="Copy snippet" />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <pre className="overflow-auto rounded-lg border border-border/60 bg-card/60 p-4 font-mono text-xs leading-relaxed text-foreground/90">
            {sample}
          </pre>
          <div className="rounded-lg border border-border/60 bg-card/60 p-5">
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Tv className="size-4 text-primary" />
              Common flows
            </h3>
            <ol className="space-y-3 text-sm text-muted-foreground">
              <li className="flex gap-3">
                <span className="font-mono text-primary">1.</span>
                <span>
                  Browse{" "}
                  <code className="rounded bg-muted px-1 font-mono text-xs">/api/homepage</code>{" "}
                  to render a discovery feed.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-primary">2.</span>
                <span>
                  Use{" "}
                  <code className="rounded bg-muted px-1 font-mono text-xs">/api/search</code>{" "}
                  to find a title and capture its{" "}
                  <code className="rounded bg-muted px-1 font-mono text-xs">subjectId</code> /{" "}
                  <code className="rounded bg-muted px-1 font-mono text-xs">detailPath</code>.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-primary">3.</span>
                <span>
                  Pull metadata, cast and episodes with{" "}
                  <code className="rounded bg-muted px-1 font-mono text-xs">/api/detail</code>.
                </span>
              </li>
              <li className="flex gap-3">
                <span className="font-mono text-primary">4.</span>
                <span>
                  Get streams, subtitles and audio tracks with{" "}
                  <code className="rounded bg-muted px-1 font-mono text-xs">/api/download</code>.
                  Add <code className="rounded bg-muted px-1 font-mono text-xs">resolution=720</code>{" "}
                  to redirect straight to the file.
                </span>
              </li>
            </ol>
          </div>
        </div>
      </div>
    </section>
  );
}

function Endpoints() {
  return (
    <section id="endpoints" className="border-b border-border/60">
      <div className="mx-auto w-full max-w-6xl px-4 py-16">
        <div className="mb-8 max-w-2xl">
          <p className="text-xs font-medium uppercase tracking-widest text-primary">
            Reference
          </p>
          <h2 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">
            API endpoints
          </h2>
          <p className="mt-2 text-muted-foreground">
            Four focused endpoints. All return JSON. Most accept query string
            parameters. Tap <span className="text-foreground">Try it</span> on
            any card to fire a live request from your browser.
          </p>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ENDPOINTS.map((e) => (
            <a
              key={e.id}
              href={`#${e.id}`}
              className="group flex items-center gap-2 rounded-md border border-border/60 bg-card/40 px-3 py-2 text-xs hover:border-primary/40 hover:bg-card/70"
              data-testid={`chip-${e.id}`}
            >
              <e.icon className="size-3.5 text-primary" />
              <span className="font-mono">{e.path.replace("/api/", "/")}</span>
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
    <section id="about" className="border-b border-border/60">
      <div className="mx-auto w-full max-w-6xl px-4 py-16">
        <div className="grid gap-8 lg:grid-cols-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-primary">
              About
            </p>
            <h2 className="mt-1 text-3xl font-semibold tracking-tight">
              Built so others can build too
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              ECOWSCO Movies API is a lightweight, developer-friendly service
              that delivers normalized movie and TV data through a simple REST
              interface. It handles caching and consistency so you can easily
              integrate it into your apps, bots, or experiments.
            </p>
          </div>
          <div className="lg:col-span-2 grid gap-4 sm:grid-cols-2">
            {[
              {
                icon: Zap,
                title: "Cached for speed",
                body: "Responses are cached server-side with sensible TTLs so repeated requests stay snappy.",
              },
              {
                icon: Server,
                title: "Stable JSON contract",
                body: "All endpoints are described by an OpenAPI schema and validated with Zod before being returned.",
              },
              {
                icon: PlayCircle,
                title: "Stream or download",
                body: "Resolve a single best playable URL with /stream, or list every variant with /download.",
              },
              {
                icon: Database,
                title: "No keys, no auth",
                body: "Endpoints are public — fair-use friendly. Rate limits may be added later.",
              },
            ].map(({ icon: Icon, title, body }) => (
              <div
                key={title}
                className="rounded-lg border border-border/60 bg-card/50 p-4"
              >
                <div className="mb-2 flex size-9 items-center justify-center rounded-md bg-primary/10 text-primary ring-1 ring-primary/20">
                  <Icon className="size-4" />
                </div>
                <h3 className="text-sm font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-3 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center">
        <p>
          ECOWSCO MOVIES API — provided as-is, for research and tinkering.
          Respect content rights in your region.
        </p>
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
        <Endpoints />
        <Quickstart />
        <About />
      </main>
      <Footer />
    </div>
  );
}
