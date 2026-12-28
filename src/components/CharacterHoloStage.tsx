import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { CHARACTER_ASSETS, type CharacterAsset } from '../data/assets';
import type { CharacterId } from '../data/events';
import { useAppState } from '../context/AppStateContext';
import { sfx } from '../utils/sfx.js';
import './CharacterHoloStage.css';

export type HoloCharacterId = Exclude<CharacterId, 'crew'>;

export interface CharacterHoloStageProps {
  character: CharacterId;
  eventKey?: string;
  accentHex?: string;
  speechLine?: string;
  onTalk?: () => void;
  onSwitchCharacter?: (id: HoloCharacterId) => void;
  compact?: boolean;
  showInfoCard?: boolean;
  heightClass?: string;
}

const SWITCHER_IDS: Array<{ id: HoloCharacterId; label: string }> = [
  { id: 'david', label: 'DAVID' },
  { id: 'lucy', label: 'LUCYNA' },
  { id: 'rebecca', label: 'REBECCA' },
  { id: 'maine', label: 'MAINE' },
];

const CHAR_STAGE_META: Record<
  HoloCharacterId,
  { epCode: string; codename: string; jpName: string; secondaryHex: string }
> = {
  david: {
    epCode: 'EP.01',
    codename: 'SANDEVISTAN',
    jpName: 'デイビッド // 加速',
    secondaryHex: '#00F0FF',
  },
  lucy: {
    epCode: 'EP.02',
    codename: 'DEEP DIVE // ICE',
    jpName: 'ルーシー // 月の夢',
    secondaryHex: '#FF0055',
  },
  rebecca: {
    epCode: 'EP.04',
    codename: 'WILDCARD // CHAOS',
    jpName: 'レベッカ // 暴走',
    secondaryHex: '#00FF9D',
  },
  maine: {
    epCode: 'EP.03',
    codename: 'CREW CAPTAIN',
    jpName: 'メイン // 指揮官',
    secondaryHex: '#FFB800',
  },
};

const KATAKANA_GLYPHS = 'アイウエオカキクケコサシスセソタチツテト0179XZ';

/**
 * Sandevistan / Kiroshi Character Stage ported from CyberKavach:
 * - Perspective cyber-grid floor + katakana data rain + diagonal streaks + rising ember sparks (canvas)
 * - Diagonal spotlight beam + speedlines
 * - Counter-rotating Kiroshi dotted/dashed HUD reticle rings
 * - Slanted outlined codename watermark + Japanese tag + EP stamp + equalizer pulse bars
 * - Left-right sliding Sandevistan chromatic afterimage ghosts behind the crisp foreground portrait
 */
