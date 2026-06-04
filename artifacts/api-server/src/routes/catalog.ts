import { Router, type IRouter, type Request, type Response } from "express";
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
  fetchDetailRec,
  fetchDownloads,
  fetchFilter,
  fetchHomepage,
  fetchSearch,
  fetchTrending,
  normalizeDetail,
  normalizeItem,
} from "../lib/moviebox";
import { TtlCache } from "../lib/cache";

const router: IRouter = Router();

const homepageCache = new TtlCache<unknown>(5 * 60 * 1000);
const searchCache = new TtlCache<unknown>(60 * 1000);
const detailCache = new TtlCache<unknown>(5 * 60 * 1000);
const downloadCache = new TtlCache<unknown>(2 * 60 * 1000);
const trendingCache = new TtlCache<unknown>(3 * 60 * 1000);
const rankingCache = new TtlCache<unknown>(5 * 60 * 1000);
const recommendCache = new TtlCache<unknown>(5 * 60 * 1000);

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
    // ── URL passthrough mode: download_url link was followed ─────────────────
    const urlParam =
      typeof req.query.url === "string" ? req.query.url : null;
    if (urlParam) {
      const cdnUrl = decodeURIComponent(urlParam);
      const quality =
        typeof req.query.quality === "string" ? req.query.quality : "video";
      const titleRaw =
        typeof req.query.title === "string"
          ? decodeURIComponent(req.query.title)
          : "video";
      const filename = `${titleRaw}_${quality}.mp4`.replace(
        /[^\w.\-]/g,
        "_",
      );
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(
        `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Download</title></head><body><a id="dl" href="${cdnUrl}" download="${filename}"></a><script>document.getElementById('dl').click();</script></body></html>`,
      );
      return;
    }

    // ── JSON mode: return all streams + subtitles ────────────────────────────
    const subjectId =
      typeof req.query.subjectId === "string" ? req.query.subjectId : null;
    if (!subjectId) {
      res.status(400).json({ error: "Missing required parameter: subjectId" });
      return;
    }
    const seasonN =
      req.query.season !== undefined ? Number(req.query.season) : 0;
    const episodeN =
      req.query.episode !== undefined ? Number(req.query.episode) : 0;

    const proto =
      (req.headers["x-forwarded-proto"] as string) || req.protocol;
    const host =
      (req.headers["x-forwarded-host"] as string) ||
      req.get("host") ||
      "";
    const origin = `${proto}://${host}`;

    const cacheKey = `gft|${subjectId}|${seasonN}|${episodeN}`;
    const cached = downloadCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const [rawDl, rawDet] = await Promise.all([
      fetchDownloads({ subjectId, season: seasonN, episode: episodeN }),
      fetchDetail({ subjectId }).catch(() => null),
    ]);

    const subject = rawDet?.subject as Record<string, unknown> | undefined;
    const title = (subject?.title as string | undefined) ?? "";

    const results = (rawDl.downloads ?? [])
      .filter((d) => d.url)
      .map((d) => {
        const quality = `${d.resolution ?? 0}p`;
        return {
          id: d.id ?? "",
          quality,
          download_url: d.url,
          stream_url: d.url,
          size: String(d.size ?? ""),
          format: (d.format ?? "mp4").toLowerCase(),
        };
      });

    const subtitles = (rawDl.captions ?? [])
      .filter((c) => c.url)
      .map((c) => ({
        id: c.id ?? "",
        lan: c.lanCode ?? c.lan ?? "",
        lanName: c.lanName ?? c.lan ?? "",
        url: c.url,
        size: String(c.size ?? ""),
        delay: 0,
      }));

    const envelope = {
      status: 200,
      success: true,
      creator: "Ecowsco",
      results,
      subtitles,
    };

    downloadCache.set(cacheKey, envelope);
    res.json(envelope);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/trending", async (req, res) => {
  try {
    const page = req.query.page !== undefined ? Number(req.query.page) : 1;
    const perPage = req.query.perPage !== undefined ? Number(req.query.perPage) : 24;
    const subjectType = req.query.subjectType !== undefined ? Number(req.query.subjectType) : 0;
    const tabId = typeof req.query.tabId === "string" ? req.query.tabId : undefined;
    const currentYear = new Date().getFullYear();
    const minYear =
      req.query.minYear !== undefined
        ? Number(req.query.minYear)
        : currentYear; // Default: only show titles from the current year

    const cacheKey = `trending|${page}|${perPage}|${subjectType}|${tabId ?? ""}|${minYear}`;
    const cached = trendingCache.get(cacheKey);
    if (cached) { res.json(cached); return; }

    // Fetch the max upstream page (60) to get the biggest pool to filter from
    const raw = await fetchTrending({ page, perPage: 60, subjectType, tabId });
    const allItems = (raw.subjectList ?? []).map(normalizeItem);

    let items: typeof allItems;
    if (minYear > 0) {
      const recent = allItems.filter((item) => {
        const year = item.releaseDate ? Number(item.releaseDate.substring(0, 4)) : 0;
        return year >= minYear;
      });
      // If any matching items found use them; otherwise fall back to unfiltered (original behaviour)
      items = recent.length > 0 ? recent.slice(0, perPage) : allItems.slice(0, perPage);
    } else {
      items = allItems.slice(0, perPage);
    }

    const pager = {
      page: String(raw.pager.page),
      perPage: perPage,
      nextPage: raw.pager.nextPage != null ? String(raw.pager.nextPage) : null,
      hasMore: Boolean(raw.pager.hasMore),
      totalCount: Number(raw.pager.totalCount),
    };
    const envelope = { code: 200, creator: "Ecowsco", success: true, data: { pager, items } };
    trendingCache.set(cacheKey, envelope);
    res.json(envelope);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/ranking", async (req, res) => {
  try {
    const page = req.query.page !== undefined ? Number(req.query.page) : 1;
    const perPage = req.query.perPage !== undefined ? Number(req.query.perPage) : 24;
    const subjectType = req.query.subjectType !== undefined ? Number(req.query.subjectType) : 0;
    const sort = typeof req.query.sort === "string" ? req.query.sort : "hot";

    const cacheKey = `ranking|${page}|${perPage}|${subjectType}|${sort}`;
    const cached = rankingCache.get(cacheKey);
    if (cached) { res.json(cached); return; }

    // The upstream filter endpoint ignores subjectType and returns sports/misc on early
    // pages. Fetch several pages in parallel, then filter client-side to movies (1) and
    // TV series (2) when no explicit subjectType is requested.
    const filterToMediaOnly = subjectType === 0;
    const UPSTREAM_PER_PAGE = 24;

    let items: ReturnType<typeof normalizeItem>[];
    let rawPager: { page: string | number; perPage: number; nextPage?: string | number; hasMore: boolean; totalCount: number };

    if (filterToMediaOnly) {
      // Fetch 5 pages in parallel to build a pool big enough to yield perPage media items
      const pagesToFetch = Math.min(5, page + 4);
      const startPage = Math.max(1, page);
      const pageNums = Array.from({ length: pagesToFetch }, (_, i) => startPage + i);

      const results = await Promise.all(
        pageNums.map((p) =>
          fetchFilter({ subjectType: 0, page: p, perPage: UPSTREAM_PER_PAGE, sort }),
        ),
      );
      rawPager = results[0].pager;
      const all = results.flatMap((r) => (r.items ?? []).map(normalizeItem));
      items = all
        .filter((item) => item.subjectType === 1 || item.subjectType === 2)
        .slice(0, perPage);
    } else {
      const raw = await fetchFilter({ subjectType, page, perPage, sort });
      rawPager = raw.pager;
      items = (raw.items ?? []).map(normalizeItem).slice(0, perPage);
    }

    const pager = {
      page: String(rawPager.page),
      perPage: perPage,
      nextPage: rawPager.nextPage != null ? String(rawPager.nextPage) : null,
      hasMore: Boolean(rawPager.hasMore),
      totalCount: Number(rawPager.totalCount),
    };
    const envelope = { code: 200, creator: "Ecowsco", success: true, data: { pager, items } };
    rankingCache.set(cacheKey, envelope);
    res.json(envelope);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/recommend", async (req, res) => {
  try {
    const subjectId = typeof req.query.subjectId === "string" ? req.query.subjectId : null;
    if (!subjectId) {
      res.status(400).json({ error: "Missing required parameter: subjectId" });
      return;
    }
    const page = req.query.page !== undefined ? Number(req.query.page) : 1;
    const perPage = req.query.perPage !== undefined ? Number(req.query.perPage) : 12;

    const cacheKey = `rec|${subjectId}|${page}|${perPage}`;
    const cached = recommendCache.get(cacheKey);
    if (cached) { res.json(cached); return; }

    const raw = await fetchDetailRec({ subjectId, page, perPage });
    const items = (raw.items ?? []).map(normalizeItem);
    const envelope = { code: 200, creator: "Ecowsco", success: true, data: { items } };
    recommendCache.set(cacheKey, envelope);
    res.json(envelope);
  } catch (err) {
    handleError(req, res, err);
  }
});

router.get("/stream", async (req, res) => {
  try {
    const urlParam =
      typeof req.query.url === "string" ? req.query.url : null;
    if (!urlParam) {
      res.status(400).json({ error: "Missing required parameter: url" });
      return;
    }
    res.redirect(302, decodeURIComponent(urlParam));
  } catch (err) {
    handleError(req, res, err);
  }
});

export default router;
