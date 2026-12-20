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
