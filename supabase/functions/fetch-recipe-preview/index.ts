import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const RECIPE_IMAGES_BUCKET = 'recipe-images';
const MAX_HTML_BYTES = 512 * 1024;
const MAX_IMAGE_BYTES = 524288; // matches bucket limit (512 KB)

const ALLOWED_IMAGE_MIME = new Map<string, string>([
  ['image/webp', 'webp'],
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
]);

const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
const TIKTOK_HOSTS = new Set(['tiktok.com', 'www.tiktok.com', 'm.tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com']);

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  // IPv4 private / loopback / link-local ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function validateExternalUrl(raw: string): URL | null {
  if (!raw || raw.length > 2048) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    if (isBlockedHost(parsed.hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;
  let id = '';
  if (host === 'youtu.be') {
    id = url.pathname.replace(/^\/+/, '').split('/')[0] ?? '';
  } else if (url.pathname === '/watch') {
    id = url.searchParams.get('v') ?? '';
  } else {
    const match = url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/);
    id = match?.[1] ?? '';
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function extractMetaContent(html: string, keys: string[]): string {
  const tags = html.match(/<meta\s+[^>]*>/gi) ?? [];
  for (const key of keys) {
    const target = key.toLowerCase();
    for (const tag of tags) {
      const propMatch = tag.match(/\b(?:property|name)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const prop = (propMatch?.[1] ?? propMatch?.[2] ?? propMatch?.[3] ?? '').toLowerCase();
      if (prop !== target) continue;
      const contentMatch = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const content = contentMatch?.[1] ?? contentMatch?.[2] ?? contentMatch?.[3] ?? '';
      if (content.trim()) return decodeHtmlEntities(content.trim());
    }
  }
  return '';
}

function extractHtmlTitle(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!match?.[1]) return '';
  return decodeHtmlEntities(match[1].replace(/\s+/g, ' ').trim());
}

function isLoginWallTitle(title: string): boolean {
  const lower = title.toLowerCase().trim();
  if (!lower) return false;
  return (
    lower === 'facebook' ||
    lower === 'instagram' ||
    lower === 'tiktok' ||
    lower.includes('log in or sign up') ||
    lower.includes('log in to facebook') ||
    lower.includes('login • instagram') ||
    lower.includes('تسجيل الدخول إلى فيسبوك') ||
    lower.includes('تسجيل الدخول أو الاشتراك')
  );
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function readTextLimited(response: Response, maxBytes: number): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return (await response.text()).slice(0, maxBytes);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { value, done } = await reader.read();
      if (done || !value) break;
      chunks.push(value);
      total += value.byteLength;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const merged = new Uint8Array(Math.min(total, maxBytes));
  let offset = 0;
  for (const chunk of chunks) {
    const remaining = merged.length - offset;
    if (remaining <= 0) break;
    const slice = chunk.byteLength > remaining ? chunk.subarray(0, remaining) : chunk;
    merged.set(slice, offset);
    offset += slice.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(merged);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const authHeader = req.headers.get('Authorization') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !authHeader) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData?.user) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }
  const userId = authData.user.id;

  let targetRaw = '';
  try {
    const body = (await req.json()) as { url?: unknown };
    if (typeof body?.url === 'string') targetRaw = body.url.trim();
  } catch {
    return jsonResponse({ error: 'Invalid JSON body' }, 400);
  }

  const targetUrl = validateExternalUrl(targetRaw);
  if (!targetUrl) {
    return jsonResponse({ error: 'Invalid or disallowed URL' }, 400);
  }

  let title = '';
  let imageUrl = '';
  let resolvedUrl = targetUrl.href;
  let mirrored = false;
  let blockedByLogin = false;

  try {
    // 1) YouTube: zero storage cost thumbnail + oEmbed title
    const ytId = extractYouTubeId(targetUrl);
    if (ytId) {
      imageUrl = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
      try {
        const res = await fetchWithTimeout(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(targetUrl.href)}&format=json`,
          { headers: { Accept: 'application/json' } },
          4500
        );
        if (res.ok) {
          const data = (await res.json()) as { title?: unknown };
          if (typeof data?.title === 'string') title = data.title.trim().slice(0, 160);
        }
      } catch {
        // Keep YouTube thumbnail even if oEmbed fails
      }
      return jsonResponse({ title, imageUrl, resolvedUrl, mirrored: false, blockedByLogin: false });
    }

    // 2) TikTok oEmbed
    if (TIKTOK_HOSTS.has(targetUrl.hostname.toLowerCase())) {
      try {
        const res = await fetchWithTimeout(
          `https://www.tiktok.com/oembed?url=${encodeURIComponent(targetUrl.href)}`,
          { headers: { Accept: 'application/json' } },
          5000
        );
        if (res.ok) {
          const data = (await res.json()) as { title?: unknown; thumbnail_url?: unknown };
          if (typeof data?.title === 'string') title = data.title.trim().slice(0, 160);
          if (typeof data?.thumbnail_url === 'string') imageUrl = data.thumbnail_url.trim();
        }
      } catch {
        // Fall through to HTML OG scraping below
      }
    }

    // 3) OpenGraph scraping for Facebook / Instagram / Cooking sites / TikTok fallback
    if (!title || !imageUrl) {
      try {
        const res = await fetchWithTimeout(
          targetUrl.href,
          {
            redirect: 'follow',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
              Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
              'Accept-Language': 'ar,en;q=0.9',
            },
          },
          6000
        );
        if (res.url) {
          const validatedResolved = validateExternalUrl(res.url);
          if (validatedResolved) resolvedUrl = validatedResolved.href;
        }
        const contentType = (res.headers.get('content-type') ?? '').toLowerCase();
        if (res.ok && contentType.includes('text/html')) {
          const html = await readTextLimited(res, MAX_HTML_BYTES);
          const ogTitle =
            extractMetaContent(html, ['og:title', 'twitter:title']) || extractHtmlTitle(html);
          const ogImage = extractMetaContent(html, ['og:image:secure_url', 'og:image', 'twitter:image']);

          if (!title && ogTitle) {
            if (isLoginWallTitle(ogTitle)) {
              blockedByLogin = true;
            } else {
              title = ogTitle.slice(0, 160);
            }
          }
          if (!imageUrl && ogImage) {
            try {
              imageUrl = new URL(ogImage, resolvedUrl).href;
            } catch {
              imageUrl = '';
            }
          }
        }
      } catch {
        // Network/blocked error handled gracefully below
      }
    }

    // 4) Mirror image to user's `recipe-images` Storage bucket so expiring CDN URLs stay permanent
    const ownStoragePrefix = `${supabaseUrl}/storage/v1/object/public/${RECIPE_IMAGES_BUCKET}/`;
    if (
      imageUrl &&
      !imageUrl.startsWith('https://i.ytimg.com/') &&
      !imageUrl.startsWith(ownStoragePrefix)
    ) {
      const validatedImgUrl = validateExternalUrl(imageUrl);
      if (validatedImgUrl) {
        try {
          const imgRes = await fetchWithTimeout(
            validatedImgUrl.href,
            {
              headers: {
                'User-Agent': 'Mozilla/5.0',
                Accept: 'image/webp,image/jpeg,image/png,image/*;q=0.8',
              },
            },
            6000
          );
          if (imgRes.ok) {
            const rawMime = (imgRes.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
            const ext = ALLOWED_IMAGE_MIME.get(rawMime);
            if (ext) {
              const bytes = new Uint8Array(await imgRes.arrayBuffer());
              if (bytes.byteLength > 0 && bytes.byteLength <= MAX_IMAGE_BYTES) {
                const path = `${userId}/preview_${Date.now()}_${Math.random().toString(36).slice(2, 9)}.${ext}`;
                const { error: uploadError } = await supabase.storage
                  .from(RECIPE_IMAGES_BUCKET)
                  .upload(path, bytes, {
                    contentType: rawMime === 'image/jpg' ? 'image/jpeg' : rawMime,
                    cacheControl: '31536000',
                    upsert: false,
                  });
                if (!uploadError) {
                  const { data: pub } = supabase.storage.from(RECIPE_IMAGES_BUCKET).getPublicUrl(path);
                  imageUrl = pub.publicUrl;
                  mirrored = true;
                }
              }
            }
          }
        } catch {
          // Return original imageUrl if mirroring fails
        }
      }
    }

    return jsonResponse({ title, imageUrl, resolvedUrl, mirrored, blockedByLogin });
  } catch {
    return jsonResponse({ title, imageUrl, resolvedUrl, mirrored, blockedByLogin });
  }
});
