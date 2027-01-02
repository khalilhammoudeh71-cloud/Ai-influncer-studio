export type AgentRequestRoute = 'chat' | 'video-review' | 'performance';

export function agentRequestRoute(request: string): AgentRequestRoute {
  if (/\b(?:why|diagnos\w*|analy[stz]\w*|review|explain|what caused)\b/i.test(request)
      && /\b(?:underperform\w*|retention|drop[- ]?off|watch time|performance|analytics)\b/i.test(request)) return 'performance';
  if (/\b(?:why|diagnos\w*|analy[stz]\w*|review|inspect|explain)\b/i.test(request)
      && /\b(?:reel|video|clip|shot|opening|transition|pacing)\b/i.test(request)
      && /\b(?:slow|fast|off|feel\w*|pac\w*|trim\w*|review|inspect|transition|cut\w*|hook|deliver\w*)\b/i.test(request)) return 'video-review';
  return 'chat';
}

export function productionConflict(request: string): string | undefined {
  if (!/^\s*(?:please\s+)?(?:make|create|produce|generate|shoot|build|draft|plan)\b/i.test(request)) return;
  const runtimes = [...request.matchAll(/\b(\d+(?:\.\d+)?)\s*[-– ]?\s*(seconds?|secs?|minutes?|mins?)\b/gi)];
  const [runtime] = runtimes;
  const voiceover = request.match(/\b(\d+)\s*[-– ]?\s*words?\s+(?:of\s+)?(?:voice[- ]?over|narration|spoken (?:script|dialogue))/i);
  if (runtimes.length !== 1 || !runtime || !voiceover || /\b(?:each|either|alternativ\w*|previous|instead of|no voice[- ]?over|without narration)\b/i.test(request)) return;
  const seconds = Number(runtime[1]) * (/^min/i.test(runtime[2]) ? 60 : 1);
  const words = Number(voiceover[1]);
  if (seconds <= 0 || words * 60 <= seconds * 200) return;
  return `A ${words}-word voiceover in ${seconds} seconds would require about ${Math.round(words * 60 / seconds)} words per minute. Should I shorten the voiceover or make the video longer?`;
}

export interface AgentOutputCheck { label: string; passed: boolean; detail: string }

export function verifyMediaOutput(
  expected: { duration?: unknown; aspectRatio?: unknown },
  actual: { duration?: number; width: number; height: number },
): AgentOutputCheck[] {
  const checks: AgentOutputCheck[] = [];
  if (typeof expected.duration === 'number' && expected.duration > 0 && Number.isFinite(actual.duration) && actual.duration! > 0) {
    checks.push({ label: 'Runtime', passed: Math.abs(expected.duration - actual.duration!) <= 0.5,
      detail: `${Number(actual.duration!.toFixed(2))}s measured · ${expected.duration}s requested` });
  }
  const ratio = typeof expected.aspectRatio === 'string' && expected.aspectRatio.match(/^(\d+):(\d+)$/);
  if (ratio && Number(ratio[1]) > 0 && Number(ratio[2]) > 0 && actual.width > 0 && actual.height > 0) {
    const target = Number(ratio[1]) / Number(ratio[2]);
    checks.push({ label: 'Aspect ratio', passed: Math.abs(actual.width / actual.height / target - 1) <= 0.02,
      detail: `${actual.width} × ${actual.height} measured · ${expected.aspectRatio} requested` });
  }
  return checks;
}

export function requestedCaptionCount(request: string): number | undefined {
  const match = request.match(/\b(?:exactly|write|draft|give me|keep|create)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+(?:\w+\s+)?captions?\b/i);
  if (!match) return;
  const words = ['','one','two','three','four','five','six','seven','eight','nine','ten'];
  return Number(match[1]) || words.indexOf(match[1].toLowerCase()) || undefined;
}

export type AgentPreference = { id: string; text: string; examples: string[] };

const feedbackPatterns = [
  { id: 'short-hooks', text: 'Use shorter opening hooks.', match: /\b(?:shorten|trim)\b.{0,45}\bhooks?\b|\bhooks?\b.{0,32}\bshorter\b/i },
  { id: 'short-captions', text: 'Keep captions concise.', match: /\b(?:shorten|trim)\b.{0,45}\bcaptions?\b|\bcaptions?\b.{0,32}\b(?:shorter|concise)\b/i },
  { id: 'show-product-early', text: 'Show the product early in the opening.', match: /\b(?:show|reveal)\b.{0,30}\bproduct\b.{0,30}\b(?:earlier|sooner|first)\b/i },
  { id: 'natural-visuals', text: 'Favor natural, candid visuals over stock-looking shots.', match: /\b(?:make|keep)\b.{0,45}\b(?:less stock[- ]looking|more candid|more natural[- ]looking)\b/i },
];

export function repeatedEditPreferences(messages: { role: string; content: string }[]): AgentPreference[] {
  const edits = messages.slice(-60).filter(message => message.role === 'user'
    && /^(?:please\s+)?(?:make|keep|shorten|trim|show|reveal)\b/i.test(message.content.trim())
    && !/\b(?:do not|don't|never|only this time)\b/i.test(message.content));
  return feedbackPatterns.flatMap(({ id, text, match }) => {
    const examples = [...new Set(edits.map(message => message.content.trim().slice(0, 180)).filter(example => match.test(example)))].slice(-3);
    return examples.length >= 2 ? [{ id, text, examples }] : [];
  });
}
