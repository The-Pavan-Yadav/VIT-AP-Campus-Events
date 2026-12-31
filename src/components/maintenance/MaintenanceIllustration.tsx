import { useEffect, useState } from 'react';
import './maintenance.css';

interface MaintenanceIllustrationProps {
  /** Optional explicit theme override used by Super Admin preview mode. */
  dark?: boolean;
  className?: string;
}

function buildGearPath(
  cx: number,
  cy: number,
  teeth: number,
  outerR: number,
  innerR: number,
  toothRatio = 0.42,
): string {
  const step = (Math.PI * 2) / teeth;
  const pts: string[] = [];
  for (let i = 0; i < teeth; i += 1) {
    const a0 = i * step;
    const a1 = a0 + step * ((1 - toothRatio) * 0.45);
    const a2 = a0 + step * 0.5;
    const a3 = a0 + step * (0.5 + toothRatio * 0.45);
    pts.push(
      `${i === 0 ? 'M' : 'L'}${(cx + Math.cos(a0) * innerR).toFixed(2)},${(cy + Math.sin(a0) * innerR).toFixed(2)}`,
      `L${(cx + Math.cos(a1) * outerR).toFixed(2)},${(cy + Math.sin(a1) * outerR).toFixed(2)}`,
      `L${(cx + Math.cos(a2) * outerR).toFixed(2)},${(cy + Math.sin(a2) * outerR).toFixed(2)}`,
      `L${(cx + Math.cos(a3) * innerR).toFixed(2)},${(cy + Math.sin(a3) * innerR).toFixed(2)}`,
    );
  }
  return `${pts.join(' ')} Z`;
}

const GEAR_LARGE_PATH = buildGearPath(179, 76, 10, 26, 20, 0.36);
const GEAR_SMALL_PATH = buildGearPath(206, 110, 8, 16, 11.8, 0.38);

/**
 * Original, art-directed calendar maintenance illustration crafted specifically
 * for VIT AP Campus Events. Lightweight pure SVG + CSS keyframes with automatic
 * tab-hidden pausing and prefers-reduced-motion support.
 */
