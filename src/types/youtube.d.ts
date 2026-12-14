/** Tipos mínimos de la YouTube IFrame Player API que usa el reproductor. */
interface YouTubePlayer {
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}

interface YouTubePlayerStateEvent {
  data: number;
}

interface YouTubePlayerErrorEvent {
  data: number;
}

interface YouTubePlayerOptions {
  videoId: string;
  host?: string;
  width?: string | number;
  height?: string | number;
  playerVars?: Record<string, string | number>;
  events?: {
    onStateChange?: (event: YouTubePlayerStateEvent) => void;
    onError?: (event: YouTubePlayerErrorEvent) => void;
  };
}

interface YouTubeNamespace {
  Player: new (element: HTMLElement, options: YouTubePlayerOptions) => YouTubePlayer;
}

interface Window {
  YT?: YouTubeNamespace;
  onYouTubeIframeAPIReady?: () => void;
}
