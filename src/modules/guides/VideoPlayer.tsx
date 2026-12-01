import { useCallback, useEffect, useRef } from "react";
import type { Guide } from "../../types";
import { REPORT_INTERVAL_MS } from "../progress/constants";
import { getYouTubeId, isVimeoEmbed } from "../../utils/video";

const VIMEO_ORIGIN = "https://player.vimeo.com";

let youTubeApiPromise: Promise<YouTubeNamespace> | undefined;

function loadYouTubeApi(): Promise<YouTubeNamespace> {
  youTubeApiPromise ??= new Promise<YouTubeNamespace>((resolve) => {
    if (window.YT?.Player) {
      resolve(window.YT);
      return;
    }
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT) resolve(window.YT);
    };
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(script);
  });
  return youTubeApiPromise;
}

interface VimeoMessage {
  event?: string;
  data?: { seconds?: number; duration?: number };
}

interface VideoPlayerProps {
  guide: Guide;
  /** Segundo desde el que se retoma la reproducción (solo se lee al montar el reproductor). */
  startAt: number;
  /** Informa el avance (segundos, duración) mientras se reproduce, al pausar, al terminar y al cerrar. */
  onTick?: (seconds: number, duration: number) => void;
}

/** Reproductor de video propio (MP4/WebM), YouTube o Vimeo. Todos informan el avance. */
export function VideoPlayer({ guide, startAt, onTick }: VideoPlayerProps) {
  const callback = useRef(onTick);
  callback.current = onTick;
  const initialStart = useRef(startAt).current;
  const lastReport = useRef(0);
  const current = useRef({ seconds: 0, duration: 0 });
  const youTubeBox = useRef<HTMLDivElement>(null);
  const vimeoFrame = useRef<HTMLIFrameElement>(null);

  const youTubeId = getYouTubeId(guide.embedUrl);
  const isVimeo = isVimeoEmbed(guide.embedUrl);

  const tick = useCallback((seconds: number, duration: number, force = false) => {
    if (!duration) return;
    current.current = { seconds, duration };
    const now = Date.now();
    if (force || now - lastReport.current > REPORT_INTERVAL_MS) {
      lastReport.current = now;
      callback.current?.(seconds, duration);
    }
  }, []);

  // Al cerrar el reproductor se informa el último avance conocido.
  useEffect(
    () => () => {
      const { seconds, duration } = current.current;
      if (duration) callback.current?.(seconds, duration);
    },
    [],
  );

  // YouTube
  useEffect(() => {
    if (!youTubeId) return;
    let player: YouTubePlayer | undefined;
    let timer: number | undefined;
    let disposed = false;

    void loadYouTubeApi().then((YT) => {
      const container = youTubeBox.current;
      if (disposed || !container) return;
      const mount = document.createElement("div");
      container.innerHTML = "";
      container.appendChild(mount);

      const read = (force: boolean) => {
        try {
          if (player) tick(player.getCurrentTime(), player.getDuration(), force);
        } catch {
          // El reproductor todavía no está listo.
        }
      };

      player = new YT.Player(mount, {
        videoId: youTubeId,
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        playerVars: { rel: 0, playsinline: 1, start: initialStart > 2 ? Math.floor(initialStart) : 0 },
        events: {
          onStateChange: (event) => {
            window.clearInterval(timer);
            if (event.data === 1) {
              timer = window.setInterval(() => read(false), 4000);
            } else if (event.data === 2) {
              read(true);
            } else if (event.data === 0 && player) {
              try {
                const duration = player.getDuration();
                tick(duration, duration, true);
              } catch {
                // El reproductor ya fue destruido.
              }
            }
          },
        },
      });
    });

    return () => {
      disposed = true;
      window.clearInterval(timer);
      try {
        player?.destroy();
      } catch {
        // Nada que destruir.
      }
    };
  }, [youTubeId, initialStart, tick]);

  // Vimeo
  const subscribeVimeo = useCallback(() => {
    ["timeupdate", "pause", "ended"].forEach((eventName) => {
      try {
        vimeoFrame.current?.contentWindow?.postMessage(
          JSON.stringify({ method: "addEventListener", value: eventName }),
          VIMEO_ORIGIN,
        );
      } catch {
        // El iframe todavía no está disponible.
      }
    });
  }, []);

  useEffect(() => {
    if (!isVimeo) return;
    const handler = (event: MessageEvent) => {
      if (event.origin !== VIMEO_ORIGIN) return;
      let payload: unknown = event.data;
      if (typeof payload === "string") {
        try {
          payload = JSON.parse(payload);
        } catch {
          return;
        }
      }
      const message = payload as VimeoMessage | null;
      if (!message || !message.event) return;
      const seconds = message.data?.seconds ?? 0;
      const duration = message.data?.duration ?? 0;
      if (message.event === "ready") subscribeVimeo();
      else if (message.event === "timeupdate") tick(seconds, duration);
      else if (message.event === "pause") tick(seconds, duration, true);
      else if (message.event === "ended") tick(duration, duration, true);
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [isVimeo, subscribeVimeo, tick]);

  if (guide.videoUrl) {
    return (
      <video
        src={guide.videoUrl}
        controls
        playsInline
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          if (initialStart > 2 && initialStart < video.duration - 3) video.currentTime = initialStart;
        }}
        onTimeUpdate={(event) => tick(event.currentTarget.currentTime, event.currentTarget.duration)}
        onPause={(event) => tick(event.currentTarget.currentTime, event.currentTarget.duration, true)}
        onEnded={(event) => tick(event.currentTarget.duration, event.currentTarget.duration, true)}
      />
    );
  }

  if (youTubeId) return <div className="ytb" ref={youTubeBox} />;

  if (isVimeo && guide.embedUrl) {
    return (
      <iframe
        ref={vimeoFrame}
        title={guide.title}
        src={`${guide.embedUrl}?api=1${initialStart > 2 ? `#t=${Math.floor(initialStart)}s` : ""}`}
        onLoad={subscribeVimeo}
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
      />
    );
  }

  return <div>Este video aún no está disponible.</div>;
}
