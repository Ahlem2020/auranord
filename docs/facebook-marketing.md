# Aura Nord Facebook publishing

Implemented at `/admin/marketing?tab=facebook`. Email waitlist/campaign tabs are preserved. This implements organic Page text/photo publishing, drafts, preview, local queue, daily rotation/generation (Claude captions, AI images), cancel-before-publish, delete-from-Facebook, delivery history, connection verification with follower count, recent reactions/comments/shares, and a comments inbox (reply, Claude-drafted reply, hide/unhide, delete). It does not implement every Meta product: paid ads, reels/video, Messenger, WhatsApp, lead ads, Page insights metrics and Instagram are separate integrations. None are silently enabled or charged.

## Start with no AI fees

1. Configure the Page secrets below on the actual server.
2. Open Facebook in Marketing and click Verify connection.
3. Four existing cinematic ads with the original Aura Nord logo are available. Upload more images if needed. Files are compressed before storing in D1.
4. Select images in Daily automation, leave mode as Existing images + prepared captions, choose hour/time zone, enable daily content and save.
5. Enable automatic publishing only when ready; otherwise each day creates a draft. Saving paid settings or activating automation has not been done by the code change.
6. Configure the scheduler. Without it, manual publishing works but queued/daily publishing does not run.

## Meta app and Page access token

Your screenshot already shows the `auranord` app and **Manage everything on your Page**. That is the relevant use case for ordinary Page posts. It is different from “Create & manage ads”.

- App dashboard: https://developers.facebook.com/apps/
- Graph API Explorer: https://developers.facebook.com/tools/explorer/
- Access Token Debugger: https://developers.facebook.com/tools/debug/accesstoken/
- Page setup: https://developers.facebook.com/docs/pages-api/getting-started/
- Page publishing: https://developers.facebook.com/docs/pages-api/posts/
- Long-lived tokens: https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived/

Select your app in Graph API Explorer. Use an account with appropriate access to the Facebook Page and request `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`, `pages_read_user_content` (comment authors) and `pages_manage_engagement` (reply/hide/delete comments). **Select the Page in the login dialog**: a token granted without it returns an empty `/me/accounts`. Then make the Page token permanent:

1. Access Token Debugger → paste the user token → **Extend Access Token** (60-day user token). Or: `GET /oauth/access_token?grant_type=fb_exchange_token&client_id=APP_ID&client_secret=APP_SECRET&fb_exchange_token=SHORT_TOKEN`.
2. `GET /me/accounts?fields=id,name,access_token,tasks` with the **extended** user token. The Page `access_token` it returns has no expiry.
3. Debug that Page token: `type` must be `PAGE` and the scopes above must be listed.

Use its **Page access token**, not the user token. All of this is free; no App Review is needed while only people with a role on the app (you) use it. App-role testing and production use have different access/review requirements. Tokens may be invalidated by password, role, business or security changes; never assume perpetual validity.

Meta's documentation could not be fetched by the browsing service during implementation, so confirm the exact current permission/access-level and Graph-version requirements in your own app dashboard before going live. The server verifies token identity and surfaces Meta HTTP/error codes without exposing token content.

Set these in the server's ignored `.dev.vars` (current Docker deployment) or Worker secrets:

```dotenv
FACEBOOK_PAGE_ID=your_numeric_page_id
FACEBOOK_PAGE_ACCESS_TOKEN=your_page_access_token
FACEBOOK_GRAPH_VERSION=v25.0
MARKETING_CRON_SECRET=your_random_secret_at_least_32_characters
```

The version is configurable: choose a version supported by your app and test it. There is no OAuth callback in this single-Page server-token integration. You do **not** need to invent a redirect URI for the Login for Business screen. Never add tokens to URLs, captions, client-side code, screenshots, git or chat. The UI only shows whether a token is configured.

## Scheduler and deployment

The repository deploy script shows a Docker/wrangler-local server behind a tunnel. That environment needs an **external scheduler**; a Worker cron declaration alone does not schedule local Wrangler.

- Real Cloudflare Worker deployment: `scheduled()` handler and `*/15 * * * *` trigger are configured in both Vite and local Wrangler config. Confirm the deployed Worker has the trigger.
- Current server/tunnel deployment: use cron or a systemd timer to run `scripts/marketing-tick.mjs` every 15 minutes. Put only these values in a protected file outside git, e.g. `/etc/aura-marketing.env`, mode 600:

```dotenv
MARKETING_CRON_URL=https://dash.auranord.se/api/cron/marketing
MARKETING_CRON_SECRET=the_same_secret_as_the_application
```

Example crontab (adjust Node and checkout paths):

```cron
*/15 * * * * /usr/bin/node --env-file=/etc/aura-marketing.env /opt/aura-nord-demo/scripts/marketing-tick.mjs
```

