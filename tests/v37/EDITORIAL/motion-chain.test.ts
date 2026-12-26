import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {describe, expect, it} from 'vitest';
import {
  createDeterministicMotionChain as create, type AttentionIntent, type MotionChainState,
} from '../../../packages/live2d-runtime/src/motion-chain.js';

const dt = 1/120;
const still = () => create({idleEnabled: false});
const look = (targetX: number, targetY = 0): AttentionIntent => ({targetX, targetY, pointerInside: true});
const leave: AttentionIntent = {targetX: 0, targetY: 0, pointerInside: false};
const camera = {...look(-.7, .4), pointerInside: false, cameraActive: true};

describe('G4 deterministic motion chain', () => {
  it('keeps all modes continuous on exit, holds for 30 ticks and returns over 60 ticks', () => {
    const c = still();
    c.setIntent(look(.9, -.5));
    const before = c.step(1);
    expect(before.angleX).toBeGreaterThan(.84);
    expect(before.headVelX).toBeGreaterThan(0);
    c.setIntent(leave);
    expect(c.snapshot()).toStrictEqual(before);
    const first = c.step(1/60);
    const delta = Math.abs(first.angleX - before.angleX);
    expect(delta).toBeLessThan(.02);
    for (let i = 3; i <= 90; i++) {
      c.setIntent(leave); // repeated events must not restart the dwell
      const s = c.step(dt);
      const q = Math.max(0, (i - 30)/60);
      const weight = 1 - 10*q**3 + 15*q**4 - 6*q**5;
      expect(s.worldAimX).toBeCloseTo(.9*weight, 13);
      expect(s.worldAimY).toBeCloseTo(-.5*weight, 13);
    }
    let prev = c.snapshot();
    for (let i = 0; i < 84; i++) {
      const s = c.step(dt);
      expect(s.angleX).toBeGreaterThan(0);
      expect(s.angleX).toBeLessThan(prev.angleX);
      prev = s;
    }
    expect(prev.worldAimX).toBe(0);
    expect(Math.abs(prev.eyeWorldX)).toBeLessThan(1e-7);
    expect(prev.angleX).toBeLessThan(.02);
    console.info('G4 normalized yaw, first-frame delta / at dwell + 1.2s', delta, prev.angleX);
  });

  it('preserves moving velocities exactly across exit, re-entry and camera handoff', () => {
    const c = still();
    c.setIntent(look(.9, -.8));
    const moving = c.step(.1);
    expect([moving.eyeVelX, moving.headVelX, moving.bodyVelX].every(v => v > 0)).toBe(true);
    c.setIntent(leave);
    expect(c.snapshot()).toStrictEqual(moving);
    const returning = c.step(.55);
    expect(returning.headVelX).toBeLessThan(0);
    c.setIntent(look(.6));
    expect(c.snapshot()).toStrictEqual(returning);
    expect(c.step(dt).headVelX).toBeLessThan(0);
    c.setIntent(camera);
    expect(c.step(1).worldAimX).toBe(-.7);
    c.setIntent(leave);
    expect(c.step(.25).worldAimX).toBe(-.7);
  });

  it('measures 63% crossing ticks against independent steady-state targets', () => {
    const c = still();
    c.setIntent(look(.85));
    const rows = Array.from({length: 480}, () => c.step(dt));
    const head = .85 - .16*.35;
    function crossing(key: keyof MotionChainState, target: number) {
      expect(rows.at(-1)![key]).toBeCloseTo(target, 4);
      const at = rows.findIndex(s => s[key] >= .63*target);
      expect(at).toBeGreaterThanOrEqual(0);
      return at + 1;
    }
    const eye = crossing('eyeWorldX', .85), yaw = crossing('angleX', head);
    const body = crossing('bodyAngleX', .18*head), hair = crossing('hairAngleX', head);
    console.info('G4 63% response ticks at 120 Hz', {eye, yaw, body, hair});
    expect(eye).toBeLessThan(yaw);
    expect(yaw).toBeLessThan(body);
    expect(body).toBeLessThan(hair);
    // Inertial deflection before following the head, independent of the body mode.
    expect(rows[0]!.hairAngleX).toBeLessThan(0);
    expect(rows[0]!.earringAngleRad).toBeLessThan(0);
  });

  it('matches the closed-form eye and head transients, inverse gaze and 3-axis acceleration', () => {
    const c = still();
    c.setIntent(look(.8, -.6));
    const wd = 24*Math.sqrt(1 - .95**2), d = .95*24;
    let prev = c.snapshot();
    for (let i = 1; i <= 60; i++) {
      const t = i*dt, s = c.step(dt);
      const eye = 1 - Math.exp(-d*t)*(Math.cos(wd*t) + d*Math.sin(wd*t)/wd);
      expect(s.eyeWorldX).toBeCloseTo(.8*eye, 12);
      expect(s.angleX).toBeCloseTo(.744*(1 - (1 + 9.5*t)*Math.exp(-9.5*t)), 12);
      expect(s.eyeBallX + .68*s.angleX).toBeCloseTo(s.eyeWorldX, 12);
      expect(s.eyeBallY + .62*s.angleY).toBeCloseTo(s.eyeWorldY, 12);
      for (const k of ['X','Y','Z'] as const) {
        const accel = (s[`headVel${k}`] - prev[`headVel${k}`])/dt;
        expect(s[`headAccel${k}`]).toBeCloseTo(80*Math.tanh(accel/80), 11);
      }
      prev = s;
    }
    const s = c.step(4);
    expect(s.bodyAngleY).toBeCloseTo(.12*s.angleY, 6);
    expect(s.bodyAngleZ).toBeCloseTo(.10*s.angleZ, 6);
    c.setIntent(look(0));
    const back = c.step(.25);
    expect(back.angleX).toBeCloseTo((s.angleX + (s.headVelX + 6*s.angleX)*.25)*Math.exp(-1.5), 12);
  });

  it('ignores brief small looks and follows persistent ones without chattering', () => {
    const c = still();
    c.setIntent(look(.12));
    const brief = c.step(17*dt);
    expect(brief.eyeWorldX).toBeGreaterThan(.09);
    expect(brief.angleX).toBe(0);
    c.setIntent(look(-.12));
    expect(c.step(17*dt).angleX).toBe(0);
    expect(c.step(dt).angleX).toBeLessThan(0);
    expect(c.step(2).angleX).toBeCloseTo(-.064, 6);
  });

  it('keeps the deadzone active during dwell, just as if the pointer were stationary', () => {
    const held = still(), exited = still();
    for (const c of [held, exited]) {
      c.setIntent(look(.12, .8));
      c.step(3*dt);
    }
    exited.setIntent(leave);
    for (let i = 0; i < 30; i++) expect(exited.step(dt)).toStrictEqual(held.step(dt));
  });

  it('replays 3 s of input at 30/60/144 Hz and keeps the fractional tick across frames', () => {
    function run(fps: number) {
      const c = create({idleSeed: 17});
      for (const event of [look(.85), leave, camera, look(.1), look(-.95, .3), leave]) {
        c.setIntent(event);
        for (let frame = 0; frame < fps/2; frame++) c.step(1/fps);
      }
      expect(c.snapshot().tick).toBe(360);
      return c.snapshot();
    }
    expect(run(30)).toStrictEqual(run(60));
    expect(run(144)).toStrictEqual(run(60));
    const c = still();
    expect(c.step(dt/2).tick).toBe(0);
    expect(c.step(dt/2).tick).toBe(1);
    for (const bad of [0, -1, NaN, Infinity, Number.MAX_VALUE]) expect(c.step(bad).tick).toBe(1);
    expect(() => create({fixedDtSec: 1/60})).toThrow();
  });

  it('replays seeded idle bit-exactly, including asymmetric blinks and small eye-only glances', () => {
    const c = create({idleSeed: 42});
    const trace = (chain: ReturnType<typeof create>) =>
      Array.from({length: 120*16}, () => chain.step(dt));
    const frames = trace(c);
    expect(trace(create({idleSeed: 42}))).toStrictEqual(frames);
    c.step(dt/2);
    c.reset();
    expect(trace(c)).toStrictEqual(frames);
    c.reset(43);
    expect(c.step(2).eyeWorldX).not.toBe(frames[239]!.eyeWorldX);
    const blinks = frames.filter((s, i) => s.eyeLOpen < 1 && frames[i-1]?.eyeLOpen === 1);
    expect(blinks.length).toBeGreaterThanOrEqual(2);
    let last = 0;
    for (const start of blinks) {
      const t = start.tick - 1;
      expect(t - last).toBeGreaterThanOrEqual(312);
      expect(t - last).toBeLessThanOrEqual(696);
      last = t;
      if (t + 26 > frames.length) continue;
      expect(frames[t + 7]!.eyeLOpen).toBeLessThan(.001);
      expect(frames[t + 15]!.eyeLOpen).toBeLessThan(.5);
      expect(frames[t + 25]!.eyeLOpen).toBe(1);
    }
    expect(frames.every(s => s.angleX === 0 && s.angleY === 0 && s.eyeLOpen === s.eyeROpen)).toBe(true);
    expect(Math.max(...frames.map(s => s.posY))).toBeGreaterThan(.02);
    const amplitude = Math.max(...frames.map(s => Math.hypot(s.eyeWorldX, s.eyeWorldY)));
    expect(amplitude).toBeGreaterThan(.02);
    expect(amplitude).toBeLessThan(.051);
    expect(still().step(12)).toStrictEqual({...still().snapshot(), tick: 1440});
  });
});

