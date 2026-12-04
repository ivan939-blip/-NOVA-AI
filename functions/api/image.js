const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const MAX_BODY_CHARS = 1_500_000;
const MAX_PROMPT_CHARS = 1_800;
const MAX_REFERENCE_BYTES = 1_000_000;
// JavaScript's \b is ASCII-oriented and does not reliably recognize Ukrainian word
// boundaries. Match stems directly so the same policy applies in every supported language.
const ADULT_TERMS = /(erotic|erotica|nude|nudity|naked|explicit|sex(?:ual)?|porn|nsfw|оголен|еротич|інтим|секс|порно)/iu;
const PROHIBITED_ADULT_TERMS = /(minor|child|teen(?:ager)?|underage|schoolgirl|schoolboy|loli|неповноліт|дитин|підлітк|школяр)/iu;
const MAX_SEED = 4_294_967_295;
const STRICT_PROMPT_SUFFIX = 'Follow every explicit detail in the request exactly: subject, attributes, count, composition, colors, clothing and scene. Do not add people, text, logos, objects or style elements not requested. If a detail is unspecified, keep it simple and unobtrusive.';
const NOVA_AURAS = {
  violet: 'violet neon aura, luminous purple highlights, balanced soft fill lighting, visible detail in shadows',
  moonlit: 'moonlit nocturne, silver-violet glow, romantic atmosphere, softly illuminated face and readable details',
  cyber: 'electric neon cyberpunk aura, rain-slick reflections, magenta and ultraviolet light, balanced exposure and gentle facial fill light',
  ember: 'ember glow, crimson-violet contrast, cinematic smoke, soft fill light preserving texture in shadows'
};
const NOVA_LIGHTING = 'Professional cinematic exposure: clear facial features, natural skin tones, sharp eyes, detailed requested textures, subtle softbox fill light, controlled contrast, rich blacks without crushed shadows, no underexposure, no muddy silhouettes. Preserve the requested dark gothic mood and neon palette; do not wash out the scene.';
const NOVA_FOCUS = {
  portrait: 'a deliberate intimate portrait composition with expressive eyes and a clean background',
  fullbody: 'MANDATORY FULL BODY HEAD-TO-TOE WIDE SHOT: show the entire character from the top of the head to the soles of both feet, including both feet, fully inside the image frame. Do not introduce shoes, clothing, armor, masks or accessories unless requested. Leave visible breathing room above the head and below the feet. Position the camera far enough away to fit the complete standing figure. No cropped head, legs, ankles or feet; no waist-up, bust, portrait or close-up framing. The character occupies approximately 75 to 85 percent of the image height.',
  world: 'an expansive environmental composition where the world is as important as the subject'
};

function requestsAdultContent(prompt) {
  // “non-explicit” describes a safe image and must not be mistaken for a request
  // for explicit content. Other adult terms (for example “nude”) are retained.
  return ADULT_TERMS.test(prompt.replace(/\bnon[-\s]?explicit\b/giu, ''));
}

function validSeed(value) {
  const seed = Number(value);
  return Number.isInteger(seed) && seed >= 1 && seed <= MAX_SEED ? seed : Math.floor(Math.random() * MAX_SEED) + 1;
}

