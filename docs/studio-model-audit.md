# Studio model audit · December 21, 2026

All 58 Creative Toolkit entries were checked against the directory and routing policy. The columns give intended first choices for automatic jobs. Specific model selections, catalog availability and account restrictions can change the actual route. No paid output benchmark was run.

## Reading the choices

Balanced prioritizes GPT Image 2.6 Sunburst for precise edits, Nano Banana 3 for multi-reference work, and GPT Image 2.6 Flare for general creation. Economy prioritizes Nano Banana 3 for automatic still images. Premium prioritizes Sunburst. Compatible GPT Image 2.5 models are alternatives. These are task-based preferences. Economy does not guarantee the lowest total invoice.

NSFW is a routing preference for adult work. It selects Seedream 5.5 for general automatic still images. It does not change provider policies, age requirements, consent requirements or access controls. SFW is the default and does not certify outputs as safe. Manual selections and specialized workflows have their own settings.

For equivalent routes Studio uses known prices and compatible inputs. When WaveSpeed offers the same route, fal is excluded. Provider errors after submission and safety refusals must not trigger another billable generation. Separate fixed-price operations, including group photos and try-on, use their existing billing units.

## Tool-by-tool review

| Tool | Balanced SFW | NSFW | Approach and checks |
|---|---|---|---|
| Expression Director | GPT Image 2.6 Sunburst | Seedream 5.5 | Expression and intensity are instructions. Check facial drift at high intensity. |
| Pose Transfer | Nano Banana 3 | Seedream 5.5 | Two-image edit. No skeleton extraction or joint constraints. |
| Scene Lock | Nano Banana 3 | Seedream 5.5 | Two-image edit. Environment and perspective are guided by a reference, not geometrically locked. |
| Plan a photoshoot | Nano Banana 3 | Seedream 5.5 | Nine sequential jobs. One optional saved visual reference, otherwise reuse shot one. |
| Professional headshot | GPT Image 2.6 Flare | Seedream 5.5 | Portrait generation with wardrobe, background and framing instructions. |
| Camera angles | Specialized | Specialized | Qwen Multiple Angles with camera settings. Keep angle-specific inputs. |
| Group photo | Nano Banana 3 | Seedream 5.5 | Two or three distinct references, ordered left to right. Separate group billing. |
| Camera & lighting | Planning | Planning | Build a camera prompt locally. Image Studio handles rendering. |
| Change location | Nano Banana 3 | Seedream 5.5 | Replace the setting, preserve the person. Check edges and contact shadows. |
| Smart Repair | GPT Image 2.6 Sunburst | Seedream 5.5 | Gemini Flash proposes changes before an approved full-image correction. |
| Selective Retake | GPT Image 2.6 Sunburst | Seedream 5.5 | Crop and blend locally. Check the seam and unchanged outside pixels. |
| Inpaint | GPT Image 2.6 Sunburst | Seedream 5.5 | Brush mask and local compositing. The second brush isolates a reference subject. |
| Remove background | Specialized | Specialized | Dedicated cutout endpoint. Check transparency and fine hair. |
| Extend a photo | Specialized | Specialized | Bria Expand for directional outpainting. |
| Resize for social | Local | Local | Browser canvas crop and download. |
| Increase resolution | Specialized | Specialized | Upscaler catalog. Check actual output dimensions. |
| Batch photo editor | GPT Image 2.6 Flare | Seedream 5.5 | One charge per successful output. Direct GPT and Google paths differ from WaveSpeed. |
| Create a 3D model | Specialized | Specialized | 3D catalog with separate geometry output and plan limits. |
| Portrait retouch | GPT Image 2.6 Sunburst | Seedream 5.5 | Localized retouch prompt. Native mask requests prioritize compatible GPT editors. |
| Skin Enhancer | GPT Image 2.6 Sunburst | Seedream 5.5 | Face or body prompt. Test preservation of pores and skin tone. |
| Time machine | GPT Image 2.6 Flare | Seedream 5.5 | Historical styling instructions and persona reference. |
| Face swap | Specialized | Specialized | Dedicated face, head or body transfer. Use authorized subjects. |
| Batch face swap · adults | Specialized | Specialized | Same specialist swap workflow across multiple inputs. |
| Try on an outfit | Specialized | Specialized | Clothes Changer first. Inspect logos, fit and occlusion. |
| Try a hairstyle | GPT Image 2.6 Flare | Seedream 5.5 | Preserve the portrait while changing cut or color. |
| Add a tattoo | GPT Image 2.6 Sunburst | Seedream 5.5 | Texture and placement instructions. Inspect tattoo alignment. |
| Body shape | GPT Image 2.6 Sunburst | Seedream 5.5 | Shape instructions. Test for unintended changes outside target. |
| Muscle definition | GPT Image 2.6 Sunburst | Seedream 5.5 | Definition instructions. Check anatomy and pose. |
| Talking portrait | Specialized | Specialized | Talking avatar or lip-sync workflow. Availability depends on provider and billing plan. |
| Voice Studio | Specialized | Specialized | Speech and voice services use their own voice selection and consent flow. |
| Copy a movement | Specialized | Specialized | Motion transfer needs a driving video and a character image. |
| Video Skin Enhancer | Local | Local | MediaPipe body and face masks with edge-aware smoothing and MP4 export. |
| Smart Video Repair | Specialized | Specialized | Gemini video scan then selected video editor. Local splice preserves audio. |
| Video Retake | Specialized | Specialized | General video editor for a time range or local replacement clip. |
| Edit a video | Specialized | Specialized | Prefer compatible Seedance or Wan editing routes. Manual selection stays available. |
| Extend a video | Specialized | Specialized | Video Studio continuation using the source clip. |
| Join clips | Specialized | Specialized | Stitcher workflow. No still-image synthesis needed. |
| Save a video frame | Local | Local | Browser frame export. |
| Story sequence | Nano Banana 3 | Seedream 5.5 | Reference-led sequential generation. Inspect continuity across shots. |
| Identity Inspector | Gemini Flash | Gemini Flash | Gemini Flash compares visible details. No verified biometric match. |
| Continuity Checker | Gemini Flash | Gemini Flash | Gemini Flash compares photos or three sampled frames per video. |
| Persona details | Local | Local | Account-scoped browser notes. |
| Digital closet | Specialized | Specialized | Direct try-on uses the clothing specialist. Linked shoots use a visual reference. |
| Saved locations | Nano Banana 3 | Seedream 5.5 | Reuse a reference scene with the persona photo. |
| Product Studio | GPT Image 2.6 Sunburst | Seedream 5.5 | Product reference for stills. Wan image-to-video for clips. Verify labels and speech. |
| A day in my life | Nano Banana 3 | Seedream 5.5 | Six sequential renders anchored to the first shot or selected visual reference. |
| Carousel creator | Planning | Planning | Planning and layout plus optional reference-led image generation. |
| Opening lines | Planning | Planning | Copy generation. Review originality and factual claims. |
| Compare captions | Planning | Planning | Simulated caption review. No live audience experiment. |
| Adapt a post | Planning | Planning | Text adaptation for selected platforms. |
| Reuse long content | Planning | Planning | Long-form text to short posts. |
| Understand comments | Planning | Planning | Comment classification and reply drafting. |
| Write a collaboration | Planning | Planning | Plan collaboration copy in two voices. |
| Campaign quote | Local | Local | Local campaign arithmetic. |
| Review a brand offer | Planning | Planning | Written offer analysis. Check assumptions manually. |
| Media kit | Planning | Planning | Draft media kit copy from supplied facts. |
| Audience profiles | Planning | Planning | Audience analysis from supplied context. |
| Find partners | Planning | Planning | Collaboration concept planning. |

## Validation limits

Ranking uses input compatibility and expected task fit. It does not measure identity retention, latency, success rate or cost per accepted result. For live calibration, use the same authorized references and prompts per candidate, record actual charges and elapsed time, and blind-score adherence and identity. Keep automatic retry disabled on ambiguous submissions. Video scan quality and speech alignment require separate evaluation.

## Provider references

[OpenAI image prompting](https://developers.openai.com/api/docs/guides/image-prompting?model=gpt-image-2.6) · [Seedream 5.5](https://wavespeed.ai/docs/docs-api/bytedance/seedream-v5.5) · [Seedream editing](https://wavespeed.ai/docs/docs-api/bytedance/seedream-v5.5/edit) · [Clothing transfer](https://wavespeed.ai/docs/docs-api/wavespeed-ai/ai-clothes-changer)
