import { spawn } from "node:child_process";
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
  fetchPlayerSources,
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

type DownloadQuery = {
  subjectId: string;
  season: number;
  episode: number;
  resolution?: number;
  lang?: string;
};

type DownloadVariant = NonNullable<
  Awaited<ReturnType<typeof fetchDownloads>>["downloads"]
>[number];

function parseNonNegativeInteger(
  value: unknown,
  name: string,
  defaultValue?: number,
): number | undefined {
  if (value === undefined && defaultValue !== undefined) return defaultValue;
  if (typeof value !== "string" || value.trim() === "") {
    throw new UpstreamError(`Invalid query parameter: ${name}`, 400);
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new UpstreamError(`Invalid query parameter: ${name}`, 400);
  }
  return parsed;
}

function isTruthyQueryValue(value: unknown): boolean {
  return value === "1" || value === "true";
}

function requestOrigin(req: Request): string {
  const forwardedProto = req.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = req.get("x-forwarded-host")?.split(",")[0]?.trim();
  const protocol = forwardedProto || req.protocol;
  const host = forwardedHost || req.get("host");
  return `${protocol}://${host}`;
}

function ownDownloadUrl(
  req: Request,
  query: DownloadQuery & {
    download?: boolean;
    caption?: boolean;
    redirect?: boolean;
  },
): string {
  const url = new URL("/api/download", requestOrigin(req));
  url.searchParams.set("subjectId", query.subjectId);
  if (query.season > 0) url.searchParams.set("season", String(query.season));
  if (query.episode > 0) url.searchParams.set("episode", String(query.episode));
  if (query.resolution !== undefined) {
    url.searchParams.set("resolution", String(query.resolution));
  }
  if (query.lang) url.searchParams.set("lang", query.lang);
  if (query.download) url.searchParams.set("download", "1");
  if (query.caption) url.searchParams.set("caption", "1");
  if (query.redirect) url.searchParams.set("redirect", "1");
  return url.toString();
}

function findResolution(
  downloads: DownloadVariant[],
  resolution: number,
): DownloadVariant | undefined {
  return downloads.find((download) => Number(download.resolution) === resolution);
}

function matchesLanguage(
  caption: {
    lan?: string;
    lanName?: string;
    lanCode?: string;
  },
  lang: string,
): boolean {
  const wanted = lang.trim().toLowerCase();
  return [caption.lan, caption.lanName, caption.lanCode]
    .filter((value): value is string => typeof value === "string")
    .some((value) => value.toLowerCase() === wanted);
}

function filenamePart(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/g, "") || "download";
}

function mediaFilename(
  title: string,
  season: number,
  episode: number,
  suffix: string,
  extension: string,
): string {
  const episodePart =
    season > 0 || episode > 0
      ? ` S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")}`
      : "";
  return `${filenamePart(title)}${episodePart}${suffix}.${filenamePart(extension).toLowerCase()}`;
}

function titleFromDetail(
  detail: Awaited<ReturnType<typeof fetchDetail>> | null,
  subjectId: string,
): string {
  const subject = detail?.subject as Record<string, unknown> | undefined;
  return typeof subject?.title === "string" && subject.title.trim()
    ? subject.title
    : subjectId;
}

function setAttachmentHeader(res: Response, filename: string) {
  const asciiFallback = filename
    .normalize("NFKD")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/["\\]/g, "_") || "download";
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
  );
}

function forwardStreamingHeaders(upstream: globalThis.Response, res: Response) {
  for (const header of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
  ]) {
    const value = upstream.headers.get(header);
    if (value) res.setHeader(header, value);
  }
}

async function streamUpstreamResponse(
  upstream: globalThis.Response,
  res: Response,
  filename?: string,
): Promise<void> {
  forwardStreamingHeaders(upstream, res);
  if (filename) {
    setAttachmentHeader(res, filename);
  }

  res.status(upstream.status);
  if (!upstream.body) {
    res.end();
    return;
  }

  const { Readable } = await import("node:stream");
  Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]).pipe(res);
}