it('compiles the C++20 mirror and compares every state field per 120 Hz tick', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kw37-chain-cpp-'));
  const c = create({idleSeed: 42});
  const keys = Object.keys(c.snapshot()) as (keyof MotionChainState)[];
  const events = [look(.85, -.7), leave, camera, look(.1), look(-.4, .8), leave];
  const rows: MotionChainState[] = [];
  const input: string[] = [];
  for (let i = 0; i < 1200; i++) {
    const e = events[Math.floor(i/100)] ?? leave;
    c.setIntent(e);
    input.push([e.targetX, e.targetY, Number(e.pointerInside), Number(!!e.cameraActive)].join(' '));
    rows.push(c.step(dt));
  }
  try {
    copyFileSync('native/kaiwu-motion-engine/src/motion_chain.hpp', join(dir, 'motion_chain.hpp'));
    writeFileSync(join(dir, 'probe.cpp'), `
#include "motion_chain.hpp"
#include <iostream>
#include <iomanip>
int main() {
    DeterministicMotionChain chain;
    chain.reset(42);
    AttentionIntent e;
    std::cout << std::setprecision(17);
    while (std::cin >> e.targetX >> e.targetY >> e.pointerInside >> e.cameraActive) {
        chain.setIntent(e);
        const auto s = chain.step(1./120);
        std::cout << ${keys.map(k => 's.' + k).join(" << ' ' << ")} << '\\n';
    }
}`);
    const options = {cwd: dir, windowsHide: true};
    if (process.platform === 'win32') {
      const vc = process.env.VS_VCVARS64 ?? join(process.env['ProgramFiles(x86)']!,
        'Microsoft Visual Studio/2022/BuildTools/VC/Auxiliary/Build/vcvars64.bat');
      writeFileSync(join(dir, 'build.cmd'), [
        '@echo off', 'call "%VC_SETUP%" >nul || exit /b 1',
        'cl /nologo /std:c++20 /EHsc /W4 /O2 /utf-8 probe.cpp',
      ].join('\r\n'));
      execFileSync('cmd.exe', ['/d', '/c', 'build.cmd'], {...options, env: {...process.env, VC_SETUP: vc}});
    } else {
      execFileSync(process.env.CXX || 'c++', ['-std=c++20', 'probe.cpp', '-o', 'probe'], options);
    }
    const output = execFileSync(join(dir, process.platform === 'win32' ? 'probe.exe' : 'probe'), [], {
      ...options, input: input.join('\n'), encoding: 'utf8', maxBuffer: 4*1024*1024,
    }).trim().split(/\r?\n/);
    expect(output.length).toBe(rows.length);
    let max = 0, where = '';
    output.forEach((line, i) => {
      const native = line.split(' ').map(Number);
      if (native.length !== keys.length) throw new Error('Unexpected C++ state width');
      keys.forEach((key, j) => {
        const error = Math.abs(native[j]! - rows[i]![key]);
        if (!Number.isFinite(error)) throw new Error(`Invalid ${key} at tick ${i + 1}`);
        if (error > max) { max = error; where = `${key} tick ${i + 1}`; }
      });
    });
    console.info('C++20 vs TS', {ticks: rows.length, fields: keys.length, max, where});
    expect(max, where).toBeLessThan(1e-6);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}, 15_000);
