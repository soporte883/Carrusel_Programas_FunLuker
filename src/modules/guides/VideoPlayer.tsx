import { useCallback, useEffect, useRef, useState } from "react";
import type { Guide } from "../../types";
import { REPORT_INTERVAL_MS } from "../progress/constants";
import { getYouTubeId, isVimeoEmbed } from "../../utils/video";
import { requireSupabase } from "../../services/supabase";

const VIMEO_ORIGIN = "https://player.vimeo.com";

let youTubeApiPromise: Promise<YouTubeNamespace> | undefined;

function loadYouTubeApi(): Promise<YouTubeNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!youTubeApiPromise) {
    youTubeApiPromise = new Promise<YouTubeNamespace>((resolve, reject) => {
      let timeout: number;
      let settled = false;
      const finish = (callback: () => void) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeout);
        callback();
      };
      const previous = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try {
          previous?.();
        } catch (cause) {
          finish(() => reject(cause));
          return;
        }
        const namespace = window.YT;
        if (namespace?.Player) finish(() => resolve(namespace));
        else finish(() => reject(new Error("YouTube no inicializó su reproductor.")));
      };

      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => finish(() => reject(new Error("No se pudo cargar el reproductor de YouTube.")));
      timeout = window.setTimeout(
        () => finish(() => reject(new Error("YouTube tardó demasiado en cargar."))),
        15000,
      );
      document.head.appendChild(script);
    }).catch((cause: unknown) => {
      youTubeApiPromise = undefined;
      throw cause;
    });
  }
  return youTubeApiPromise;
}

function youtubeErrorMessage(code: number): string {
  if (code === 2) return "El enlace de YouTube no contiene un video válido.";
  if (code === 5) return "Este video no se pudo reproducir en el navegador.";
  if (code === 100) return "El video no existe, fue retirado o es privado.";
  if (code === 101 || code === 150) return "El propietario del video debe permitir su reproducción en otros sitios.";
  if (code === 153) return "YouTube no pudo verificar el sitio desde donde se abrió el video. Prueba abrirlo directamente.";
  return "YouTube no pudo reproducir este video. Verifica que el enlace esté disponible y permita inserción.";
}

function PlayerError({ message, sourceLink }: { message: string; sourceLink?: string }) {
  let safeLink: string | null = null;
  try {
    const url = sourceLink ? new URL(sourceLink) : null;
    if (url?.protocol === "https:") safeLink = url.toString();
  } catch {
    safeLink = null;
  }
  return (
    <div className="video-error" role="alert">
      <p>{message}</p>
      {safeLink && <a href={safeLink} target="_blank" rel="noreferrer">Abrir video original</a>}
    </div>
  );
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
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [privateVideoUrl, setPrivateVideoUrl] = useState<string | null>(null);
  const initialStart = useRef(startAt).current;
  const lastReport = useRef(0);
  const current = useRef({ seconds: 0, duration: 0 });
  const youTubeBox = useRef<HTMLDivElement>(null);
  const vimeoFrame = useRef<HTMLIFrameElement>(null);

  const youTubeId = getYouTubeId(guide.embedUrl);
  const isVimeo = isVimeoEmbed(guide.embedUrl);

  useEffect(() => {
    const storagePath = guide.videoStoragePath;
    if (!storagePath) return;
    let active = true;
    setPlayerError(null);
    setPrivateVideoUrl(null);
    void (async () => {
      try {
        const { data, error } = await requireSupabase()
          .storage.from("videos")
          .createSignedUrl(storagePath, 60 * 60);
        if (!active) return;
        if (error || !data?.signedUrl) {
          setPlayerError("No se pudo preparar este video privado. Revisa los permisos de Storage o contacta al administrador.");
          return;
        }
        setPrivateVideoUrl(data.signedUrl);
      } catch {
        if (active) {
          setPlayerError("No se pudo preparar este video privado. Revisa tu conexión o contacta al administrador.");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [guide.id, guide.videoStoragePath]);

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
    setPlayerError(null);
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
        playerVars: {
          controls: 0,
          rel: 0,
          playsinline: 1,
          origin: window.location.origin,
          start: initialStart > 2 ? Math.floor(initialStart) : 0,
        },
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
          onError: (event) => {
            if (!disposed) setPlayerError(youtubeErrorMessage(event.data));
          },
        },
      });
    }).catch(() => {
      if (!disposed) {
        setPlayerError("No se pudo cargar YouTube. Revisa tu conexión y vuelve a abrir la guía.");
      }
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

  if (guide.videoStoragePath) {
    if (playerError) return <PlayerError message={playerError} sourceLink={guide.sourceLink} />;
    if (!privateVideoUrl) return <p className="video-loading" role="status">Preparando video seguro…</p>;
    return (
      <video
        src={privateVideoUrl}
        controls
        playsInline
        onLoadedMetadata={(event) => {
          const video = event.currentTarget;
          if (initialStart > 2 && initialStart < video.duration - 3) video.currentTime = initialStart;
        }}
        onTimeUpdate={(event) => tick(event.currentTarget.currentTime, event.currentTarget.duration)}
        onPause={(event) => tick(event.currentTarget.currentTime, event.currentTarget.duration, true)}
        onEnded={(event) => tick(event.currentTarget.duration, event.currentTarget.duration, true)}
        onError={() => setPlayerError("No se pudo reproducir este archivo privado. Contacta al administrador para que revise el video.") }
      />
    );
  }

  if (guide.videoUrl) {
    if (playerError) return <PlayerError message={playerError} sourceLink={guide.sourceLink} />;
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
        onError={() => setPlayerError("No se pudo reproducir este archivo de video. Contacta al administrador para que revise el archivo.") }
      />
    );
  }

  if (youTubeId) {
    return playerError
      ? <PlayerError message={playerError} sourceLink={guide.sourceLink} />
      : <div className="ytb" ref={youTubeBox} />;
  }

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
