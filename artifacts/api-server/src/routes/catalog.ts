import { Router, type IRouter, type Request, type Response } from "express";
import * as https from "https";
import * as http from "http";
import {
  GetHomepageResponse,
  SearchCatalogQueryParams,
  SearchCatalogResponse,
  GetItemDetailQueryParams,
  GetItemDetailResponse,
} from "@workspace/api-zod";
import {
  UpstreamError,
  fetchDetail,
  fetchDownloads,
  fetchHomepage,
  fetchSearch,
  normalizeDetail,
} from "../lib/moviebox";
import { TtlCache } from "../lib/cache";

const router: IRouter = Router();

const homepageCache = new TtlCache<unknown>(5 * 60 * 1000);
const searchCache = new TtlCache<unknown>(60 * 1000);
const detailCache = new TtlCache<unknown>(5 * 60 * 1000);
const downloadCache = new TtlCache<unknown>(2 * 60 * 1000);

function asApiError(err: unknown) {
  if (err instanceof UpstreamError) {
    return {
      status: err.status,
      body: {
        error: err.message,
        upstreamCode: err.upstreamCode,
        upstreamMessage: err.upstreamMessage,
      },
    };
  }
  return {
    status: 502,
    body: { error: err instanceof Error ? err.message : "Unknown upstream error" },
  };
}

function handleError(req: Request, res: Response, err: unknown) {
  const { status, body } = asApiError(err);
  req.log?.error({ err }, "moviebox upstream failure");
  res.status(status).json(body);
}

