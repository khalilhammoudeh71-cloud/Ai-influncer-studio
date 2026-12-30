import { useAgentBrief } from './AgentBrief';
import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Plus,
  Trash2,
  Sparkles,
  Film,
  AudioLines,
  Download,
  Loader2,
} from 'lucide-react';
import { z } from 'zod';
import { briefSchema, turnSchema, timings, maxCast, sceneStyles, type Turn } from '../../shared/conversation';
import type { Persona } from '../types';
import { accountLocalStorage } from '../utils/accountStorage';
import { frameAt, formats, panel, type Camera, type Format } from '../utils/conversationTimeline';
import type { Shot } from '../utils/conversationVideo';
import {
  ConversationProduction,
  draftConversation,
  saveConversation,
  savedVoice,
  portrait,
  stockVoices,
  type Reading,
} from '../services/conversationProduction';
import { usePlayback } from './VideoRetake';
import './ConversationStudio.css';

const stored = z.object({
  cast: z
    .array(z.object({ id: z.string(), voice: z.string() }))
    .min(2)
    .max(maxCast),
  topic: z.string().max(1500),
  style: briefSchema.shape.style,
  turns: briefSchema.shape.turns,
  lines: z.array(turnSchema.extend({ take: z.string().optional() })).min(1),
});
type Draft = z.infer<typeof stored>;
const timingNames = { flow: 'Natural', quick: 'Quick reply', pause: 'Pause', interrupt: 'Cut in' };
const cameras: Camera[] = ['Director', 'Split screen', 'Speaker'];
const blank = (speaker: number): Turn => ({ speaker, text: '', timing: 'flow' });

function pick(person: Persona, index: number) {
  return { id: person.id, voice: savedVoice(person) ? 'saved' : stockVoices[index].id };
}
function restore(key: string, people: Persona[]): Draft {
  try {
    const draft = stored.parse(JSON.parse(accountLocalStorage.getItem(key) || ''));
    if (
      draft.cast.every((a) => people.some((p) => a.id === p.id)) &&
      new Set(draft.cast.map((a) => a.id)).size === draft.cast.length &&
      draft.lines.every((line) => line.speaker < draft.cast.length)
    )
      return draft;
  } catch {
    /* A first visit or an obsolete scene starts with two empty turns. */
  }
  return {
    topic: '',
    style: 'Friendly chat',
    turns: 4,
    cast: people.slice(0, 2).map(pick),
    lines: [blank(0), blank(1)],
  };
}

