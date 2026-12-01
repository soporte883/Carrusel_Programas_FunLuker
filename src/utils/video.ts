const YOUTUBE_PATTERN = /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/;
const YOUTUBE_EMBED_PATTERN = /embed\/([\w-]{11})/;
const VIMEO_PATTERN = /vimeo\.com\/(?:video\/)?(\d+)/;

/** Convierte un enlace de YouTube o Vimeo en su URL de incrustación; `null` si no es válido. */
export function toEmbedUrl(link: string): string | null {
  const youtube = link.match(YOUTUBE_PATTERN);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}?rel=0`;
  const vimeo = link.match(VIMEO_PATTERN);
  return vimeo ? `https://player.vimeo.com/video/${vimeo[1]}` : null;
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
