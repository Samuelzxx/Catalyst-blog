const MASCOT_FULL_BODY_PROMPT =
  'masterpiece, high quality, anime illustration, original character, young adult woman (age 21+), blonde twin tails, bright blue eyes, Japanese campus vibe, uniform-inspired outfit: fitted blazer, white shirt, ribbon tie, pleated skirt, thigh-high socks, sneakers, subtle tsundere expression, clean lineart, soft shading, detailed eyes, full body, standing pose, 3/4 view, character sheet style, isolated, solid black background, plain background, no scenery, no props, no gradients, clean silhouette'

const MASCOT_AVATAR_PROMPT =
  'masterpiece, high quality, anime illustration, chibi, super deformed, cute, big head, small body, original character, young adult woman (age 21+), blonde twin tails, bright blue eyes, subtle tsundere expression, clean lineart, soft shading, detailed eyes, headshot, face close-up, centered, character icon, isolated, solid black background, plain background, no scenery, no props, no gradients, clean silhouette'

export const SITE_TITLE = 'Catalyst的个人博客'

export const MASCOT_FULL_BODY_URL = `https://coresg-normal.trae.ai/api/ide/v1/text_to_image?prompt=${encodeURIComponent(
  MASCOT_FULL_BODY_PROMPT,
)}&image_size=portrait_16_9`

export const MASCOT_AVATAR_URL = `https://coresg-normal.trae.ai/api/ide/v1/text_to_image?prompt=${encodeURIComponent(
  MASCOT_AVATAR_PROMPT,
)}&image_size=square`
