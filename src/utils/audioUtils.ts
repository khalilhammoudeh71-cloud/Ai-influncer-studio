export const CLONE_MEDIA_MAX_ORIGINAL_BYTES = 20 * 1024 * 1024;
const AUDIO_EXTENSIONS = /\.(aac|flac|m4a|mp3|oga|ogg|wav|webm)$/i;
const VIDEO_EXTENSIONS = /\.(3gp|avi|m4v|mkv|mov|mp4|webm)$/i;

export function isCloneVideoFile(file: Pick<File, 'type' | 'name'>): boolean {
  const type = String(file.type || '').toLowerCase();
  return type.startsWith('video/') || VIDEO_EXTENSIONS.test(file.name || '');
}

export function isCloneMediaFile(file: Pick<File, 'type' | 'name'>): boolean {
  const type = String(file.type || '').toLowerCase();
  return type.startsWith('audio/') || type.startsWith('video/') || AUDIO_EXTENSIONS.test(file.name || '') || VIDEO_EXTENSIONS.test(file.name || '');
}

export function shouldNormalizeCloneMedia(file: Pick<File, 'type' | 'name' | 'size'>): boolean {
  return isCloneVideoFile(file) || file.size > CLONE_MEDIA_MAX_ORIGINAL_BYTES;
}

function readFileAsDataUrl(file: File, errorMessage: string): Promise<{ name: string; base64: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, base64: String(reader.result) });
    reader.onerror = () => reject(new Error(errorMessage));
    reader.readAsDataURL(file);
  });
}

// Small audio files stay lossless for ElevenLabs. Video and oversized media are
// decoded in the browser into a compact WAV reference, so duration and source
// container do not block cloning or reference-based speech.
export async function readCloneSampleFile(file: File): Promise<{ name: string; base64: string }> {
  if (file.size < 100 || !isCloneMediaFile(file)) {
    throw new Error('Choose an audio or video file. Long media is sampled automatically for voice cloning.');
  }
  if (shouldNormalizeCloneMedia(file)) {
    const normalized = await processVoiceSampleFile(file);
    if (normalized.base64.startsWith('data:audio/')) return normalized;
    throw new Error('Could not extract an audio track from this file. Choose a video with a supported audio track.');
  }
  return readFileAsDataUrl(file, 'Could not read this audio file. Choose it again.');
}

export async function processVoiceSampleFile(file: File): Promise<{ name: string; base64: string }> {
  try {
    const arrayBuffer = await file.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioCtx) {
      const audioCtx = new AudioCtx();
      try {
        // Native Web Audio API decodes MP4, MOV, M4A, MP3, WAV, WebM directly in browser memory!
        const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
        
        // Preserve up to five minutes; the chosen model applies its own cap at render.
        const targetDuration = Math.min(audioBuffer.duration, 300);
        const frameCount = Math.floor(targetDuration * 24000);
        const offlineCtx = new OfflineAudioContext(1, frameCount, 24000);
        
        const source = offlineCtx.createBufferSource();
        source.buffer = audioBuffer;

        source.connect(offlineCtx.destination);
        source.start(0);
        
        const renderedBuffer = await offlineCtx.startRendering();
        try { audioCtx.close(); } catch {}
        
        const wavBlob = audioBufferToWavBlob(renderedBuffer);
        const wavBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve((reader.result as string) || '');
          reader.readAsDataURL(wavBlob);
        });
        
        if (wavBase64 && wavBase64.startsWith('data:audio/')) {
          console.log(`[processVoiceSampleFile] ✅ Clean WAV extracted from ${file.name} (${Math.round(wavBase64.length / 1024)} KB)`);
          return {
            name: `${file.name.replace(/\.[^/.]+$/, '')}.wav`,
            base64: wavBase64
          };
        }
      } catch (decodeErr) {
        console.warn('[decodeAudioData error, falling back to direct FileReader]:', decodeErr);
        try { audioCtx.close(); } catch {}
      }
    }
  } catch (err) {
    console.warn('[processVoiceSampleFile read error]:', err);
  }

  // Fallback: read directly as DataURL
  return new Promise<{ name: string; base64: string }>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve({
        name: file.name,
        base64: (reader.result as string) || ''
      });
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export async function trimAudioBase64To10Sec(dataUrl: string): Promise<string> {
  if (!dataUrl) return '';
  try {
    const response = await fetch(dataUrl);
    if (!response.ok) return dataUrl;
    const arrayBuffer = await response.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return dataUrl;

    const audioCtx = new AudioCtx();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

    // Minimum 5.0 seconds, maximum 10.0 seconds for optimal ElevenLabs & zero-shot voice cloning
    const targetDuration = audioBuffer.duration < 5.0 ? Math.max(5.0, audioBuffer.duration * Math.ceil(5.0 / audioBuffer.duration)) : Math.min(audioBuffer.duration, 10.0);
    const sampleRate = audioBuffer.sampleRate;
    const frameCount = Math.floor(targetDuration * 24000);
    const offlineCtx = new OfflineAudioContext(1, frameCount, 24000);

    // Loop source if original audio is shorter than 5 seconds
    const source = offlineCtx.createBufferSource();
    source.buffer = audioBuffer;
    if (audioBuffer.duration < 5.0) {
      source.loop = true;
    }
    source.connect(offlineCtx.destination);
    source.start(0);

    const renderedBuffer = await offlineCtx.startRendering();
    try { audioCtx.close(); } catch {}

    const wavBlob = audioBufferToWavBlob(renderedBuffer);
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(wavBlob);
    });
  } catch (err) {
    console.warn('[AudioTrim] Could not slice audio in browser, using original:', err);
    return dataUrl;
  }
}

