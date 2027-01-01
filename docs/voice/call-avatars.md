# Talking avatars in Studio calls

Choose **Video call** in Persona or Super Agent to start live video. Choose **Voice call** for audio alone. Video uses the selected call photo or the main approved reference. Drag the window, resize it from the lower left, use the size buttons or expand it. Studio remembers the width. Switching to voice only keeps the call connected.

Select **Pop out** before minimizing Studio. Desktop Chrome supports a [separate picture-in-picture document](https://developer.chrome.com/docs/web-platform/document-picture-in-picture) with the call controls. Resize it using the window edges. Closing this window brings the avatar back into Studio. Browsers with only video picture-in-picture keep the controls in Studio. Background operation depends on the browser and operating system.

## Rendering choices

- **Live video** is optional. A [LemonSlice session](https://lemonslice.com/docs/websocket/index) receives a padded JPEG of the reference and mono PCM from the reply player. New clients negotiate 24 kHz in 20 ms packets. Older sessions keep 16 kHz. Studio disables automatic reframing. A private LiveKit room returns the generated picture and sound together. The viewer token cannot publish. Only the avatar's reply audio enters the video connection. Video generation may change small details of the portrait.
- The live option requires an enabled account and may incur provider charges. Switching back to voice or ending the call terminates the video session. On disconnect Studio restores local playback. A reply in flight can be cut short.
- At 24 kHz Studio requests a 100 ms buffer for the paired video and audio. This can add up to a tenth of a second to reply startup. The manual lip-sync offset is separate.
- In hosted ElevenLabs video calls, consecutive speech detections can cue an attentive posture before transcription. Studio uses tentative caller words when supplied and reads the opening of [streaming agent replies](https://elevenlabs.io/docs/eleven-agents/customization/events/client-events) to prepare facial reactions. Only final messages enter chat and memory. The renderer receives a predefined direction, with no transcript in the control request.
- A typed follow-up while the agent is listening lets the previous reply finish playing. Typing while the agent is speaking interrupts the reply. When the host returns to listening, 320 ms of quiet closes the outgoing audio. Another syllable resets that timer. Unconfirmed pauses in a continuous stream still allow 800 ms.
- The expression can begin while the caller is speaking. To time the transition back to a quieter expression, Studio checks for sound in the returning performer track and accounts for the selected speaker delay. This local check never records audio or opens the microphone. If analysis is unavailable, the existing turn signals still work.

The video quality panel shows received dimensions, frame rate and the sample rate sent to the avatar. **Dial to video** measures from video selection through voice authorization to the first advancing frames. A retry starts a fresh timer. **Video setup** covers only the renderer connection through those same frames. **Cue round trip** measures how long it took to get confirmation that the service accepted the latest expression direction. Check the timing and quality of the resulting motion visually.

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
