import type { Guide } from "../../types";
import { Play as PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { LockKey as LockKeyIcon } from "@phosphor-icons/react/dist/csr/LockKey";
import { getYouTubeThumbnail } from "../../utils/video";
import { COMPLETION_THRESHOLD } from "../progress/constants";
import { ProgressBar } from "../../components/ui/ProgressBar";

interface GuideCardProps {
  guide: Guide;
  /** Posición (empezando en 1) dentro del programa. */
  position: number;
  total: number;
  percent: number;
  completed: boolean;
  unlocked: boolean;
}

/** Contenido de cada tarjeta del carrusel de videos. */
export function GuideCard({ guide, position, total, percent, completed, unlocked }: GuideCardProps) {
  const cover = guide.coverUrl ?? getYouTubeThumbnail(guide.embedUrl);
  const hasVideo = !!(guide.videoUrl || guide.embedUrl);

  return (
    <div className="wbody">
      
      {/* 1. Zona visual (Video / Portada) */}
      <div className="th">
        {guide.videoUrl && <video src={`${guide.videoUrl}#t=0.8`} preload="metadata" muted playsInline />}
        {cover && <img className="cov" src={cover} alt="" loading="lazy" />}
        
        <span className="num">{position} / {total}</span>
        
        <span className="play">
          <PlayIcon size={28} weight="fill" aria-hidden="true" />
        </span>
        
        {!unlocked ? (
          <span className="nov locked"><LockKeyIcon size={14} aria-hidden="true" /> Bloqueada</span>
        ) : !hasVideo ? (
          <span className="nov">Video pendiente</span>
        ) : null}
      </div>

      {/* 2. Textos separados (Título y Descripción) */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', marginTop: '16px' }}>
        <h3 style={{ margin: '0 0 8px 0', fontSize: '1.25rem', fontWeight: 600, color: 'var(--ink)' }}>
          {guide.title}
        </h3>
        <p style={{ 
          margin: 0, 
          fontSize: '0.9rem', 
          color: 'var(--muted)',
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          lineHeight: 1.5
        }}>
          {guide.description}
        </p>
      </div>

      {/* 3. Barra de progreso (Siempre anclada abajo) */}
      <div style={{ marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid var(--line)' }}>
        
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--muted)', fontWeight: 500 }}>
            {completed ? "Completada" : "Progreso"}
          </span>
          <span style={{ fontSize: '0.85rem', color: 'var(--brand)', fontWeight: 700 }}>
            {percent}%
          </span>
        </div>

        {/* Barra visual */}
        <ProgressBar value={percent} />

        {/* Texto de acción inferior */}
        <em style={{ 
          fontSize: '0.85rem', 
          color: unlocked ? 'var(--brand)' : 'var(--muted)', 
          fontWeight: 600, 
          marginTop: '12px', 
          display: 'block', 
          fontStyle: 'normal', 
          textAlign: 'right' 
        }}>
          {!unlocked
            ? "Completa la anterior para desbloquear"
            : completed
              ? "Guía completada"
              : guide.quizQuestions.length > 0 && percent >= COMPLETION_THRESHOLD
                ? "Responde la comprobación →"
                : `Ver guía →`}
        </em>
      </div>

    </div>
  );
}