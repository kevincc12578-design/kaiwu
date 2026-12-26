export function check(ok: unknown, code = 'INVALID_SVG'): asserts ok {
  if (!ok) throw Error(code);
}

const ns = 'http://www.w3.org/2000/svg';
const xlink = 'http://www.w3.org/1999/xlink';
const dataImage = /^data:image\/(png|jpeg);base64,([a-z0-9+/=\s]+)$/i;
export function embedded(element: Element) {
  const value = element.getAttribute('href') ?? element.getAttributeNS(xlink,'href') ?? '';
  const match = dataImage.exec(value);
  check(match, 'UNSAFE_SVG');
  const base64 = match[2]!.replace(/\s/g,'');
  let raw: string;
  try { raw = atob(base64); } catch { throw Error('INVALID_IMAGE'); }
  check(btoa(raw) === base64, 'INVALID_IMAGE');
  return {mime:'image/' + match[1]!.toLowerCase(), bytes:Uint8Array.from(raw,c=>c.charCodeAt(0))};
}

// Inspect even ignored branches. Never insert the XML, styles or URL values into a live document.
export function parseSvg(bytes: Uint8Array) {
  check(bytes.length <= 12 << 20, 'SIZE_LIMIT');
  const raw = new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  check(!/<!DOCTYPE|<!ENTITY|<\?(?!xml\s)/i.test(raw),'UNSAFE_SVG');
  const xml = new DOMParser().parseFromString(raw,'application/xml');
  const root = xml.documentElement;
  check(root.namespaceURI === ns && root.localName === 'svg' && !xml.querySelector('parsererror'));
  let count = 0;
  function scan(el: Element, depth: number) {
    check(++count <= 2048 && depth <= 32 && el.attributes.length <= 64,'SIZE_LIMIT');
    check(el.namespaceURI === ns && !/^(script|style|foreignObject|set|animate.*|discard|handler|iframe|audio|video)$/i.test(el.localName),'UNSAFE_SVG');
    let href = false;
    for (const attr of el.attributes) {
      const {namespaceURI,localName,value} = attr;
      if (namespaceURI === 'http://www.w3.org/2000/xmlns/') continue;
      if (localName === 'href') {
        check(!href && el.localName === 'image' && (!namespaceURI || namespaceURI === xlink) &&
          dataImage.test(value),'UNSAFE_SVG');
        href = true;
        continue;
      }
      check(!namespaceURI && !/^(on.*|src|base|href|action)$/i.test(localName) &&
        !/url\s*\(|[\\@]|\/\*|(?:https?|javascript|data|file):|\/\//i.test(value),'UNSAFE_SVG');
      check(value.length <= 65536,'SIZE_LIMIT');
    }
    for (const child of el.children) scan(child,depth+1);
  }
  scan(root,0);
  return root;
}

const number = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;
export function scalar(value: string) {
  const s = value.trim().replace(/px$/,'');
  check(number.test(s) && Math.abs(Number(s)) <= 1e6);
  return Number(s);
}
export function positive(n:number) {
  check(n > 0 && n <= 16384,'INVALID_SIZE');
  return n;
}
function list(s:string) {
  return s.trim().split(/\s*,\s*|\s+/).map(scalar);
}

export function transform(value:string) {
  let m = new DOMMatrix();
  let rest = value.trim(), count = 0;
  while (rest) {
    const match = /^([a-zA-Z]+)\s*\(([^()]*)\)/.exec(rest);
    check(match && ++count <= 32,'INVALID_TRANSFORM');
    const args = list(match[2]!);
    const [x,y,z] = args as [number,number,number];
    const n = args.length;
    switch (match[1]) {
      case 'matrix': check(n===6); m = m.multiply(new DOMMatrix(args)); break;
      case 'translate': check(n<=2); m = m.translate(x,y ?? 0); break;
      case 'scale': check(n<=2); m = m.scale(x,y ?? x); break;
      case 'rotate':
        check(n===1 || n===3);
        m = n===1 ? m.rotate(x) : m.translate(y,z).rotate(x).translate(-y,-z);
        break;
      case 'skewX': check(n===1); m = m.skewX(x); break;
      case 'skewY': check(n===1); m = m.skewY(x); break;
      default: throw Error('INVALID_TRANSFORM');
    }
    rest = rest.slice(match[0].length).trimStart().replace(/^,(?=.)/,'').trimStart();
  }
  return m;
}

export function frame(root:Element) {
  const vb = root.getAttribute('viewBox');
  const box = vb === null ? undefined : list(vb);
  check(!box || box.length===4);
  const width = positive(scalar(root.getAttribute('width') ?? String(box?.[2])));
  const height = positive(scalar(root.getAttribute('height') ?? String(box?.[3])));
  let m = new DOMMatrix();
  if (box) {
    const sx = width/positive(box[2]!), sy = height/positive(box[3]!);
    const mode = root.getAttribute('preserveAspectRatio') ?? 'xMidYMid meet';
    check(['none','xMidYMid','xMidYMid meet'].includes(mode),'UNSUPPORTED_ASPECT');
    const s = Math.min(sx,sy);
    m = mode==='none' ? m.scale(sx,sy) :
      m.translate((width-box[2]!*s)/2,(height-box[3]!*s)/2).scale(s);
    m = m.translate(-box[0]!,-box[1]!);
  }
  return {m,width,height};
}

export function matrix(m:DOMMatrix):[number,number,number,number,number,number] {
  check([m.a,m.b,m.c,m.d,m.e,m.f].every(n=>Math.abs(n)<=1e8) &&
    Math.abs(m.a*m.d-m.b*m.c)>1e-12,'INVALID_TRANSFORM');
  return [m.a,m.b,m.c,m.d,m.e,m.f];
}

export function color(value:string) {
  if (/^#[\da-f]{6}$/i.test(value)) return value;
  if (/^#[\da-f]{3}$/i.test(value)) return value.replace(/[\da-f]/gi,c=>c+c);
  if (value==='none') return value;
  if (value==='black') return '#000000';
  if (value==='white') return '#ffffff';
  throw Error('UNSUPPORTED_COLOR');
}
