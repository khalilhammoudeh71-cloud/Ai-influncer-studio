import { useAgentBrief } from './AgentBrief';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Clapperboard, Download, Loader2, Mic, Play, Scissors, Upload } from 'lucide-react';
import type { Persona } from '../types';
import type { ReelLine } from '../../shared/callReel';
import { loadConversationArchive } from '../utils/conversationContinuity';
import { clearRecording, incomingRecording } from '../utils/reelCapture';
import { captions, cutTake, highlights, seconds, subtitles, voiceCalls } from '../utils/callReel';
import { formats, frameAt, panel, sampleRate, type Camera, type Format } from '../utils/conversationTimeline';
import type { Shot } from '../utils/conversationVideo';
import { portraitOptions } from '../utils/avatarPortrait';
import { automatic, routeLabel } from '../../shared/studioRouting';
import { useMode } from './StudioRouting';
import { generateImage } from '../services/imageService';
import { resolvePortraitUrl } from '../services/workspaceMediaService';
import { api } from '../services/apiService';
import { mono, prepareVoiceUpload, readVoiceMedia } from '../utils/voiceMedia';
import {
  assembleReading,
  ConversationProduction,
  portrait,
  savedVoice,
  saveConversation,
  stockVoices,
  type Actor,
  type Reading,
} from '../services/conversationProduction';
import { usePlayback } from './VideoRetake';
import './ConversationStudio.css';
import './CallReel.css';

type Props = { lead: Persona; personas: Persona[]; close: () => void };
const settings = {
  'Podcast studio':
    'a podcast studio with walnut slats, amber lamps and a side-mounted microphone below the chin',
  Restaurant: 'a quiet restaurant booth with green upholstery and warm pendant lights',
  Car: 'a parked car in soft afternoon light, framed from the dashboard',
  'Living room': 'a sunlit living room with linen sofas, a bookcase and soft daylight',
};
type Source = { lines: ReelLine[]; original?: AudioBuffer };
const stamp = (t: number) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const problem = (error: unknown) =>
  error instanceof Error ? error.message : 'Could not complete this step.';
const archives = (person: Persona) => voiceCalls(loadConversationArchive(person.id));
function useOperation() {
  const [busy, progress] = useState('');
  const [error, warn] = useState('');
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function run(message: string, action: (signal: AbortSignal) => Promise<void>) {
    if (controller.current) return;
    const op = (controller.current = new AbortController());
    progress(message);
    warn('');
    try {
      await action(op.signal);
    } catch (error) {
      if (!op.signal.aborted) warn(problem(error));
    } finally {
      controller.current = null;
      progress('');
    }
  }
  const status = busy ? (
    <div className="cv-row">
      <Loader2 size={16} className="animate-spin" />
      <span role="status">{busy}</span>
      <button onClick={() => controller.current?.abort()}>Stop</button>
    </div>
  ) : error ? (
    <p role="alert">{error}</p>
  ) : null;
  return { run, progress, warn, busy: !!busy, status };
}

