/**
 * Recognises which Video an address points at. A Video's identity is its platform plus the
 * site's own ID, e.g. "youtube:dQw4w9WgXcQ". Returns null if the address is not a Video.
 */
export function recognizeVideo(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (isYouTubeHost(host)) {
    const id = youTubeId(host, url);
    return id ? `youtube:${id}` : null;
  }
  if (isInstagramHost(host)) {
    const code = instagramCode(url);
    return code ? `instagram:${code}` : null;
  }
  return null;
}

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function isYouTubeHost(host: string): boolean {
  return host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com');
}

function youTubeId(host: string, url: URL): string | null {
  const [first, second] = url.pathname.split('/').filter(Boolean);

  let candidate: string | null | undefined;
  if (host === 'youtu.be') candidate = first;
  else if (first === 'watch') candidate = url.searchParams.get('v');
  else if (first === 'shorts' || first === 'embed') candidate = second;

  return candidate && YOUTUBE_ID.test(candidate) ? candidate : null;
}

const INSTAGRAM_CODE = /^[A-Za-z0-9_-]+$/;

function isInstagramHost(host: string): boolean {
  return host === 'instagram.com' || host.endsWith('.instagram.com');
}

/** `/reel/<code>/`, `/reels/<code>/` and `/p/<code>/` are the same Video; the codes are case-sensitive. */
function instagramCode(url: URL): string | null {
  const [first, code] = url.pathname.split('/').filter(Boolean);
  if (first !== 'reel' && first !== 'reels' && first !== 'p') return null;
  return code && INSTAGRAM_CODE.test(code) ? code : null;
}

const PLATFORM_NAMES: Record<string, string> = { youtube: 'YouTube', instagram: 'Instagram' };

/** The site a Video ID belongs to, as shown to the musician: "youtube:dQw4w9WgXcQ" → "YouTube". */
export function platformOf(videoId: string): string {
  const platform = videoId.split(':')[0] ?? '';
  return PLATFORM_NAMES[platform] ?? platform;
}
