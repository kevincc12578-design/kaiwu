import React, { useId } from 'react';

const portraits = [
  {
    backdrop: '#a7a378', shirt: '#535e42', skin: '#f3c29f', shade: '#ad664c', hair: '#412b25', sheen: '#b27a53',
    silhouette: 'M14 51C8 44 12 34 13 25 13 13 20 7 31 7c14-1 21 10 22 23 1 11 6 19-1 26l-16-8-13 7z',
    fringe: 'M15 34c-3-14 4-25 13-26 14-4 24 6 25 18l-5 13-5-15c-7 0-12-4-16-8-5 8-9 10-12 18Z',
    strands: 'M15 42c3-9 1-21 12-30m2-2c11 0 19 8 20 22m-32 9c1 6-2 10-1 13m32-12c1 5 2 9 5 12',
    jaw: 'M18 27c0-10 7-14 15-14s15 6 15 15l-2 12c-2 8-8 13-14 13-7 0-12-6-14-14z',
  },
  {
    backdrop: '#8fabb8', shirt: '#27324a', skin: '#e7b18b', shade: '#a6654e', hair: '#231d20', sheen: '#756058',
    silhouette: 'M15 28C12 18 18 9 29 8c11-2 22 4 22 15l-3 17H19Z',
    fringe: 'M15 30C12 24 15 14 21 12c2-6 15-7 20-3 9 1 13 9 9 18l-3 7-2-12c-8 1-14-2-17-6-3 8-7 8-10 11l1 8Z',
    strands: 'M17 23c2-6 6-9 12-10m0-2c6-3 13 3 17 7m-8-7c6 1 8 3 10 6',
    jaw: 'M18 26c0-9 7-14 15-14 9 0 14 6 14 15l-1 13c-1 8-7 12-14 12-6 0-12-5-14-12z',
  },
  {
    backdrop: '#bb8465', shirt: '#62444c', skin: '#cc8d65', shade: '#844a36', hair: '#332428', sheen: '#6b4c45',
    silhouette: 'M16 31c-4-5-4-13 0-16 2-8 8-7 11-9 6-2 11 1 14 2 6 0 11 7 10 12l-2 14z',
    fringe: 'M16 30c-5-5-4-10 0-15 2-7 8-7 12-9 5-2 10 0 14 3 8 0 12 8 8 17l-3 10-2-11c0-4-1-7-3-7-5 4-11 2-15-1-2 5-5 6-9 6l1 12z',
    strands: 'M16 21c2-4 4-6 9-8m0 2c4-5 9-6 14-3m-6 0c2 2 7 4 11 3m0 3c4 0 6 4 5 8',
    jaw: 'M18 27c0-9 6-14 14-14 10 0 15 6 15 16l-1 11c-1 7-7 12-14 12-6 0-12-5-14-12z',
    beard: 'M18 36c2 7 5 10 9 9 2-2 8-2 10 0 5 1 7-3 10-9-1 12-6 17-15 17s-13-7-14-17Z',
  },
  {
    backdrop: '#a187a5', shirt: '#44314a', skin: '#f4d1b8', shade: '#b27462', hair: '#28202a', sheen: '#836077',
    silhouette: 'M13 52c2-8-1-20 1-29C17 8 23 6 31 6c12-1 21 7 21 22 0 8-1 16 3 25l-16 4-15-2z',
    fringe: 'M15 39c-3-12 1-23 7-28 5-5 16-7 22-1 8 6 10 14 7 27l-3 4-1-15c-5-2-9-7-12-13-3 7-8 9-15 11l-2 15Z',
    strands: 'M16 45c3-7-1-20 8-30 3-3 6-4 9-5m3 0c8 2 13 11 13 20m1 6c-2 6-1 11 1 15',
    jaw: 'M18 27c1-9 5-14 14-14s15 6 15 16l-1 10c-2 7-9 14-14 14-6 0-11-6-13-13z',
  },
  {
    backdrop: '#d5a673', shirt: '#913b34', skin: '#eeb593', shade: '#a76050', hair: '#4c2927', sheen: '#af7154',
    silhouette: 'M15 42c-3-4-4-12-2-18 0-10 8-17 19-17s20 9 20 20c5 7 10 14 8 24-4-2-8-6-12-6l-9 4-16-1z',
    fringe: 'M16 34c-4-8-1-18 5-23 6-4 17-6 23 0 6 4 10 12 7 22l-3 5-1-13c-7-1-12-6-14-11-3 7-9 9-14 10l-1 12z',
    strands: 'M17 24c2-6 7-11 13-13m4-1c5 1 11 6 14 13m3 11c5 6 5 10 7 13',
    jaw: 'M18 29c0-11 6-16 14-16 10 0 16 7 15 16l-1 11c-2 8-8 13-14 13-7 0-12-7-13-13z',
    glasses: true,
  },
  {
    backdrop: '#869e9b', shirt: '#263d49', skin: '#f0bb9e', shade: '#a77362', hair: '#b5b4ad', sheen: '#f7eee0',
    silhouette: 'M15 29c-3-11 3-20 14-22 10-1 21 5 22 15l-2 14H19z',
    fringe: 'M15 32c-3-4-3-11 2-17 4-9 14-10 21-7 10 1 14 9 12 20l-3 7-2-14c-7 4-15 2-19-4-3 6-5 8-9 10l3 9z',
    strands: 'M15 24c4-5 4-9 11-12m3-1c6-3 13 1 17 5m-16-2c4 5 11 6 15 3',
    jaw: 'M18 26c1-9 5-13 14-13 8 0 15 5 15 14v10c-1 9-7 16-15 16-6 0-11-5-13-13z',
    glasses: true,
  },
] as const;

