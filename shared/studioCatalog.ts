import { VOICE_TOOL_NAME } from './voiceIsolation';

// Each entry gives a recognizable action, its outcome, then an example for the expandable guide.
export type ToolCard = readonly [id: string, title: string, summary: string, example: string, image?: string];
export type Shelf = { category: string; group: string; cards: readonly ToolCard[] };

export const shelves: Shelf[] = [
  { category: 'Photography', group: 'Plan a shoot', cards: [
    ['expression', 'Expression Director', 'Choose an emotion and dial in how strongly it shows on the face.', 'Try a subtle smile at 20%.', '/examples/influencer2.png'],
    ['pose', 'Pose Transfer', 'Borrow a body pose from another photo while keeping your look.', 'Use a full-body pose with visible hands.', '/examples/showcase_aesthetic_fitness.png'],
    ['scene', 'Scene Lock', 'Reuse a room, its lighting and furniture for a new shot.', 'Upload a clear photo of your set.', '/examples/showcase_amalfi_villa.png'],
    ['story', 'Story sequence', 'Create a series of images that tell one story.', 'Show a trip from packing a bag to arriving at the hotel.', '/demo/story_chain_hero.png'],
    ['shoot', 'Plan a photoshoot', 'Generate a coordinated set of nine shots or pick one prompt.', 'Describe a rooftop dinner. Try a wide view of the skyline, then a close-up at the table.', '/examples/showcase_parisian_chic.png'],
    ['headshot', 'Professional headshot', 'Make a polished profile portrait of your persona.', 'Choose a studio look for a LinkedIn photo or a press kit.', '/demo/headshot_hero.png'],
    ['camera-angles', 'Camera angles', 'See the same subject from different viewpoints.', 'Start with a portrait and try a side view or a sheet of nine angles.'],
    ['group-photoshoot', 'Group photo', 'Combine two or three people using saved personas or uploaded portraits.', 'Pick your collaborators and describe a shared café table.', '/demo/story_chain_hero.png'],
    ['look', 'Camera & lighting', 'Choose a lens, light and time of day to build a photo prompt.', 'Try a phone selfie in window light. Add a reference in Image Studio for an existing scene.', '/examples/showcase_studio_beauty.png'],
    ['teleport', 'Change location', 'Move the subject of a photo into a different setting.', 'Upload a portrait and describe a beach in Bali.'],
  ]},
  { category: 'Photo editing', group: 'Fix a detail or change the frame', cards: [
    ['repair', 'Smart Repair', 'Spot distorted hands, eyes or teeth and review corrections before applying them.', 'Check a portrait for visual artifacts.', '/toolkit/retake1.jpg'],
    ['retake', 'Selective Retake', 'Brush over closed eyes, hands or a small detail. Redo just that area and keep the rest of the photo.', 'Fix a blink in a group portrait.'],
    ['inpaint', 'Inpaint', 'Brush over an area to remove an object, describe a change or add a subject from another photo.', 'Brush over a distracting cup and ask for an empty tabletop.'],
    ['bg-remover', 'Remove background', 'Cut out the subject so you can reuse it on another background.', 'Upload a product photo and save the transparent cutout.'],
    ['canvas', 'Extend a photo', 'Generate extra space beyond the edges of your picture.', 'Extend the top of a portrait to leave room for a headline.'],
    ['crop', 'Resize for social', 'Crop a photo for a post, story or video cover. Download it free.', 'Choose Story for a vertical image and slide the crop to center your subject.', '/examples/showcase_tokyo_cyberpunk.png'],
    ['upscaler', 'Increase resolution', 'Make a small image larger and sharper.', 'Choose a low-resolution photo and compare it with the enlarged version.'],
    ['batch-edit', 'Batch photo editor', 'Work on several photos together instead of editing each separately.', 'Add a set of portraits from one shoot and apply the same edit.'],
    ['3d-studio', 'Create a 3D model', 'Turn a photo or description into a textured 3D object.', 'Try a clear picture of a lamp to create a GLB asset.'],
  ]},
  { category: 'Photo editing', group: 'Faces & retouching', cards: [
    ['beautify', 'Portrait retouch', 'Soften uneven facial texture and lift shadows while keeping facial features intact.', 'Start with a front-facing portrait and make a subtle adjustment.'],
    ['skin-enhancer', 'Skin Enhancer', 'Refine skin on the face, body or both. Choose how strong the effect should be.', 'Try a close-up with uneven lighting and check the texture before saving.'],
    ['time', 'Time machine', 'Restyle your persona for a different historical era.', 'Pick an era to change the styling of the portrait.', '/toolkit/time0.jpg'],
    ['face-swap', 'Face swap', 'Use an authorized face reference in another photo.', 'Add the target photo first, then the face you have permission to use.'],
    ['batch-face-swap', 'Batch face swap · adults', 'Apply one authorized adult face to a set of photos.', 'Use a consistent reference across several approved poses.'],
  ]},
  { category: 'Style', group: 'Clothes, hair & body', cards: [
    ['virtual-tryon', 'Try on an outfit', 'See how clothes from a reference photo look on your persona.', 'Add a full-length portrait and a clear photo of the jacket.'],
    ['hair', 'Try a hairstyle', 'Preview a new cut or hairstyle on your persona.', 'Try a bob before using it in a full shoot.', '/demo/hairstyle_hero.png'],
    ['ink', 'Add a tattoo', 'Place a tattoo design on a specific part of the body.', 'Choose a visible arm and describe a small botanical design.'],
    ['morph', 'Body shape', 'Adjust the silhouette of a subject in a photo.', 'Use a clear full-body shot and review the surrounding background too.'],
    ['muscle', 'Muscle definition', 'Change the appearance of muscle tone in a photo.', 'Try a subtle definition change on a fitness portrait.'],
  ]},
  { category: 'Video & voice', group: 'Edit and repair clips', cards: [
    ['video-edit', 'Edit a video', 'Describe the changes you want to make to an existing clip.', 'Upload a clip and describe a different visual style.', '/assets/create-hub/video-editor.jpg'],
    ['video-skin','Video Skin Enhancer','Soften uneven texture on the face, body or both. Keep the original audio.','Choose Body only to leave facial skin alone.','/examples/showcase_aesthetic_fitness.png'],
    ['video-repair','Smart Video Repair','Scan for glitches, preview flagged moments and repair only the sections you choose.','Check a clip for flickering hands or drifting features.'],
    ['video-retake', 'Video Retake', 'Redo a selected time range with AI or another clip. Keep the original audio.', 'Choose the start and end of the section to replace.'],
    ['extend-video', 'Extend a video', 'Continue a clip from its ending in Video Studio.', 'Add your video and describe what happens next. Choose a compatible model.', '/examples/showcase_aesthetic_fitness.png'],
    ['join', 'Join clips', 'Arrange video clips into a single sequence.', 'Put an introduction, a product demo and an ending together.', '/demo/story_chain_hero.png'],
    ['lip-sync', 'Lip-sync video', 'Match a speaker in an existing clip to a recording, audio file or script.', 'Upload a video with a clear view of the speaker and add the new dialogue.', '/assets/create-hub/talking-avatar.jpg'],
  ]},
  { category: 'Video & voice', group: 'Photos, motion and audio', cards: [
    ['call-reel', 'Call to Reel', 'Turn a voice call or recording into a captioned video.', 'Choose a highlight, trim the conversation and export a reel with portraits or lip-sync.', '/demo/voice_studio_hero.png'],
    ['conversation', 'Multi-Person Conversation', 'Direct a conversation between two to four personas and export a video.', 'Cast your speakers, edit their lines and switch between close-ups and split screen.'],
    ['video-portraits', 'Video Portraits', 'Find the clearest angles and expressions in a video and enhance each frame to 2K.', 'Choose how many photos to keep and download them together.', '/demo/talking_head_hero.png'],
    ['frame', 'Save a video frame', 'Pause a clip and download a still photo on this device. No credits needed.', 'Scrub to a smile and save it as a PNG for your thumbnail.', '/examples/showcase_red_carpet.png'],
    ['talk', 'Talking portrait', 'Animate a still portrait so it speaks your words.', 'Start with a clear face and add a short greeting.', '/demo/talking_head_hero.png'],
    ['voice', 'Voice Studio', 'Turn a written script into spoken audio.', 'Preview a voiceover and send it to a talking portrait.', '/demo/voice_studio_hero.png'],
    ['motion', 'Copy a movement', 'Guide a character’s movement with a reference video.', 'Use a clip of a dance you have permission to reproduce.', '/assets/create-hub/video-studio.jpg'],
  ]},
  { category: 'Persona', group: 'Remember details across shoots', cards: [
    ['identity', 'Identity Inspector', 'Check a portrait for visible differences from your persona reference.', 'Review hair and facial details.', '/examples/feature_identity.png'],
    ['continuity', 'Continuity Checker', 'Check outfits, accessories and sets across photos or sampled video frames.', 'Compare shots from a campaign.', '/toolkit/story1.jpg'],
    ['notes', 'Persona details', 'Keep reusable notes on identity, expressions and recurring characters.', 'Save a signature smile or a friend’s name and reuse it in photo prompts.', '/examples/influencer1.png'],
    ['closet', 'Digital closet', 'Save outfit photos and descriptions and dress your persona.', 'Name a look “Airport” and describe the jacket, shoes and bag.', '/wardrobe/outfit-leather-moto.jpg'],
    ['places', 'Saved locations', 'Save photos of places and reuse them in new scenes.', 'Describe the window, sofa and colors of the same apartment for later scenes.', '/examples/showcase_bali_oasis.png'],
  ]},
  { category: 'Content', group: 'Plan posts & ads', cards: [
    ['product-studio', 'Product Studio', 'Generate a product photo, a video or a short spoken ad.', 'Enter the product and its key feature. Review the draft and add media in the editor.'],
    ['day', 'A day in my life', 'Generate a connected series of morning-to-evening photos.', 'Try a day in Paris. Choose individual scenes to open in Image Studio.', '/examples/showcase_amalfi_villa.png'],
    ['carousel-creator', 'Carousel creator', 'Build swipeable slides with editable text and photos.', 'Turn five styling tips into an Instagram carousel and export JPGs.'],
  ]},
  { category: 'Content', group: 'Write & adapt', cards: [
    ['viral-hooks', 'Opening lines', 'Generate different ways to start a short video.', 'Enter a topic such as packing light for a weekend.'],
    ['ab-tester', 'Compare captions', 'Get a simulated comparison of two captions and a combined draft.', 'Compare a question with a short statement. Predictions are estimates.'],
    ['platform-adapter', 'Adapt a post', 'Rewrite one idea for different social networks.', 'Turn an Instagram caption into a LinkedIn post.'],
    ['repurpose-studio', 'Reuse long content', 'Turn a transcript or article into shorter social posts.', 'Paste an interview to draft a carousel or short script.'],
    ['comment-intelligence', 'Understand comments', 'Summarize audience reactions and draft replies.', 'Paste comments to find recurring questions.'],
    ['collab-engine', 'Write a collaboration', 'Plan content that combines two personas’ voices.', 'Pick two personas to pitch a joint travel post.'],
  ]},
  { category: 'Business', group: 'Work with brands', cards: [
    ['quote', 'Campaign quote', 'Calculate a project fee from deliverables, revisions and licensing.', 'Price three videos and two extra edits. Download a breakdown in US dollars.'],
    ['brand-deal', 'Review a brand offer', 'Find points to clarify and draft a counteroffer.', 'Paste a proposal to review deliverables and payment terms. Seek professional advice for contract decisions.'],
    ['media-kit', 'Media kit', 'Draft a profile and rate card to send to brands.', 'Check the suggested numbers against your actual performance before sharing.'],
    ['avatar-profiler', 'Audience profiles', 'Draft examples of people your content could appeal to.', 'Use these hypothetical profiles for planning, not as measured audience data.'],
    ['dream-collab', 'Find partners', 'Suggest potential collaborators and draft a pitch.', 'Review the suggested fit and edit the pitch before sending it.'],
  ]},
];

