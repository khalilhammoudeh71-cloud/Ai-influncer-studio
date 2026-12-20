# Studio billing audit · December 19, 2026

**Keep live checkout off.** The sandbox verified payments and receipt adjustments. The tool review traces code paths and tests settlement with fixtures. No AI provider invoices were incurred or reconciled.

## Sandbox evidence

An isolated Vercel deployment received signed Stripe sandbox webhooks directly. A synthetic user signed in through Studio and bought 500 credits for $5. Checkout returned to Billing signed in, the receipt check returned HTTP 200 and the balance rose from 50 to 550. Refunding $1 left 450. Refunding the remaining $4 left 50.

Two converted test payments each had $4.81 disputed out of $5. Each held 481 of 500 credits. Winning restored 481, losing kept 481 withheld. A separately created Starter subscription granted 1,500 credits. It was canceled separately and refunding it reversed 1,500. Final balance was 569 (50 + 500 + 19). The temporary endpoint, customer, deployment project and database branch were removed. No shared wallet migration ran.

## Individual tool review

| Tool or route | Billing status and remaining checks |
| --- | --- |
| Generate image, edit, angle, upscale | Existing reservations. Check actual model, resolution, edit rate and failover against invoices. Incomplete paid image batches now fail before success settlement. |
| Generate reference | Added reservation for a single validated output. Confirm provider pricing by model. |
| Batch edit images | Added separate reservation per item. Test mixed success, cancellation and retries with each provider. |
| Video and talking head | Existing reservations. Compare duration, quality and audio charges with completed jobs. Verify jobs that time out before completion. |
| Speech synthesis, agent speech, text-to-speech, test voice clone, persona voice preview | Added coverage for alternate speech handlers including streaming. HeyGen uses its existing path. Character estimates use a configurable minimum and rate. Reconcile each model and disconnects. |
| Chat, agent chat, persona chat, voice clone, Qwen enrollment, talking avatar | Configured unit estimates through meteredJson. Missing rates block these paid requests. Validate unit settings and token or duration variance. |
| Spoken image | Recheck the two-credit cap against final retail quotes. Keep approval limits intact. |
| Native calls, agent voice chat and streaming, realtime transcription, Maya streaming | No verified end-to-end usage settlement. Require server usage records, limits, disconnect recovery and reconciliation before paid access. |
| Async clone and voice preview jobs, ElevenLabs cloning and tools, remixes and dialects | Trace job IDs through completion. Reserve before dispatch and settle once on terminal status. Verify retries do not charge twice. |
| Carousel, persona greeting, voice note, talking head variants, multi-persona photoshoot, look swap, face swap, background removal, try-on, motion control, 3D, avatar creation and stitching | Separate coverage unconfirmed. Trace downstream calls to avoid billing twice. Check per-item or duration cost before enabling. |
| Identity review, face analysis, prompt tools, personality preview, transcription, translation, scripts, captions, hooks, brand deals, media kits, collaboration, trends, audience and comment analysis, repurposing | Verify which operations incur provider costs. Set explicit rates or document included usage and enforce limits. |

The Flare image variants now use premium markup. Pricing estimates do not establish actual margins. The owner bypass cannot validate customer charges. Repeat tests with a non-owner account.

## Operations before launch

Subscribe to the checkout and subscription events in README plus charge.refunded, charge.refund.updated, refund.updated, refund.failed, charge.dispute.created, charge.dispute.updated, charge.dispute.closed, charge.dispute.funds_withdrawn and charge.dispute.funds_reinstated. Verify delivery and receipt matching on the intended project. Review failed events and retry after resolving missing receipts.

Only unused credits on the affected purchase can be withheld. Review unexpired receipts where studio_billing.adjustments.reversed exceeds withheld. New spending pauses for that shortfall. Check in-flight reservations before manual reconciliation. Restored credits retain original expiry. Refunds do not cancel subscriptions automatically. Handle dispute evidence and actual refund decisions in Stripe.

Before cutover, test renewals, failed payments, replay, expiration and already-spent refunds under concurrency. Back up and reconcile balances, drain legacy writers and follow the migration instructions. Keep unverified tools unavailable to paying users until covered.
