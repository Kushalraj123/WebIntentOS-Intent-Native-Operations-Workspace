import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom WebIntentOS mark: a directed shortest-path "W" vector graph
 * with subtle pruned-route arcs converging onto a verified cyan target node.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 38, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="WebIntentOS Logo"
    >
      <defs>
        <linearGradient id="wi-bg" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#081226" />
        </linearGradient>
        <linearGradient id="wi-ring" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="55%" stopColor="#06B6D4" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient id="wi-path" x1="9" y1="14" x2="30" y2="12" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93C5FD" />
          <stop offset="50%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
      </defs>

      {/* Outer dark-glass squircle with electric-cyan border */}
      <rect x="2" y="2" width="36" height="36" rx="10" fill="url(#wi-bg)" stroke="url(#wi-ring)" strokeWidth="1.75" />

      {/* Subtle pruned/alternative workflow arcs */}
      <path
        d="M9.5 14.5 C 14 9.5, 22 9.5, 29.5 12.5"
        stroke="#3B82F6"
        strokeOpacity="0.28"
        strokeWidth="1.2"
        strokeDasharray="2 2"
        strokeLinecap="round"
      />
      <path
        d="M14.5 25.5 C 19 29.5, 25 28.5, 29.5 13.5"
        stroke="#22D3EE"
        strokeOpacity="0.22"
        strokeWidth="1.2"
        strokeDasharray="2 2"
        strokeLinecap="round"
      />

      {/* Shortest-path "W" intent trajectory */}
      <path
        d="M9.5 14.5 L14.8 25.2 L20 17 L24.8 25.2 L29.8 12.8"
        stroke="url(#wi-path)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Graph vertices */}
      <circle cx="9.5" cy="14.5" r="2.1" fill="#60A5FA" />
      <circle cx="20" cy="17" r="1.8" fill="#E0F2FE" />
      <circle cx="14.8" cy="25.2" r="1.6" fill="#93C5FD" />
      <circle cx="24.8" cy="25.2" r="1.6" fill="#67E8F9" />

      {/* Verified Target Node */}
      <circle cx="29.8" cy="12.8" r="4.2" fill="#22D3EE" fillOpacity="0.22" />
      <circle cx="29.8" cy="12.8" r="2.4" fill="#22D3EE" stroke="#FFFFFF" strokeWidth="1" />
    </svg>
  );
};
