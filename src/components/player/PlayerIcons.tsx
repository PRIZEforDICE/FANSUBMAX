import React from 'react';

interface IconProps {
  className?: string;
}

/**
 * Crisp circular rewind-10-seconds icon styled after Netflix's player transport controls.
 */
export const SkipBack10Icon: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
    <text
      x="12"
      y="15.2"
      textAnchor="middle"
      fill="currentColor"
      stroke="none"
      fontSize="7.8"
      fontWeight="700"
      fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      10
    </text>
  </svg>
);

/**
 * Crisp circular forward-10-seconds icon styled after Netflix's player transport controls.
 */
export const SkipForward10Icon: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
    <text
      x="12"
      y="15.2"
      textAnchor="middle"
      fill="currentColor"
      stroke="none"
      fontSize="7.8"
      fontWeight="700"
      fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      10
    </text>
  </svg>
);