type Props = { lead: Persona; personas: Persona[]; close: () => void };
export default function ConversationStudio({ lead, personas, close }: Props) {
  const people = Array.from(
    new Map([lead, ...personas].filter((p) => p.id && p.id !== 'empty').map((p) => [p.id, p])).values()
  );
  const key = 'conversation_draft_v1_' + lead.id;
  const brief = useAgentBrief('conversation');
  const [draft, setDraft] = useState(() => {
    const current=restore(key, people);
    if (!brief?.prompt || current.topic || current.lines.some(line=>line.text.trim())) return current;
    const names = people.filter(p=>p.name && brief.prompt.toLowerCase().includes(p.name.toLowerCase()));
    return {...current,topic:brief.prompt.slice(0,1500),cast:names.length>=2 ? names.slice(0,4).map(pick) : current.cast};
  });
  const { cast, lines, topic, style, turns } = draft;
  const [shot, setShot] = useState<Shot>({ camera: 'Director', format: '9:16', labels: true });
  const [reading, setReading] = useState<Reading>();
  const [movie, setMovie] = useState<Blob>();
  const [hasClips, setHasClips] = useState(false);
  const [time, setTime] = useState(0);
  const [saved, setSaved] = useState(false);
  const [busy, progress] = useState('');
  const [error, setError] = useState('');
  const [oldLines, undo] = useState<Draft['lines']>();
  const [storageError, setStorageError] = useState(false);
  const [studio] = useState(() => new ConversationProduction());
  const controller = useRef<AbortController | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const audioUrl = usePlayback(reading?.wav),
    videoUrl = usePlayback(movie);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (cast.length < 2) return;
    try {
      accountLocalStorage.setItem(key, JSON.stringify(draft));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [key, draft]);
  const actors = cast.flatMap((item) => {
    const person = people.find((p) => p.id === item.id);
    return person ? [{ person, voice: item.voice }] : [];
  });
  const complete = actors.length >= 2 && actors.length === cast.length;
  const issue = !complete
    ? 'Choose at least two saved personas.'
    : actors.some((a) =>
          a.voice === 'saved' ? !savedVoice(a.person) : !stockVoices.some((v) => a.voice === v.id)
        )
      ? 'Choose a voice for each speaker.'
      : lines.some((l) => !l.text.trim())
        ? 'Fill in the dialogue or draft it from a topic.'
        : actors.some((_, i) => !lines.some((l) => l.speaker === i))
          ? 'Give each speaker at least one line.'
          : '';
  const missingPhoto = actors.find((a) => !portrait(a.person));
  const frame = reading ? frameAt(reading.plan, time, shot.camera) : null;
  const focus = frame?.focus ?? null;
  function change(values: Partial<Draft>) {
    setDraft({ ...draft, ...values });
    setError('');
    if (values.lines || values.cast) {
      setReading(undefined);
      setMovie(undefined);
      setHasClips(false);
      setTime(0);
      setSaved(false);
      undo(undefined);
    }
  }
  function layout(values: Partial<Shot>) {
    setShot({ ...shot, ...values });
    setMovie(undefined);
    setSaved(false);
    setError('');
  }
  function move(i: number, d: number) {
    const copy = lines.slice();
    copy.splice(i + d, 0, ...copy.splice(i, 1));
    change({ lines: copy });
  }
  function edit(i: number, delta: Partial<Draft['lines'][number]>) {
    change({ lines: lines.map((l, j) => (i === j ? { ...l, ...delta } : l)) });
  }
  function removeActor(i: number) {
    // Keep the script and remap the departed speaker's lines to the lead.
    change({
      cast: cast.filter((_, j) => i !== j),
      lines: lines.map((l) => ({
        ...l,
        speaker: l.speaker === i ? 0 : l.speaker > i ? l.speaker - 1 : l.speaker,
      })),
    });
  }
  async function run(label: string, task: (signal: AbortSignal) => Promise<void>) {
    if (controller.current) return;
    const operation = new AbortController();
    controller.current = operation;
    audio.current?.pause();
    progress(label);
    setError('');
    try {
      await task(operation.signal);
    } catch (err) {
      setError(
        operation.signal.aborted
          ? 'Stopped. Any job already submitted can finish in Jobs.'
          : err instanceof Error
            ? err.message
            : 'Unable to finish the scene.'
      );
    } finally {
      controller.current = null;
      progress('');
    }
  }
  function write() {
    void run('Writing dialogue…', async (signal) => {
      const cast = actors.map(({ person: p }) => ({
        name: p.name.slice(0, 120),
        tone: (p.tone || '').slice(0, 200),
        traits: (p.personalityTraits || []).join(', ').slice(0, 250),
        bio: (p.bio || '').slice(0, 400),
      }));
      const result = await draftConversation({ topic, style, turns, cast }, signal);
      signal.throwIfAborted();
      change({ lines: result });
      if (lines.some((l) => l.text)) undo(lines);
    });
  }
  function read() {
    void run('Preparing dialogue…', async (signal) => {
      const result = await studio.read(actors, lines, progress, signal);
      signal.throwIfAborted();
      setTime(0);
      setReading(result);
    });
  }
  function animate() {
    if (!reading) return;
    void run('Checking video support…', async (signal) => {
      const result = await studio.film(actors, reading, shot, progress, signal);
      signal.throwIfAborted();
      setMovie(result);
      brief?.result?.('Rendered an MP4 conversation.',new File([result],'conversation.mp4',{type:'video/mp4'}));
      setHasClips(true);
    });
  }
  const addable = people.find((p) => !cast.some((a) => a.id === p.id));
  const duration = reading?.plan.duration;
  const disabled = !!busy;
  return (
    <div className="convo">
      <button className="cv-back" onClick={close} disabled={disabled}>
        <ArrowLeft size={16} /> Video apps
      </button>
      <h1>Multi-Person Conversation</h1>
      <p>Choose a cast, direct the exchange and turn it into a video.</p>
      {storageError && <p role="alert">This browser couldn’t save the draft. Keep this page open.</p>}
      {!complete ? (
        <section className="cv-box">
          <h2>Choose a second speaker</h2>
          <p>Save at least two personas with portraits in Personas, then open this app again.</p>
          {people.length >= 2 && (
            <button
              onClick={() => change({ cast: people.slice(0, 2).map(pick), lines: [blank(0), blank(1)] })}
            >
              Start with two speakers
            </button>
          )}
        </section>
      ) : (
        <div className="cv-workspace">
          <fieldset disabled={disabled} className="cv-editor">
            <section className="cv-box">
              <div className="cv-row">
                <h2>Cast</h2>
                {addable && actors.length < maxCast && (
                  <button
                    onClick={() =>
                      change({
                        cast: [...cast, pick(addable, actors.length)],
                        lines: [...lines, blank(actors.length)],
                      })
                    }
                  >
                    <Plus size={16} /> Add speaker
                  </button>
                )}
              </div>
              {actors.map(({ person, voice }, i) => (
                <div className="cv-actor" key={i}>
                  {portrait(person) ? <img src={portrait(person)} alt="" /> : <span>{i + 1}</span>}
                  <label>
                    Speaker {i + 1}
                    <select
                      aria-label={'Speaker ' + (i + 1)}
                      value={person.id}
                      onChange={(e) =>
                        change({
                          cast: cast.map((a, j) =>
                            i === j ? pick(people.find((p) => p.id === e.target.value)!, i) : a
                          ),
                        })
                      }
                    >
                      {people.map((p) => (
                        <option
                          value={p.id}
                          key={p.id}
                          disabled={cast.some((a, j) => i !== j && a.id === p.id)}
                        >
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Voice {i + 1}
                    <select
                      aria-label={'Voice ' + (i + 1)}
                      value={voice}
                      onChange={(e) =>
                        change({ cast: cast.map((a, j) => (i === j ? { ...a, voice: e.target.value } : a)) })
                      }
                    >
                      {savedVoice(person) ? (
                        <option value="saved">
                          Saved · {person.voiceName || person.voiceEngine || 'Persona voice'}
                        </option>
                      ) : (
                        voice === 'saved' && (
                          <option value="saved" disabled>
                            Voice unavailable
                          </option>
                        )
                      )}
                      {stockVoices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} · {v.engine === 'gemini' ? 'Gemini' : 'OpenAI'}
                        </option>
                      ))}
                    </select>
                  </label>
                  {actors.length > 2 && i > 0 && (
                    <button
                      aria-label={'Remove ' + person.name + ' and assign lines to speaker 1'}
                      title="Move lines to speaker 1 and remove"
                      onClick={() => removeActor(i)}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              ))}
              {new Set(
                actors.map((a) =>
                  a.voice === 'saved' ? savedVoice(a.person)?.voiceId || a.person.id : a.voice
                )
              ).size !== cast.length && (
                <p role="status">Two speakers share a voice. Choose distinct voices to tell them apart.</p>
              )}
            </section>
            <section className="cv-box">
              <h2>Scene</h2>
              <textarea
                rows={2}
                value={topic}
                maxLength={1500}
                aria-label="Scene idea"
                placeholder="Two friends realize they booked the same blind date…"
                onChange={(e) => change({ topic: e.target.value })}
              />
              <div className="cv-row">
                <select
                  aria-label="Scene style"
                  value={style}
                  onChange={(e) => change({ style: e.target.value as Draft['style'] })}
                >
                  {sceneStyles.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <select
                  aria-label="Number of lines"
                  value={turns}
                  onChange={(e) => change({ turns: Number(e.target.value) as Draft['turns'] })}
                >
                  {[4, 8, 12].map((n) => (
                    <option key={n} value={n}>
                      {n} lines
                    </option>
                  ))}
                </select>
                <button disabled={!topic.trim()} onClick={write}>
                  <Sparkles size={16} /> Draft dialogue
                </button>
              </div>
              <p>AI drafts use credits and replace the lines below. You can also write your own.</p>
            </section>
            <section className="cv-box">
              <div className="cv-row">
                <h2>Dialogue</h2>
                {oldLines && <button onClick={() => change({ lines: oldLines })}>Undo draft</button>}
              </div>
              {lines.map((line, i) => (
                <div className="cv-line" key={i}>
                  <div className="cv-line-head">
                    <select
                      aria-label={'Line ' + (i + 1) + ' speaker'}
                      value={line.speaker}
                      onChange={(e) => edit(i, { speaker: Number(e.target.value) })}
                    >
                      {actors.map(({ person }, j) => (
                        <option key={j} value={j}>
                          {person.name}
                        </option>
                      ))}
                    </select>
                    {i !== 0 && (
                      <select
                        aria-label={'Line ' + (i + 1) + ' timing'}
                        value={line.timing}
                        onChange={(e) => edit(i, { timing: e.target.value as Turn['timing'] })}
                      >
                        {timings.map((t) => (
                          <option value={t} key={t}>
                            {timingNames[t]}
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="cv-actions">
                      <button
                        disabled={!i}
                        aria-label={'Move line ' + (i + 1) + ' up'}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp size={16} />
                      </button>
                      <button
                        disabled={i === lines.length - 1}
                        aria-label={'Move line ' + (i + 1) + ' down'}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown size={16} />
                      </button>
                      <button
                        disabled={lines.length === 1}
                        aria-label={'Delete line ' + (i + 1)}
                        onClick={() => change({ lines: lines.filter((_, j) => i !== j) })}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <textarea
                    aria-label={'Line ' + (i + 1)}
                    rows={2}
                    maxLength={1500}
                    dir="auto"
                    placeholder="Enter spoken words…"
                    value={line.text}
                    onChange={(e) => edit(i, { text: e.target.value })}
                  />
                  {reading && (
                    <div className="cv-row">
                      <span>{(reading.plan.cues[i].end - reading.plan.cues[i].start).toFixed(1)}s</span>
                      <button onClick={() => edit(i, { take: crypto.randomUUID() })}>
                        Mark for a new take
                      </button>
                    </div>
                  )}
                </div>
              ))}
              <button
                onClick={() =>
                  change({ lines: [...lines, blank((lines[lines.length - 1].speaker + 1) % actors.length)] })
                }
              >
                <Plus size={16} /> Add line
              </button>
            </section>
          </fieldset>
          <aside className="cv-box cv-monitor">
            <div className="cv-row">
              <h2>{videoUrl ? 'Finished video' : 'Scene preview'}</h2>
              {duration && <span>{duration.toFixed(1)}s</span>}
            </div>
            <div
              className="cv-stage"
              style={{
                aspectRatio: shot.format.replace(':', ' / '),
                maxWidth: shot.format === '9:16' ? 240 : undefined,
              }}
            >
              {videoUrl ? (
                <video controls playsInline src={videoUrl} />
              ) : (
                actors.map(({ person }, i) => {
                  if (focus !== null && focus !== i) return null;
                  const [width, height] = formats[shot.format];
                  const { x, y, w, h } = panel(
                    focus === null ? actors.length : 1,
                    focus === null ? i : 0,
                    width,
                    height
                  );
                  return (
                    <div
                      key={person.id}
                      className={frame?.speaker === i ? 'is-current' : ''}
                      style={{
                        left: (x / width) * 100 + '%',
                        top: (y / height) * 100 + '%',
                        width: (w / width) * 100 + '%',
                        height: (h / height) * 100 + '%',
                      }}
                    >
                      {portrait(person) && <img src={portrait(person)} alt={person.name} />}
                      {shot.labels && <span>{person.name}</span>}
                    </div>
                  );
                })
              )}
            </div>
            {!videoUrl && (
              <p>
                {shot.camera === 'Director'
                  ? 'Cut between speakers, group shots and listener reactions.'
                  : shot.camera === 'Speaker'
                    ? 'Follow each speaker in close-up.'
                    : 'Keep the whole cast on screen.'}
              </p>
            )}
            {busy && (
              <div className="cv-row" role="status">
                <Loader2 size={17} className="animate-spin" />
                {busy}
                {!busy.startsWith('Saving') && (
                  <button onClick={() => controller.current?.abort()}>Stop</button>
                )}
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            {audioUrl && !videoUrl && (
              <>
                <audio
                  ref={audio}
                  aria-label="Dialogue preview"
                  controls
                  src={audioUrl}
                  onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
                />
                <a href={audioUrl} download="conversation.wav">
                  <Download size={16} /> Download WAV
                </a>
              </>
            )}
            <fieldset disabled={disabled}>
              <div className="cv-settings">
                <label>
                  Camera
                  <select
                    aria-label="Camera"
                    value={shot.camera}
                    onChange={(e) => layout({ camera: e.target.value as Camera })}
                  >
                    {cameras.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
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
              <label className="cv-check">
                <input
                  type="checkbox"
                  checked={shot.labels}
                  onChange={(e) => layout({ labels: e.target.checked })}
                />{' '}
                Show names
              </label>
              {!reading ? (
                <>
                  <button className="cv-main" disabled={!!issue} onClick={read}>
                    <AudioLines size={18} /> Generate voices
                  </button>
                  <p>{issue || 'New speech uses credits. Unchanged lines are reused in this tab.'}</p>
                </>
              ) : !videoUrl ? (
                <>
                  <button className="cv-main" disabled={!!missingPhoto} onClick={animate}>
                    <Film size={18} /> {hasClips ? 'Re-export MP4' : 'Create video'}
                  </button>
                  <p>
                    {missingPhoto
                      ? 'Add a portrait for ' + missingPhoto.person.name + '.'
                      : hasClips
                        ? 'New layout only. Reuse the existing performances.'
                        : 'InfiniteTalk 720p · Up to ' +
                          actors.length +
                          ' full-length animations use credits. Timing changes can require new animations.'}
                  </p>
                </>
              ) : (
                <>
                  <a className="cv-main" download="conversation.mp4" href={videoUrl}>
                    <Download size={18} /> Download MP4
                  </a>
                  <button
                    disabled={saved}
                    onClick={() =>
                      void run('Saving video…', async () => {
                        await saveConversation(movie!, actors, topic);
                        setSaved(true);
                      })
                    }
                  >
                    {saved ? 'Saved to Library' : 'Save to Library'}
                  </button>
                </>
              )}
            </fieldset>
          </aside>
        </div>
      )}
    </div>
  );
}
