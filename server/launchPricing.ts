// Internal USD estimates for the opt-in pilot. See scripts/billing/RATES.md.
// Invalid/missing overrides cannot fall back to this table.
export const pilotCosts:Record<string,number>={
  'ab-test-captions':.013,'adapt-content':.021,'analyze-brand-deal':.015,
  'analyze-comments':.024,'audience-profile':.018,'carousel-content':.022,
  'video-repair':.066,'creative-review':.066,'carousel-reference':.018,'carousel-sequence':.022,'create-prompts':.037,
  'dialect-recording':.018,'dream-collab':.018,'generate-media-kit':.014,
  'generate-trend-script':.018,'persona-collab':.018,'repurpose-content':.021,
  'viral-hooks':.018,'predict-viral-score':.018,'pronunciation':.01,
  'generate-voice-script':.018,'translate-text':.022,'analyze-face':.022,
  'persona-identity-review':.066,'generate-content':.033,'personality-preview':.033,
  'persona-chat':.021,'agent-chat':.045,'persona-greeting':.01,
  'studio-reply':.01,'speech-verification':.002,'qwen-enroll':.01,
  'generate-talking-head':.48,'heygen-create-avatar':1.32,'transcribe':.006,
  'enhance-prompt':.001,'face-swap':.05,'multi-persona-photoshoot':.045,
  'virtual-tryon':.12,'look-swap':.195,'remove-background':.004,
};

export const text3dCosts:Record<string,number>={
  'wavespeed-3d:tripo3d/h3.0/text-to-3d':.24,
  'wavespeed-3d:tripo3d/h3.1/text-to-3d':.24,
  'wavespeed-3d:tripo3d/p1/text-to-3d':.48,
  'wavespeed-3d:tripo3d/p2/text-to-3d':1.32,
};
export const pausedTools=['motion-control','talking-avatar'];