async function fetchFreshVideo(
  query: DownloadQuery,
  rangeHeader: string | undefined,
): Promise<{ response: globalThis.Response; variant: DownloadVariant }> {
  let lastResponse: globalThis.Response | undefined;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const raw = await fetchDownloads(query);
    const variant = findResolution(raw.downloads ?? [], query.resolution!);
    if (!variant?.url) {
      throw new UpstreamError(
        `No download found for resolution ${query.resolution}p`,
        404,
      );
    }

    try {
      const headers: Record<string, string> = {
        Accept: "*/*",
        "User-Agent": "okhttp/4.12.0",
        Referer: "https://fmoviesunblocked.net/",
        Origin: "https://fmoviesunblocked.net",
      };
      if (rangeHeader) headers.Range = rangeHeader;

      const response = await fetch(variant.url, {
        headers,
        redirect: "follow",
      });
      lastResponse = response;

      // Signed URLs can expire between resolution and the CDN request. Fetch
      // a fresh provider response once before returning the CDN failure.
      if (
        attempt === 0 &&
        [401, 403, 404, 426, 429].includes(response.status)
      ) {
        await response.body?.cancel();
        continue;
      }

      return { response, variant };
    } catch (err) {
      if (attempt === 1) throw err;
    }
  }

  throw new UpstreamError(
    `Video provider returned status ${lastResponse?.status ?? "unknown"}`,
    lastResponse?.status ?? 502,
  );
}

function xmlAttribute(attributes: string, name: string): string | undefined {
  const match = attributes.match(
    new RegExp(`${name}="([^"]*)"`, "i"),
  );
  return match?.[1];
}

async function fetchPlayerMp4(
  query: DownloadQuery,
  rangeHeader: string | undefined,
): Promise<{ response: globalThis.Response; variant: DownloadVariant }> {
  const detail = await fetchDetail({ subjectId: query.subjectId });
  const detailPath =
    typeof detail.subject?.detailPath === "string"
      ? detail.subject.detailPath
      : undefined;
  if (!detailPath) {
    throw new UpstreamError(
      "MovieBox did not provide a detail path for the player",
      502,
    );
  }

  const player = await fetchPlayerSources({
    subjectId: query.subjectId,
    season: query.season,
    episode: query.episode,
    detailPath,
  });
  const streams = (player.streams ?? [])
    .filter((item) => item.url)
    .sort(
      (left, right) =>
        Math.abs(Number(left.resolutions) - (query.resolution ?? 1080)) -
        Math.abs(Number(right.resolutions) - (query.resolution ?? 1080)),
    );
  const stream = streams[0];
  if (!stream?.url) {
    throw new UpstreamError(
      "MovieBox did not provide a playable MP4 source",
      404,
    );
  }
  const streamUrl = stream.url;

  const headers: Record<string, string> = {
    Accept: "*/*",
    "User-Agent": "okhttp/4.12.0",
    Referer: "https://fmoviesunblocked.net/",
    Origin: "https://fmoviesunblocked.net",
  };
  if (rangeHeader) headers.Range = rangeHeader;

  const response = await fetch(stream.url, {
    headers,
    redirect: "follow",
  });
  return {
    response,
    variant: {
      id: stream.id,
      url: streamUrl,
      resolution: Number(stream.resolutions) || query.resolution,
      format: stream.format ?? "mp4",
      size: stream.size !== undefined ? String(stream.size) : undefined,
      duration: stream.duration,
      codecName: stream.codecName,
    },
  };
}

