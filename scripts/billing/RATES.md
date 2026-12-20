# Credit pilot · December 19, 2026

This is an opt-in local candidate. Do not enable live checkout on the strength of the price check. Use an isolated wallet database with Stripe test mode and a non-owner account. The existing isolated billing-only preview blocks AI endpoints, so exercise these routes in a separate integration environment with mocked providers first.

## Configuration

Set STUDIO_PRICE_PROFILE=pilot-v1 on the server in the isolated test environment. STUDIO_CREDITS_V2 controls wallet enforcement. Keep STUDIO_LIVE_CHECKOUT off. Check the rate table from the repo root using

    STUDIO_PRICE_PROFILE=pilot-v1 STUDIO_CREDITS_V2=true node_modules/.bin/tsx scripts/billing/check-tool-prices.ts

The checker reports 39 fixed estimates, 11 request-priced operations and two disabled operations. It does not issue paid requests or confirm credentials. STUDIO_UNIT_COSTS_USD can override individual fixed estimates. An explicit null disables that fixed entry. Do not set the whole blank template as an override. Dynamic operations have dedicated pricing logic. A positive price is not proof of margin.

## Rate evidence

- The [WaveSpeed catalog](https://wavespeed.ai/docs/list-models) returned 1,261 entries. [Input quotes](https://wavespeed.ai/docs/how-pricing-works) were obtained using synthetic text without customer media. MiniMax and Mureka sample quotes were $1.60 and $7.50. The six preview voices and two clone jobs request prices before submission. The separate OmniVoice speech route does likewise. Quotes use model and text only. No recording is sent for pricing. Provider options, input media and subsequent discounts could affect actual costs. Missing, mismatched or invalid quotes stop dispatch.
- WaveSpeed image routes use fixed estimates across candidate paths, including $0.045 Seedream edits, $0.12 clothing changes, $0.195 outfit try-on and $0.004 background removal. Cheaper fallback paths can differ. Five-second Seedance 2.0 Mini image-to-video was quoted at $0.48 after discount. Four Tripo text-to-3D IDs have individual rates from $0.24 to $1.32. Other IDs stay unavailable to customers. Retest discounts before launch.
- [Google pricing](https://aistudio.google.com/docs/pricing) lists Flash 3.8 at $0.75 input and $3.75 output per million tokens through December 31, then $1.50 and $7.50. Fixed estimates use the latter rates as a planning basis. A 4,000 input and 2,000 output token workload is $0.021. Pro 3.1 estimates assume 4,000 input and 2,048 output at $2 and $12 per million. The table is a budget assumption across different tools and model choices, not telemetry. Token counts, reasoning, additional calls and fallback providers can exceed it.
- [Alibaba Cloud](https://www.alibabacloud.com/help/en/model-studio/model-pricing) lists international Qwen voice enrollment at $0.01. [HeyGen](https://help.heygen.com/en/articles/10060327-heygen-api-pricing-credits-explained) lists $1.32 per photo avatar on pay-as-you-go. Confirm the actual account tier. Whisper assumes $0.006 for up to a minute of supported mono PCM WAV. Generic voice notes retain the configured speech character estimate with a minimum charge. Speech verification is a short-turn estimate.

## Calls and release limits

Studio streaming uses a $0.01 reply estimate, or two credits at the standard call markup. Reserve before dispatch, settle on the first provider text written, and release on an empty or failed stream before text. A partial reply can be billed. This measures server output, not playback. Local acknowledgements are excluded. Greeting, speech segments, transcription and media have separate charges. Review a complete non-owner call ledger including multiple speech segments and interruptions before enabling paid calls.

Direct browser sessions, continuous transcription tokens, standalone voice chat, Maya streaming, ElevenLabs clone jobs, remixes and tools remain restricted for wallet customers. A browser timer cannot establish invoiceable usage. Require scoped provider usage records or a server relay with enforced limits. Motion control and the combined talking-avatar route remain paused pending duration-aware pricing. The creator bypass remains in place.

Before public rollout, reconcile actual invoices for the enabled routes, exercise client balance depletion and reconnects, confirm checkout and webhook delivery on the intended deployment, and complete the backup and migration checklist. No live service was activated by this change.

## Private pilot evidence, December 19, 2026

A single WaveSpeed prompt-optimizer request matched the $0.001 quote in itemized billing. The isolated wallet charged one credit. This verifies only that request. Simulated sign-in and provider replies exercised Persona Chat and Super Agent without a selected agent persona. Each streamed reply used two credits. A failed prompt returned the reservation and an empty wallet blocked dispatch.

Apply the generation analysis migration before wallet activation. Keep the pilot private until remaining estimates, browser reconnects and target Stripe delivery are verified.

## December 20 sandbox and cost checks

The dedicated Vercel preview used a fresh Supabase branch, test prices, a synthetic customer and a Stripe sandbox webhook. The hosted checkout returned the signed-in customer to Billing. A $5 test top-up moved the balance from 50 to 550. A $1 refund left 450 and a $4 refund left 50. Chrome went offline at 50, saw zero after reconnecting to the changed test wallet and showed 50 after restoration. The hosted billing-only router correctly rejected generation with 404. The temporary resources were removed. No live-mode transaction was tested.

Run `node_modules/.bin/tsx scripts/billing/browser-smoke.ts` from the repository root with Node 24, Chrome, Playwright Core and PGlite installed. PLAYWRIGHT_MODULE and PGLITE_MODULE can point to external module entry points. Drizzle also needs to resolve @electric-sql/pglite. The local test uses simulated authentication and provider replies, the real Express routes and wallet SQL, a mock Checkout API and the Stripe SDK signature verifier. It checks a two-credit reply, offline recovery, rejection at zero (402), signature rejection, duplicate delivery, top-up and resumption.

Run `node_modules/.bin/tsx scripts/billing/compare-wave.ts` with WAVESPEED_API_KEY set server-side. The read-only [WaveSpeed billing search](https://wavespeed.ai/docs/check-billings) returned 1,304 completed predictions across 83 models after refund filtering. Model-level matches do not establish which Studio tool, resolution, batch or fallback was used.

| Model | Evidence in USD |
| --- | --- |
| Prompt optimizer | All 7 charges matched 0.001 |
| Qwen multiple angles 2509 | Both charges matched 0.025 |
| Seedream 5 Pro edit | 268 charges, 0.0405 to 0.0837, mean 0.04370. 20 exceeded the 0.045 photoshoot estimate. A fresh two-image square quote was 0.0432 |
| Seedream 5.5 edit | 211 charges, 0.0266 to 0.057 |
| Background remover, clothes changer, Seedance 2 Mini five-second image-to-video | No matching charges. Quotes only, respectively 0.004, 0.12 and 0.48 |

At 9 credits the photoshoot would earn about $0.0775 at full Studio plan utilization before fees. 13 Seedream Pro charges exceeded that amount. Match input settings to provider receipts before changing retail rates. Do not treat the model-wide maximum as the price of a standard photoshoot.

OpenAI organization costs and fal usage returned HTTP 403 with application credentials. Obtain scoped billing exports for these and remaining unverified providers. Keep administrative secrets out of the app. Keep live checkout disabled until costs and live configuration have been reviewed.

## December 20 launch review

OpenAI Default project, December 14–20 UTC. The Models tabs in Spend and Usage show one request each for GPT Image 2.5 Sunburst ($0.05) and GPT Image 2.6 Flare ($0.04). These rounded observations support estimates of 8 and 7 credits respectively at the pilot premium rate. They do not establish costs across resolutions or prove which Studio operation sent each request. GPT Realtime 2.1 showed $0.34 for 12 requests. Request counts do not measure call duration. Keep direct calls restricted on credit plans.

WaveSpeed returned $0.0405 for the single-reference Seedream 5 Pro angle settings and $0.0432 for a square two-reference edit. The angle estimate now reflects the quote and still costs 8 credits. The $0.045 photoshoot estimate still covers the two-reference quote at 9 credits. Higher-cost variants need their own quotes before expanding support.

Production checks were read-only. The site returned 200 and unauthenticated billing returned 401. The production Supabase project lacks the validated analysis constraint and wallet version and adjustments tables. Vercel production lacks the Stripe and Studio billing settings. Before accepting purchases, verify the database target and backup, stop legacy writers, settle reservations, migrate, configure the matching live prices and signed endpoint, then verify the deployed release with checkout gated. Test the launch account separately from the sandbox.
