import type { Guide } from "../../types";
import { Play as PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { LockKey as LockKeyIcon } from "@phosphor-icons/react/dist/csr/LockKey";
import { getYouTubeThumbnail } from "../../utils/video";

interface GuideCardProps {
  guide: Guide;
  /** Posición (empezando en 1) dentro del programa. */
  position: number;
  total: number;
  percent: number;
  unlocked: boolean;
}

/** Contenido de cada tarjeta del carrusel de videos. */
export function GuideCard({ guide, position, total, percent, unlocked }: GuideCardProps) {
  const cover = guide.coverUrl ?? getYouTubeThumbnail(guide.embedUrl);
  const hasVideo = !!(guide.videoUrl || guide.embedUrl);

  return (
    <>
      <div className="th">
        {guide.videoUrl && <video src={`${guide.videoUrl}#t=0.8`} preload="metadata" muted playsInline />}
        {cover && <img className="cov" src={cover} alt="" loading="lazy" />}
        <span className="num">
          {position} / {total}
        </span>
        <span className="play">
          <PlayIcon size={22} weight="fill" aria-hidden="true" />
        </span>
        {!unlocked ? (
          <span className="nov locked"><LockKeyIcon size={14} aria-hidden="true" /> Bloqueada</span>
        ) : !hasVideo ? (
          <span className="nov">Video pendiente</span>
        ) : null}
      </div>
      <div className="vb">
        <b>{guide.title}</b>
        <span>{guide.description}</span>
        <em>{unlocked ? `Ver guía · ${percent}%` : "Completa la guía anterior para desbloquear"}</em>
      </div>
    </>
  );
}