async function fetchDashManifest(
  query: DownloadQuery,
): Promise<{ url: string; videoIndex: number }> {
  const detail = await fetchDetail({ subjectId: query.subjectId });
  const detailPath =
    typeof detail.subject?.detailPath === "string"
      ? detail.subject.detailPath
      : undefined;
  if (!detailPath) {
    throw new UpstreamError(
      "MovieBox did not provide a detail path for the player",
      502,
    );
  }

  const player = await fetchPlayerSources({
    subjectId: query.subjectId,
    season: query.season,
    episode: query.episode,
    detailPath,
  });
  const manifestUrl = player.dash?.find((item) => item.url)?.url;
  if (!manifestUrl) {
    throw new UpstreamError(
      "MovieBox did not provide a DASH media source",
      404,
    );
  }

  const manifestResponse = await fetch(manifestUrl, {
    headers: {
      Accept: "*/*",
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64; rv:137.0) Gecko/20100101 Firefox/137.0",
      Referer: "https://videodownloader.site/",
    },
    redirect: "follow",
  });
  if (!manifestResponse.ok) {
    throw new UpstreamError(
      `MovieBox DASH manifest returned status ${manifestResponse.status}`,
      manifestResponse.status,
    );
  }

  const manifest = await manifestResponse.text();
  const representations = [...manifest.matchAll(/<Representation\b([^>]*)>/gi)]
    .map((match) => {
      const attributes = match[1] ?? "";
      const mimeType = xmlAttribute(attributes, "mimeType")?.toLowerCase();
      const height = Number(xmlAttribute(attributes, "height"));
      return { mimeType, height };
    })
    .filter(
      (representation) =>
        representation.mimeType?.startsWith("video/") &&
        Number.isFinite(representation.height),
    );

  let videoIndex = 0;
  if (representations.length > 0) {
    const target = query.resolution ?? 1080;
    const selected = representations.reduce((best, candidate, index) => {
      const bestDistance = Math.abs(best.height - target);
      const candidateDistance = Math.abs(candidate.height - target);
      return candidateDistance < bestDistance
        ? { height: candidate.height, index }
        : best;
    }, { height: representations[0].height, index: 0 });
    videoIndex = selected.index;
  }

  return { url: manifestUrl, videoIndex };
}

