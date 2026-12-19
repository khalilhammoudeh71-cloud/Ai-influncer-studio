# Studio credit rollout

The private preview shows the plans without changing balances. Keep STUDIO_CREDITS_V2 unset on shared databases. Checkout and the portal are disabled by default.

## Isolated test

1. Use a separate test database and synthetic accounts. Stop all legacy writers and drain reservations first. Back up users and generation_costs. Run activate-wallet.sql once as the backend owner. It multiplies existing balances by four to preserve the old $0.04 accounting value at $0.01 per new credit. New accounts receive 50 credits. The conversion assumes the old default. Reconcile any custom rates, open agent budgets and existing subscriptions before rollout.
2. Set STRIPE_SECRET_KEY to a server-only Stripe sandbox key. Run tsx scripts/billing/prepare-stripe-test.ts. Store the six resulting price IDs in the matching server variables. Configure the sandbox portal for cancellation and payment methods only. Plan switching and prorations are outside this version.
3. Forward signed checkout.session.completed, invoice.paid, customer.subscription.updated and customer.subscription.deleted events to /api/stripe/webhook. For local testing use the Stripe CLI forwarder to reach Express directly. A Vercel sign-in wall blocks direct webhook delivery. Keep preview protection intact. Store STRIPE_WEBHOOK_SECRET server-side. Set STUDIO_BILLING_ORIGIN to the dedicated HTTPS test app origin without a trailing slash. Set STUDIO_CREDITS_V2=true only on this isolated stack.
4. STUDIO_UNIT_COSTS_USD accepts a JSON map of estimated per-operation costs for persona-chat, agent-chat, voice-clone, qwen-enroll and talking-avatar. Missing rates block these customer actions in v2. Set RUNWARE_UPSCALE_COST_USD for Runware upscales. STUDIO_MODEL_MARKUPS accepts JSON with exact model IDs and integer markup percentages. Review speech, avatar and video rate estimates and compare them against provider invoices.
5. Test a purchase, payment failure, webhook replay, renewal, cancellation, credit exhaustion, generation refund and rollover expiry. Reconcile the signed receipt, user balance and generation ledger. Verify that a second account cannot see the first account’s history. Investigate 409 payment events before retry. Refunds of payments and disputes require manual reconciliation.

## Release hold

Live checkout also requires VERCEL_ENV=production and STUDIO_LIVE_CHECKOUT=true. Leave off pending test-mode acceptance, review of the existing two-credit spoken-image cap, verified call duration, asynchronous clone settlement, batch and specialist-tool coverage, payment dispute handling and final pricing review. Legacy reservations must never settle into a converted wallet. Do not roll back to legacy writers against a converted balance. Restore the pre-cutover backup before accepting any payments or reconcile ledger deltas first.
