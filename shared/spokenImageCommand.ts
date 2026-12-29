export type SpokenImageCommand =
  | { kind: 'none' }
  | { kind: 'clarify'; reason?: 'count' | 'unsupported' }
  | { kind: 'image'; prompt: string; requestedModel: string | null };

// Strip only acknowledgements and hesitations. Never skip arbitrary sentences or negations.
const spokenLeadIn = /^(?:(?:yeah|yes|ok(?:ay)?|uh+|um+|hmm+)[.,!…]* )+/iu;
const politeRequest = /^(?:(?:hey studio|studio)[,:]?\s+)?(?:can|could|would|will) you (?:please )?/iu;
const referenceClause = /^(?:(?:my|your|the|this|that|our) )?(?:current |default )?(?:profile (?:image|photo|picture)|avatar|profile\b|(?:image|photo|picture) as (?:a |the )?reference)\b/iu;
const imperative = /^(?:(?:hey studio|studio|يا ستوديو)[,،:]?\s+)?(?:please\s+)?(?:(?:(?:generate|create|make|render|take)\s+(?:me\s+)?|send me )(?:(?:an?|one|1)\s+)?(?:(?:nude|topless|naked) )?(?:image|photo|picture)|(?:اعمل(?:ي)?|اعملي|أنشئ|انشئ|ولّد|ولد|صمّم|صمم|صوّر|صور)\s+صورة)(?=\s|[,،.:!?؟]|$)/iu;
const directive = /\s+(?:using|use|via|with\s+(?:the\s+)?(?:image\s+)?model|باستخدام|بموديل|بالموديل|على\s+موديل)\s+(?:(?:the\s+)?(?:image\s+)?model\s*[:=]?\s+)?(?=(.+)$)/giu;

const explicitImageCount = /^(?:(?:hey studio|studio|يا ستوديو)[,،:]?\s+)?(?:please\s+)?(?:(?:(?:generate|create|make|render|take)\s+(?:me\s+)?|send me )(?:(?!1\s)\d+|zero|two|three|four|five|six|seven|eight|nine|ten|multiple|several|a\s+set\s+of)\s+(?:images?|photos?|pictures?)|(?:اعمل(?:ي)?|أنشئ|انشئ|ولد|صمم|صور)\s+(?:[\d٠-٩]+|صورتين|ثلاث(?:ة)?|أربع(?:ة)?|اربع(?:ة)?)(?:\s+(?:صور|صور(?:ة)?))?)(?=\s|[,،.!?؟]|$)/iu;
const outputCount = '(?:\\d+|two|three|four|five|six|seven|eight|nine|ten|multiple|several)';
const extraImageCount = new RegExp(
  String.raw`(?:[,;،؛]\s*|\b(?:and|in|as|with)\s+)(?:(?:make|render|generate|create|give me)\s+(?:it\s+)?)?${outputCount}\s+(?:images|photos|pictures|versions|variants|variations|outputs)\b`
  + String.raw`|\b(?:(?:make it|give me)\s+${outputCount}|${outputCount}\s+total)(?=\s*[,;.!?،؟]|$)`,
  'iu',
);

export function spokenImageCommand(value: unknown): SpokenImageCommand {
  if (typeof value !== 'string' || value.length > 1600) return { kind: 'none' };
  const transcript = value.trim().replace(/\s+/g, ' ').replace(spokenLeadIn, '');
  const text = politeRequest.test(transcript)
    ? transcript.replace(politeRequest, '').replace(/\?$/, '')
    : transcript;
  if (explicitImageCount.test(text)) return { kind: 'clarify', reason: 'count' };
  const opening = imperative.exec(text);
  if (!opening) return { kind: 'none' };
  if (/\b(?:topless|naked|nudity|nudes?|nipples?|(?:bare|uncovered|exposed) breasts|(?:show(?:ing)?|see|reveal(?:ing)?) (?:me )?(?:your |her )?(?:boobs|breasts))\b/iu.test(text)) {
    return { kind: 'clarify', reason: 'unsupported' };
  }
  if (extraImageCount.test(text)) return { kind: 'clarify', reason: 'count' };
  if (/[?؟]/u.test(text) || /\b(?:do not|don['’]t|never|maybe|if|or|instead|but|another|redo|and then|and (?:publish|post|send|upload|generate|make|create|render|edit))\b|(?:^|\s)(?:لا|يمكن|أو|او|بدل)(?=\s|$)/iu.test(text)) return { kind: 'clarify' };
  const details = text.slice(opening[0].length).replace(/,?\s+please[.!]?$/iu, '');
  // Keep reference instructions in the scene, even when a model follows them.
  const match = Array.from(details.matchAll(directive)).find(candidate =>
    !/^\s+using\s/iu.test(candidate[0]) || !referenceClause.test(candidate[1]));
  if (!match && /(?:\b(?:using|use|via|model)\b|باستخدام|بموديل|بالموديل|على\s+موديل)\s*[:=]?\s*$/iu.test(details)) return { kind: 'clarify' };
  const prompt = (match ? details.slice(0, match.index) : details).trim().replace(/^(?:of|showing|عن|لـ)\s+/iu, '').replace(/^[,،:\s]+|[,،.!\s]+$/gu, '');
  const requestedModel = match ? match[1].trim().replace(/^["'“]+|["'”!.,،]+$/gu, '').trim() : null;
  if (prompt.length < 3 || /^(?:of|showing|it|this|that|now|right now|as discussed|we discussed|the one we discussed|هلأ|هلا|هاي|هيك)$/iu.test(prompt) || (match && !requestedModel) || (requestedModel?.length || 0) > 100) return { kind: 'clarify' };
  return { kind: 'image', prompt, requestedModel };
}

const comparable = (value: string) => value.normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{N}.]+/gu, ' ').replace(/\s+/g, ' ').trim();

export function sameSpokenImageCommand(a: Extract<SpokenImageCommand, { kind: 'image' }>, b: Extract<SpokenImageCommand, { kind: 'image' }>) {
  return comparable(a.prompt) === comparable(b.prompt) && comparable(a.requestedModel || '') === comparable(b.requestedModel || '');
}

export function resolveSpokenImageModel<T extends { id: string; name: string; provider?: string }>(value: string, catalog: T[]) {
  const name = comparable(value);
  const exact = catalog.filter(model => [model.id, model.name, `${model.provider || ''} ${model.name}`].some(alias => comparable(alias) === name));
  const matches = [...new Map(exact.map(model => [model.id, model])).values()];
  return matches.length === 1 ? matches[0] : undefined;
}
