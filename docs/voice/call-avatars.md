# Talking avatars in Studio calls

Start a Persona or Super Agent call and select **Show avatar**. The window uses the main approved reference and preserves its framing. Drag the window, resize it from the lower left, use the size buttons or expand it. Studio remembers the width. **Return to voice only** keeps the call connected.

Select **Pop out** before minimizing Studio. Desktop Chrome supports a [separate picture-in-picture document](https://developer.chrome.com/docs/web-platform/document-picture-in-picture) with the call controls. Resize it using the window edges. Closing this window brings the avatar back into Studio. Browsers with only video picture-in-picture keep the controls in Studio. Background operation depends on the browser and operating system.

## Rendering choices

- **On device** uses the call’s reply audio, a speech sound classifier, facial landmarks and a local WebGL renderer. The avatar adds no camera or microphone access. The existing voice call still uses its normal providers. Reduced motion suppresses idle gestures.
- **Live video** is optional. A [LemonSlice session](https://lemonslice.com/docs/websocket/index) receives a padded JPEG of the reference and mono PCM from the reply player. New clients negotiate 24 kHz in 20 ms packets. Older sessions keep 16 kHz. Studio disables automatic reframing. A private LiveKit room returns the generated picture and sound together. The viewer token cannot publish. Only the avatar's reply audio enters the video connection. Video generation may change small details of the portrait.
- The live option appears on enabled accounts. A call with only frequency measurements or an alternate speaker route may need to stay on device. Starting live video requires a separate button press and provider charges may apply. Switching back, hiding the avatar or ending the call terminates the video session. On disconnect Studio restores local playback. A reply in flight can be cut short.

The video quality panel shows received dimensions, frame rate, and the sample rate sent to the avatar. Video setup measures from starting the renderer connection until the first advancing frames, excluding earlier voice authorization. “Expression cue accepted” means the service accepted the latest direction. Check the resulting motion visually.

## Server setup

Install dependencies from the project lockfile. Set the following only in the server environment, then restart the server.

| Setting | Value |
| --- | --- |
| `LEMONSLICE_API_KEY` | API key for a project with live sessions enabled |
| `LIVEKIT_URL` | Secure WebSocket URL for the LiveKit project |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Server credentials for that project |
| `CALL_AVATAR_USER_IDS` | Comma-separated Studio user IDs allowed to start sessions. Set to `*` only if all signed-in accounts should be able to incur provider charges. |
| `LEMONSLICE_MODEL` | Leave empty for the provider default. Set to `cwm-1` for whole-body actions on an [eligible plan](https://lemonslice.com/docs/reference/cwm-1). Studio sends separate listening and speaking directions for the standard renderer. When configured for CWM, Studio uses its natural engine and sends one predefined action per expression change. The viewer has no publish permissions. |

Check the authenticated `GET /api/native-voice/avatar/options` endpoint for the enabled flag. It checks configuration without opening a session. It does not validate plan eligibility or account credit. Never log session WebSocket addresses, tokens, audio or photos.

## Acceptance checks

For an authorized live trial, start with an approved portrait with both shoulders and hands visible. Compare framing before and after switching on live video. Check lip closure on “Maybe we can meet by the blue mailbox.” Verify idle movement, blink timing and exactly one audible voice. Interrupt partway through a second reply and verify the next one starts normally. Pop out, minimize Studio, then return and end the call. Confirm session termination in the provider dashboard. Repeat in Super Agent. A mock transport verifies the handoff and cleanup but cannot establish perceptual quality or live latency.
