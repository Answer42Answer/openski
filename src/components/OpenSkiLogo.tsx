import React from 'react';

interface OpenSkiMarkProps {
  className?: string;
  /** Render the outer obsidian rounded square frame (default true) */
  framed?: boolean;
}

/**
 * OpenSki Brand Mark — Concept A "Peak Carve" (雪峰刻痕)
 * Crisp twin-peak alpine silhouette sliced by a Signal Red (#e63b2e) S-curve carving track.
 */
export const OpenSkiMark: React.FC<OpenSkiMarkProps> = ({
  className = 'w-7 h-7',
  framed = true,
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {framed && (
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="12"
        fill="#0a0d14"
        stroke="#ffffff"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
    )}
    <path
      d="M12 46L27.5 18L36.5 33L42.5 23.5L53 46H44.5L41.8 39.2L35.5 46H12Z"
      fill="#ffffff"
    />
    <path
      d="M27.5 18L31.5 36.5L36.5 33L27.5 18Z"
      fill="#0a0d14"
      fillOpacity="0.24"
    />
    <path
      d="M15 49.5C24 44.5 28 38.5 34.5 35.5C40.5 32.8 46.5 34.5 52 29.5"
      stroke="#e63b2e"
      strokeWidth="4.2"
      strokeLinecap="round"
    />
    <circle cx="51.5" cy="21" r="2.6" fill="#e63b2e" />
  </svg>
);