router.get("/homepage", async (req, res) => {
  try {
    const cached = homepageCache.get("homepage");
    if (cached) {
      res.json(cached);
      return;
    }
    const raw = (await fetchHomepage()) as unknown as Record<string, unknown>;
    const data: Record<string, unknown> = {
      topPickList: raw.topPickList ?? [],
      homeList: raw.homeList ?? [],
      url: raw.url ?? "",
      referer: raw.referer ?? "",
      allPlatform: raw.allPlatform ?? [],
      banner: raw.banner ?? null,
      live: raw.live ?? null,
      platformList: raw.platformList ?? [],
      shareParam: raw.shareParam ?? null,
      operatingList: raw.operatingList ?? [],
    };
    const envelope = GetHomepageResponse.parse({
      code: 200,
      creator: "Ecowsco",
      success: true,
      data,
    });
    homepageCache.set("homepage", envelope);
    res.json(envelope);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/search", async (req, res) => {
  try {
    const parsed = SearchCatalogQueryParams.safeParse({
      keyword: req.query.keyword,
      page:
        req.query.page !== undefined ? Number(req.query.page) : undefined,
      perPage:
        req.query.perPage !== undefined ? Number(req.query.perPage) : undefined,
      subjectType:
        req.query.subjectType !== undefined
          ? Number(req.query.subjectType)
          : undefined,
    });
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "Invalid query", upstreamMessage: parsed.error.message });
      return;
    }
    const { keyword, page, perPage, subjectType } = parsed.data;
    const cacheKey = `${keyword}|${page}|${perPage}|${subjectType}`;
    const cached = searchCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    const raw = await fetchSearch({
      keyword,
      page: page ?? 1,
      perPage: perPage ?? 24,
      subjectType: subjectType ?? 0,
    });
    const data: Record<string, unknown> = {
      pager: {
        hasMore: Boolean(raw.pager.hasMore),
        nextPage: raw.pager.nextPage !== undefined && raw.pager.nextPage !== null
          ? String(raw.pager.nextPage)
          : null,
        page: String(raw.pager.page),
        perPage: Number(raw.pager.perPage),
        totalCount: Number(raw.pager.totalCount),
      },
      items: raw.items ?? [],
      counts: raw.counts ?? [],
      url: raw.url ?? "",
      referer: raw.referer ?? "",
    };
    const envelope = SearchCatalogResponse.parse({
      code: 200,
      creator: "Ecowsco",
      success: true,
      data,
    });
    searchCache.set(cacheKey, envelope);
    res.json(envelope);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/detail", async (req, res) => {
  try {
    const parsed = GetItemDetailQueryParams.safeParse({
      subjectId: req.query.subjectId,
      detailPath: req.query.detailPath,
    });
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "Invalid query", upstreamMessage: parsed.error.message });
      return;
    }
    const { subjectId, detailPath } = parsed.data;
    if (!subjectId && !detailPath) {
      res.status(400).json({
        error: "Missing required parameter: provide subjectId or detailPath",
      });
      return;
    }
    const cacheKey = subjectId
      ? `id:${subjectId}`
      : `path:${detailPath ?? ""}`;
    const cached = detailCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    const raw = await fetchDetail({ subjectId, detailPath });
    const normalized = normalizeDetail(raw);
    const data = GetItemDetailResponse.parse(normalized);
    detailCache.set(cacheKey, data);
    res.json(data);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/download", async (req, res) => {
  try {
    const subjectId =
      typeof req.query.subjectId === "string" ? req.query.subjectId : null;
    if (!subjectId) {
      res
        .status(400)
        .json({ error: "Missing required parameter: subjectId" });
      return;
    }
    const seasonN =
      req.query.season !== undefined ? Number(req.query.season) : 0;
    const episodeN =
      req.query.episode !== undefined ? Number(req.query.episode) : 0;
    const resolutionParam =
      req.query.resolution !== undefined ? Number(req.query.resolution) : null;

    // Build origin for proxyUrl / downloadUrl
    const proto =
      (req.headers["x-forwarded-proto"] as string) || req.protocol;
    const host =
      (req.headers["x-forwarded-host"] as string) ||
      req.get("host") ||
      "";
    const origin = `${proto}://${host}`;

    // ── Redirect mode: resolution supplied ──────────────────────────────────
    if (resolutionParam !== null) {
      const cacheKey = `dl|${subjectId}|${seasonN}|${episodeN}`;
      let rawDl = downloadCache.get(cacheKey) as
        | Awaited<ReturnType<typeof fetchDownloads>>
        | undefined;
      if (!rawDl) {
        rawDl = await fetchDownloads({
          subjectId,
          season: seasonN,
          episode: episodeN,
        });
        downloadCache.set(cacheKey, rawDl);
      }
      const streams = (rawDl.downloads ?? []).filter((d) => d.url);
      if (streams.length === 0) {
        res.status(404).json({ error: "No streams available" });
        return;
      }
      const sorted = [...streams].sort(
        (a, b) => (b.resolution ?? 0) - (a.resolution ?? 0),
      );
      let chosen = sorted[0]!;
      if (resolutionParam > 0) {
        let bestDelta = Infinity;
        for (const d of sorted) {
          const delta = Math.abs((d.resolution ?? 0) - resolutionParam);
          if (delta < bestDelta) {
            bestDelta = delta;
            chosen = d;
          }
        }
      }
      const isDownload =
        typeof req.query.download === "string" &&
        ["1", "true", "yes"].includes(req.query.download.toLowerCase());

      const cdnUrl = new URL(chosen.url);
      const mod = cdnUrl.protocol === "https:" ? https : http;
      const reqHeaders: Record<string, string> = {
        Referer: "https://moviebox.ph/",
        Origin: "https://moviebox.ph",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      };
      const rangeHeader = req.headers["range"];
      if (rangeHeader) reqHeaders["Range"] = rangeHeader;

      mod.get(
        {
          hostname: cdnUrl.hostname,
          path: cdnUrl.pathname + cdnUrl.search,
          headers: reqHeaders,
        },
        (upstream) => {
          const status = upstream.statusCode ?? 200;
          if (status >= 300 && status < 400 && upstream.headers.location) {
            res.redirect(status, upstream.headers.location);
            return;
          }
          res.status(status);
          const ct = upstream.headers["content-type"] ?? "video/mp4";
          const cl = upstream.headers["content-length"];
          const cr = upstream.headers["content-range"];
          res.setHeader("Content-Type", ct);
          res.setHeader("Accept-Ranges", "bytes");
          if (cl) res.setHeader("Content-Length", cl);
          if (cr) res.setHeader("Content-Range", cr);
          res.setHeader(
            "Content-Disposition",
            isDownload
              ? `attachment; filename="${chosen.format?.toLowerCase() ?? "video"}.mp4"`
              : "inline",
          );
          upstream.pipe(res);
          upstream.on("error", (err) => {
            req.log?.error({ err }, "CDN stream error");
          });
        },
      ).on("error", (err) => {
        handleError(req, res, err);
      });
      return;
    }

    // ── Full JSON mode ───────────────────────────────────────────────────────
    const cacheKey = `full|${subjectId}|${seasonN}|${episodeN}`;
    const cached = downloadCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    // Fetch downloads + detail in parallel
    const [rawDl, rawDet] = await Promise.all([
      fetchDownloads({ subjectId, season: seasonN, episode: episodeN }),
      fetchDetail({ subjectId }).catch(() => null),
    ]);

    const subject = rawDet?.subject as Record<string, unknown> | undefined;

    // Build streams array
    const baseParams = `subjectId=${encodeURIComponent(subjectId)}&season=${seasonN}&episode=${episodeN}`;
    const streams = (rawDl.downloads ?? [])
      .filter((d) => d.url)
      .map((d) => ({
        format: d.format ?? "MP4",
        id: d.id ?? "",
        url: d.url,
        resolutions: String(d.resolution ?? ""),
        size: d.size ?? "",
        duration: d.duration ?? 0,
        codecName: d.codecName ?? "",
        proxyUrl: `${origin}/api/download?${baseParams}&resolution=${d.resolution ?? 0}`,
        downloadUrl: `${origin}/api/download?${baseParams}&resolution=${d.resolution ?? 0}&download=1`,
      }));

    // Map captions → subtitles
    const subtitles = (rawDl.captions ?? [])
      .filter((c) => c.url)
      .map((c) => ({
        language: c.lanName ?? c.lan ?? "",
        languageCode: c.lanCode ?? "",
        url: c.url,
        size:
          typeof c.size === "number"
            ? c.size
            : c.size
              ? Number(c.size)
              : 0,
      }));

    // Map dubs → audioTracks
    type RawDub = {
      subjectId?: string | number;
      lanName?: string;
      lanCode?: string;
      original?: boolean;
      detailPath?: string;
    };
    const dubs = ((subject?.dubs as RawDub[] | undefined) ?? []).map((d) => ({
      language: d.lanName ?? "",
      languageCode: d.lanCode ?? "",
      isOriginal: Boolean(d.original),
      subjectId: String(d.subjectId ?? ""),
      detailPath: d.detailPath ?? "",
    }));

    const data: Record<string, unknown> = {
      streams,
      freeNum: rawDl.freeNum ?? 999,
      limited: rawDl.limited ?? false,
      limitedCode: rawDl.limitedCode ?? "",
      dash: [],
      hls: [],
      hasResource: rawDl.hasResource ?? streams.length > 0,
      audioTracks: dubs,
      title: (subject?.title as string | undefined) ?? "",
      genre: (subject?.genre as string | undefined) ?? "",
      imdbRating: (subject?.imdbRatingValue as string | undefined) ?? "",
      cover:
        (
          (subject?.cover as Record<string, unknown> | undefined)
            ?.url as string | undefined
        ) ?? "",
      subtitles,
    };

    const envelope = {
      code: 200,
      creator: "Ecowsco",
      success: true,
      data,
      source: "bff",
    };

    downloadCache.set(cacheKey, envelope);
    res.json(envelope);
  } catch (err) {
    handleError(req, res, err);
  }
});

export default router;