The endpoint only accepts POST with a bearer secret. Ensure Cloudflare Access or other upstream protection also permits your scheduler. Run one tick to confirm the heartbeat appears in admin; that tick can publish already scheduled posts. Missed days are not backfilled. Daily generation runs during the selected local hour; explicit scheduled posts run at the first tick after their timestamp. Stockholm daylight saving is handled with IANA time zones. Cancelling daily automation does not cancel already scheduled posts; cancel those individually in history.

Migration `0036_facebook_marketing.sql` is idempotent; the runtime also initializes its own tables to match existing project conventions. Existing data and unrelated working-tree changes are not migrated/deployed automatically by this development task.

## Planner, UGC and video

- **Planner** (Facebook tab): a rolling week from today in the automation time zone. Each open future day has **+ Generate**; **Generate open days** fills the week one day per request, since the Cloudflare tunnel cuts requests at 100 s. A planned day is the same `daily-YYYY-MM-DD` post the scheduler would create, so the scheduler skips it. It follows the saved Daily automation: queued when auto-publish is on, otherwise a draft you open, time and schedule to approve. A failed day can be generated again.
- **Look**: *Campaign* (cinematic golden hour) or *UGC* (looks like a customer shot it on a phone: mirror selfie, café, getting ready, street, unboxing; the scene rotates by day). Claude writes UGC captions in a casual customer voice.
- **Test AI content** (Compose): make a single draft with any output and look without changing the daily settings.
- **Video**: a 6-second, 9:16 image-to-video clip through OpenRouter's async video API (`OPENROUTER_VIDEO_MODEL`, default `kwaivgi/kling-v3.0-std`). A UGC video first makes a UGC photo, then animates it. Jobs take about 1–5 minutes. The admin page and each scheduler tick collect finished jobs, and a job is abandoned after an hour. Videos over 1 MB are stored across `media_chunks`, because D1 rejects blobs near 2 MB. They publish to the Page with `graph-video.facebook.com/{page}/videos`.

## Optional paid AI and costs

AI goes through the existing **OPENROUTER_API_KEY** (https://openrouter.ai/settings/keys), the same key the catalog studio uses. No separate Anthropic or OpenAI key is needed.

- Free content mode: existing image rotation and prepared Swedish/English captions. No AI requests. Page publishing, comments and replies through the Graph API are free.
- Caption mode: Claude Sonnet 5 (`anthropic/claude-sonnet-5`) writes each caption from the brand brief.
- Image mode: Claude caption plus one reference-based image from `OPENROUTER_IMAGE_MODEL` (default `openai/gpt-5-image`), re-encoded to JPEG. Automatic publishing is allowed but opt-in; generated products can drift from the real garment and carry no logo overlay, so run drafts first.
- Comment replies: **Draft with Claude** suggests a reply the admin edits and sends. Each draft counts as one attempt.
- Monthly limit: 0 by default. All generations and reply drafts share an atomic UTC-month attempt limit (1–100). Failed attempts count. This is an attempt limit, **not a dollar cap**: also set a credit limit on the OpenRouter key.

OpenRouter prices checked 2026-09-27 (USD):

| Model | Input | Output | Per item (approx.) |
| --- | --- | --- | --- |
| anthropic/claude-sonnet-5 | $2 / M tokens | $10 / M tokens | caption or reply ≈ $0.005 |
| openai/gpt-5-image | $10 / M tokens | $40 / M image tokens | image ≈ $0.15–0.25 |
| google/gemini-2.5-flash-image | $0.30 / M tokens | $30 / M image tokens | image ≈ $0.04 |
| kwaivgi/kling-v3.0-std (video) | — | $0.084 / second | 6 s clip ≈ $0.50 |
| google/veo-3.1-lite (video) | — | $0.03 / second, 720p, no audio | 6 s clip ≈ $0.18 |

A month of daily posts: captions only ≈ $0.15; captions + gpt-5-image ≈ $5–8; captions + gemini-2.5-flash-image ≈ $1.50; daily UGC videos (photo + Kling clip) ≈ $17–23, or ≈ $7–13 with veo-3.1-lite. Switch the image model by setting `OPENROUTER_IMAGE_MODEL` (this also changes the catalog studio). Prices: https://openrouter.ai/models

## Reliability and scope

Admin role checks and same-origin mutation checks protect the workspace. Only bundled marketing assets or UUID media rows may be used as images; no arbitrary server-side URL fetch. Page token stays in server secrets; requests use Authorization headers. Scheduled rows are claimed atomically, stale revisions fail, daily IDs are unique by local date, and AI quota reservations are atomic. A timeout after Facebook might have accepted a post is `uncertain`, not retryable. Check the Page before creating a replacement. A Worker interrupted mid-generation is marked failed after 15 minutes; interrupted publishing is held for reconciliation after 10 minutes. External-provider success plus local storage failure cannot be made transactionally atomic, so no exactly-once delivery claim is made.

No live Meta or paid AI request was used for validation. Tokens, permissions, billing and deployed cron behavior must be verified in your environment. Existing campaign JPEG exports include the original website logo; generated previews do not reproduce exact product pixels.
