import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { EDITH_CHANNELS, type EdithChannelKey } from './edith-data.js';

const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const GATE_PHASE = .54;
const ROUTE_COUNT = EDITH_CHANNELS.length;
const ANOMALY_ROUTE = EDITH_CHANNELS.findIndex(channel => channel.key === 'sabotage');

interface FlowOptions {
  live: boolean;
  still: boolean;
  lowGpu: boolean;
  spectrum: string;
  active: readonly EdithChannelKey[];
  incident?: string;
}
interface Route {
  inlet: Path2D;
  outlet: Path2D;
  currents: Path2D;
  ink: string;
}
interface Field {
  width: number;
  height: number;
  gateX: number;
  gateY: number[];
  arrivalX: number;
  arrivalY: number[];
  routes: Route[];
  muted: string;
}
interface Particle {
  origin: number;
  seed: number;
  speed: number;
  spread: number;
  size: number;
}

function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function inletY(field: Field, origin: number, t: number, spread: number) {
  const taper = 1 - t;
  return field.gateY[origin]! + field.height * (.11 * spread * taper * taper + .014 * Math.sin(t * 5.8 + origin * .83) * taper);
}

function outletY(field: Field, origin: number, route: number, t: number, spread: number) {
  const smooth = t * t * (3 - 2 * t);
  const start = field.gateY[origin]!, end = field.arrivalY[route]!;
  return start + (end - start) * smooth + spread * field.height * .28 * t * (1 - t);
}

function outletX(field: Field, t: number) {
  const rest = 1 - t;
  return field.gateX + (field.arrivalX - field.gateX) * t * (1.2 * rest * rest + 1.92 * rest * t + t * t);
}

function plateGeometry(canvas: HTMLCanvasElement, stage: HTMLElement) {
  const bounds = canvas.getBoundingClientRect();
  const gates = Array.from(stage.querySelectorAll<HTMLElement>('[data-ed-gate]'));
  const cards = stage.querySelector('.ed-channel-grid')!.getBoundingClientRect();
  const split = cards.left >= bounds.right - 2;
  const gateY = gates.map(gate => {
    const rect = gate.getBoundingClientRect();
    return rect.top - bounds.top + rect.height / 2;
  });
  const firstGate = gates[0]!.getBoundingClientRect();
  const gap = 6;
  const rowPitch = (cards.height + gap) / ROUTE_COUNT;
  const arrivalY = gateY.map((y, i) => split ? cards.top - bounds.top + rowPitch * (i + .5) - gap / 2 : y);
  return { width: bounds.width, height: bounds.height,
    gateX: firstGate.left - bounds.left + firstGate.width / 2, gateY,
    arrivalX: Math.max(1,bounds.width - 9), arrivalY };
}

function buildField(geometry: ReturnType<typeof plateGeometry>, style: CSSStyleDeclaration): Field {
  const field: Field = { ...geometry, routes: [], muted: style.getPropertyValue('--ed-muted').trim() };
  const random = seededRandom(0xed170037);
  const inletSteps = Math.max(14, Math.round(field.gateX / 5.8));
  const outletSteps = Math.max(16, Math.round((field.arrivalX - field.gateX) / 5.8));
  EDITH_CHANNELS.forEach((channel, route) => {
    const inlet = new Path2D(), outlet = new Path2D(), currents = new Path2D();
    for (let step = 0; step < inletSteps; step++) {
      for (let strand = 0; strand < 5; strand++) {
        const t = (step + random()) / inletSteps;
        const origin = (route * 3 + strand * 5) % ROUTE_COUNT;
        const size = .72 + random() * 1.14;
        inlet.rect(t * field.gateX, inletY(field, origin, t, random() * 2 - 1), size, size * .76);
      }
    }
    for (let origin = 0; origin < ROUTE_COUNT; origin++) {
      const start = field.gateY[origin]!, end = field.arrivalY[route]!, span = field.arrivalX - field.gateX;
      currents.moveTo(field.gateX,start);
      currents.bezierCurveTo(field.gateX + span * .4,start,field.gateX + span * .64,end,field.arrivalX,end);
      for (let step = 0; step < outletSteps; step++) {
        const t = (step + random()) / outletSteps;
        const x = outletX(field,t), y = outletY(field,origin,route,t,random() * 2 - 1);
        const size = .85 + random() * 1.4;
        outlet.rect(x,y,size,size * .75);
        if (random() > .5) outlet.rect(x - 2,y + (random() - .5) * 9,size * .63,size * .5);
      }
    }
    const ink = style.getPropertyValue(channel.toneVar.slice(4,-1)).trim();
    field.routes.push({ inlet, outlet, currents, ink });
  });
  return field;
}