export const CharacterHoloStage: React.FC<CharacterHoloStageProps> = ({
  character,
  eventKey,
  accentHex,
  speechLine,
  onTalk,
  onSwitchCharacter,
  compact = false,
  showInfoCard = true,
  heightClass,
}) => {
  const { fxPaused, reducedMotion } = useAppState();
  const resolvedIncoming: HoloCharacterId = character === 'crew' ? 'david' : character;

  const [activeId, setActiveId] = useState<HoloCharacterId>(resolvedIncoming);
  const [fading, setFading] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const motionDisabled =
    fxPaused ||
    reducedMotion ||
    (typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

  // Cross-fade when prop character or eventKey changes
  const prevTriggerRef = useRef<string>(`${resolvedIncoming}:${eventKey ?? ''}`);
  useEffect(() => {
    const sig = `${resolvedIncoming}:${eventKey ?? ''}`;
    if (sig === prevTriggerRef.current) return;
    prevTriggerRef.current = sig;

    if (resolvedIncoming !== activeId) {
      setFading(true);
      const t = window.setTimeout(() => {
        setActiveId(resolvedIncoming);
        setFading(false);
      }, 110);
      return () => window.clearTimeout(t);
    }
  }, [resolvedIncoming, eventKey, activeId]);

  const asset: CharacterAsset = CHARACTER_ASSETS[activeId] || CHARACTER_ASSETS.david;
  const meta = CHAR_STAGE_META[activeId] || CHAR_STAGE_META.david;
  const primaryHex = accentHex || asset.accentHex;
  const secondaryHex = meta.secondaryHex;

  // Procedural canvas backdrop: perspective grid floor + rising sparks + katakana rain + diagonal anime streaks
  useEffect(() => {
    const canvas = fxCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth || 520;
      canvas.height = parent.clientHeight || 440;
    };
    resize();
    window.addEventListener('resize', resize);

    const sparkCount = compact ? 16 : 32;
    const dropCount = compact ? 8 : 16;
    const streakCount = compact ? 4 : 7;

    const sparks = Array.from({ length: sparkCount }, () => ({
      x: Math.random(),
      y: Math.random(),
      speed: 0.14 + Math.random() * 0.28,
      size: 1.5 + Math.random() * 2.5,
      useSec: Math.random() > 0.55,
    }));

    const drops = Array.from({ length: dropCount }, (_, i) => ({
      x: (i + 0.5) / dropCount,
      y: Math.random(),
      speed: 0.18 + Math.random() * 0.25,
      glyph: KATAKANA_GLYPHS[i % KATAKANA_GLYPHS.length],
    }));

    const streaks = Array.from({ length: streakCount }, (_, i) => ({
      offset: (i / streakCount) * 1.4,
      yNorm: 0.14 + (i % 5) * 0.16,
      len: 70 + (i % 3) * 45,
      speed: 0.55 + (i % 3) * 0.25,
      useSec: i % 2 === 1,
    }));

    let raf = 0;
    let running = false;
    let visible = false;
    let last = performance.now();
    let gridPhase = 0;

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // 1. Perspective cyber-grid floor
      const horizon = h * 0.68;
      ctx.save();
      ctx.strokeStyle = primaryHex;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 1;
      for (let i = -8; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + i * 24, horizon);
        ctx.lineTo(w * 0.5 + i * 115, h);
        ctx.stroke();
      }

      if (!motionDisabled) {
        gridPhase = (gridPhase + dt * 0.45) % 1;
      }
      for (let r = 0; r < 7; r++) {
        const p = (r / 7 + gridPhase / 7) % 1;
        const y = horizon + Math.pow(p, 1.7) * (h - horizon);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Vertical katakana data rain columns
      ctx.save();
      ctx.font = '600 11px "JetBrains Mono", monospace';
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        if (!motionDisabled) {
          d.y += d.speed * dt;
          if (d.y > 1.05) {
            d.y = -0.05;
            d.glyph = KATAKANA_GLYPHS[Math.floor(Math.random() * KATAKANA_GLYPHS.length)];
          }
        }
        ctx.fillStyle = i % 3 === 0 ? secondaryHex : primaryHex;
        ctx.globalAlpha = 0.16;
        ctx.fillText(d.glyph, d.x * w, d.y * h);
      }
      ctx.restore();

      // 3. Diagonal anime speed streaks
      ctx.save();
      ctx.lineWidth = 2;
      for (const st of streaks) {
        if (!motionDisabled) {
          st.offset = (st.offset + st.speed * dt) % 1.5;
        }
        const sx = (st.offset - 0.25) * w;
        const sy = st.yNorm * h;
        ctx.strokeStyle = st.useSec ? secondaryHex : primaryHex;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + st.len, sy - st.len * 0.34);
        ctx.stroke();
      }
      ctx.restore();

      // 4. Rising neon ember sparks
      ctx.save();
      for (const sp of sparks) {
        if (!motionDisabled) {
          sp.y -= sp.speed * dt;
          if (sp.y < -0.05) {
            sp.y = 1.05;
            sp.x = Math.random();
          }
        }
        ctx.fillStyle = sp.useSec ? secondaryHex : primaryHex;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(sp.x * w, sp.y * h, sp.size, sp.size * 2.2);
      }
      ctx.restore();
    };

    const tick = (now: number) => {
      if (!visible || document.hidden || motionDisabled) {
        running = false;
        return;
      }
      drawFrame(now);
      raf = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (running || !visible || document.hidden || motionDisabled) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };

    drawFrame(performance.now());

    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) startLoop();
      },
      { rootMargin: '120px' }
    );
    if (stageRef.current) io.observe(stageRef.current);

    const onVisChange = () => {
      if (!document.hidden) startLoop();
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('resize', resize);
    };
  }, [primaryHex, secondaryHex, motionDisabled, compact]);

  const switchTo = (id: HoloCharacterId) => {
    if (id === activeId) return;
    sfx.playUiSwitch();
    setFading(true);
    window.setTimeout(() => {
      setActiveId(id);
      setFading(false);
      onSwitchCharacter?.(id);
    }, 110);
  };

  const portraitHeightClass = compact
    ? 'h-48'
    : heightClass
      ? 'h-[94%]'
      : showInfoCard
        ? 'h-[295px] sm:h-[395px] lg:h-[470px]'
        : 'h-[94%]';

  return (
    <div
      className={`relative w-full flex flex-col justify-end overflow-hidden select-none ${
        heightClass ? heightClass : compact ? 'h-52' : 'min-h-[380px] sm:h-[460px] lg:h-[560px]'
      }`}
    >
      <div
        ref={stageRef}
        className={`ck-holo-stage ${motionDisabled ? 'is-paused' : ''} ${
          showInfoCard ? 'h-[310px] sm:h-full' : 'h-full'
        } transition-opacity duration-200 ${fading ? 'opacity-0' : 'opacity-100'}`}
        style={
          {
            '--char-accent': primaryHex,
            '--char-secondary': secondaryHex,
          } as React.CSSProperties
        }
      >
        <canvas ref={fxCanvasRef} className="ck-holo-fx-canvas" aria-hidden="true" />
        <div className="ck-holo-speedlines" aria-hidden="true" />
        <div className="ck-holo-diag-beam" aria-hidden="true" />

        {/* Counter-rotating Kiroshi HUD dotted/dashed reticle rings */}
        <svg
          viewBox="0 0 320 320"
          className={`ck-holo-hud-rings ${compact ? 'is-compact' : ''}`}
          aria-hidden="true"
        >
          <circle
            cx="160"
            cy="160"
            r="142"
            fill="none"
            stroke={primaryHex}
            strokeWidth="1.5"
            strokeDasharray="18 10 4 10"
            opacity="0.52"
            className="ck-holo-ring-cw"
          />
          <circle
            cx="160"
            cy="160"
            r="116"
            fill="none"
            stroke={secondaryHex}
            strokeWidth="2"
            strokeDasharray="42 18 12 24"
            opacity="0.45"
            className="ck-holo-ring-ccw"
          />
          <path
            d="M44 160 H68 M252 160 H276 M160 44 V68 M160 252 V276"
            stroke={primaryHex}
            strokeWidth="1.5"
            opacity="0.55"
          />
        </svg>

        <div
          className={`ck-holo-codename-bg font-display ${compact ? 'is-compact' : ''}`}
          aria-hidden="true"
        >
          {meta.codename}
        </div>

        {!compact && (
          <div className="ck-holo-jp font-mono-hud" aria-hidden="true">
            {meta.jpName}
          </div>
        )}

        {/* Left-right sliding Sandevistan afterimage ghosts */}
        <img
          key={`${activeId}-ga`}
          src={asset.desktopWebp}
          alt=""
          width={asset.width}
          height={asset.height}
          aria-hidden="true"
          draggable={false}
          className={`ck-holo-portrait-ghost ck-holo-ghost-a ${portraitHeightClass}`}
          style={{ filter: `drop-shadow(0 0 10px ${primaryHex})` }}
        />
        <img
          key={`${activeId}-gb`}
          src={asset.desktopWebp}
          alt=""
          width={asset.width}
          height={asset.height}
          aria-hidden="true"
          draggable={false}
          className={`ck-holo-portrait-ghost ck-holo-ghost-b ${portraitHeightClass}`}
          style={{ filter: `drop-shadow(0 0 10px ${secondaryHex})` }}
        />

        {/* Crisp foreground character portrait */}
        <img
          key={activeId}
          src={asset.desktopWebp}
          srcSet={`${asset.mobileWebp} 350w, ${asset.desktopWebp} ${asset.width}w`}
          sizes="(max-width: 767px) 340px, 900px"
          alt={`${asset.displayName} (${asset.role})`}
          width={asset.width}
          height={asset.height}
          draggable={false}
          onClick={onTalk}
          className={`ck-holo-portrait ${portraitHeightClass} ${onTalk ? 'cursor-pointer' : ''}`}
          style={{
            filter: `contrast(1.04) saturate(1.06) drop-shadow(-2px 0 0px ${secondaryHex})`,
          }}
        />

        {/* Neural Pulse Bars along bottom left */}
        {!compact && (
          <div className="ck-holo-eq" aria-hidden="true">
            {[0.4, 0.9, 0.55, 1, 0.7, 0.85, 0.45, 0.95].map((h, i) => (
              <i key={i} style={{ '--h': h, '--i': i } as React.CSSProperties} />
            ))}
          </div>
        )}

        {/* Episode stamp along bottom right */}
        {!compact && (
          <span className="ck-holo-ep-stamp font-display" aria-hidden="true">
            {meta.epCode}
          </span>
        )}
      </div>

      {/* Bottom fog fade (decorative) */}
      {!compact && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#050608] via-[#050608]/75 to-transparent z-20"
        />
      )}

      {/* Compact bottom quote card + character switcher pills */}
      {showInfoCard && (
        <div className="panel-plate relative sm:absolute sm:bottom-0 sm:inset-x-4 z-30 mt-2 sm:mt-0 w-full sm:w-auto p-3 sm:p-3.5 border-l-4 border-[#FCEE0A] shadow-2xl space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onTalk}
              className="text-left cursor-pointer group flex items-center gap-2 min-w-0"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#00F0FF] shrink-0" aria-hidden="true" />
              <span className="font-mono-hud text-xs font-bold text-[#FCEE0A] uppercase tracking-wider truncate group-hover:text-white transition-colors">
                {asset.displayName} &bull; {asset.handle}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-1">
              {SWITCHER_IDS.map((item) => {
                const active = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTo(item.id)}
                    className={`px-2 py-1 font-mono-hud text-[10px] uppercase tracking-wider border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#FFEC00] text-[#050608] border-[#FFEC00] font-bold'
                        : 'bg-[#0B0F14] text-[#A6B4C4] border-white/15 hover:text-white hover:border-[#00F0FF]/60'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {speechLine && (
            <p
              onClick={onTalk}
              className="text-xs sm:text-sm text-[#EEF2F6] leading-snug cursor-pointer line-clamp-2"
            >
              &ldquo;{speechLine}&rdquo;
            </p>
          )}
        </div>
      )}
    </div>
  );
};
