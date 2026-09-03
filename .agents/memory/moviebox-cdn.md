---
name: MovieBox CDN behavior
description: Provider-side rate limiting and anti-bot responses observed while proxying signed media URLs.
---

Fresh MovieBox signed media URLs may still receive HTTP 429 or 426 from the CDN when requested from a server/data-center IP. Browser-like and mobile-style request headers, Range forwarding, and HTTP/2 do not guarantee acceptance.

**Why:** The provider's CDN can reject the proxy origin independently of URL freshness; treating every 429/426 as a stale-signature bug leads to ineffective retries.

**How to apply:** Keep signed URLs server-side, retry a fresh URL only a bounded number of times, forward the provider status to the client, and consider an alternate approved media source or hosting egress if sustained playback is required.