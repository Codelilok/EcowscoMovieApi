const HOST = "https://h5-api.aoneroom.com";
const REFERER = "https://videodownloader.site/";
const UA =
  "Mozilla/5.0 (X11; Linux x86_64; rv:137.0) Gecko/20100101 Firefox/137.0";

export const COMMON_HEADERS = {
  "X-Client-Info": '{"timezone":"Africa/Nairobi"}',
  "content-type": "application/json",
  "Accept": "application/json",
  "Accept-Language": "en-US,en;q=0.5",
  "X-Request-Lang": "en",
  "User-Agent": UA,
  "Referer": REFERER,
} as const;

// ── Guest token management ────────────────────────────────────────────────────
// The upstream requires a JWT Bearer token. We obtain one as a guest by
// sending a random X-Client-Token UUID on any request; the server responds
// with the token in the x-user header (and set-cookie). Tokens last ~90 days.

let _token: string | null = null;
let _userId: string | null = null;
let _tokenExpiry = 0;

function generateUUID(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function extractToken(res: Response): void {
  const xUser = res.headers.get("x-user");
  if (!xUser) return;
  try {
    const parsed = JSON.parse(xUser) as { token?: string; userId?: string };
    if (parsed.token) {
      _token = parsed.token;
      _userId = parsed.userId ?? null;
      _tokenExpiry = Date.now() + 85 * 24 * 60 * 60 * 1000; // 85 days
    }
  } catch {
    // ignore malformed header
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  if (!_token || Date.now() >= _tokenExpiry) {
    // Bootstrap: fetch any endpoint with X-Client-Token to receive a JWT.
    // The server responds with x-user header containing our guest JWT.
    const res = await fetch(`${HOST}/wefeed-h5api-bff/home?host=moviebox.ph`, {
      headers: { ...COMMON_HEADERS, "X-Client-Token": generateUUID() },
    });
    extractToken(res);
  }
  // The upstream reads auth from Cookie (token=<JWT>) not from Authorization.
  // Sending the token as a cookie is what unlocks the download/play endpoints.
  const ts = Math.floor(Date.now() / 1000);
  const accountCookie = _userId ? `${_userId}|0|H5|${ts}|` : "";
  const cookieParts = [
    `i18n_lang=en`,
    ...(accountCookie ? [`account=${accountCookie}`] : []),
    ...(_token ? [`token=${_token}`] : []),
  ];
  return {
    ...COMMON_HEADERS,
    ...(_token ? { Authorization: `Bearer ${_token}` } : {}),
    ...(cookieParts.length ? { Cookie: cookieParts.join("; ") } : {}),
  };
}

export class UpstreamError extends Error {
  status: number;
  upstreamCode?: number;
  upstreamMessage?: string;
  constructor(
    message: string,
    status = 502,
    upstreamCode?: number,
    upstreamMessage?: string,
  ) {
    super(message);
    this.status = status;
    this.upstreamCode = upstreamCode;
    this.upstreamMessage = upstreamMessage;
  }
}

type Envelope<T> = {
  code: number;
  message?: string;
  data?: T;
  reason?: string;
  metadata?: Record<string, unknown>;
};

async function unwrap<T>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: Envelope<T> | null = null;
  try {
    parsed = JSON.parse(text) as Envelope<T>;
  } catch {
    throw new UpstreamError(
      `Upstream returned non-JSON (status ${res.status}): ${text.slice(0, 200)}`,
      502,
    );
  }
  if (!parsed) {
    throw new UpstreamError("Empty upstream response", 502);
  }
  if (parsed.code !== 0) {
    const httpStatus =
      parsed.code === 404 ? 404 : parsed.code >= 400 && parsed.code < 600
        ? parsed.code
        : 502;
    throw new UpstreamError(
      parsed.message || parsed.reason || "Upstream error",
      httpStatus,
      parsed.code,
      parsed.message ?? parsed.reason,
    );
  }
  if (parsed.data === undefined) {
    throw new UpstreamError("Upstream missing data field", 502);
  }
  return parsed.data;
}

async function getJson<T>(
  path: string,
  params?: Record<string, string | number | undefined>,
  extraHeaders?: Record<string, string>,
) {
  const url = new URL(HOST + path);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }
  const headers = await getAuthHeaders();
  const res = await fetch(url, {
    headers: {
      ...headers,
      ...extraHeaders,
    },
  });
  extractToken(res);
  return unwrap<T>(res);
}

