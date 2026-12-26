import { useLayoutEffect, useRef, useState } from 'react';
import {
  createHeadRigStage, evaluateHeadRigGeometry, createHeadRigPendulumSolver,
  createSeekablePhysics3Solver, HEADRIG_EXPRESSION_PRESETS, assertHeadRigProject,
  type Physics3Snapshot, type HeadRigPrimitive,
  createCameraHeadTracker, createDeterministicMotionChain, type AttentionIntent, type MotionChainState,
  buildStandaloneHeadRigHtml,
  exportHeadRigForCppEngine,
  type HeadRigStage,
  type CameraHeadTracker,
  type HeadRigProjectV1 as Project,
} from '@kaiwu/live2d-runtime';
import Toolbar from './HeadRigToolbar';

export default function HeadRigCanvas({
  project,
  cyber,
  change,
  attempt,
  save,
}: {
  project: Project;
  cyber: () => Project;
  change: (p: Project) => void;
  attempt: (fn: () => unknown) => void;
  save: (data: Blob | string, name: string, type?: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<HeadRigStage | null>(null);
  const camera = useRef<CameraHeadTracker | null>(null);
  const running = useRef(false);
  const [status, setStatus] = useState('off'),
    [backend, setBackend] = useState('');
  const [pose, setPose] = useState(project.defaultParams);
  const [linked, setLinked] = useState(true);
  const [damped, setDamped] = useState(true);
  const tracking = useRef(damped);
  useLayoutEffect(() => { tracking.current = damped }, [damped]);
  const intent = useRef<AttentionIntent>({ targetX: 0, targetY: 0, pointerInside: false });
  const link = useRef(linked);
  useLayoutEffect(() => { link.current = linked }, [linked]);
  const manual = useRef(pose);
  useLayoutEffect(() => {
    manual.current = pose;
    intent.current = {targetX:pose.angleX,targetY:pose.angleY,pointerInside:pose !== project.defaultParams};
  }, [pose, project]);
  function stop(state = 'off') {
    running.current = false;
    camera.current?.stop();
    camera.current = null;
    setStatus(state);
  }
  async function toggle() {
    if (camera.current) return stop();
    const t = (camera.current = createCameraHeadTracker());
    setStatus('pending');
    try {
      await t.start();
      if (camera.current === t) {
        running.current = true;
        setStatus('running');
      } else t.stop();
    } catch {
      if (camera.current === t) stop('error');
    }
  }
  useLayoutEffect(() => () => camera.current?.stop(), []);
  useLayoutEffect(() => {
    setBackend('');
    const node = canvas.current!;
    const solver = createSeekablePhysics3Solver();
    let chains: Physics3Snapshot['chains'] | undefined;
    let mesh: HeadRigPrimitive[] = [];
    const s = createHeadRigStage(node, project, { onBackendChange: setBackend }, (doc, p, state, measured) => {
      mesh = evaluateHeadRigGeometry(doc, p, state, measured);
      if (chains && !doc.layeredPack?.parts.mouth) for (const g of mesh) {
        const id = g.id.replace('bangsShadow-', '');
        const channel = id === 'tail-1' || id === 'lock-4' ? 'hairSideL' : id === 'tail1' || id === 'lock4' ? 'hairSideR' :
          id.startsWith('lock') ? 'hairFront' : g.texture;
        if (channel !== 'hairFront' && channel !== 'hairSideL' && channel !== 'hairSideR') continue;
        const links = chains[channel];
        g.points.forEach((point, i) => {
          const u = g.uv?.[i]?.[1] ?? (g.topology === 'fan' ? Number(i >= 2) : Math.floor(i / 2) / (g.points.length / 2 - 1));
          point[0] += links.reduce((sum, a, k) => sum + 80 * a * Math.max(0, u - k / links.length), 0);
        });
      }
      return mesh;
    }, createHeadRigPendulumSolver, HEADRIG_EXPRESSION_PRESETS, assertHeadRigProject);
    function draw(input: Project['defaultParams'], dt: number, motion?: MotionChainState) {
      const { angleX: x, angleY: y, angleZ: z } = input;
      // The surface itself contributes 3° of head tracking per 15° of body rotation.
      const p = link.current ? {
        ...input,
        bodyAngleX: input.bodyAngleX ?? .46 * x,
        bodyAngleY: input.bodyAngleY ?? .36 * y,
        bodyAngleZ: input.bodyAngleZ ?? .42 * z,
        posX: input.posX ?? .28 * x, posY: input.posY ?? .24 * y, posZ: input.posZ ?? .2 * y
      } : { ...input, bodyAngleX: -.2 * x, bodyAngleY: -.2 * y, bodyAngleZ: -.2 * z, posX: 0, posY: 0, posZ: 0 };
      const state = s.stepPhysics(dt, p);
      chains = undefined;
      if (link.current && project.pendulum.enabled) {
        const blink = 1 - Math.max(p.eyeLOpen, p.eyeROpen);
        chains = solver.stepRealtime(dt, { // Inertial offset in normalized angle units (a / omega²).
          headX: x - (motion?.headAccelX ?? 0) / 1600,
          headY: y - (motion?.headAccelY ?? 0) / 1600,
          headZ: z - (motion?.headAccelZ ?? 0) / 1600, blinkL: blink, blinkR: blink }).chains;
        if (motion) {
          state.earringAngleRad = motion.earringAngleRad;
          for (const [id, links] of Object.entries(chains)) {
            if (id.startsWith('hair')) chains[id as keyof typeof chains] = links.map((v,i) =>
              v + .12 * (motion.hairAngleX - x) * (i+1) / links.length);
          }
        }
        if (!project.layeredPack?.parts.mouth) state.earringAngleRad += ((chains.earringL.at(-1) ?? 0) + (chains.earringR.at(-1) ?? 0)) * .5;
        state.irisJellyX += chains.eyeJellyX[0] ?? 0;
        state.irisJellyY += chains.eyeJellyY[0] ?? 0;
      }
      if (chains && project.layeredPack?.parts.mouth) {
        // Pass secondary motion into the FFD lattice so occlusion and
        // forehead shadows follow the same strands as the rendered hair.
        Object.assign(state, { chains });
      }
      s.renderFrame(p, state);
    }
    let previousLink = link.current;
    let frame = 0,
      last = performance.now(),
      disposed = false;
    const chain = createDeterministicMotionChain({idleEnabled: !matchMedia('(prefers-reduced-motion: reduce)').matches});
    function advance(target: AttentionIntent, dt: number, base = manual.current) {
      chain.setIntent(target);
      const motion = chain.step(dt);
      const clamp = (v:number) => Math.max(-1, Math.min(1,v));
      const p = {...base, ...motion,
        angleZ: clamp(motion.angleZ + base.angleZ),
        eyeBallX: clamp(motion.eyeBallX + base.eyeBallX),
        eyeBallY: clamp(motion.eyeBallY + base.eyeBallY),
        eyeLOpen: base.eyeLOpen * motion.eyeLOpen, eyeROpen: base.eyeROpen * motion.eyeROpen};
      if (dt > 0) draw(p,dt,motion);
      return motion;
    }
    function tick(now: number) {
      if (previousLink !== link.current) { solver.reset(); previousLink = link.current; }
      const t = camera.current;
      let aim = intent.current;
      if (running.current && !t?.isRunning()) stop('error');
      if (t?.isRunning()) {
        try {
          const p = t.sample();
          aim = {targetX:p.x,targetY:p.y,pointerInside:false,cameraActive:true};
        } catch {
          stop('error');
        }
      }
      const dt=Math.max(0,Math.min(.05,(now-last)/1000));
      if (tracking.current) advance(aim,dt);
      else {
        chain.reset(); solver.reset(); s.resetPhysics(); chains=undefined;
        s.renderFrame(manual.current);
      }
      last = now;
      frame = requestAnimationFrame(tick);
    }
    attempt(async () => {
      await s.ready;
      if (!disposed) {
        stage.current = s;
        if (new URLSearchParams(location.search).has('rigQA')) {
          Object.assign(node, {
            ccsAnchors: project.ccsAnchors,
            stepMotionIntent: (target: AttentionIntent, dt: number, base = project.defaultParams) => {
              cancelAnimationFrame(frame);
              const state = advance(target,dt,base);
              return {state,mesh};
            },
            inspectApertures: s.inspectApertures,
            rigQA: (p: Project['defaultParams'], animate = false) => {
              cancelAnimationFrame(frame);
              if (animate) draw(p, 1 / 60);
              else { chain.reset(); solver.reset(); s.resetPhysics(); chains = undefined; s.renderFrame(p); }
              return mesh;
            }
          });
        }
        frame = requestAnimationFrame(tick);
      }
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      stage.current = null;
      Reflect.deleteProperty(node, 'rigQA');
      Reflect.deleteProperty(node, 'ccsAnchors');
      Reflect.deleteProperty(node, 'stepMotionIntent');
      Reflect.deleteProperty(node, 'inspectApertures');
      s.dispose();
    };
  }, [project]);
  function output(type: string) {
    if (!stage.current) throw Error('STAGE_NOT_READY');
    const p = { ...project, defaultParams: pose };
    if (type === 'cpp') return save(exportHeadRigForCppEngine(p), 'headrig.zip');
    if (type === 'html') return save(buildStandaloneHeadRigHtml(p), 'headrig.html', 'text/html');
    const uri = stage.current.renderAuditSheetDataUri();
    save(
      new Blob([Uint8Array.from(atob(uri.split(',')[1]!), (c) => c.charCodeAt(0))], { type: 'image/png' }),
      'headrig-audit.png',
    );
  }
  return (
    <div className="sm-layout hr-layout" data-preset={project.recipe.presetId}>
      <div className="sm-stage">
        <div className="ed-caption">
          <strong>{project.title}</strong>
          <span data-seed={project.recipe.seed}>{project.layeredPack
            ? project.width + ' × ' + project.height + '　/　' + project.fps + ' fps'
            : 'SEED　' + project.recipe.seed}</span>
          <span className="ed-backend" data-backend={backend}>
            {backend === 'webgl2' ? 'WebGL2' : backend ? 'Canvas2D 降级' : '加载中'}
          </span>
        </div>
        <div className="sm-space">
          <div
            className="sm-paper"
            style={{
              width: 'min(100cqw, ' + (100 * project.width) / project.height + 'cqh)',
              aspectRatio: project.width + '/' + project.height,
            }}
            onPointerMove={(e) => {
              const b = e.currentTarget.getBoundingClientRect();
              const clamp = (v: number) => Math.max(-1, Math.min(1, v));
              const w=project.layeredPack?.canvasWidth ?? 720, h=project.layeredPack?.canvasHeight ?? 720;
              const fit=Math.min(b.width/w,b.height/h);
              intent.current = {
                targetX: clamp((2*(e.clientX-b.left)-b.width)/(fit*w)),
                targetY: clamp((b.height-2*(e.clientY-b.top))/(fit*h)),
                pointerInside:true,
              };
            }}
            onPointerLeave={() => { intent.current = {targetX:0,targetY:0,pointerInside:false} }}
          >
            <canvas ref={canvas} />
          </div>
        </div>
        <div className="ed-caption">
          <span>CCS 统一曲面 · {damped ? "移出缓归" : "静态精调"}</span>
          <button data-action="toggle-camera" onClick={toggle}>
            {status === 'running' ? '关闭摄像头' : status === 'pending' ? '取消请求' : '本地摄像头 · One-Euro 防抖'}
          </button>
          {status === 'running' && (
            <button
              data-action="camera-center"
              onClick={() => {
                camera.current?.recenter();
                stage.current?.resetPhysics();
              }}
            >
              Center 校准
            </button>
          )}
          {status === 'error' && (
            <strong role="alert" className="sm-alert">
              CAMERA_UNAVAILABLE · 请检查摄像头权限
            </strong>
          )}
        </div>
      </div>
      <Toolbar {...{ project, cyber, change, pose, setPose, linked, setLinked, damped, setDamped, attempt, output }} />
    </div>
  );
}
