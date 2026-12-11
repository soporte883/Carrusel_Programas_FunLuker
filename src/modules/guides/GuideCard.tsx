import { useState } from "react";
import type { Guide } from "../../types";
import { Play as PlayIcon } from "@phosphor-icons/react/dist/csr/Play";
import { LockKey as LockKeyIcon } from "@phosphor-icons/react/dist/csr/LockKey";
import { getYouTubeThumbnail } from "../../utils/video";
import { COMPLETION_THRESHOLD } from "../progress/constants";
import { ProgressBar } from "../../components/ui/ProgressBar";

interface GuideCardProps {
  guide: Guide;
  position: number;
  total: number;
  percent: number;
  completed: boolean;
  unlocked: boolean;
}

export function GuideCard({ guide, position, total, percent, completed, unlocked }: GuideCardProps) {
  const [imageError, setImageError] = useState(false);
  const cover = guide.coverUrl ?? getYouTubeThumbnail(guide.embedUrl);
  const hasVideo = !!(guide.videoUrl || guide.embedUrl);

  return (
    <div className="wbody">
      
      {/* 1. Zona visual */}
      <div 
        className="th" 
        style={{ 
          position: 'relative', 
          background: 'color-mix(in srgb, var(--c) 15%, var(--soft))', 
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          borderRadius: '12px'
        }}
      >
        {/* Si hay video local, lo mostramos */}
        {guide.videoUrl && (
          <video 
            src={`${guide.videoUrl}#t=0.8`} 
            preload="metadata" 
            muted 
            playsInline 
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} 
          />
        )}
        
        {/* Si hay portada y no ha fallado, la mostramos */}
        {cover && !imageError && (
          <img 
            className="cov" 
            src={cover} 
            alt="" 
            loading="lazy" 
            onError={() => setImageError(true)} 
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} 
          />
        )}

        {/* Capa oscura si está bloqueada */}
        {!unlocked && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.2)', zIndex: 1 }} />
        )}

        {/* Número de la guía */}
        <span className="num" style={{ zIndex: 2, top: '12px', right: '12px' }}>{position} / {total}</span>
        
        {/* Icono de Play siempre visible en el centro */}
        <span className="play" style={{ zIndex: 2, position: 'relative', opacity: unlocked ? 1 : 0.5 }}>
          <PlayIcon size={48} weight="fill" aria-hidden="true" color={imageError || !cover ? "var(--ink)" : "#fff"} />
        </span>
        
        {/* Etiqueta de Bloqueada o Video Pendiente */}
        {!unlocked ? (
          <span className="nov locked" style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '6px', 
            background: 'rgba(180, 30, 30, 0.95)', 
            color: '#fff',
            padding: '6px 14px',
            borderRadius: '8px',
            fontSize: '0.85rem',
            fontWeight: 600,
            boxShadow: '0 4px 10px rgba(0,0,0,0.3)',
            zIndex: 3,
            position: 'absolute',
            bottom: '12px',
            left: '12px'
          }}>
            <LockKeyIcon size={16} weight="fill" aria-hidden="true" color="#fff" /> Bloqueada
          </span>
        ) : !hasVideo ? (
          <span className="nov" style={{ zIndex: 2, position: 'absolute', bottom: '12px', left: '12px' }}>Video pendiente</span>
        ) : null}
      </div>

      {/* 2. Textos */}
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

      {/* 3. Progreso */}
      <div style={{ marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid var(--line)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
          <span style={{ fontSize: '0.85rem', color: 'var(--muted)', fontWeight: 500 }}>
            {completed ? "Completada" : "Progreso"}
          </span>
          <span style={{ fontSize: '0.85rem', color: 'var(--brand)', fontWeight: 700 }}>
            {percent}%
          </span>
        </div>

        <ProgressBar value={percent} />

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