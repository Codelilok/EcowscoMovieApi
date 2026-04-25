import { Router, type IRouter, type Request, type Response, type NextFunction } from "express";
import {
  GetHomepageResponse,
  SearchCatalogQueryParams,
  SearchCatalogResponse,
  GetTrendingResponse,
  GetItemDetailQueryParams,
  GetItemDetailResponse,
  GetDownloadsQueryParams,
  GetDownloadsResponse,
} from "@workspace/api-zod";
import {
  UpstreamError,
  fetchDetail,
  fetchDownloads,
  fetchHomepage,
  fetchSearch,
  normalizeDetail,
  normalizeDownloads,
  normalizeHomepage,
  normalizeItem,
  normalizeSearch,
} from "../lib/moviebox";
import { TtlCache } from "../lib/cache";

const router: IRouter = Router();

const homepageCache = new TtlCache<unknown>(5 * 60 * 1000);
const trendingCache = new TtlCache<unknown>(10 * 60 * 1000);
const searchCache = new TtlCache<unknown>(60 * 1000);
const detailCache = new TtlCache<unknown>(5 * 60 * 1000);
const downloadCache = new TtlCache<unknown>(60 * 1000);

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
    const raw = await fetchHomepage();
    const normalized = normalizeHomepage(raw);
    const data = GetHomepageResponse.parse(normalized);
    homepageCache.set("homepage", data);
    res.json(data);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/search", async (req, res, next: NextFunction) => {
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
      res.status(400).json({ error: "Invalid query", upstreamMessage: parsed.error.message });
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
    const normalized = normalizeSearch(raw);
    const data = SearchCatalogResponse.parse(normalized);
    searchCache.set(cacheKey, data);
    res.json(data);
  } catch (err) {
    handleError(req, res, err);
    next;
  }
});

router.get("/trending", async (req, res) => {
  try {
    const cached = trendingCache.get("trending");
    if (cached) {
      res.json(cached);
      return;
    }
    const [moviesRaw, seriesRaw] = await Promise.all([
      fetchSearch({ keyword: "trending", subjectType: 1, perPage: 24 }).catch(
        () => ({ pager: { page: 1, perPage: 24, hasMore: false, totalCount: 0 }, items: [] }),
      ),
      fetchSearch({ keyword: "trending", subjectType: 2, perPage: 24 }).catch(
        () => ({ pager: { page: 1, perPage: 24, hasMore: false, totalCount: 0 }, items: [] }),
      ),
    ]);
    const data = GetTrendingResponse.parse({
      movies: (moviesRaw.items ?? []).map(normalizeItem),
      series: (seriesRaw.items ?? []).map(normalizeItem),
    });
    trendingCache.set("trending", data);
    res.json(data);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/detail", async (req, res) => {
  try {
    const parsed = GetItemDetailQueryParams.safeParse({
      detailPath: req.query.detailPath,
    });
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "Invalid query", upstreamMessage: parsed.error.message });
      return;
    }
    const detailPath = parsed.data.detailPath;
    const cached = detailCache.get(detailPath);
    if (cached) {
      res.json(cached);
      return;
    }
    const raw = await fetchDetail(detailPath);
    const normalized = normalizeDetail(raw);
    const data = GetItemDetailResponse.parse(normalized);
    detailCache.set(detailPath, data);
    res.json(data);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/downloads", async (req, res) => {
  try {
    const parsed = GetDownloadsQueryParams.safeParse({
      subjectId: req.query.subjectId,
      season:
        req.query.season !== undefined ? Number(req.query.season) : undefined,
      episode:
        req.query.episode !== undefined
          ? Number(req.query.episode)
          : undefined,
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
    const data = GetDownloadsResponse.parse(normalized);
    downloadCache.set(cacheKey, data);
    res.json(data);
  } catch (err) {
    handleError(req, res, err);
  }
});

export default router;
