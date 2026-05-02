import { Router, type IRouter, type Request, type Response } from "express";
import {
  GetHomepageResponse,
  SearchCatalogQueryParams,
  SearchCatalogResponse,
  GetItemDetailQueryParams,
  GetItemDetailResponse,
  GetDownloadQueryParams,
  GetDownloadResponse,
  GetStreamQueryParams,
  GetStreamResponse,
} from "@workspace/api-zod";
import {
  UpstreamError,
  fetchDetail,
  fetchDownloads,
  fetchHomepage,
  fetchSearch,
  normalizeDetail,
  normalizeDownloads,
} from "../lib/moviebox";
import { TtlCache } from "../lib/cache";

const router: IRouter = Router();

const homepageCache = new TtlCache<unknown>(5 * 60 * 1000);
const searchCache = new TtlCache<unknown>(60 * 1000);
const detailCache = new TtlCache<unknown>(5 * 60 * 1000);
const downloadCache = new TtlCache<unknown>(60 * 1000);
const streamCache = new TtlCache<unknown>(60 * 1000);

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
    const parsed = GetDownloadQueryParams.safeParse({
      subjectId: req.query.subjectId,
      season:
        req.query.season !== undefined ? Number(req.query.season) : undefined,
      episode:
        req.query.episode !== undefined ? Number(req.query.episode) : undefined,
    });
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "Invalid query", upstreamMessage: parsed.error.message });
      return;
    }
    const { subjectId, season, episode } = parsed.data;
    const cacheKey = `${subjectId}|${season ?? 0}|${episode ?? 0}`;
    const cached = downloadCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    const raw = await fetchDownloads({
      subjectId,
      season: season ?? 0,
      episode: episode ?? 0,
    });
    const normalized = normalizeDownloads(raw);
    const data = GetDownloadResponse.parse(normalized);
    downloadCache.set(cacheKey, data);
    res.json(data);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/stream", async (req, res) => {
  try {
    const redirectFlag =
      typeof req.query.redirect === "string" &&
      ["1", "true", "yes"].includes(req.query.redirect.toLowerCase());

    const parsed = GetStreamQueryParams.safeParse({
      subjectId: req.query.subjectId,
      season:
        req.query.season !== undefined ? Number(req.query.season) : undefined,
      episode:
        req.query.episode !== undefined ? Number(req.query.episode) : undefined,
      resolution:
        req.query.resolution !== undefined
          ? Number(req.query.resolution)
          : undefined,
      redirect: redirectFlag,
    });
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "Invalid query", upstreamMessage: parsed.error.message });
      return;
    }

    const { subjectId, season, episode, resolution } = parsed.data;
    const seasonN = season ?? 0;
    const episodeN = episode ?? 0;
    const resolutionN = resolution ?? 0;
    const cacheKey = `${subjectId}|${seasonN}|${episodeN}|${resolutionN}`;

    let payload = streamCache.get(cacheKey) as
      | typeof GetStreamResponse._type
      | undefined;

    if (!payload) {
      const raw = await fetchDownloads({
        subjectId,
        season: seasonN,
        episode: episodeN,
      });
      const normalized = normalizeDownloads(raw);
      const downloads = (normalized.downloads ?? []).filter(
        (d) => d.downloadUrl,
      );
      if (downloads.length === 0) {
        res
          .status(404)
          .json({ error: "No stream available for this subject" });
        return;
      }
      const sorted = [...downloads].sort(
        (a, b) => (b.resolution ?? 0) - (a.resolution ?? 0),
      );
      let chosen = sorted[0]!;
      if (resolutionN > 0) {
        let bestDelta = Number.POSITIVE_INFINITY;
        for (const d of sorted) {
          const r = d.resolution ?? 0;
          const delta = Math.abs(r - resolutionN);
          if (delta < bestDelta) {
            bestDelta = delta;
            chosen = d;
          }
        }
      }
      payload = GetStreamResponse.parse({
        subjectId,
        season: seasonN,
        episode: episodeN,
        streamUrl: chosen.downloadUrl,
        resolution: chosen.resolution ?? null,
        format: chosen.format ?? null,
        size: chosen.size ?? null,
        codecName: chosen.codecName ?? null,
        availableResolutions: sorted
          .map((d) => d.resolution ?? 0)
          .filter((r) => r > 0),
        captions: normalized.captions ?? [],
      });
      streamCache.set(cacheKey, payload);
    }

    if (redirectFlag) {
      res.redirect(302, payload.streamUrl);
      return;
    }
    res.json(payload);
  } catch (err) {
    handleError(req, res, err);
  }
});

export default router;