export default function CallReel({ lead, personas, close }: Props) {
  const people = Array.from(
    new Map([lead, ...personas].filter((p) => p.id && p.id !== 'empty').map((p) => [p.id, p])).values()
  );
  const [id, setId] = useState(lead.id);
  const person = people.find((p) => p.id === id) ?? people[0];
  const calls = useMemo(() => (person ? archives(person) : []), [person?.id]);
  const [callId, choose] = useState('');
  const call = calls.find((c) => c.id === callId) ?? calls[0];
  const brief = useAgentBrief('call-reel');
  const [file, upload] = useState(() => brief?.files.find(f=>/^(audio|video)\//.test(f.type)) ?? incomingRecording(lead.id));
  const [mode, change] = useState<'history' | 'file'>(file ? 'file' : 'history');
  const [recorded, setRecorded] = useState<Source>();
  const fileUrl = usePlayback(file);
  const input = useRef<HTMLInputElement>(null);
  const player = useRef<HTMLAudioElement>(null);
  const [editing, lock] = useState(false);
  const { run, warn, busy, status } = useOperation();
  useEffect(() => {
    if (file) clearRecording(file);
  }, [file]);
  const source = mode === 'file' ? recorded : call;
  function transcribe() {
    if (!file) return;
    player.current?.pause();
    void run('Reading the recording…', async (signal) => {
      const media = await readVoiceMedia(file);
      const original = await mono(media.original, sampleRate);
      const audio = await prepareVoiceUpload(await mono(original, 16000));
      signal.throwIfAborted();
      const result = await api.voice.transcribeReel(audio, signal);
      signal.throwIfAborted();
      if (!result.lines?.length) throw Error('No timed speech detected.');
      setRecorded({ original, lines: result.lines });
    });
  }
  return (
    <div className="convo reel">
      <button className="cv-back" disabled={busy || editing} onClick={close}>
        <ArrowLeft size={16} /> Video apps
      </button>
      <h1>Call to Reel</h1>
      <p>Pick a moment, choose who appears on camera and cut your clip.</p>
      {!person ? (
        <p>Create a persona to start a reel.</p>
      ) : (
        <>
          <fieldset className="cv-box reel-source" disabled={busy || editing}>
            <div className="cv-row">
              <button
                aria-pressed={mode === 'history'}
                onClick={() => {
                  player.current?.pause();
                  change('history');
                  warn('');
                }}
              >
                <Mic size={15} /> Saved calls
              </button>
              <button
                aria-pressed={mode === 'file'}
                onClick={() => {
                  change('file');
                  warn('');
                }}
              >
                <Upload size={15} /> Recording
              </button>
            </div>
            <div className="reel-fields">
              <label>
                Persona
                <select
                  aria-label="Persona"
                  value={person.id}
                  onChange={(e) => {
                    setId(e.target.value);
                    choose('');
                  }}
                >
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              {mode === 'history' ? (
                call ? (
                  <label>
                    Call transcript
                    <select
                      aria-label="Call transcript"
                      value={call.id}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {calls.map((c) => (
                        <option key={c.id} value={c.id}>
                          {new Date(c.date).toLocaleString()} · {c.lines.length} lines
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <p>No saved calls with {person.name}. Start a voice call in Chat or add a recording.</p>
                )
              ) : (
                <div className="cv-row">
                  <input
                    type="file"
                    hidden
                    ref={input}
                    accept="audio/*,video/*"
                    aria-label="Call recording"
                    onChange={(e) => {
                      const next = e.target.files?.[0];
                      e.target.value = '';
                      if (next) {
                        upload(next);
                        setRecorded(undefined);
                        warn('');
                      }
                    }}
                  />
                  <button onClick={() => input.current?.click()}>
                    <Upload size={16} />
                    {file ? 'Change recording' : 'Choose audio or video'}
                  </button>
                  {file && <span className="truncate">{file.name}</span>}
                </div>
              )}
            </div>
            {mode === 'history' ? (
              <p>Saved calls contain text. Choose voices below to recreate the selected lines.</p>
            ) : (
              <>
                {fileUrl && (
                  <div className="cv-row">
                    <audio ref={player} controls src={fileUrl} aria-label="Original recording" />
                    <a href={fileUrl} download={file?.name}>
                      Download original
                    </a>
                  </div>
                )}
                {!recorded ? (
                  <>
                    <p>
                      Use a recording you have permission to edit, from 5 seconds to 10 minutes. Transcribing
                      uploads the audio to your private workspace and sends it to ElevenLabs. This may use
                      credits.
                    </p>
                    <button className="cv-main" disabled={!file} onClick={transcribe}>
                      Transcribe recording
                    </button>
                  </>
                ) : (
                  <p>
                    The first detected voice is assigned to {person.name}. The rest are grouped as the caller.
                    Check each line and swap speakers if needed. Overlapping voices can be heard together.
                  </p>
                )}
              </>
            )}
          </fieldset>
          {status}
          {source && (
            <ReelEditor
              key={person.id + '-' + (mode === 'file' ? 'file' : call.id)}
              lead={person}
              people={people}
              source={source}
              lock={lock}
              pause={() => player.current?.pause()}
            />
          )}
        </>
      )}
    </div>
  );
}

type Row = ReelLine & { included: boolean };
function selectRange(lines: ReelLine[], start: number, end: number) {
  return lines.map((l, i) => ({ ...l, included: i >= start && i <= end }));
}
function pictureOptions(p: Persona) {
  return portraitOptions([p.avatar, p.referenceImage, ...(p.additionalReferenceImages || [])]);
}
function defaultVoice(p: Persona, index: number) {
  return savedVoice(p) ? 'saved' : stockVoices[index].id;
}

function ReelEditor({
  source,
  lead,
  people,
  lock,
  pause,
}: {
  source: Source;
  lead: Persona;
  people: Persona[];
  lock: (value: boolean) => void;
  pause: () => void;
}) {
  const agent=useAgentBrief('call-reel');
  const { original, lines } = source;
  const [target, aim] = useState(30);
  const picks = useMemo(() => highlights(lines, target), [lines, target]);
  const [rows, setRows] = useState<Row[]>(() => selectRange(lines, picks[0].start, picks[0].end));
  const routing = useMode();
  const model = automatic('scene', routing, false);
  const [setting, chooseSetting] = useState<keyof typeof settings>('Podcast studio');
  const [locations, setLocations] = useState<Record<string, string>>({});
  const [guestId, chooseGuest] = useState('');
  const guest = people.find((p) => p.id === guestId);
  const [voices, setVoices] = useState([defaultVoice(lead, 0), stockVoices[1].id]);
  const [photos, setPhotos] = useState(['', '']);
  const [shot, setShot] = useState<Shot>({
    camera: 'Director',
    format: '9:16',
    labels: false,
    captions: true,
    stills: true,
    title: '',
  });
  const [studio] = useState(() => new ConversationProduction());
  const [reading, setReading] = useState<Reading>();
  const [movie, setMovie] = useState<Blob>();
  const [saved, setSaved] = useState(false);
  const [time, seek] = useState(0);
  const [cover, setCover] = useState<Blob>();
  const { busy, run, progress, warn, status } = useOperation();
  const audio = useRef<HTMLAudioElement>(null),
    video = useRef<HTMLVideoElement>(null);
  const audioUrl = usePlayback(reading?.wav),
    videoUrl = usePlayback(movie),
    coverUrl = usePlayback(cover);
  const srt = useMemo(
    () => (reading ? new Blob([subtitles(reading.plan)], { type: 'text/plain;charset=utf-8' }) : undefined),
    [reading]
  );
  const srtUrl = usePlayback(srt);
  useEffect(() => {
    lock(busy);
    return () => lock(false);
  }, [busy, lock]);
  const selected = rows.filter((l) => l.included);
  const leadIndex = selected.some((l) => l.speaker === 0);
  const both = selected.some((l) => l.speaker !== 0);
  const actors: Actor[] = [{ person: lead, voice: voices[0], photo: photos[0] }];
  if (both) actors.push({ person: guest ?? lead, voice: voices[1], offCamera: !guest, photo: photos[1] });
  const onScreen = actors.filter((a) => !a.offCamera);
  const issue = !selected.length
    ? 'Select at least one line.'
    : !leadIndex
      ? 'Include a line for ' + lead.name + '.'
      : original &&
          selected.some(
            (l) =>
              l.start === undefined ||
              l.end === undefined ||
              !(l.start >= 0 && l.start < l.end && l.end <= original.duration)
          )
        ? 'Check the in and out times for each selected line.'
        : selected.some((l) => !l.text.trim())
          ? 'Fill or uncheck empty lines.'
          : !original && selected.some((l) => l.text.length > 1500)
            ? 'Shorten each line to 1,500 characters.'
            : '';
  const length = selected.reduce((s, l) => s + seconds(l) + 0.18, 0.42);
  const missingPhoto = onScreen.find((a) => !a.photo && !portrait(a.person));
  const preview = reading ? frameAt(reading.plan, time, shot.camera) : null;
  const focus = onScreen.length === 1 ? 0 : (preview?.focus ?? null);
  const subs = useMemo(() => (reading ? captions(reading.plan) : []), [reading]);
  const caption = subs.find((c) => c.start <= time && time < c.end)?.text;
  function reset(audioChanged = true) {
    video.current?.pause();
    setMovie(undefined);
    setSaved(false);
    setCover(undefined);
    warn('');
    if (audioChanged) {
      audio.current?.pause();
      seek(0);
      setReading(undefined);
    }
  }
  function update(next: Row[]) {
    reset();
    setRows(next);
  }
  function patch(i: number, change: Partial<Row>) {
    update(rows.map((r, j) => (j === i ? { ...r, ...change } : r)));
  }
  function layout(delta: Partial<Shot>) {
    reset(false);
    setShot({ ...shot, ...delta });
  }
  function read() {
    pause();
    void run('Cutting audio…', async (signal) => {
      const edited = selected.map(({ speaker, text, timing, start, end }) => ({
        speaker: speaker === 0 ? 0 : 1,
        text,
        timing,
        start,
        end,
      }));
      if (length > 600 && original) throw Error('Choose a shorter cut, up to 10 minutes.');
      const next = original
        ? assembleReading(
            edited,
            edited.map((line) => cutTake(original.getChannelData(0), line)),
            actors.length
          )
        : await studio.read(actors, edited, progress, signal);
      signal.throwIfAborted();
      seek(0);
      setReading(next);
    });
  }
  function render() {
    if (!reading) return;
    audio.current?.pause();
    pause();
    void run('Preparing the video…', async (signal) => {
      const blob = await studio.film(actors, reading, shot, progress, signal);
      signal.throwIfAborted();
      setMovie(blob);
      agent?.result?.('Rendered an MP4 reel.',new File([blob],'reel.mp4',{type:'video/mp4'}));
    });
  }
  function createPortrait(i: number) {
    const actor = actors[i];
    const person = actor.person;
    reset(false);
    void run('Creating a scene for ' + person.name + '…', async (signal) => {
      const referenceImage = await resolvePortraitUrl(portrait(person));
      signal.throwIfAborted();
      const result = await generateImage({
        persona: person,
        modelId: model,
        referenceImage,
        prompt:
          'Single chest-up conversational portrait in ' +
          settings[setting] +
          '. Match the person in the reference. Keep the entire face, eyes and lips visible and the mouth unobstructed. Natural light, realistic skin texture, relaxed listening expression. No other people or lettering. ' +
          (onScreen.length === 2
            ? 'Look slightly to camera ' + (i === 0 ? 'right.' : 'left.')
            : 'Look into the camera.'),
        identityLock: true,
        naturalLook: true,
        aspectRatio: shot.format === '16:9' ? '16:9' : '3:4',
        count: 1,
      });
      signal.throwIfAborted();
      const url = (Array.isArray(result) ? result[0] : result)?.imageUrl;
      if (!url) throw Error('No scene was returned. Check Jobs.');
      const photo = await resolvePortraitUrl(url);
      signal.throwIfAborted();
      setLocations((prev) => ({ ...prev, [person.id + '-' + setting]: photo }));
      setPhotos((prev) => prev.map((p, j) => (j === i ? photo : p)));
    });
  }
  function thumbnail() {
    const v = video.current;
    if (!v?.videoWidth) return;
    v.pause();
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d')!.drawImage(v, 0, 0);
    canvas.toBlob((blob) => {
      if (blob && video.current === v) setCover(blob);
    }, 'image/png');
  }
  return (
    <div className="cv-workspace">
      <fieldset disabled={busy}>
        <div className="cv-box">
          <div className="cv-row">
            <h2>Highlights</h2>
            <select
              aria-label="Target length"
              value={target}
              onChange={(e) => {
                const value = Number(e.target.value);
                aim(value);
                const pick = highlights(lines, value)[0];
                update(selectRange(rows, pick.start, pick.end));
              }}
            >
              {[15, 30, 60, 90].map((n) => (
                <option key={n} value={n}>
                  About {n}s
                </option>
              ))}
            </select>
          </div>
          {picks.map(({ start, end, length }, i) => (
            <button
              key={i}
              className="reel-pick"
              aria-pressed={rows.every((r, j) => r.included === (j >= start && j <= end))}
              onClick={() => update(selectRange(rows, start, end))}
            >
              <Scissors size={15} />
              <span>{rows[start].text}</span>
              <small>{stamp(length)}</small>
            </button>
          ))}
          <div className="cv-row">
            <h2>Cut list</h2>
            {original && (
              <button onClick={() => update(rows.map((r) => ({ ...r, speaker: r.speaker === 0 ? 1 : 0 })))}>
                Swap speakers
              </button>
            )}
            <button onClick={() => update(selectRange(rows, 0, rows.length - 1))}>Full call</button>
            <button onClick={() => update(selectRange(rows, -1, -1))}>Clear selection</button>
          </div>
          <p>
            {original
              ? 'Edit captions and trim the in and out points in seconds. The spoken words stay the same.'
              : 'Edit the script or uncheck a line to leave it out.'}{' '}
            Gaps between lines are shortened automatically.
          </p>
          <div className="reel-lines">
            {rows.map((r, i) => (
              <div className={'cv-line ' + (r.included ? '' : 'reel-skip')} key={i}>
                <div className="cv-line-head">
                  <input
                    type="checkbox"
                    aria-label={'Include line ' + (i + 1)}
                    checked={r.included}
                    onChange={(e) => patch(i, { included: e.target.checked })}
                  />
                  <select
                    aria-label={'Line ' + (i + 1) + ' speaker'}
                    value={r.speaker === 0 ? 0 : 1}
                    onChange={(e) => patch(i, { speaker: Number(e.target.value) })}
                  >
                    <option value={0}>{lead.name}</option>
                    <option value={1}>{guest?.name || 'Caller'}</option>
                  </select>
                  {original && <small>Voice {lines[i].speaker + 1}</small>}
                  <small>{stamp(seconds(r))}</small>
                </div>
                <textarea
                  dir="auto"
                  rows={2}
                  aria-label={'Line ' + (i + 1)}
                  value={r.text}
                  onChange={(e) => patch(i, { text: e.target.value })}
                />
                {original && (
                  <div className="reel-trim">
                    <label>
                      In
                      <input
                        type="number"
                        min="0"
                        max={original.duration}
                        step=".01"
                        aria-label={'Line ' + (i + 1) + ' start'}
                        value={r.start ?? ''}
                        onChange={(e) =>
                          patch(i, { start: e.target.value === '' ? undefined : e.target.valueAsNumber })
                        }
                      />
                    </label>
                    <label>
                      Out
                      <input
                        type="number"
                        min="0"
                        max={original.duration}
                        step=".01"
                        aria-label={'Line ' + (i + 1) + ' end'}
                        value={r.end ?? ''}
                        onChange={(e) =>
                          patch(i, { end: e.target.value === '' ? undefined : e.target.valueAsNumber })
                        }
                      />
                    </label>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="cv-row">
            <strong>
              {selected.length} of {rows.length} lines
            </strong>
            <span>≈ {stamp(length)}</span>
          </div>
        </div>
        <div className="cv-box">
          <h2>On camera</h2>
          <label>
            Caller
            <select
              aria-label="Caller"
              value={guestId}
              onChange={(e) => {
                const next = people.find((p) => p.id === e.target.value);
                reset(!original);
                chooseGuest(e.target.value);
                setPhotos([photos[0], '']);
                setVoices([voices[0], next ? defaultVoice(next, 1) : stockVoices[1].id]);
              }}
            >
              <option value="">Off camera</option>
              {people
                .filter((p) => p.id !== lead.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
          </label>
          <details className="reel-scenes">
            <summary>Change the setting</summary>
            <label>
              Setting
              <select
                value={setting}
                onChange={(e) => chooseSetting(e.target.value as keyof typeof settings)}
              >
                {Object.keys(settings).map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            <p>
              Each new portrait uses image credits with {routeLabel(model)}. Your saved persona stays
              unchanged.
            </p>
            <div className="cv-row">
              {onScreen.map((a, i) => {
                const ready = locations[a.person.id + '-' + setting];
                return (
                  <button
                    key={i}
                    disabled={!portrait(a.person) || (!!ready && photos[i] === ready)}
                    onClick={() => {
                      if (ready) {
                        reset(false);
                        setPhotos(photos.map((p, j) => (j === i ? ready : p)));
                      } else createPortrait(i);
                    }}
                  >
                    {ready ? (photos[i] === ready ? 'Selected for ' : 'Use for ') : 'Create for '}
                    {a.person.name}
                  </button>
                );
              })}
            </div>
          </details>
          {actors.map((a, i) => {
            const choices = pictureOptions(a.person);
            const scenes = Object.keys(settings).filter((s) => locations[a.person.id + '-' + s]);
            const name = a.offCamera ? 'Caller' : a.person.name;
            return (
              <div key={i} className="reel-actor">
                {!a.offCamera && portrait(a.person) && <img src={a.photo || portrait(a.person)} alt="" />}
                <div>
                  <strong>{name}</strong>
                  {!a.offCamera && (choices.length > 1 || scenes.length > 0) && (
                    <label>
                      Portrait
                      <select
                        aria-label={name + ' portrait'}
                        value={photos[i]}
                        onChange={(e) => {
                          reset(false);
                          setPhotos(photos.map((p, j) => (i === j ? e.target.value : p)));
                        }}
                      >
                        {choices.map((p, j) => (
                          <option key={j} value={j ? p : ''}>
                            {j ? 'Reference ' + j : 'Profile photo'}
                          </option>
                        ))}
                        {scenes.map((s) => (
                          <option key={s} value={locations[a.person.id + '-' + s]}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!original && (
                    <label>
                      Voice
                      <select
                        aria-label={name + ' voice'}
                        value={voices[i]}
                        onChange={(e) => {
                          reset();
                          setVoices(voices.map((v, j) => (i === j ? e.target.value : v)));
                        }}
                      >
                        {!a.offCamera && savedVoice(a.person) && <option value="saved">Saved voice</option>}
                        {stockVoices.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.name} · {v.engine === 'gemini' ? 'Gemini' : 'OpenAI'}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </fieldset>
      <aside className="cv-box cv-monitor">
        <div className="cv-row">
          <h2>{movie ? 'Your reel' : 'Preview'}</h2>
          <span>{reading ? stamp(reading.plan.duration) : '≈ ' + stamp(length)}</span>
        </div>
        {movie ? (
          <video
            ref={video}
            src={videoUrl || undefined}
            controls
            playsInline
            aria-label="Finished reel"
            className="reel-output"
          />
        ) : (
          <div
            className="cv-stage"
            style={{
              aspectRatio: formats[shot.format].join(' / '),
              maxWidth: shot.format === '9:16' ? 235 : undefined,
            }}
          >
            {onScreen.map((a, i) => {
              if (focus !== null && i !== focus) return null;
              const box = panel(
                focus === null ? onScreen.length : 1,
                focus === null ? i : 0,
                ...(formats[shot.format] as [number, number])
              );
              const [w, h] = formats[shot.format];
              return (
                <div
                  key={i}
                  className={preview?.speaker === i && onScreen.length > 1 ? 'is-current' : ''}
                  style={{
                    left: (box.x / w) * 100 + '%',
                    top: (box.y / h) * 100 + '%',
                    width: (box.w / w) * 100 + '%',
                    height: (box.h / h) * 100 + '%',
                  }}
                >
                  {portrait(a.person) && <img src={a.photo || portrait(a.person)} alt={a.person.name} />}
                  {shot.labels && <span>{a.person.name}</span>}
                </div>
              );
            })}
            {shot.title && time < 2.6 && <b className="reel-title">{shot.title}</b>}
            {shot.captions && caption && (
              <b className="reel-caption" dir="auto">
                {caption}
              </b>
            )}
          </div>
        )}
        {reading && !movie && (
          <audio
            aria-label="Cut preview"
            ref={audio}
            controls
            src={audioUrl || undefined}
            onPlay={pause}
            onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
          />
        )}
        <fieldset disabled={busy}>
          <label>
            Opening title
            <input
              placeholder="Optional · first 2.6 seconds"
              value={shot.title}
              maxLength={40}
              onChange={(e) => layout({ title: e.target.value })}
            />
          </label>
          <div className="cv-settings">
            <label>
              Camera
              <select
                aria-label="Camera"
                disabled={onScreen.length < 2}
                value={onScreen.length < 2 ? 'Speaker' : shot.camera}
                onChange={(e) => layout({ camera: e.target.value as Camera })}
              >
                <option>Director</option>
                <option>Split screen</option>
                <option>Speaker</option>
              </select>
            </label>
            <label>
              Format
              <select
                aria-label="Format"
                value={shot.format}
                onChange={(e) => layout({ format: e.target.value as Format })}
              >
                {Object.keys(formats).map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="cv-row">
            <label className="cv-check">
              <input
                type="checkbox"
                checked={shot.captions}
                onChange={(e) => layout({ captions: e.target.checked })}
              />{' '}
              Captions
            </label>
            <label className="cv-check">
              <input
                type="checkbox"
                checked={shot.labels}
                onChange={(e) => layout({ labels: e.target.checked })}
              />{' '}
              Names
            </label>
          </div>
          <label>
            Video style
            <select
              aria-label="Video style"
              value={shot.stills ? 'photos' : 'animate'}
              onChange={(e) => layout({ stills: e.target.value === 'photos' })}
            >
              <option value="photos">Photo cut · local export</option>
              <option value="animate">Lip-sync · InfiniteTalk HD</option>
            </select>
          </label>
          {issue ? (
            <p>{issue}</p>
          ) : !reading ? (
            <p>
              {original
                ? 'Preview the cut with the original voices on this device.'
                : 'Generating voices uses credits. Only the selected lines will be voiced.'}
            </p>
          ) : missingPhoto ? (
            <p>Add a portrait for {missingPhoto.person.name}.</p>
          ) : (
            <p>
              {shot.stills
                ? 'Export with still portraits on this device. No animation credits needed.'
                : 'Animation uses credits for each on-camera speaker (' +
                  onScreen.length +
                  '). Changing the layout reuses finished performances.'}
            </p>
          )}
          {!reading ? (
            <button className="cv-main" disabled={!!issue} onClick={read}>
              <Play size={15} />
              {original ? 'Preview cut' : 'Generate voices'}
            </button>
          ) : !movie ? (
            <button className="cv-main" disabled={!!missingPhoto} onClick={render}>
              <Clapperboard size={17} />
              {shot.stills ? 'Export MP4' : 'Animate reel'}
            </button>
          ) : (
            <>
              <a className="cv-main" href={videoUrl} download="Call to Reel.mp4">
                <Download size={16} />
                Download MP4
              </a>
              <button
                disabled={saved}
                onClick={() =>
                  void run('Saving to Library…', async () => {
                    await saveConversation(
                      movie,
                      actors,
                      shot.title || 'Call with ' + lead.name,
                      'Call to Reel'
                    );
                    setSaved(true);
                  })
                }
              >
                {saved ? 'Saved to Library' : 'Save to Library'}
              </button>
              <button onClick={thumbnail}>Use current frame as cover</button>
              {coverUrl && (
                <a href={coverUrl} download="Reel cover.png">
                  Download cover
                </a>
              )}
            </>
          )}
          {reading && (
            <div className="cv-row">
              <a href={audioUrl} download="Reel audio.wav">
                Audio WAV
              </a>
              <a href={srtUrl} download="Reel captions.srt">
                Captions SRT
              </a>
            </div>
          )}
        </fieldset>
        {status}
      </aside>
    </div>
  );
}