function imageMime(data) {
  const starts = (signature, offset = 0) => signature.every((byte, i) => data[offset + i] === byte);
  if (data.length >= 45 && starts([137,80,78,71,13,10,26,10]) && starts([73,72,68,82],12)) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (view.getUint32(8) === 13 && view.getUint32(16) > 0 && view.getUint32(20) > 0) {
      let offset = 8;
      let hasImageData = false;
      while (offset + 12 <= data.length) {
        const length = view.getUint32(offset);
        const end = offset + 12 + length;
        if (end > data.length) break;
        if (starts([73,68,65,84], offset + 4) && length > 0) hasImageData = true;
        if (starts([73,69,78,68], offset + 4)) {
          if (length === 0 && end === data.length && hasImageData) return 'image/png';
          break;
        }
        offset = end;
      }
    }
  }
  if (data.length >= 4 && starts([255,216,255]) && starts([255,217],data.length-2)) return 'image/jpeg';
  if (data.length >= 20 && starts([82,73,70,70]) && starts([87,69,66,80],8)) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (view.getUint32(4, true) + 8 === data.length) {
      let offset = 12;
      let hasImageData = false;
      while (offset + 8 <= data.length) {
        const length = view.getUint32(offset + 4, true);
        const end = offset + 8 + length + (length % 2);
        if (end > data.length) break;
        if ((starts([86,80,56,32], offset) && length >= 10) ||
            (starts([86,80,56,76], offset) && length >= 5 && data[offset + 8] === 47) ||
            (starts([65,78,77,70], offset) && length >= 24)) hasImageData = true;
        offset = end;
      }
      if (offset === data.length && hasImageData) return 'image/webp';
    }
  }
  throw new Error('Unrecognized image output format');
}
function imageDataUrl(result) {
  const encodedImage = typeof result?.image === 'string' ? result.image : typeof result === 'string' ? result : null;
  if (encodedImage === null) return null;
  const dataUrl = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(encodedImage);
  const base64 = dataUrl ? dataUrl[2] : encodedImage;
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64) || !base64) throw new Error('Malformed image output encoding');
  const data = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  const mime = imageMime(data);
  if (dataUrl && dataUrl[1].toLowerCase() !== mime) throw new Error('Mismatched image output format');
  return 'data:' + mime + ';base64,' + base64;
}
async function outputDataUrl(result) {
  const direct = imageDataUrl(result); if (direct) return direct;
  const payload = result?.image ?? result;
  const bytes = payload instanceof ReadableStream ? await new Response(payload).arrayBuffer() : payload;
  if (!(bytes instanceof ArrayBuffer) && !ArrayBuffer.isView(bytes)) throw new Error('Unsupported image output');
  const data = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (!data.length) throw new Error('Empty image output');
  let binary = ''; for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return 'data:' + imageMime(data) + ';base64,' + btoa(binary);
}
function decodeReference(value) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(value || '');
  if (!match) return null;
  const binary = atob(match[2]); if (binary.length > MAX_REFERENCE_BYTES) throw new Error('REFERENCE_TOO_LARGE');
  const bytes = new Uint8Array(binary.length); for (let i=0;i<binary.length;i++) bytes[i]=binary.charCodeAt(i);
  return { type: match[1], bytes };
}

