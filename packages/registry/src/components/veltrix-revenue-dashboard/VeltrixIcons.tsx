import React from 'react';

export function VeltrixSvgSprites(): React.ReactElement {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <symbol id="vx-icon-home" viewBox="0 0 24 24">
        <path d="m3 11 9-8 9 8M5 10v10h5v-6h4v6h5V10" />
      </symbol>
      <symbol id="vx-icon-customers" viewBox="0 0 24 24">
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20v-2a6 6 0 0 1 12 0v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2" />
      </symbol>
      <symbol id="vx-icon-funnel" viewBox="0 0 24 24">
        <path d="M3 5h18l-7 8v5l-4 2v-7Z" />
      </symbol>
      <symbol id="vx-icon-analytics" viewBox="0 0 24 24">
        <path d="M4 4v16h17M8 16v-4m4 4V7m4 9V9m4 7V5" />
      </symbol>
      <symbol id="vx-icon-calendar" viewBox="0 0 24 24">
        <rect x="4" y="6" width="16" height="15" rx="2" />
        <path d="M4 11h16M8 3v5m8-5v5" />
      </symbol>
      <symbol id="vx-icon-workflows" viewBox="0 0 24 24">
        <circle cx="6" cy="5" r="2" />
        <circle cx="6" cy="19" r="2" />
        <circle cx="18" cy="13" r="2" />
        <path d="M6 7v10m0-7c0 2 2 3 4 3h6" />
      </symbol>
      <symbol id="vx-icon-search" viewBox="0 0 24 24">
        <circle cx="10.5" cy="10.5" r="5.5" />
        <path d="m15 15 4 4" />
      </symbol>
      <symbol id="vx-icon-export" viewBox="0 0 24 24">
        <path d="M12 3v12m-4-4 4 4 4-4M5 17v3h14v-3" />
      </symbol>
      <symbol id="vx-icon-bell" viewBox="0 0 24 24">
        <path d="M10 20a2 2 0 0 0 4 0M5 17h14l-2-3V9a5 5 0 1 0-10 0v5Z" />
      </symbol>
      <symbol id="vx-icon-customize" viewBox="0 0 24 24">
        <path d="M4 6h8m4 0h4M4 12h3m4 0h9M4 18h10m4 0h2" />
        <circle cx="14" cy="6" r="2" />
        <circle cx="9" cy="12" r="2" />
        <circle cx="16" cy="18" r="2" />
      </symbol>
      <symbol id="vx-icon-arrow" viewBox="0 0 24 24">
        <path d="M6 18 18 6M8 6h10v10" />
      </symbol>
      <symbol id="vx-icon-close" viewBox="0 0 24 24">
        <path d="m6 6 12 12m0-12L6 18" />
      </symbol>
    </svg>
  );
}

export function VeltrixBrandMark(): React.ReactElement {
  return (
    <svg className="vx-brand-mark" viewBox="0 0 24 24" aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="8.6"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.28"
        strokeWidth="1.2"
      />
      <path
        d="M14.2 5.4 10.6 11.4M18.6 9.8h-7M17.2 16.4l-3.6-6M9.8 18.6l3.6-6M5.4 14.2h7M6.8 7.6l3.6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" fillOpacity="0.9" />
    </svg>
  );
}

export function VeltrixProfileAvatar(): React.ReactElement {
  return (
    <svg className="vx-avatar" viewBox="0 0 40 40" role="img" aria-label="Account profile">
      <defs>
        <clipPath id="vx-avatar-clip">
          <circle cx="20" cy="20" r="20" />
        </clipPath>
        <radialGradient id="vx-avatar-bg" cx="35%" cy="28%" r="76%">
          <stop offset="0%" stopColor="#4A4D56" />
          <stop offset="100%" stopColor="#1E2026" />
        </radialGradient>
        <linearGradient id="vx-avatar-skin" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#E5C8B4" />
          <stop offset="100%" stopColor="#C69C84" />
        </linearGradient>
        <linearGradient id="vx-avatar-hair" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#332A27" />
          <stop offset="100%" stopColor="#1A1615" />
        </linearGradient>
      </defs>
      <g clipPath="url(#vx-avatar-clip)">
        <rect width="40" height="40" fill="url(#vx-avatar-bg)" />
        <path d="M5 42c1.8-8.2 7.2-12.2 15-12.2S33.2 33.8 35 42Z" fill="#2B2E35" />
        <path
          d="M13.5 30.8c2 2.4 4.2 3.8 6.5 3.8s4.5-1.4 6.5-3.8"
          fill="none"
          stroke="#9EA3AE"
          strokeOpacity="0.35"
          strokeWidth="1.2"
        />
        <path
          d="M10.4 20.6c-1.8-8.4 1.8-15 9.6-15s11.4 6.6 9.6 15c-.8 4-2.4 7.2-4.4 8.8H14.8c-2-1.6-3.6-4.8-4.4-8.8Z"
          fill="url(#vx-avatar-hair)"
        />
        <path
          d="M16.8 25.4h6.4v5.6c0 1.6-1.4 2.8-3.2 2.8s-3.2-1.2-3.2-2.8Z"
          fill="#BE927A"
        />
        <path
          d="M13 17.6c2.6-.7 5-2 7-4 2 2 4.4 3.3 7 4 0 5.6-3.1 10-7 10s-7-4.4-7-10Z"
          fill="url(#vx-avatar-skin)"
        />
        <path
          d="M16.4 19.3c.6-.3 1.2-.3 1.8 0m3.6 0c.6-.3 1.2-.3 1.8 0"
          fill="none"
          stroke="#4A342B"
          strokeWidth="1.15"
          strokeLinecap="round"
        />
        <path
          d="M18.2 23.4c1.1.7 2.5.7 3.6 0"
          fill="none"
          stroke="#6E4A3E"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}