async function postJson<T>(path: string, body: unknown) {
  const headers = await getAuthHeaders();
  const res = await fetch(HOST + path, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  extractToken(res);
  return unwrap<T>(res);
}

// ---------- Endpoints ----------

export type RawCoverImage = {
  url?: string;
  width?: number;
  height?: number;
  thumbnail?: string;
  avgHueLight?: string;
  avgHueDark?: string;
  [k: string]: unknown;
};

export type RawCatalogItem = {
  subjectId: string | number;
  subjectType: number;
  title: string;
  description?: string;
  releaseDate?: string;
  duration?: number;
  genre?: string;
  cover?: RawCoverImage;
  stills?: RawCoverImage;
  countryName?: string;
  imdbRatingValue?: string;
  imdbRatingCount?: number;
  detailPath?: string;
  season?: number;
  subtitles?: string;
  [k: string]: unknown;
};

export type RawHomepage = {
  platformList: { name: string; uploadBy?: string }[];
  operatingList: Array<{
    type: string;
    position?: string;
    title?: string;
    detailPath?: string;
    genreTopId?: string;
    banner?: { items?: Array<{
      title?: string;
      detailPath?: string;
      url?: string;
      cover?: RawCoverImage;
      subject?: RawCatalogItem;
    }> };
  }>;
};

export async function fetchHomepage() {
  return getJson<RawHomepage>("/wefeed-h5api-bff/home", { host: "moviebox.ph" });
}

export type RawSearchResults = {
  pager: {
    page: string | number;
    perPage: number;
    nextPage?: string | number;
    hasMore: boolean;
    totalCount: number;
  };
  items: RawCatalogItem[];
  counts?: Array<{ subjectType: number; name: string; num: number }>;
  url?: string;
  referer?: string;
  [k: string]: unknown;
};

export async function fetchSearch(opts: {
  keyword: string;
  page?: number;
  perPage?: number;
  subjectType?: number;
}) {
  const body = {
    keyword: opts.keyword,
    page: opts.page ?? 1,
    perPage: opts.perPage ?? 24,
    subjectType: opts.subjectType ?? 0,
  };
  return postJson<RawSearchResults>("/wefeed-h5api-bff/subject/search", body);
}

export type RawDetail = {
  subject: RawCatalogItem;
  stars?: Array<{
    id?: string | number;
    name?: string;
    starName?: string;
    character?: string;
    characterName?: string;
    avatarUrl?: string;
    avatar?: { url?: string };
    [k: string]: unknown;
  }>;
  resource?: {
    seasons?: Array<{
      se?: number;
      maxEp?: number;
      allEp?: string;
      resolutions?: Array<{ resolution?: number; epNum?: number }>;
      [k: string]: unknown;
    }>;
    source?: string;
    uploadBy?: string;
    [k: string]: unknown;
  };
  postList?:
    | { items?: Array<{ subject?: RawCatalogItem; subjectId?: string } | RawCatalogItem> }
    | Array<{ subject?: RawCatalogItem; subjectId?: string } | RawCatalogItem>;
  isForbid?: boolean;
  watchTimeLimit?: number;
  [k: string]: unknown;
};

export async function fetchDetail(opts: {
  subjectId?: string;
  detailPath?: string;
}) {
  const params: Record<string, string> = {};
  if (opts.subjectId) params.subjectId = opts.subjectId;
  if (opts.detailPath) params.detailPath = opts.detailPath;
  return getJson<RawDetail>("/wefeed-h5api-bff/detail", params);
}

export type RawDownloads = {
  downloads?: Array<{
    id?: string;
    format?: string;
    url: string;
    resolution?: number;
    size?: string;
    duration?: number;
    codecName?: string;
    [k: string]: unknown;
  }>;
  captions?: Array<{
    id?: string;
    url: string;
    lan?: string;
    lanName?: string;
    lanCode?: string;
    size?: string | number;
    format?: string;
    [k: string]: unknown;
  }>;
  limited?: boolean;
  limitedCode?: string;
  freeNum?: number;
  hasResource?: boolean;
  [k: string]: unknown;
};

export type RawPlayerStream = {
  id?: string;
  url?: string;
  resolutions?: string | number;
  format?: string;
  size?: string | number;
  duration?: number;
  codecName?: string;
  [k: string]: unknown;
};

export type RawPlayerSources = {
  streams?: RawPlayerStream[];
  dash?: RawPlayerStream[];
  hls?: RawPlayerStream[];
  freeNum?: number;
  limited?: boolean;
  limitedCode?: string;
  hasResource?: boolean;
  [k: string]: unknown;
};

export async function fetchDownloads(opts: {
  subjectId: string;
  season?: number;
  episode?: number;
}) {
  return getJson<RawDownloads>("/wefeed-h5api-bff/subject/download", {
    subjectId: opts.subjectId,
    se: opts.season ?? 0,
    ep: opts.episode ?? 0,
  }, {
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
  });
}

export async function fetchPlayerSources(opts: {
  subjectId: string;
  season?: number;
  episode?: number;
  detailPath: string;
}) {
  return getJson<RawPlayerSources>("/wefeed-h5api-bff/subject/play", {
    subjectId: opts.subjectId,
    se: opts.season ?? 0,
    ep: opts.episode ?? 0,
    detailPath: opts.detailPath,
  }, {
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
  });
}

export type RawTrending = {
  subjectList: RawCatalogItem[];
  pager: {
    page: string | number;
    perPage: number;
    nextPage?: string | number;
    hasMore: boolean;
    totalCount: number;
  };
  [k: string]: unknown;
};

export async function fetchTrending(opts: {
  page?: number;
  perPage?: number;
  subjectType?: number;
  tabId?: string;
}) {
  return getJson<RawTrending>("/wefeed-h5api-bff/subject/trending", {
    page: opts.page ?? 1,
    perPage: opts.perPage ?? 24,
    ...(opts.subjectType ? { subjectType: opts.subjectType } : {}),
    ...(opts.tabId ? { tabId: opts.tabId } : {}),
  });
}

export type RawFilter = {
  items: RawCatalogItem[];
  pager: {
    page: string | number;
    perPage: number;
    nextPage?: string | number;
    hasMore: boolean;
    totalCount: number;
  };
  [k: string]: unknown;
};

export async function fetchFilter(opts: {
  subjectType?: number;
  page?: number;
  perPage?: number;
  sort?: string;
}) {
  return postJson<RawFilter>("/wefeed-h5api-bff/subject/filter", {
    subjectType: opts.subjectType ?? 0,
    page: opts.page ?? 1,
    perPage: opts.perPage ?? 24,
    sort: opts.sort ?? "hot",
  });
}

export type RawDetailRec = {
  items: RawCatalogItem[];
  [k: string]: unknown;
};

export async function fetchDetailRec(opts: {
  subjectId: string;
  page?: number;
  perPage?: number;
}) {
  return getJson<RawDetailRec>("/wefeed-h5api-bff/subject/detail-rec", {
    subjectId: opts.subjectId,
    page: opts.page ?? 1,
    perPage: opts.perPage ?? 12,
  });
}

// ---------- Normalizers (raw upstream → API contract) ----------

function normalizeCover(c?: RawCoverImage) {
  if (!c || !c.url) return undefined;
  return {
    url: c.url,
    width: c.width ?? null,
    height: c.height ?? null,
    thumbnail: c.thumbnail || null,
    avgHueLight: c.avgHueLight || null,
    avgHueDark: c.avgHueDark || null,
  };
}

const FALLBACK_COVER = {
  url: "",
  width: null,
  height: null,
  thumbnail: null,
  avgHueLight: null,
  avgHueDark: null,
};

export function normalizeItem(item: RawCatalogItem) {
  return {
    subjectId: String(item.subjectId),
    subjectType: Number(item.subjectType),
    title: item.title ?? "",
    description: item.description ?? null,
    releaseDate: item.releaseDate ?? null,
    duration: typeof item.duration === "number" ? item.duration : null,
    genre: item.genre ?? null,
    countryName: item.countryName ?? null,
    imdbRatingValue: item.imdbRatingValue ?? null,
    imdbRatingCount:
      typeof item.imdbRatingCount === "number" ? item.imdbRatingCount : null,
    cover: normalizeCover(item.cover) ?? FALLBACK_COVER,
    stills: normalizeCover(item.stills),
    detailPath: item.detailPath ?? null,
    season: typeof item.season === "number" ? item.season : null,
    subtitles: item.subtitles
      ? item.subtitles.split(",").map((s) => s.trim()).filter(Boolean)
      : null,
  };
}

export function normalizeHomepage(raw: RawHomepage) {
  return {
    platformList: (raw.platformList ?? []).map((p) => ({
      name: p.name,
      uploadBy: p.uploadBy ?? null,
    })),
    operatingList: (raw.operatingList ?? []).map((rail) => ({
      type: String(rail.type ?? ""),
      position:
        rail.position !== undefined && rail.position !== null
          ? String(rail.position)
          : null,
      title: rail.title ?? null,
      detailPath: rail.detailPath ?? null,
      genreTopId:
        rail.genreTopId !== undefined && rail.genreTopId !== null
          ? String(rail.genreTopId)
          : null,
      banner: {
        items: (rail.banner?.items ?? []).map((it) => ({
          title: it.title ?? null,
          detailPath: it.detailPath ?? null,
          url: it.url ?? null,
          cover: normalizeCover(it.cover),
          subject: it.subject ? normalizeItem(it.subject) : undefined,
        })),
      },
    })),
  };
}

export function normalizeSearch(raw: RawSearchResults) {
  return {
    pager: {
      page: String(raw.pager.page),
      perPage: Number(raw.pager.perPage),
      nextPage:
        raw.pager.nextPage !== undefined && raw.pager.nextPage !== null
          ? String(raw.pager.nextPage)
          : null,
      hasMore: Boolean(raw.pager.hasMore),
      totalCount: Number(raw.pager.totalCount),
    },
    items: (raw.items ?? []).map(normalizeItem),
  };
}

function normalizeStar(s: NonNullable<RawDetail["stars"]>[number]) {
  const avatar =
    typeof s.avatarUrl === "string"
      ? s.avatarUrl
      : (s.avatar && (s.avatar as { url?: string }).url) || null;
  const staffId =
    s.staffId !== undefined && s.staffId !== null
      ? String(s.staffId)
      : s.id !== undefined && s.id !== null
        ? String(s.id)
        : null;
  return {
    staffId,
    staffType:
      typeof s.staffType === "number"
        ? s.staffType
        : null,
    name: (s.name as string) || (s.starName as string) || "Unknown",
    character:
      (s.character as string) || (s.characterName as string) || null,
    avatarUrl: avatar,
    detailPath: (s.detailPath as string) || null,
  };
}

function normalizeSeasonInfo(
  s: NonNullable<NonNullable<RawDetail["resource"]>["seasons"]>[number],
) {
  return {
    season: typeof s.se === "number" ? s.se : 0,
    maxEpisode: typeof s.maxEp === "number" ? s.maxEp : 0,
    availableEpisodes:
      typeof s.allEp === "string" && s.allEp.length > 0 ? s.allEp : null,
    resolutions: (s.resolutions ?? [])
      .map((r) => ({
        resolution: typeof r.resolution === "number" ? r.resolution : 0,
        episodeCount: typeof r.epNum === "number" ? r.epNum : 0,
      }))
      .filter((r) => r.resolution > 0),
  };
}

export function normalizeDetail(raw: RawDetail) {
  const subject = normalizeItem(raw.subject);
  const stars = (raw.stars ?? []).map(normalizeStar);
  const seasons = (raw.resource?.seasons ?? [])
    .map(normalizeSeasonInfo)
    .sort((a, b) => a.season - b.season);

  const relatedRaw = Array.isArray(raw.postList)
    ? raw.postList
    : raw.postList?.items ?? [];
  const seenIds = new Set<string>([String(raw.subject?.subjectId ?? "")]);
  const relatedPosts: ReturnType<typeof normalizeItem>[] = [];
  for (const entry of relatedRaw) {
    const candidate =
      entry && typeof entry === "object" && "subject" in entry && entry.subject
        ? (entry.subject as RawCatalogItem)
        : (entry as RawCatalogItem | undefined);
    if (!candidate || !candidate.subjectId) continue;
    const id = String(candidate.subjectId);
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    relatedPosts.push(normalizeItem(candidate));
  }

  return {
    subject,
    stars,
    seasons,
    relatedPosts,
    watchTimeLimit:
      typeof raw.watchTimeLimit === "number" ? raw.watchTimeLimit : null,
    isForbid: typeof raw.isForbid === "boolean" ? raw.isForbid : null,
  };
}

export function normalizeDownloads(raw: RawDownloads) {
  return {
    downloads: (raw.downloads ?? [])
      .filter((d) => d.url)
      .map((d) => ({
        id: d.id ?? null,
        format: d.format ?? null,
        downloadUrl: d.url,
        resolution: typeof d.resolution === "number" ? d.resolution : null,
        size: d.size ?? null,
        duration: typeof d.duration === "number" ? d.duration : null,
        codecName: d.codecName ?? null,
      })),
    captions: (raw.captions ?? [])
      .filter((c) => c.url)
      .map((c) => ({
        id: c.id ?? null,
        subtitleUrl: c.url,
        lan: c.lan ?? null,
        lanName: c.lanName ?? null,
        lanCode: c.lanCode ?? null,
        size: c.size ?? null,
        format: c.format ?? null,
      })),
  };
}