export async function onRequestPost({ request, env }) {
  let rawBody;
  let body;
  try {
    rawBody = await request.text();
    if (rawBody.length > MAX_BODY_CHARS) return json({ error: 'Запит завеликий.', code: 'REQUEST_TOO_LARGE' }, 413);
    body = JSON.parse(rawBody);
  } catch {
    return json({ error: 'Некоректний JSON.', code: 'INVALID_JSON' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'Очікується JSON-об’єкт.', code: 'INVALID_REQUEST' }, 400);
  }
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) return json({ error: 'Напиши опис зображення.', code: 'PROMPT_REQUIRED' }, 400);
  if (prompt.length > MAX_PROMPT_CHARS) return json({ error: 'Опис має бути не довшим за 1800 символів.', code: 'PROMPT_TOO_LONG' }, 400);
  let reference;
  try { reference = body.referenceImage === undefined ? null : decodeReference(body.referenceImage); } catch { return json({ error:'Референс-зображення завелике. Обери фото до 5 МБ — NOVA стисне його автоматично.', code:'REFERENCE_TOO_LARGE' },413); }
  if (body.referenceImage !== undefined && !reference) return json({ error:'Референсом може бути лише JPEG, PNG або WebP.', code:'INVALID_REFERENCE_IMAGE' },400);
  const adultMode = body.adultMode === true;
  const requestedAdultContent = requestsAdultContent(prompt);
  if (PROHIBITED_ADULT_TERMS.test(prompt)) return json({ error:'NOVA не створює сексуалізований контент за участі неповнолітніх.', code:'MINORS_NOT_ALLOWED' },400);
  if (requestedAdultContent && !adultMode) return json({ error:'Для повнолітнього контенту спершу ввімкни 18+ Mode.', code:'ADULT_MODE_REQUIRED' },403);
  if (adultMode && reference) return json({ error:'Для приватної 18+ генерації не можна використовувати фото-референси реальних людей.', code:'ADULT_REFERENCE_NOT_ALLOWED' },400);
  const presentation = ['feminine','masculine','unspecified'].includes(body.presentation) ? body.presentation : 'unspecified';
  const adultModel = ['feminine', 'masculine', 'androgynous', 'unspecified'].includes(body.adultModel) ? body.adultModel : 'unspecified';
  const adultStyle = ['photorealistic', 'cinematic', 'gothic'].includes(body.adultStyle) ? body.adultStyle : 'photorealistic';
  const novaAura = NOVA_AURAS[body.novaAura] ? body.novaAura : 'violet';
  const fullBodyRequested = /(?:повн(?:ий|а|е|ого)\s+зріст|(?:у|в|на)\s+повн(?:ий|ому|ім)\s+зріст|на\s+весь\s+зріст|від\s+голови\s+до\s+(?:ніг|п.?ят)|full[ -]?body|head[ -]?to[ -]?toe|entire\s+(?:body|figure))/iu.test(prompt);
  const novaFocus = fullBodyRequested ? 'fullbody' : NOVA_FOCUS[body.novaFocus] ? body.novaFocus : 'portrait';
  const preserveFace = body.preserveFace === true;
  const strictPrompt = body.strictPrompt !== false;
  const seed = validSeed(body.seed);
  if (!env.AI) return json({ error: 'AI-ядро не підключене.', code: 'AI_BINDING_MISSING' }, 503);
  try {
    let result; let seedApplied = true;
    if (reference) {
      const presentationInstruction = presentation === 'feminine' ? 'Use a feminine presentation for the person.' : presentation === 'masculine' ? 'Use a masculine presentation for the person.' : '';
      const identityInstruction = preserveFace ? 'Treat image 0 as the same person. Preserve their key facial characteristics, face shape, and identity while changing only the requested scene, styling, lighting, or clothing. Do not replace the person with a different face.' : '';
      const modelPrompt = [prompt, NOVA_FOCUS[novaFocus], strictPrompt ? STRICT_PROMPT_SUFFIX : '', identityInstruction, presentationInstruction].filter(Boolean).join('\n\n');
      const form = new FormData(); form.append('prompt', modelPrompt); form.append('seed',String(seed)); form.append('guidance','5'); form.append('input_image_0', new Blob([reference.bytes], {type:reference.type}), 'reference-image');
      const request = new Request('https://nova.local/image-reference', {method:'POST',body:form});
      result = await env.AI.run('@cf/black-forest-labs/flux-2-klein-4b', { multipart:{body:request.body,contentType:request.headers.get('content-type')} });
    } else {
      const adultInstruction = adultMode
        ? `${requestedAdultContent ? 'Depict exactly one original, fictional, consenting adult age 25 or older' : 'Depict exactly one original, fictional model character age 25 or older'}${adultModel === 'unspecified' ? ' with the presentation requested by the user' : ` with a ${adultModel} presentation`}. Use a ${adultStyle === 'photorealistic' ? 'photorealistic high-end editorial fashion photography' : adultStyle === 'cinematic' ? 'photorealistic cinematic editorial photography' : 'photorealistic dark gothic editorial photography'} aesthetic. Never depict a real person or a minor.`
        : '';
      const novaDirection = strictPrompt ? '' : `Lighting and atmosphere only, subordinate to the user's description: ${NOVA_AURAS[novaAura]}. ${NOVA_LIGHTING}`;
      const humanSubject = /(?:\bwoman\b|\bfemale\b|\blady\b|\bgirl\b|жінк|дівчин|женщин|девушк)/iu.test(prompt);
      const humanSubjectInstruction = humanSubject ? 'SUBJECT IDENTITY LOCK: The requested subject is a living human woman or female character with a normal human face and natural human anatomy. Do not substitute a skeleton, skull, undead, grim reaper, hooded knight, masked warrior, robot, or armored fantasy figure. Do not add a hood, mask, armor, costume, or weapon unless the user explicitly requests it. Preserve the user requested clothing or lack of specified clothing without inventing fantasy outfits.' : '';
      const priorityInstruction = 'The user description is authoritative. Never replace the requested subject or outfit with a superhero, robot, armored figure, mask, helmet, bodysuit or futuristic costume unless explicitly requested. A visual mood is lighting and background, not permission to change the subject. Respect requested full-body framing.';
      const modelPrompt = [prompt, humanSubjectInstruction, NOVA_FOCUS[novaFocus], adultInstruction, priorityInstruction, strictPrompt ? STRICT_PROMPT_SUFFIX : '', novaDirection].filter(Boolean).join('\n\n');
      // FLUX.1 Schnell's published input schema accepts prompt and steps only.
      // Keep the UI seed as metadata, but do not send unsupported seed to the model.
      result = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', {
        prompt: modelPrompt.slice(0, 2048),
        steps: 4
      });
      seedApplied = false;
    }
    return json({
      image: await outputDataUrl(result),
      referenceUsed: Boolean(reference),
      seed,
      seedApplied,
      strictPromptApplied: strictPrompt,
      fullBodyApplied: novaFocus === 'fullbody',
      // Echo only the server-validated options; this is never inferred from the photo.
      presentationApplied: reference ? presentation : null,
      preserveFaceApplied: Boolean(reference && preserveFace)
    });
  } catch (error) {
    // Do not write provider exception text to logs or return it to the client:
    // it can contain request metadata or internal provider details.
    console.error('NOVA image generation failed');
    const detail = String(error?.message || 'Unknown Workers AI error');
    const quotaOrAccess = /quota|limit|neuron|billing|account|not enabled|not available|rate.limit/i.test(detail);
    const modelUnavailable = /no such model|model not found|unknown model|model does not exist|not supported|model_error/i.test(detail);
    const invalidPayload = /invalid|schema|validation|parameter|input|seed/i.test(detail);
    const failureCode = quotaOrAccess ? 'IMAGE_QUOTA_OR_ACCESS' : modelUnavailable ? 'IMAGE_MODEL_UNAVAILABLE' : invalidPayload ? 'IMAGE_MODEL_INPUT_REJECTED' : 'IMAGE_GENERATION_FAILED';
    return json({
      error: reference
        ? 'Не вдалося обробити фото-референс у Workers AI. Спробуй інше зображення або повтори пізніше.'
        : quotaOrAccess
        ? 'Генерація зображень недоступна для цього Workers AI акаунта або вичерпано його ліміт.'
        : requestedAdultContent
        ? 'Поточна Workers AI модель відхилила цей дорослий опис. Спробуй неявний fashion або художній портрет повнолітнього вигаданого персонажа.'
        : modelUnavailable
        ? 'Модель генерації зараз недоступна у Workers AI. Перевір її доступність у Cloudflare.'
        : invalidPayload
        ? 'Workers AI відхилив параметри генерації. Спробуй ще раз без фото.'
        : 'Workers AI не створив зображення. Спробуй пізніше або перевір журнал помилок Cloudflare.',
      code: reference ? 'IMAGE_REFERENCE_GENERATION_FAILED' : requestedAdultContent && !quotaOrAccess && !modelUnavailable ? 'ADULT_CONTENT_RESTRICTED' : failureCode
    }, 502);
  }
}

export async function onRequest({ request }) {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
}
