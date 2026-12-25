import React from 'react';

interface SnowflakeSpec {
  left: string;
  size: number;
  opacity: number;
  duration: string;
  delay: string;
  drift: string;
  mobileVisible: boolean;
}

// Deterministic positions so snow renders smoothly without hydration flicker or layout shift
const SNOWFLAKES: SnowflakeSpec[] = [
  { left: '4%', size: 4, opacity: 0.45, duration: '18s', delay: '-2s', drift: '18px', mobileVisible: true },
  { left: '11%', size: 2.5, opacity: 0.35, duration: '22s', delay: '-9s', drift: '-14px', mobileVisible: true },
  { left: '18%', size: 3.5, opacity: 0.5, duration: '16s', delay: '-5s', drift: '22px', mobileVisible: false },
  { left: '25%', size: 3, opacity: 0.38, duration: '20s', delay: '-13s', drift: '-16px', mobileVisible: true },
  { left: '32%', size: 4.5, opacity: 0.42, duration: '24s', delay: '-4s', drift: '16px', mobileVisible: false },
  { left: '39%', size: 2.5, opacity: 0.34, duration: '17s', delay: '-11s', drift: '-20px', mobileVisible: true },
  { left: '46%', size: 3.5, opacity: 0.46, duration: '21s', delay: '-7s', drift: '14px', mobileVisible: false },
  { left: '53%', size: 3, opacity: 0.4, duration: '19s', delay: '-15s', drift: '-18px', mobileVisible: true },
  { left: '61%', size: 4, opacity: 0.44, duration: '23s', delay: '-3s', drift: '20px', mobileVisible: false },
  { left: '68%', size: 2.5, opacity: 0.36, duration: '16.5s', delay: '-10s', drift: '-12px', mobileVisible: true },
  { left: '75%', size: 3.5, opacity: 0.48, duration: '20.5s', delay: '-6s', drift: '16px', mobileVisible: false },
  { left: '82%', size: 3, opacity: 0.38, duration: '18.5s', delay: '-14s', drift: '-22px', mobileVisible: true },
  { left: '89%', size: 4.5, opacity: 0.4, duration: '25s', delay: '-8s', drift: '14px', mobileVisible: false },
  { left: '95%', size: 2.5, opacity: 0.35, duration: '17.5s', delay: '-12s', drift: '-16px', mobileVisible: true },
  { left: '8%', size: 2, opacity: 0.28, duration: '26s', delay: '-17s', drift: '12px', mobileVisible: false },
  { left: '29%', size: 2, opacity: 0.26, duration: '27s', delay: '-19s', drift: '-10px', mobileVisible: false },
  { left: '49%', size: 2, opacity: 0.3, duration: '25.5s', delay: '-1s', drift: '18px', mobileVisible: false },
  { left: '72%', size: 2, opacity: 0.28, duration: '28s', delay: '-16s', drift: '-14px', mobileVisible: false },
  { left: '92%', size: 2, opacity: 0.26, duration: '23.5s', delay: '-21s', drift: '12px', mobileVisible: false },
];

/**
 * Lightweight, pointer-events-none falling snow overlay for the Christmas edition.
 * Uses CSS transform-only animation and automatically hides under prefers-reduced-motion.
 */
export const ChristmasAmbience: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="christmas-snow-layer pointer-events-none fixed inset-0 z-30 overflow-hidden"
    >
      {/* Subtle warm champagne glow from the top-right corner */}
      <div className="absolute -top-32 -right-32 w-[420px] h-[420px] rounded-full bg-[#E5C158]/[0.045] blur-3xl" />
      <div className="absolute -top-24 -left-24 w-[360px] h-[360px] rounded-full bg-[#C81E3A]/[0.045] blur-3xl" />

      {SNOWFLAKES.map((flake, idx) => (
        <span
          key={idx}
          className={`animate-snowfall absolute -top-4 rounded-full bg-[#FAF5EB] ${
            flake.mobileVisible ? 'block' : 'hidden sm:block'
          }`}
          style={
            {
              left: flake.left,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: flake.opacity,
              boxShadow: '0 0 6px rgba(250, 245, 235, 0.35)',
              '--snow-duration': flake.duration,
              '--snow-delay': flake.delay,
              '--snow-drift': flake.drift,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
