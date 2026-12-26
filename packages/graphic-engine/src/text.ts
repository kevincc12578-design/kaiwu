import { canonicalJson, sha256Hex } from '@kaiwu/core-contracts';
import { requireTextFont, type FontPin, type TextFont } from './text-font.js';

export * from './text-font.js';

export interface TextSource {
  text: string;
  fontHash: string;
  size: number;
  lineHeight: number;
  tracking: number;
  width: number;
  height: number;
  align: 'left' | 'center' | 'right';
  color: string;
}

export interface TextGlyph {
  start: number; // half-open UTF-16 offsets into source.text
  end: number;
  id: number;
  x: number;
  advance: number;
}
export interface TextLine {
  start: number;
  end: number;
  baseline: number;
  width: number;
  glyphs: TextGlyph[];
}
export interface TextIssue {
  code: 'MISSING_GLYPH' | 'UNSUPPORTED_CLUSTER' | 'WORD_SPLIT' | 'CLIPPED' | 'PUNCTUATION';
  start: number;
  end: number;
}
export interface TextPayload {
  format: 'kw37.text.1';
  source: TextSource;
  font: FontPin;
  lines: TextLine[];
  issues: TextIssue[];
}

const segmenter = new Intl.Segmenter('zh-CN', {granularity:'grapheme'});
const round = (x: number) => Math.round(x * 1024) / 1024;
const latin = /^[A-Za-z0-9_.+%/-]$/;
const within = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;

export function validateText(s: TextSource) {
  if (!s || Object.keys(s).sort().join() !== 'align,color,fontHash,height,lineHeight,size,text,tracking,width' ||
      typeof s.text !== 'string' || s.text.length > 10000 || /[\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f]/u.test(s.text) ||
      typeof s.fontHash !== 'string' || !/^[a-f0-9]{64}$/.test(s.fontHash) ||
      !within(s.size, 0.1, 4096) || !within(s.lineHeight, 0.1, 16384) ||
      !within(s.tracking, -s.size / 2, s.size * 4) ||
      !within(s.width, 0.1, 1000000) || !within(s.height, 0.1, 1000000) ||
      !['left','center','right'].includes(s.align) || typeof s.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(s.color))
    throw Error('INVALID_TEXT');
}

export function layoutText(source: TextSource, font: TextFont): TextPayload {
  validateText(source);
  if (source.fontHash !== font.pin.sha256) throw Error('FONT_HASH_MISMATCH');
  const {text, size, tracking, width, height, lineHeight, align} = source;
  const scale = size / font.units;
  const lines: TextLine[] = [], issues: TextIssue[] = [];
  const baseline = (lineHeight + (font.ascent + font.descent) * scale) / 2;
  const clusters = Array.from(segmenter.segment(text), ({segment, index:start}) => {
    const end = start + segment.length;
    const newline = /^[\r\n]+$/.test(segment);
    const normalized = segment.normalize('NFC');
    const simple = [...normalized].length === 1;
    const glyph = font.glyph(simple && !newline ? normalized.codePointAt(0)! : 0x20);
    const id = simple && !newline ? glyph.id : 0;
    if (!id && !newline) issues.push({code:simple ? 'MISSING_GLYPH' : 'UNSUPPORTED_CLUSTER', start, end});
    const advance = round(id ? glyph.advance * scale : size);
    return {start, end, segment, advance, id, ink:id ? glyph.ink : undefined, newline};
  });

  let first = 0, used = 0;
  function flush(limit: number) {
    const start = clusters[first]?.start ?? text.length;
    const end = clusters[limit]?.start ?? text.length;
    const y = round(lines.length * lineHeight + baseline);
    const glyphs: TextGlyph[] = [];
    let x = align === 'left' ? 0 : round((width - used) / (align === 'center' ? 2 : 1));
    let clipped = used > width || (lines.length + 1) * lineHeight > height;
    for (let i = first; i < limit; i++) {
      const c = clusters[i]!;
      glyphs.push({start:c.start, end:c.end, id:c.id, x, advance:c.advance});
      if (c.ink) {
        const [left,bottom,right,top] = c.ink;
        if (x + left * scale < 0 || x + right * scale > width ||
            y - top * scale < 0 || y - bottom * scale > height) clipped = true;
      }
      x = round(x + c.advance + tracking);
    }
    if (clipped) issues.push({code:'CLIPPED', start, end});
    if (end > start && (/^[，。！？、）》」；：]/.test(text[start]!) || /[（《「]/.test(text[end-1]!)))
      issues.push({code:'PUNCTUATION', start, end});
    lines.push({start, end, baseline:y, width:used, glyphs});
    first = limit;
    used = 0;
  }

  // Keep ordinary model numbers intact. Overwide runs break only at grapheme boundaries.
  for (let i = 0; i < clusters.length;) {
    const c = clusters[i]!;
    if (c.newline) {
      flush(i);
      first = ++i;
      continue;
    }
    let end = i + 1, run = c.advance;
    if (latin.test(c.segment)) {
      while (end < clusters.length && latin.test(clusters[end]!.segment))
        run = round(run + tracking + clusters[end++]!.advance);
    }
    if (i > first && round(used + tracking + run) > width) flush(i);
    if (run > width && end > i + 1)
      issues.push({code:'WORD_SPLIT', start:c.start, end:clusters[end-1]!.end});
    for (; i < end; i++) {
      const advance = clusters[i]!.advance;
      if (i > first && round(used + tracking + advance) > width) flush(i);
      used = i === first ? advance : round(used + tracking + advance);
    }
  }
  flush(clusters.length);
  return {format:'kw37.text.1', source:{...source}, font:{...font.pin}, lines, issues};
}

export function textRef(payload: TextPayload) {
  return sha256Hex(canonicalJson(payload));
}

// Always reconstruct before rendering a persisted payload, including its font license pin.
export function reopenText(value: unknown, ref: string, fonts: readonly TextFont[]): TextPayload {
  const data = value as TextPayload;
  if (data?.format !== 'kw37.text.1') throw Error('INVALID_TEXT');
  validateText(data.source);
  const font = fonts.find(f => f.pin.sha256 === data.source.fontHash);
  if (!font) throw Error('MISSING_FONT');
  const rebuilt = layoutText(data.source, font);
  if (textRef(rebuilt) !== ref || canonicalJson(rebuilt) !== canonicalJson(data)) throw Error('RECHECK_REQUIRED');
  return rebuilt;
}

export function paintText(ctx: CanvasRenderingContext2D, payload: TextPayload, font: TextFont) {
  if (canonicalJson(payload.font) !== canonicalJson(font.pin)) throw Error('FONT_HASH_MISMATCH');
  requireTextFont(font);
  const s = payload.source;
  ctx.save();
  try {
    const clip = new Path2D();
    clip.rect(0, 0, s.width, s.height);
    ctx.clip(clip);
    ctx.font = s.size + 'px ' + font.family;
    ctx.textBaseline = 'alphabetic';
    ctx.textRendering = 'geometricPrecision';
    ctx.textAlign = 'left';
    ctx.direction = 'ltr';
    ctx.letterSpacing = ctx.wordSpacing = '0px';
    ctx.fillStyle = s.color;
    ctx.strokeStyle = '#a72843';
    for (const line of payload.lines) for (const g of line.glyphs) {
      if (g.id) ctx.fillText(s.text.slice(g.start,g.end).normalize('NFC'), g.x, line.baseline);
      else ctx.strokeRect(g.x + s.size * .1, line.baseline - s.size * .8, s.size * .8, s.size * .8);
    }
  } finally {
    ctx.restore();
  }
}