async function streamDashAsMp4(
  query: DownloadQuery,
  res: Response,
  filename?: string,
): Promise<void> {
  const { url, videoIndex } = await fetchDashManifest(query);
  const ffmpeg = spawn(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-user_agent",
      "Mozilla/5.0 (X11; Linux x86_64; rv:137.0) Gecko/20100101 Firefox/137.0",
      "-headers",
      "Referer: https://videodownloader.site/\r\n",
      "-i",
      url,
      "-map",
      `0:v:${videoIndex}`,
      "-map",
      "0:a:0?",
      "-c",
      "copy",
      "-movflags",
      "frag_keyframe+empty_moov+default_base_moof",
      "-f",
      "mp4",
      "pipe:1",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  let started = false;
  let clientClosed = false;
  let errorText = "";

  ffmpeg.stderr.setEncoding("utf8");
  ffmpeg.stderr.on("data", (chunk: string) => {
    errorText = `${errorText}${chunk}`.slice(-4000);
  });

  ffmpeg.stdout.on("data", (chunk: Buffer) => {
    if (clientClosed) return;
    if (!started) {
      started = true;
      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("Accept-Ranges", "none");
      if (filename) {
        setAttachmentHeader(res, filename);
      }
      res.status(200);
    }
    if (!res.write(chunk)) ffmpeg.stdout.pause();
  });

  res.on("drain", () => ffmpeg.stdout.resume());
  res.on("close", () => {
    clientClosed = true;
    if (!ffmpeg.killed) ffmpeg.kill("SIGTERM");
  });

  ffmpeg.stdout.on("end", () => {
    if (!res.writableEnded && !clientClosed) res.end();
  });

  await new Promise<void>((resolve) => {
    ffmpeg.once("error", (err) => {
      if (!started && !res.headersSent) {
        res.status(502).json({
          error: "Unable to start the media transcoder",
          detail: err.message,
        });
      }
      resolve();
    });
    ffmpeg.once("close", (code) => {
      if (!started && !res.headersSent && !clientClosed) {
        res.status(502).json({
          error: "DASH media conversion failed",
          detail: errorText.trim() || `ffmpeg exited with code ${code}`,
        });
      }
      resolve();
    });
  });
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
      res.status(400).json({ error: "Missing required parameter: subjectId" });
      return;
    }
    const seasonN = parseNonNegativeInteger(req.query.season, "season", 0)!;
    const episodeN = parseNonNegativeInteger(req.query.episode, "episode", 0)!;
    const resolutionN =
      req.query.resolution !== undefined
        ? parseNonNegativeInteger(req.query.resolution, "resolution")
        : undefined;
    const lang =
      typeof req.query.lang === "string" && req.query.lang.trim()
        ? req.query.lang.trim()
        : undefined;
    const download = isTruthyQueryValue(req.query.download);
    const caption = isTruthyQueryValue(req.query.caption);
    const redirect = isTruthyQueryValue(req.query.redirect);
    const query: DownloadQuery = {
      subjectId,
      season: seasonN,
      episode: episodeN,
      resolution: resolutionN,
      lang,
    };

    // A caption URL is also kept behind this endpoint so no temporary CDN
    // address is ever returned to API consumers.
    if (caption) {
      const [rawDl, rawDet] = await Promise.all([
        fetchDownloads(query),
        fetchDetail({ subjectId }).catch(() => null),
      ]);
      const selectedCaption = (rawDl.captions ?? []).find((item) =>
        lang ? matchesLanguage(item, lang) : Boolean(item.url),
      );
      if (!selectedCaption?.url) {
        res.status(404).json({
          error: lang
            ? `No subtitle found for language ${lang}`
            : "No subtitles found",
        });
        return;
      }

      const captionResponse = await fetch(selectedCaption.url, {
        redirect: "follow",
      });
      if (!captionResponse.ok) {
        res.status(captionResponse.status).json({
          error: `Subtitle provider returned status ${captionResponse.status}`,
        });
        return;
      }
      const title = titleFromDetail(rawDet, subjectId);
      const language =
        selectedCaption.lanCode ??
        selectedCaption.lan ??
        selectedCaption.lanName ??
        lang ??
        "subtitle";
      const extension = selectedCaption.format?.replace(/^\./, "") || "srt";
      const filename = mediaFilename(
        title,
        seasonN,
        episodeN,
        ` ${filenamePart(language)}`,
        extension,
      );
      await streamUpstreamResponse(captionResponse, res, filename);
      return;
    }

    // A resolution turns this same endpoint into a server-side BFF stream.
    // Every request resolves a fresh signed provider URL; no signed URL is
    // cached or included in the response.
    if (resolutionN !== undefined) {
      const rangeHeader =
        typeof req.headers.range === "string" ? req.headers.range : undefined;
      if (redirect) {
        const [rawDl, rawDet] = await Promise.all([
          fetchDownloads(query),
          fetchDetail({ subjectId }).catch(() => null),
        ]);
        const variant = findResolution(rawDl.downloads ?? [], resolutionN);
        if (!variant?.url) {
          throw new UpstreamError(
            `No download found for resolution ${resolutionN}p`,
            404,
          );
        }
        const title = titleFromDetail(rawDet, subjectId);
        const filename = mediaFilename(
          title,
          seasonN,
          episodeN,
          ` ${variant.resolution ?? resolutionN}p`,
          variant.format?.replace(/^\./, "") || "mp4",
        );
        if (download) setAttachmentHeader(res, filename);
        res.redirect(302, variant.url);
        return;
      }
      const [{ response, variant }, rawDet] = await Promise.all([
        fetchFreshVideo(query, rangeHeader),
        fetchDetail({ subjectId }).catch(() => null),
      ]);
      const title = titleFromDetail(rawDet, subjectId);
      const filename = mediaFilename(
        title,
        seasonN,
        episodeN,
        ` ${variant.resolution ?? resolutionN}p`,
        variant.format?.replace(/^\./, "") || "mp4",
      );
      if (response.ok || response.status === 206) {
        await streamUpstreamResponse(
          response,
          res,
          download ? filename : undefined,
        );
      } else if ([401, 403, 404, 426, 429, 500, 502, 503].includes(response.status)) {
        await response.body?.cancel();
        if (redirect || response.status === 426 || response.status === 429) {
          setAttachmentHeader(res, filename);
          res.redirect(302, variant.url);
          return;
        }
        try {
          await streamDashAsMp4(query, res, download ? filename : undefined);
        } catch (err) {
          // Some titles expose playable MP4s under `streams` but have no DASH
          // manifest. Try that provider path before returning the fallback
          // error to the client.
          if (!(err instanceof UpstreamError) || res.headersSent) throw err;

          const playerVideo = await fetchPlayerMp4(query, rangeHeader);
          if (!playerVideo.response.ok && playerVideo.response.status !== 206) {
            await playerVideo.response.body?.cancel();
            if (redirect) {
              setAttachmentHeader(res, filename);
              res.redirect(302, playerVideo.variant.url);
              return;
            }
            throw new UpstreamError(
              `MovieBox player stream returned status ${playerVideo.response.status}`,
              playerVideo.response.status,
            );
          }
          await streamUpstreamResponse(
            playerVideo.response,
            res,
            download ? filename : undefined,
          );
        }
      } else {
        await streamUpstreamResponse(
          response,
          res,
          download ? filename : undefined,
        );
      }
      return;
    }

    // ── JSON mode: return all streams + subtitles ────────────────────────────
    const [rawDl, rawDet] = await Promise.all([
      fetchDownloads(query),
      fetchDetail({ subjectId }).catch(() => null),
    ]);

    const subject = rawDet?.subject as Record<string, unknown> | undefined;
    const title = (subject?.title as string | undefined) ?? "";

    const results = (rawDl.downloads ?? [])
      .filter((d) => d.url)
      .map((d) => {
        const quality = `${d.resolution ?? 0}p`;
        const streamQuery: DownloadQuery = {
          ...query,
          resolution:
            typeof d.resolution === "number" ? d.resolution : undefined,
        };
        return {
          id: d.id ?? "",
          quality,
          filename: mediaFilename(
            title || subjectId,
            seasonN,
            episodeN,
            ` ${quality}`,
            d.format ?? "mp4",
          ),
          download_url: ownDownloadUrl(req, {
            ...streamQuery,
            download: true,
            redirect: true,
          }),
          stream_url: ownDownloadUrl(req, streamQuery),
          size: String(d.size ?? ""),
          format: (d.format ?? "mp4").toLowerCase(),
        };
      });

    const subtitles = (rawDl.captions ?? [])
      .filter((c) => c.url)
      .map((c) => {
        const language = c.lanCode ?? c.lan ?? c.lanName ?? "subtitle";
        return {
          id: c.id ?? "",
          lan: c.lanCode ?? c.lan ?? "",
          lanName: c.lanName ?? c.lan ?? "",
          filename: mediaFilename(
            title || subjectId,
            seasonN,
            episodeN,
            ` ${filenamePart(language)}`,
            c.format?.replace(/^\./, "") || "srt",
          ),
          url: ownDownloadUrl(req, {
            ...query,
            lang: language,
            caption: true,
          }),
          size: String(c.size ?? ""),
          delay: 0,
        };
      });

    const envelope = {
      status: 200,
      success: true,
      creator: "Ecowsco",
      results,
      subtitles,
    };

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

    const cacheKey = `trending|${page}|${perPage}|${subjectType}`;
    const cached = trendingCache.get(cacheKey);
    if (cached) { res.json(cached); return; }

    const raw = await fetchTrending({ page, perPage, subjectType });
    const items = (raw.subjectList ?? []).map(normalizeItem).slice(0, perPage);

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

    // The upstream filter endpoint ignores subjectType entirely and floods early pages
    // with sports/misc content. We always fetch multiple pages in parallel and filter
    // client-side:
    //   subjectType=0 (default) → movies (1) OR series (2)
    //   subjectType=1           → movies only
    //   subjectType=2           → series only
    //   subjectType=N (other)   → exact match on N
    const UPSTREAM_PER_PAGE = 24;
    const pageNums = Array.from({ length: 5 }, (_, i) => Math.max(1, page) + i);

    const results = await Promise.all(
      pageNums.map((p) =>
        fetchFilter({ subjectType: 0, page: p, perPage: UPSTREAM_PER_PAGE, sort }),
      ),
    );
    const rawPager = results[0].pager;
    const allNormalized = results.flatMap((r) => (r.items ?? []).map(normalizeItem));

    const items = allNormalized
      .filter((item) => {
        if (subjectType === 0) return item.subjectType === 1 || item.subjectType === 2;
        return item.subjectType === subjectType;
      })
      .slice(0, perPage);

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