export function CodeXrPortrait({ member }: { member: number }): React.ReactElement {
  const art = portraits[member]!;
  const id = useId();

  return (
    <svg className="cx-avatar" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={id + '-room'} cx="32%" cy="16%" r="85%">
          <stop stopColor="#f8e2bf" /><stop offset="1" stopColor={art.backdrop} />
        </radialGradient>
        <radialGradient id={id + '-skin'} cx="35%" cy="28%" r="83%">
          <stop stopColor="#ffdcc4" /><stop offset=".62" stopColor={art.skin} /><stop offset="1" stopColor={art.shade} />
        </radialGradient>
        <linearGradient id={id + '-cloth'} x2=".6" y2="1">
          <stop stopColor={art.shirt} /><stop offset="1" stopColor="#241f2b" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id}-room)`} d="M0 0h64v64H0z" />
      <path d="M4 0h11v64H4ZM46 0h4v64h-4Z" fill="#fff5d8" opacity=".19" />
      <path fill={art.hair} d={art.silhouette} />
      <path fill={`url(#${id}-cloth)`} d="M0 64c2-8 8-12 18-15l9-3h10l9 3c11 3 17 7 18 15z" />
      <path fill={art.shade} d="M25 43h15v10l-8 6-8-6z" />
      <path fill={art.skin} d="m26 45 12 2v5l-6 5-7-5z" />
      <path fill={art.skin} d="M17 29c-4 0-4 5-3 8 1 2 3 3 5 2zm30 0c4 0 4 4 3 7-1 3-3 4-5 3z" />
      <path fill={`url(#${id}-skin)`} d={art.jaw} />
      <path d="M21 36c0-3 5-3 7 1-1 3-6 3-7-1Zm16 1c3-4 8-3 7 0-2 2-5 2-7 0Z" fill="#d86860" opacity=".25" />
      <path d="M22 27c2-2 5-2 8-1m5 0c3-1 6-1 8 1" stroke={art.hair} strokeWidth="1.35" strokeLinecap="round" fill="none" />
      <path d="M22 31q3-3 7 0-3 3-7 0Zm14 0q3-3 7 0-3 3-7 0Z" fill="#fff2de" stroke={art.shade} strokeWidth=".7" />
      <circle cx="25.8" cy="31" r="1.55" fill="#322321" />
      <circle cx="39.6" cy="30.9" r="1.55" fill="#322321" />
      <path d="M26 30h.1m13.8-.1h.1" stroke="#fff7ed" strokeLinecap="round" />
      <path d="m32 31-1 7q2 1 4 0" fill="none" stroke={art.shade} strokeWidth=".85" strokeLinecap="round" />
      {'beard' in art && <path fill={art.hair} opacity=".61" d={art.beard} />}
      <path d="M27 42q2.5-1 5 0 2.5-1 6-.5-5.5 5-11 .5Z" fill={art.shade} />
      <path d="M29 42.5q3 1 7-.2" fill="none" stroke="#ffe0ca" strokeWidth=".7" strokeLinecap="round" />
      <path fill={art.hair} d={art.fringe} />
      <path d={art.strands} stroke={art.sheen} strokeWidth=".65" strokeLinecap="round" fill="none" />
      <path d="m21 49 11 9-6 5-8-13m25-2-11 10 6 5 9-13" fill="#fff5e2" opacity=".78" />
      <path d="m8 64 4-10m43 10-3-10m-20 5v5" stroke="#fff8e8" strokeWidth=".65" opacity=".27" />
      {'glasses' in art && (
        <path d="M20 30q5-2 10 0v2c0 5-9 5-10 0zm15 0q5-2 10 0v2c0 5-9 5-10 0zm-5 1q2.5-2 5 0m-18-.5 3 .5m25 0 4-1"
          fill="none" stroke="#4e3836" strokeWidth=".9" strokeLinejoin="round" />
      )}
    </svg>
  );
}