export function MaintenanceIllustration({ dark, className = '' }: MaintenanceIllustrationProps) {
  const [tabHidden, setTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden,
  );

  useEffect(() => {
    const onVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Support both live `dark` class on <html> and explicit preview override.
  const isForced = typeof dark === 'boolean';
  const palette = isForced
    ? dark
      ? {
          surface: '#1F1F24',
          surfaceBack: '#18181D',
          border: '#383842',
          header: '#861E32',
          headerHighlight: '#A42B42',
          accent: '#EB7482',
          accentSoft: 'rgba(235, 116, 130, 0.22)',
          cell: '#2E2E36',
          cellMuted: '#26262E',
          gearFill: '#292930',
          gearStroke: '#52525C',
          ringFill: '#63636E',
          ringHighlight: '#858592',
          shadow: 'rgba(0, 0, 0, 0.62)',
          tick: '#686875',
          wrenchFill: '#2B2B31',
          wrenchStroke: '#71717A',
          sparkle: '#EB7482',
        }
      : {
          surface: '#FFFFFF',
          surfaceBack: '#EFEBE2',
          border: '#D6CFC2',
          header: '#7C1D2E',
          headerHighlight: '#9A273C',
          accent: '#7C1D2E',
          accentSoft: '#F4E0E4',
          cell: '#E4DFD5',
          cellMuted: '#ECE8E0',
          gearFill: '#EFEBE2',
          gearStroke: '#BDB5A6',
          ringFill: '#BEB6A7',
          ringHighlight: '#FFFFFF',
          shadow: 'rgba(24, 24, 27, 0.14)',
          tick: '#B5AC9C',
          wrenchFill: '#FFFFFF',
          wrenchStroke: '#A69D8E',
          sparkle: '#7C1D2E',
        }
    : null;

  return (
    <div
      aria-hidden="true"
      data-tab-hidden={tabHidden ? 'true' : undefined}
      className={`select-none ${className}`}
    >
      <svg
        viewBox="0 0 260 180"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto max-w-[286px] mx-auto block overflow-visible"
      >
        <defs>
          <linearGradient id="maint-header-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette ? palette.headerHighlight : '#96273B'} />
            <stop offset="100%" stopColor={palette ? palette.header : '#7C1D2E'} />
          </linearGradient>
          <radialGradient id="maint-shadow-grad" cx="50%" cy="50%" r="50%">
            <stop
              offset="0%"
              stopColor={palette ? palette.shadow : 'rgba(24,24,27,0.13)'}
              stopOpacity="1"
            />
            <stop offset="100%" stopColor="rgba(24,24,27,0)" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ambient ground shadow */}
        <ellipse
          cx="126"
          cy="161"
          rx="74"
          ry="8.5"
          fill="url(#maint-shadow-grad)"
          className="maint-shadow-pulse"
        />

        {/* Interlocking precision mechanical gears behind upper-right corner */}
        <g className="maint-gear-lg">
          <path
            d={GEAR_LARGE_PATH}
            fill={palette ? palette.gearFill : undefined}
            stroke={palette ? palette.gearStroke : undefined}
            strokeWidth="1.2"
            strokeLinejoin="round"
            className={
              isForced
                ? ''
                : 'fill-[#F4F1EB] stroke-[#D5CFC3] dark:fill-[#242429] dark:stroke-[#3F3F46]'
            }
          />
          <circle
            cx="179"
            cy="76"
            r="9.5"
            strokeWidth="1.2"
            className={
              isForced
                ? ''
                : 'fill-[#FAF9F6] stroke-[#D5CFC3] dark:fill-[#121214] dark:stroke-[#3F3F46]'
            }
            fill={palette ? (dark ? '#121214' : '#FAF9F6') : undefined}
            stroke={palette ? palette.gearStroke : undefined}
          />
          <circle
            cx="179"
            cy="76"
            r="3"
            fill={palette ? palette.accent : undefined}
            className={isForced ? '' : 'fill-[#7C1D2E]/80 dark:fill-[#E26B78]/85'}
            opacity="0.85"
          />
        </g>

        <g className="maint-gear-sm">
          <path
            d={GEAR_SMALL_PATH}
            fill={palette ? palette.gearFill : undefined}
            stroke={palette ? palette.gearStroke : undefined}
            strokeWidth="1.15"
            strokeLinejoin="round"
            className={
              isForced
                ? ''
                : 'fill-[#EFECE5] stroke-[#CFC8BB] dark:fill-[#1F1F24] dark:stroke-[#3F3F46]'
            }
          />
          <circle
            cx="206"
            cy="110"
            r="4.8"
            fill={palette ? (dark ? '#121214' : '#FAF9F6') : undefined}
            stroke={palette ? palette.gearStroke : undefined}
            strokeWidth="1.1"
            className={
              isForced
                ? ''
                : 'fill-[#FAF9F6] stroke-[#CFC8BB] dark:fill-[#121214] dark:stroke-[#3F3F46]'
            }
          />
        </g>

        {/* Subtle geometric calibration ticks */}
        <g
          stroke={palette ? palette.tick : undefined}
          strokeWidth="1.25"
          strokeLinecap="round"
          className={isForced ? '' : 'stroke-[#D2CCC0] dark:stroke-[#3F3F46]'}
        >
          <line x1="42" y1="74" x2="49" y2="74" />
          <line x1="39" y1="84" x2="49" y2="84" />
          <line x1="44" y1="94" x2="49" y2="94" />
          <circle cx="48" cy="116" r="2.2" fill="none" />
          <path d="M214 52v5M211.5 54.5h5" opacity="0.7" />
        </g>

        {/* Floating dimensional campus event calendar */}
        <g className="maint-calendar-float">
          {/* Layered back page depth */}
          <rect
            x="66"
            y="41"
            width="118"
            height="108"
            rx="13"
            transform="rotate(-3.5 125 95)"
            fill={palette ? palette.surfaceBack : undefined}
            stroke={palette ? palette.border : undefined}
            strokeWidth="1.2"
            className={
              isForced
                ? ''
                : 'fill-[#F3F0E8] stroke-[#E2DDD2] dark:fill-[#17171B] dark:stroke-[#2D2D33]'
            }
          />

          {/* Primary calendar folio */}
          <rect
            x="62"
            y="38"
            width="120"
            height="108"
            rx="13"
            fill={palette ? palette.surface : undefined}
            stroke={palette ? palette.border : undefined}
            strokeWidth="1.25"
            className={
              isForced
                ? ''
                : 'fill-white stroke-[#E4DFD4] dark:fill-[#1B1B1F] dark:stroke-[#303037]'
            }
          />

          {/* Burgundy header band */}
          <path
            d="M62 51C62 43.8203 67.8203 38 75 38H169C176.18 38 182 43.8203 182 51V68H62V51Z"
            fill="url(#maint-header-grad)"
          />
          {/* Subtle top sheen line on header */}
          <line
            x1="76"
            y1="40.5"
            x2="168"
            y2="40.5"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1"
            strokeLinecap="round"
          />

          {/* Subtle header label bars */}
          <rect x="78" y="53" width="38" height="4.5" rx="2.25" fill="rgba(255,255,255,0.88)" />
          <rect x="152" y="52.5" width="14" height="5.5" rx="2.75" fill="rgba(255,255,255,0.28)" />

          {/* Binding rings */}
          <g>
            <rect
              x="88"
              y="29"
              width="7"
              height="18"
              rx="3.5"
              fill={palette ? palette.ringFill : undefined}
              stroke={palette ? palette.ringHighlight : undefined}
              strokeWidth="1.2"
              className={
                isForced
                  ? ''
                  : 'fill-[#D6D1C6] stroke-white dark:fill-[#52525B] dark:stroke-[#121214]'
              }
            />
            <rect
              x="149"
              y="29"
              width="7"
              height="18"
              rx="3.5"
              fill={palette ? palette.ringFill : undefined}
              stroke={palette ? palette.ringHighlight : undefined}
              strokeWidth="1.2"
              className={
                isForced
                  ? ''
                  : 'fill-[#D6D1C6] stroke-white dark:fill-[#52525B] dark:stroke-[#121214]'
              }
            />
          </g>

          {/* Calendar day grid (4 × 3 refined tiles) */}
          <g>
            {[0, 1, 2].map((row) =>
              [0, 1, 2, 3].map((col) => {
                const x = 77 + col * 24;
                const y = 80 + row * 19;
                const isActiveTile = row === 1 && col === 1;
                const isSoftTile = row === 0 && col === 2;
                if (isActiveTile) {
                  return (
                    <g key={`${row}-${col}`}>
                      <rect
                        x={x}
                        y={y}
                        width="17"
                        height="13"
                        rx="3.5"
                        fill={palette ? palette.accent : undefined}
                        className={isForced ? '' : 'fill-[#7C1D2E] dark:fill-[#E26B78]'}
                      />
                      <circle
                        cx={x + 8.5}
                        cy={y + 6.5}
                        r="2.1"
                        fill={palette ? (dark ? '#1B1B1F' : '#FFFFFF') : undefined}
                        className={isForced ? '' : 'fill-white dark:fill-[#1B1B1F]'}
                      />
                    </g>
                  );
                }
                return (
                  <rect
                    key={`${row}-${col}`}
                    x={x}
                    y={y}
                    width="17"
                    height="13"
                    rx="3.5"
                    fill={
                      palette
                        ? isSoftTile
                          ? palette.accentSoft
                          : col === 3 && row === 2
                            ? palette.cellMuted
                            : palette.cell
                        : undefined
                    }
                    className={
                      isForced
                        ? ''
                        : isSoftTile
                          ? 'fill-[#F9ECEF] dark:fill-[#E26B78]/20'
                          : 'fill-[#EFECE5] dark:fill-[#27272E]'
                    }
                  />
                );
              }),
            )}
          </g>

          {/* Bottom fine status rule on calendar page */}
          <rect
            x="77"
            y="135"
            width="44"
            height="3"
            rx="1.5"
            fill={palette ? palette.cell : undefined}
            className={isForced ? '' : 'fill-[#EAE6DD] dark:fill-[#2D2D34]'}
          />
          <rect
            x="151"
            y="135"
            width="15"
            height="3"
            rx="1.5"
            fill={palette ? palette.accentSoft : undefined}
            className={isForced ? '' : 'fill-[#E8CCD2] dark:fill-[#E26B78]/35'}
          />
        </g>

        {/* Small precision calibration badge overlapping lower-right of calendar */}
        <g>
          <circle
            cx="177"
            cy="134"
            r="17"
            fill={palette ? palette.surface : undefined}
            stroke={palette ? palette.border : undefined}
            strokeWidth="1.25"
            className={
              isForced
                ? ''
                : 'fill-white stroke-[#E4DFD4] dark:fill-[#1E1E22] dark:stroke-[#3A3A42]'
            }
          />
          <circle
            cx="177"
            cy="134"
            r="11.5"
            fill={palette ? palette.accentSoft : undefined}
            className={isForced ? '' : 'fill-[#FAF2F3] dark:fill-[#3D141C]'}
          />
          {/* Minimal animated gauge / tool needle */}
          <g className="maint-dial-arm">
            <line
              x1="177"
              y1="136.5"
              x2="177"
              y2="127"
              stroke={palette ? palette.accent : undefined}
              strokeWidth="1.9"
              strokeLinecap="round"
              className={isForced ? '' : 'stroke-[#7C1D2E] dark:stroke-[#E26B78]'}
            />
          </g>
          <circle
            cx="177"
            cy="136.5"
            r="2.3"
            fill={palette ? palette.accent : undefined}
            className={isForced ? '' : 'fill-[#7C1D2E] dark:fill-[#E26B78]'}
          />
        </g>
      </svg>
    </div>
  );
}
