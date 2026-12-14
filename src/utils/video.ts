const YOUTUBE_EMBED_PATTERN = /embed\/([\w-]{11})/;
const YOUTUBE_ID_PATTERN = /^[\w-]{11}$/;
const VIMEO_ID_PATTERN = /^\d+$/;

/** Convierte un enlace de YouTube o Vimeo en su URL de incrustación; `null` si no es válido. */
export function toEmbedUrl(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;

  const host = url.hostname.toLowerCase();
  const isYouTube = host === "youtu.be" ||
    host === "youtube.com" ||
    host.endsWith(".youtube.com") ||
    host === "youtube-nocookie.com";
  if (isYouTube) {
    const segments = url.pathname.split("/").filter(Boolean);
    const id = host === "youtu.be"
      ? segments[0]
      : url.pathname === "/watch"
        ? url.searchParams.get("v")
        : ["embed", "shorts", "live"].includes(segments[0] ?? "")
          ? segments[1]
          : null;
    return id && YOUTUBE_ID_PATTERN.test(id)
      ? `https://www.youtube-nocookie.com/embed/${id}?rel=0`
      : null;
  }

  const isVimeo = host === "vimeo.com" || host.endsWith(".vimeo.com");
  if (!isVimeo) return null;
  const segments = url.pathname.split("/").filter(Boolean);
  const videoIndex = segments.indexOf("video");
  const id = videoIndex >= 0 ? segments[videoIndex + 1] : segments[segments.length - 1];
  return id && VIMEO_ID_PATTERN.test(id) ? `https://player.vimeo.com/video/${id}` : null;
}

/** Extrae el id de video de una URL de incrustación de YouTube. */
export function getYouTubeId(embedUrl?: string): string | null {
  if (!embedUrl || !embedUrl.includes("youtube")) return null;
  const match = embedUrl.match(YOUTUBE_EMBED_PATTERN);
  return match ? match[1] : null;
}

export const isVimeoEmbed = (embedUrl?: string): boolean =>
  !!embedUrl && /player\.vimeo\.com/.test(embedUrl);

/** Miniatura pública de un video de YouTube, o `null` si la URL no es de YouTube. */
export function getYouTubeThumbnail(embedUrl?: string): string | null {
  const id = getYouTubeId(embedUrl);
  return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}