export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM
  const bitDepth = 16;

  // Interleave directly into the PCM payload. A ten-minute stereo preview
  // would otherwise allocate another full-length pair of float tracks.
  const channels = Array.from({length:numChannels}, (_,i) => buffer.getChannelData(i));
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;

  const dataByteCount = channels[0].length * blockAlign;
  const headerByteCount = 44;
  const totalByteCount = headerByteCount + dataByteCount;

  const arrayBuffer = new ArrayBuffer(totalByteCount);
  const dataView = new DataView(arrayBuffer);

  const writeString = (offset: number, string: string) => {
    for (let i = 0; i < string.length; i++) {
      dataView.setUint8(offset + i, string.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  dataView.setUint32(4, totalByteCount - 8, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  dataView.setUint32(16, 16, true);
  dataView.setUint16(20, format, true);
  dataView.setUint16(22, numChannels, true);
  dataView.setUint32(24, sampleRate, true);
  dataView.setUint32(28, sampleRate * blockAlign, true);
  dataView.setUint16(32, blockAlign, true);
  dataView.setUint16(34, bitDepth, true);
  writeString(36, 'data');
  dataView.setUint32(40, dataByteCount, true);

  for (let c = 0; c < numChannels; c++) {
    const samples = channels[c];
    let offset = headerByteCount + c * bytesPerSample;
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      dataView.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      offset += blockAlign;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/** Decode and crop before sending to a provider; never silently bypass the cap. */
export async function cropVoiceReference(sample: { name: string; base64: string }, maxSeconds: number) {
  const response = await fetch(sample.base64);
  if (!response.ok) throw new Error('Could not load the voice reference. Upload it again.');
  const context = new AudioContext();
  try {
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    const seconds = Math.min(buffer.duration, maxSeconds);
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('The reference contains no audio.');
    const offline = new OfflineAudioContext(1, Math.floor(seconds * 24000), 24000);
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.connect(offline.destination);
    source.start();
    const rendered = await offline.startRendering();
    const result = await readFileAsDataUrl(new File([audioBufferToWavBlob(rendered)], sample.name.replace(/\.[^.]+$/, '') + '.wav', { type: 'audio/wav' }), 'Could not prepare voice audio.');
    return { ...result, cropped: buffer.duration > maxSeconds + 0.05, duration: seconds };
  } finally { await context.close(); }
}

// Decode the actual audio track (including WebM recordings with no duration
// metadata). Keep MP3/WAV uploads intact and extract other tracks as mono PCM.
export async function readAvatarAudio(file: File) {
  if (file.size > 10 * 1024 * 1024) throw new Error('Choose a file up to 10 MB.');
  const context = new OfflineAudioContext(1, 1, 24000);
  const buffer = await context.decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw new Error('Could not read an audio track. Try a WAV or MP3 file.');
  });
  let track = file;
  if (!/^audio\/(mpeg|wav|x-wav)$/i.test(file.type)) {
    const offline = new OfflineAudioContext(1, buffer.length, buffer.sampleRate);
    const source = offline.createBufferSource();
    source.buffer = buffer;
    source.connect(offline.destination);
    source.start();
    track = new File([audioBufferToWavBlob(await offline.startRendering())], file.name.replace(/\.[^.]+$/, '') + '.wav', {type:'audio/wav'});
  }
  const sample = await readFileAsDataUrl(track, 'Could not read this audio file.');
  return {name: sample.name, url: sample.base64, duration: buffer.duration};
}
