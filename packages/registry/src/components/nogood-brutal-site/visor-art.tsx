import React, { useId } from 'react';

export function VisorArt() {
  const id = useId();
  const dots = id + '-dots';
  const hatch = id + '-hatch';
  const glass = id + '-glass';
  const screen = 'M76 115Q206 72 386 113L372 233Q233 208 96 244Z';

  return <svg viewBox="0 0 480 516" role="img" aria-label="Retro visor pilot in a vermilion flight jacket, drawn in layered ink">
    <defs>
      <pattern id={dots} width="5" height="5" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r="1" fill="#292825" />
        <circle cx="3.5" cy="3.5" r=".55" fill="#292825" />
      </pattern>
      <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse">
        <path d="m-2 2 4-4M0 6l6-6m-2 8 4-4" stroke="#222321" strokeWidth=".9" />
      </pattern>
      <clipPath id={glass}><path d={screen} /></clipPath>
    </defs>
    <rect width="480" height="516" fill="var(--ng-paper)" />
    <g fill="none" stroke="#736e5f" strokeWidth=".7" opacity=".52">
      <circle cx="241" cy="232" r="184" strokeDasharray="3 5" />
      <path d="M241 28v408M26 233h428M29 48h23m-12-12v24m392-12h23m-11-12v24M26 449h26m-12-12v24m392-12h23m-11-12v24" />
    </g>
    <g fill="none" strokeLinecap="round">
      <path d="M86 164C3 188 16 279 66 314s69 104 38 152M398 160c47 22 66 106 24 143s-37 69-6 99" stroke="#2f2a24" strokeWidth="11" />
      <path d="M86 162C3 186 16 276 66 312s69 104 38 152M398 158c47 22 66 106 24 143s-37 69-6 99" stroke="#6b8d82" strokeWidth="5" />
      <path d="M77 202C7 224 27 289 83 295c53 7 82-31 74-63m245-41c28 18 38 62 12 72-28 11-46-10-48-40"
        stroke="#983b2e" strokeWidth="3" />
    </g>
    <g stroke="#211b18" strokeWidth="2.8" strokeLinejoin="round">
      <path d="M2 516c20-69 57-108 103-122l63-26 51-17 59-1 64 20 55 24c44 21 68 60 83 122Z" fill="#65665a" />
      <path d="M1 516c25-49 60-85 104-99l59-17 2 116Zm322 0 3-113 71 21c37 13 62 44 83 92Z" fill={'url(#' + dots + ')'} opacity=".66" />
      <path d="M135 390l35-39 27-13 79 1 53 24 26 36-44 117H171Z" fill="#a94131" />
      <path d="M160 404l34-36 32 16-25 48-16 84h-40Zm166-5-30-34-35 17 22 55 14 79h46Z" fill="#ca5643" />
      <path d="M196 345l11-54 66-2 13 56-39 52Z" fill="#544137" />
      <path d="M196 345l11-49 67 2 9 46-35 29Z" fill="#30221e" />
      <path d="M141 220l14-79 50-32 66-1 60 36 16 79-15 52-30 38-37 31-31 2-39-23-31-37Z" fill="#806c53" />
      <path d="M165 241l43-18 45 17 39-23 40 20-21 45-32 15-24-14-42 17-33-20Z" fill="#a3946e" />
      <path d="M178 264l38 17 30-20 27 19 38-18-28 41-31 16-37-11Z" fill="#504335" />
      <path d="m192 283 23 12 18-7 18 9 27-3 18-13-12 28-27 10-32-3-18-15Z" fill="#322923" />
      <path d="m222 295 9-12 18 2 9 15-16 8Z" fill="#ab6856" />
      <path d="m154 243-9 36 18 21 20-6-8-45Zm179-14 11 35-11 23-19-4 2-44Z" fill="#555d50" />
      <path d="M147 283l9-23 12 5 6 20-13 4Zm180-10 7-23 9 2-4 20Z" fill="#adb391" />
      <path d="M59 135q-26-18-29 19l11 62 30 14 21-22-9-65Zm327-7q30-19 37 16l-7 68-31 16-21-24 8-64Z" fill="#412c27" />
      <path d="M39 152l15 6 10 49-15 8m365-66-13 12-8 48 15 6" fill="none" stroke="#b65a45" />
      <path d="M83 114Q125 52 203 52l87 1q63 4 99 65l-18 49-275 8Z" fill="#5e6d64" />
      <path d="M123 94q18-22 59-30l116 2q25 1 55 28l-22 3q-89-21-187 4Z" fill="#b0b19a" />
      <path d="M58 107Q208 52 403 103l-17 144q-151-18-303 15Z" fill="#342824" />
      <path d="M68 111Q206 67 393 108l-17 134q-151-23-287 12Z" fill="#b4b6a4" />
      <path d={screen} fill="#64756b" />
      <g clipPath={'url(#' + glass + ')'} stroke="none">
        <path d="M55 166Q224 105 404 142v-34Q226 67 54 118Z" fill="#98a99b" />
        <path d="M56 186l95-49 64-11 43 14 56-13 83 18-22 85-58 3-31-21-67-4-38 29-93 19Z" fill="#253534" />
        <path d="m80 193 109-83 31-7-109 91Zm78 45 142-137 15 5-129 134Zm144-9 73-76 6 9-56 60Z" fill="#d6d3a8" opacity=".7" />
        <path d="M66 219q159-35 317-14v45H66Z" fill={'url(#' + dots + ')'} opacity=".82" />
        {Array.from({ length: 8 }, (_, index) => <path key={index}
          d={'M68 ' + (144 + index * 10) + 'q145-48 316-11'}
          fill="none" stroke="#c5d3b4" strokeWidth=".8" opacity=".46" />)}
      </g>
      <path d="M106 233q129-25 254-8l-6 13q-124-14-246 11Z" fill="#323831" />
      <path d="m176 251 16 16 41-7m34-6 41-2 14-11" fill="none" stroke="#b0b68e" strokeWidth="2" />
      <path d="M244 253l-10 22 13 8 15-9" fill="none" stroke="#3b3028" strokeWidth="2" />
      <path d="m170 374 25 15 46 36 45-36 27-11-22 60-50 40-45-35Z" fill="#343831" />
      <path d="m75 441 41-21 6 30-38 22Z" fill="#668c78" />
      <path d="m82 445 29-14m-26 24 22-10m-20 19 24-10" fill="none" stroke="#dbdac1" strokeWidth="1.4" />
      <path d="m355 430 40 14-9 29-39-15Z" fill="#a74334" />
      <path d="m364 440 4 13 10-8m-6 15 12-12" fill="none" stroke="#eeccb0" strokeWidth="1.6" />
      <path d="m128 441 12 16 9 59h-28l-9-61Zm212-3-11 24-9 54h28l10-59Z" fill={'url(#' + hatch + ')'} />
    </g>
    <g fill="#cabf9e" stroke="#2c302a" strokeWidth="1.5">
      {[0, 1, 2, 3, 4, 5, 6].map(index => <React.Fragment key={index}>
        <path d={'m' + (82 + 1.45 * index) + ' ' + (137 + 13 * index) + ' 12-3 1 5-12 3Z'} />
        <path d={'m' + (376 - 1.12 * index) + ' ' + (134 + 13 * index) + ' 9 1-1 5-9-1Z'} />
      </React.Fragment>)}
      <circle cx="76" cy="116" r="3.5" /><circle cx="388" cy="114" r="3.5" />
      <circle cx="95" cy="246" r="3.5" /><circle cx="373" cy="233" r="3.5" />
    </g>
    <g transform="translate(139 158) rotate(-13)">
      <rect width="53" height="31" rx="1" fill="#ba503d" stroke="#d6be9f" strokeWidth="2" />
      <path d="M8 23V8l10 15V8m7 15V8h12m-12 7h10m8-7v15" fill="none" stroke="#f1e8c8" strokeWidth="2" />
    </g>
    <g transform="translate(312 174) rotate(12)" fill="#aaa987" stroke="#282b21" strokeWidth="1.5">
      <rect width="37" height="33" rx="1" />
      <path d="M5 8h27M5 15h27M5 22h14m5 0h8M5 27h18" />
    </g>
  </svg>;
}
