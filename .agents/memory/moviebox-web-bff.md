---
name: MovieBox web BFF limitation
description: Alternate web-BFF endpoints and downloader header profiles do not bypass the current data-center media block.
---

MovieBox's public web-BFF route can return `invalid region` from the Replit/data-center environment, while fresh signed MP4 URLs can still return `426` or `429` even with the alternate repository's MovieBox-origin header profile.

**Why:** Live requests against the same subject produced the same provider-side failures after testing web-BFF routing, MovieBox-origin headers, browser headers, and downloader-site referers.

**How to apply:** Preserve upstream 426/429 behavior and avoid treating the web-BFF route or an Origin-header change as a verified download fix. Browser redirects may still be useful, but they cannot guarantee playback when the provider blocks the client network.