import {useCallback, useEffect, useRef, useState} from 'react';
import toast from 'react-hot-toast';

export function useVoiceRecording(onSample: (sample: string) => void) {
  const [isRecording, setRecording] = useState(false);
  const [isStarting, setStarting] = useState(false);
  const [recordingSeconds, setSeconds] = useState(0);
  const session = useRef<AbortController | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);

  useEffect(() => () => {
    session.current?.abort();
    session.current = null;
  }, []);

  const cancelRecording = useCallback(() => {
    session.current?.abort();
    session.current = null;
    setRecording(false);
    setStarting(false);
  }, []);

  async function startRecording() {
    if (session.current) return;
    const request = new AbortController();
    const {signal} = request;
    session.current = request;
    setStarting(true);
    const finish = () => {
      if (signal.aborted) return;
      request.abort();
      session.current = null;
      setStarting(false);
      setRecording(false);
    };
    const fail = () => {
      if (signal.aborted) return;
      finish();
      toast.error('Could not record audio. Check microphone access and try again.');
    };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:true});
      const release = () => stream.getTracks().forEach(track => track.stop());
      if (signal.aborted) return release();
      signal.addEventListener('abort', release, {once:true});
      const media = new MediaRecorder(stream);
      recorder.current = media;
      const chunks: Blob[] = [];
      const timer = setInterval(() => setSeconds(seconds => seconds + 1), 1000);
      signal.addEventListener('abort', () => {
        clearInterval(timer);
        media.onstop = media.ondataavailable = media.onerror = null;
        if (media.state !== 'inactive') media.stop();
        recorder.current = null;
      }, {once:true});
      media.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data);
      };
      media.onerror = fail;
      media.onstop = () => {
        clearInterval(timer);
        release();
        if (!chunks.length) return fail();
        const reader = new FileReader();
        reader.onerror = fail;
        reader.onload = () => {
          if (signal.aborted) return;
          if (typeof reader.result !== 'string') return fail();
          onSample(reader.result);
          finish();
        };
        reader.readAsDataURL(new Blob(chunks, {type:media.mimeType || chunks[0].type}));
      };
      media.start();
      setStarting(false);
      setRecording(true);
      setSeconds(0);
    } catch { fail(); }
  }

  function stopRecording() {
    const media = recorder.current;
    if (media && media.state !== 'inactive') media.stop();
  }

  return {isStarting, isRecording, recordingSeconds, startRecording, stopRecording, cancelRecording};
}
