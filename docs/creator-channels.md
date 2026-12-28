# Creator channels and automatic publishing

Open Creator channels from the sidebar. Research uses the existing trends feed and Gemini search. The current producer creates narrated still-image videos. Keep the tab open during generation. Two independent workers can write or produce episodes in parallel. Each episode has a separate script, image requests, speech requests and MP4. A failed episode does not cancel other episodes. Retrying a render regenerates scenes and can cost additional credits. Download finished videos within seven days.

The channel kit is also in Content planner. Choose finished episodes or MP4s up to 150 MB each, select a single destination and choose the audience and visibility. Approve up to 20 videos per batch. Local calendar dates become fixed instants when approved. The worker runs every minute, including while the browser is closed. It never repeats a video just because the queue is empty. Cancel queued rows individually before dispatch. Verify the platform before retrying ambiguous deliveries. A post more than an hour late is blocked. The scheduler stops after the last approved item.

## Production configuration

Use server environment variables only. Set CRON_SECRET to a strong random secret shared with Vercel Cron. Never use a VITE prefix for credentials. Redeploy after changes.

### Google and YouTube

1. Enable YouTube Data API v3 and configure a Google web OAuth client with the redirect URI `https://ai-influencerstudio.com/api/publishing/google/callback`. For a different HTTPS host set YOUTUBE_ORIGIN to the origin without a trailing slash and register that exact callback.
2. Set YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET and YOUTUBE_TOKEN_KEY. The last is an independent base64-encoded 32-byte random key. Keep it stable across deployments to decrypt saved channel credentials.
3. Configure the consent screen for the YouTube scope and add test accounts before external verification. Check upload audit requirements and actual visibility in YouTube Studio. Unverified projects may have uploads restricted to private.
4. Use Continue with Google for each channel. New owners must complete channel creation on YouTube and reconnect. Handles and profile photos are managed on YouTube. Apply banner and description explicitly in the kit. Disconnect deletes the stored refresh token for that channel. Google account permissions can also be revoked at https://myaccount.google.com/connections.
5. Test with a private video and verify the channel ID, thumbnail, audience and synthetic content disclosure in Studio. Custom thumbnails depend on account and video eligibility.

### Instagram and TikTok

Direct publishing uses the same server-only encryption key and cron secret as YouTube. Keep YOUTUBE_TOKEN_KEY stable even when YouTube is disabled. The callback origin defaults to https://ai-influencerstudio.com and can be overridden with YOUTUBE_ORIGIN for all three providers.

- In Meta for Developers enable Instagram API with Instagram Login for professional accounts. Register `https://ai-influencerstudio.com/api/publishing/instagram/callback`. Store the Instagram product's credentials as INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET. Request instagram_business_basic and instagram_business_content_publish. Test with an authorized professional account before applying for external access. Reels are created as containers. The worker checks processing before it publishes.
- In TikTok for Developers enable Login Kit for Web and Content Posting API with Direct Post and video.publish. Register `https://ai-influencerstudio.com/api/publishing/tiktok/callback`. Store TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET. Only set TIKTOK_AUDITED=true after approval for public posting. Check creator eligibility, duration, privacy, commercial disclosures and interaction preferences on the review screen. The worker uploads the MP4 in chunks and checks the publishing result on subsequent runs.
- Review each platform's current policies before launch. Confirm callbacks and posting on controlled accounts. Reconnect when grants expire or are revoked. Each queued post is bound to the selected destination. Check the platform before retrying ambiguous requests.

### Optional Ayrshare connection

Configure AYRSHARE_API_KEY from a multi-user plan with profile creation and social linking enabled. The current hosted linking origin is https://profile.ayrshare.com. One provider profile is created per Studio account when the owner starts linking. Connect eligible accounts and refresh. Test with controlled accounts. TikTok scheduling is for noncommercial videos only. Do not schedule paid promotional content through this path.

### Operational limits

No provider key is required to download the local artwork. Publishing is disabled for missing providers. The private workspace media bucket, Gemini, image provider, speech service, billing configuration and packaged FFmpeg runtime must be available for production generation. Posts in submitted or uploaded state still need platform processing. Studio does not poll for final visibility. Review remote statuses before any manual retry. Credentials and scheduled jobs live in server-only workspace rows with a separate publishing owner namespace. Include these records in account deletion procedures.