export const soundApps = [
  { id: 'voice-studio', destination: 'write', category: 'Speech',
    title: 'Voice Studio', summary: 'Write a script, choose a voice and export the audio.' },
  { id: 'voice-clone', destination: 'clone', category: 'Speech',
    title: 'Clone a Voice', summary: 'Make an instant clone from a short sample or train a professional clone of your own voice.' },
  { id: 'voice-dub', destination: 'dub', category: 'Audio',
    title: 'Dubbing', summary: 'Translate speech into multiple languages and export audio, video or subtitles.' },
  { id: 'voice-song', destination: 'song', category: 'Audio',
    title: 'Song Studio', summary: 'Polish your singing, tune notes and add a backing band.' },
  { id: 'voice-isolate', destination: 'isolate', category: 'Audio',
    title: VOICE_TOOL_NAME, summary: 'Clean audio or video, isolate the main speaker and balance the volume.' },
  { id: 'voice-changer', destination: 'changer', category: 'Audio',
    title: 'Voice Changer and Remixer', summary: 'Change the speaker in a recording or remix a voice’s accent and style.' },
  { id: 'voice-design', destination: 'design', category: 'Voices',
    title: 'Voice Design', summary: 'Describe a new voice and compare audio previews.' },
  { id: 'voice-library', destination: 'library', category: 'Voices',
    title: 'Voice Library', summary: 'Find and preview community voices.' },
  { id: 'voice-dictionaries', destination: 'dictionaries', category: 'Voices',
    title: 'Pronunciation dictionaries', summary: 'Set the pronunciation of names and special terms.' },
] as const;

// Old bookmarks and agent drafts still point to a specific mode in the merged app.
export const soundShortcuts = [
  { id: 'voice-grok', parent: 'voice-clone', destination: 'grok', names: ['Clone with Grok', 'Grok voice clone', 'Clone voice with Grok', 'Clone a voice with Grok'] },
  { id: 'voice-professional', parent: 'voice-clone', destination: 'professional', names: ['Professional Clone', 'Professional Voice Clone', 'Professional voice cloning'] },
  { id: 'voice-remix', parent: 'voice-changer', destination: 'remix', names: ['Voice Remix', 'Voice Remixer', 'Remix voice', 'Remix a voice'] },
] as const;

export function soundCardId(id: string) {
  return soundShortcuts.find(shortcut => shortcut.id === id)?.parent ?? id;
}