function paintParticle(context: CanvasRenderingContext2D, field: Field, particle: Particle, route: number, phase: number, scale: number) {
  if (phase < 0) return;
  const incoming = phase < GATE_PHASE;
  const t = incoming ? phase / GATE_PHASE : (phase - GATE_PHASE) / (1 - GATE_PHASE);
  const x = incoming ? t * field.gateX : outletX(field,t);
  const y = incoming ? inletY(field,particle.origin,t,particle.spread) : outletY(field,particle.origin,route,t,particle.spread);
  const size = particle.size * scale;
  context.fillRect(x - size / 2,y - size / 3,size,size * .73);
}

function mountFlow(canvas: HTMLCanvasElement, options: FlowOptions, onReplay: () => void) {
  const context = canvas.getContext('2d');
  const stage = canvas.closest<HTMLElement>('.ed-stage')!;
  const channels = stage.querySelector<HTMLElement>('.ed-channel-grid')!;
  const random = seededRandom(0xed170031);
  const particles = EDITH_CHANNELS.map((_, route) => Array.from({ length: 54 }, (_, index): Particle => ({
    origin: (index * 5 + route * 3) % ROUTE_COUNT, seed: (index + random()) / 54,
    speed: .10 + random() * .14, spread: random() * 2 - 1, size: 1.05 + random() * 1.7,
  })));
  let settings = options;
  let key = '', field: Field | undefined;
  let frame = 0, previous = 0, elapsed = 0, replay = 0, anomalyAge = -1;

  const running = () => settings.live && !settings.still && !document.hidden;

  function paint() {
    if (!field || !context) return;
    const plate = field;
    context.clearRect(0,0,plate.width,plate.height);
    plate.routes.forEach(({ inlet, outlet, currents, ink }, route) => {
      const level = settings.active.includes(EDITH_CHANNELS[route]!.key) ? 1 : .13;
      context.fillStyle = plate.muted;
      context.globalAlpha = .30 * level;
      context.fill(inlet);
      context.strokeStyle = ink;
      context.lineWidth = 1;
      context.globalAlpha = .091 * level;
      context.stroke(currents);
      context.fillStyle = ink;
      context.globalAlpha = .28 * level;
      context.fill(outlet);
      const routeParticles = particles[route]!;
      const limit = settings.lowGpu ? 24 : routeParticles.length;
      for (let index = 0; index < limit; index++) {
        const particle = routeParticles[index]!;
        const phase = (particle.seed + elapsed * particle.speed) % 1;
        context.globalAlpha = .25 * level;
        paintParticle(context,plate,particle,route,phase - .010,.84);
        context.globalAlpha = .86 * level;
        paintParticle(context,plate,particle,route,phase,1);
      }
      const y = plate.arrivalY[route]!;
      context.globalAlpha = .76 * level;
      context.fillRect(plate.arrivalX - 1,y - 1,2,2);
      context.globalAlpha = .31 * level;
      context.beginPath();
      context.arc(plate.arrivalX,y,3.3,0,Math.PI * 2);
      context.stroke();
    });
    if (anomalyAge >= 0 && anomalyAge < 1.8) {
      const ink = plate.routes[ANOMALY_ROUTE]!.ink;
      const phase = anomalyAge / 1.1;
      if (phase <= 1) {
        const pulse = { origin: 1, spread: .21, size: 4, seed: 0, speed: 0 };
        context.fillStyle = ink;
        for (let tail = 8; tail >= 0; tail--) {
          context.globalAlpha = 1 - tail * .10;
          paintParticle(context,plate,pulse,ANOMALY_ROUTE,phase - tail * .017,1.6 - tail * .12);
        }
      } else {
        context.strokeStyle = ink;
        context.globalAlpha = 1 - (anomalyAge - 1.1) / .7;
        context.beginPath();
        context.arc(plate.arrivalX,plate.arrivalY[ANOMALY_ROUTE]!,5 + (anomalyAge - 1.1) * 25,0,Math.PI * 2);
        context.stroke();
      }
    }
    context.globalAlpha = 1;
  }

  function measure(force = false) {
    if (!context) return;
    const geometry = plateGeometry(canvas,stage);
    if (!geometry.width || !geometry.height) return;
    const ratio = settings.lowGpu ? 1 : Math.min(2,window.devicePixelRatio || 1);
    const next = [geometry.width,geometry.height,geometry.gateX,geometry.arrivalX,...geometry.gateY,...geometry.arrivalY,ratio].join(',');
    if (next === key && !force) return;
    if (next !== key) {
      key = next;
      canvas.width = Math.round(geometry.width * ratio);
      canvas.height = Math.round(geometry.height * ratio);
      context.setTransform(canvas.width / geometry.width,0,0,canvas.height / geometry.height,0,0);
    }
    field = buildField(geometry,getComputedStyle(canvas));
    if (!document.hidden) paint();
  }

  function tick(now: number) {
    frame = 0;
    if (!running()) return;
    const delta = previous ? Math.min(.05,(now - previous) / 1000) : 0;
    previous = now;
    elapsed += delta;
    replay += delta;
    if (anomalyAge >= 0) anomalyAge += delta;
    paint();
    if (replay >= .9) {
      replay -= .9;
      onReplay();
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    if (running()) {
      if (!frame) frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
      frame = previous = 0;
    }
  }
  const resize = new ResizeObserver(() => measure());
  resize.observe(canvas);
  resize.observe(channels);
  const root = document.documentElement;
  const palette = new MutationObserver(() => measure(true));
  palette.observe(root,{ attributes:true,attributeFilter:['data-theme','data-palette'] });
  function colorSettled(event: TransitionEvent) {
    if (event.target === root && event.propertyName === '--ed-bg') measure(true);
  }
  root.addEventListener('transitionend',colorSettled);
  document.addEventListener('visibilitychange',sync);
  measure();
  sync();
  return {
    update(next: FlowOptions) {
      const inkChanged = next.spectrum !== settings.spectrum || next.lowGpu !== settings.lowGpu;
      if (next.incident && next.incident !== settings.incident) anomalyAge = next.still || !next.live ? 1.3 : 0;
      const repaint = next.active !== settings.active || next.incident !== settings.incident;
      settings = next;
      if (inkChanged) measure(true);
      else if (repaint && !document.hidden) paint();
      sync();
    },
    dispose() {
      resize.disconnect();
      palette.disconnect();
      root.removeEventListener('transitionend',colorSettled);
      document.removeEventListener('visibilitychange',sync);
      cancelAnimationFrame(frame);
    },
  };
}

export function EdithFlowCanvas({ options, onReplay }: { options: FlowOptions; onReplay: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const flowRef = useRef<ReturnType<typeof mountFlow> | null>(null);
  const initialOptions = useRef(options);
  useLayout(() => {
    const flow = mountFlow(canvasRef.current!,initialOptions.current,onReplay);
    flowRef.current = flow;
    return () => { flow.dispose(); flowRef.current = null; };
  }, [onReplay]);
  useLayout(() => { flowRef.current?.update(options); }, [options]);
  return <canvas ref={canvasRef} className="ed-flow-canvas" data-eu-role="background_material" aria-hidden="true"/>;
}
