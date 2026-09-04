---
name: MovieBox CDN behavior
description: Provider-side rate limiting and anti-bot responses observed while proxying signed media URLs.
---

Fresh MovieBox signed MP4 URLs may still receive HTTP 429 or 426 from the CDN when requested from a server/data-center IP. The player API can also provide a signed DASH manifest on the MovieBox API host whose SACDN segments remain usable when the MP4 CDN is blocked.

**Why:** The provider's CDN can reject the proxy origin independently of URL freshness; treating every 429/426 as a stale-signature bug leads to ineffective retries, while the player path may use a different media delivery route.

**How to apply:** Keep signed URLs server-side, retry a fresh URL only a bounded number of times, and fall back to the player DASH source when MP4 delivery is blocked. Convert DASH server-side only when the consumer requires a progressive MP4 response.