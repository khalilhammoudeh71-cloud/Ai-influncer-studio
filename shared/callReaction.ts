import type { Reaction } from './avatarReaction';
import { inferVoiceEmotion } from './voiceDelivery';

// Match a situation involving the caller, not a standalone word like
// "police". Keep negations and unrelated searches out of the alarm cue.
function immediateAlarm(text: string) {
  return /\b(?:police|cops)\s+(?:are\s+)?(?:looking for|searching for|after|chasing|following)\s+(?:me|us)\b/.test(text)
    || /\b(?:(?:someone|somebody|a stranger) is (?:chasing|following|threatening) me|i(?:'m| am) (?:being followed|in danger)|i (?:just )?got (?:robbed|mugged))\b/.test(text)
    || /(?:الشرط[ةه]|البوليس|الدرك|الامن)\s+(?:عم\s+|قاعدين\s+)?(?:[بتين]{1,2}(?:دور|فتش|بحث)(?:وا?|ون)?\s+(?:علي[اي]?|علينا|عني|عنا)|[بتين]{1,2}لاحق(?:و)?(?:ني|نا)|وراي[اي]?|ورانا)(?!\p{L})/u.test(text)
    || /(?:في (?:حدا|حد|شخص) (?:عم )?[بي]{1,2}(?:لحقني|لاحقني|هددني)|انا (?:بخطر|في خطر)|انسرقت|تعرضت لاعتداء)(?!\p{L})/u.test(text);
}

// A concrete threat overrides a playful tone, even if the caller is
// laughing nervously. Do not match ordinary uses of "missing" or "lost".
function activeDanger(part: string) {
  return /\b(?:ran|darted|walked|rushed|stepped) (?:right |straight )?(?:out )?into (?:oncoming )?traffic\b/.test(part)
    || /\b(?:got|was|were) (?:just )?hit by (?:a |an |the )?(?:car|truck|bus|motorcycle)\b/.test(part)
    || /\b(?:i|he|she|they|my \w+|our \w+) (?:can't breathe(?! (?:from )?laughing)|(?:isn't|aren't|stopped|is not|are not) breathing|won't wake up|is unconscious)\b/.test(part)
    || /\b(?:he|she|they|(?:my|our|the) (?:child|kid|son|daughter|friend|dog|cat|puppy|kitten|bird|parrot|pet|sister|brother|mom|dad))(?:'s|'re| is| are| went| has gone| have gone) (?:still )?missing(?! (?:you|me|the|a|an|my|his|her|its|their|us|him|them|school|work)\b)\b/.test(part)
    || /\b(?:can't|cannot|couldn't) find (?:my|our) (?:dog|cat|puppy|kitten|bird|parrot|pet|child|kid|son|daughter)\b/.test(part)
    || /(?:ابني|بنتي|كلبي|قطتي|اخي|اختي) (?:ضاع|ضاعت|مفقود|مفقودة|اختفى|اختفت)(?!\p{L})/u.test(part);
}

// Look for an outcome in the latest part of the turn. A later setback
// cancels relief. This also works while the reply model is still thinking.
function outcome(text: string): Reaction | undefined {
  const parts = text.split(/(?:[.!?؟;،,]|\b(?:but|however|except|yet)\b|\s(?:بس|لكن)\s)/u);
  for (const part of parts.reverse()) {
    if (immediateAlarm(part) || activeDanger(part)) return 'alarmed';
    if (/\bfound (?:him|her|them) (?:unconscious|unresponsive|bleeding|not breathing)\b/.test(part)) return 'alarmed';
    if (/\bfound (?:(?:him|her|them) dead|(?:his|her|their) bod(?:y|ies))\b/.test(part)) return 'sad';
    if (/\b(?:(?:nobody|no one) can find (?:him|her|them)|(?:hasn't|haven't) (?:come|made it) home|(?:they|my company) (?:just )?laid me off)\b/.test(part)) return 'concerned';
    if (/\b(?:(?:not|isn't|aren't) (?:safe|fine|okay|ok|better|well)|still (?:very )?(?:sick|hurting|in danger|in (?:the )?hospital)|back in (?:the )?hospital|got worse|(?:didn't|did not) (?:make a )?(?:full )?recover|no improvement)|(?:بعده|لسا|لسه|بعدها) (?:تعبان|مريض|بالمستشفى)|(?:مش|مو) (?:بخير|منيح)|ما (?:تحسن|تعافى)/u.test(part)) return 'concerned';
    if (/\b(?:safe (?:and sound|at home|back home)|(?:back )?home (?:and )?safe|found (?:him|her|them) safe|made a full recovery|fully recovered|out of (?:the )?(?:hospital|danger)|(?:is|are|'s|'re|'m|am) (?:finally )?(?:safe|okay|ok|fine|better) now|false alarm|what a relief|all clear)\b|(?:طلع|طلعت|طلعوا) من (?:ال)?مستشفى|(?:صار|طلع|صارت|طلعت) (?:بخير|منيح|تمام)|الحمد لله (?:على السلامة|سليم)|(?:لقيته|لقيتها|رجع|رجعت) (?:بخير|بالسلامة)/u.test(part)
      && !/\b(?:not|never|if|wish|hope|hasn't|isn't|wasn't|is he|is she|are they|is it|wonder whether|might be|may be)\b|(?:مش|مو|ما|اذا|يا ريت) /u.test(part)) return 'relieved';
    if (/\b(?:died|hospital|scared|sick|hurt|worried|accident|passed away|in danger)\b|المستشفى|تعبان|انسرقت|خايف|قلقان|توفي/u.test(part)) break;
  }
}

// Keep words local to the conversation. Only an enumerated cue leaves this module.
export function reactionFor(input: string): Reaction {
  const text = input.slice(-1800).toLowerCase().replace(/’/g, "'")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ');
  const result = outcome(text);
  if (result) return result;
  if (immediateAlarm(text)) return 'alarmed';
  if (/\bcan't breathe (?:from )?laughing\b/.test(text)) return 'amused';
  if (/\b(?:passed away|died|funeral|heartbroken|grieving|devastated|miss (?:him|her|them)|lost my (?:dog|cat|friend|mom|dad|wife|husband)|(?:feel|so|very|really|i'm|am) sad|in tears)\b|💔|😢|😭|توفي|وفاة|زعلان|حزين|الله يرحم/.test(text)) return 'sad';
  if (/\b(?:not (?:that |even |very )?(?:funny|a joke|kidding|joking)|no laughing|stop (?:smiling|laughing)|seriously|serious|no joke)\b|(?:مش|مو) (?:مضحك|مزح)|بجد|بلا مزح/.test(text)) return 'serious';
  if (/\b(?:bad news|terrified|panicking|frightened|hospital|accident|hurt|worried|anxious|scared|afraid|upset|terrible|struggling|angry|frustrated|lost my job|failed|rejected|laid off|did(?:n't| not) (?:win|get|pass)|not (?:so |very )?(?:good|happy|okay|ok|fine|great)|i'm sorry to hear)\b|😟|😡|خايف|قلقان|تعبان|مريض|خبر (?:سيء|سيئ|عاطل)|(?:مش|مو) (?:مبسوط|فرحان|منيح|كويس|بخير|حلو)|(?:ب?ال|عال)مستشفى|صار (?:معي |معنا )?حادث|خسرت شغلي|فقدت شغلي|انطردت من الشغل/.test(text)) return 'concerned';
  if (/\b(?:laughed at me|laughing at me|laughing nervously|laughed because i was nervous|trying not to cry|i got fired|they let me go from work)\b/.test(text)) return 'concerned';
  if (/\b(?:we (?:both |all )?cracked up|(?:everyone|the whole (?:room|place|team)|we (?:all|both)) (?:burst out laughing|lost it laughing|couldn't stop laughing)|i was in stitches|you crack me up)\b/.test(text)) return 'amused';
  if (/\b(?:ha(?:ha)+|lol|lmao|hilarious|cracked me up|very funny|so funny|that's funny|can't stop laughing|made me laugh|laughing so hard)\b|😂|🤣|ههه+|ضحكتني|بموت من الضحك/.test(text)) return 'amused';
  if (/\b(?:i (?:just )?(?:won|got the job|got promoted|passed|got engaged)|we (?:won|did it)|great news|good news|amazing|thrilled|so happy|fantastic|proud of you|congrats|celebrate)\b|🎉|🥳|نجحت|مبسوط|فرحان|خبر حلو|فزت/.test(text)) return 'excited';
  if (/\b(?:surprise[ds]?|shock(?:ed|ing)?|wow|no way|you won't believe|didn't expect|unexpected|guess what|unbelievable)\b|😮|😲|🤯|معقول|مش مصدق|يا الهي|مفاجاة/.test(text)) return 'surprised';
  if (/\b(?:just kidding|teasing|kidding around|gotcha|cheeky)\b|😉|😜|بمزح/.test(text)) return 'playful';
  if (/\b(?:thank you|i appreciate|love you|that's sweet|so kind|made my day|lovely)\b|❤️|🥰|شكرا|بحبك/.test(text)) return 'warm';
  if (/\b(?:i wonder|curious|tell me more|what happened next|how come|what was that like|interesting)\b|🤔|احكيلي اكتر|شو صار/.test(text)) return 'curious';
  if (/\b(?:too good to be true|sounds fishy|i doubt (?:it|that)|are you sure)\b|مش مقتنع|مو معقول هالحكي/.test(text)) return 'skeptical';
  if (/\b(?:making me blush|i'm blushing|so embarrassed)\b|خجلتني|كسفتني/.test(text)) return 'shy';
  const tone = inferVoiceEmotion(text);
  return tone === 'comforting' ? 'concerned' : tone;
}
