import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCameraHeadTracker } from '../../../packages/live2d-runtime/src/index.js';

function fixture() {
  const data = new Uint8ClampedArray(64*48*4);
  const frame = (x: number,y: number) => {
    data.fill(0);
    for (let j = 0; j < 48; j++) for (let i = 0; i < 64; i++) {
      if (((i-x)/8)**2+((j-y)/10)**2 <= 1) data.set([210,150,110,255],(j*64+i)*4);
    }
  };
  const tracks = [{stop:vi.fn(),readyState:'live'},{stop:vi.fn(),readyState:'live'}];
  const stream = {active:true,getTracks:() => tracks,getVideoTracks:() => [tracks[0]]} as unknown as MediaStream;
  const video = {srcObject:stream,readyState:4,paused:false,play:vi.fn(async () => {})} as unknown as HTMLVideoElement;
  const canvas = {width:0,height:0,getContext:() => ({canvas,drawImage:vi.fn(),getImageData:() => ({data})})};
  vi.stubGlobal('document',{createElement:(name: string) => name === 'video' ? video : canvas});
  return {frame,video,canvas,stream,tracks};
}
afterEach(() => vi.unstubAllGlobals());

describe('local head tracking', () => {
  it('mirrors moving skin ellipses, follows vertical motion, recenters and releases the canvas and tracks', async () => {
    const {frame,video,tracks,canvas} = fixture();
    const tracker = createCameraHeadTracker();
    await tracker.start(video);
    expect(tracker.isRunning()).toBe(true);
    expect([canvas.width,canvas.height]).toEqual([64,48]);
    frame(32,24);
    expect(tracker.sample()).toMatchObject({x:0,y:0,confidence:1});
    for (let i = 0; i < 12; i++) {
      frame(32+i,24-i);
      tracker.sample();
    }
    const left = tracker.sample();
    expect(left.x).toBeLessThan(-.3);
    expect(left.y).toBeGreaterThan(.4);
    frame(14,36);
    for (let i = 0; i < 12; i++) tracker.sample();
    const right = tracker.sample();
    expect(right.x).toBeGreaterThan(.7);
    expect(right.y).toBeLessThan(-.6);
    tracker.recenter();
    expect(tracker.sample()).toMatchObject({x:0,y:0});
    frame(-50,-50);
    expect(tracker.sample().confidence).toBe(0);
    tracker.stop();
    tracker.stop();
    expect(tracker.isRunning()).toBe(false);
    expect([canvas.width,canvas.height]).toEqual([0,0]);
    for (const t of tracks) expect(t.stop).toHaveBeenCalledOnce();
  });

  it('accepts an injected stream and stops all tracks on playback failure', async () => {
    const {video,stream,tracks} = fixture();
    const tracker = createCameraHeadTracker();
    await tracker.start(stream);
    expect(video.play).toHaveBeenCalledOnce();
    tracker.stop();
    expect(video.srcObject).toBeNull();
    vi.mocked(video.play).mockRejectedValueOnce(Error('decode failed'));
    await expect(tracker.start(stream)).rejects.toThrow('CAMERA_UNAVAILABLE: decode failed');
    for (const t of tracks) expect(t.stop).toHaveBeenCalledTimes(2);
    expect(tracker.isRunning()).toBe(false);
  });

  it('rejects missing hardware and denied permission and never requests audio', async () => {
    const tracker = createCameraHeadTracker();
    vi.stubGlobal('navigator',{});
    await expect(tracker.start()).rejects.toThrow('CAMERA_UNAVAILABLE:');
    const getUserMedia = vi.fn().mockRejectedValue(Error('Permission denied'));
    vi.stubGlobal('navigator',{mediaDevices:{getUserMedia}});
    await expect(tracker.start()).rejects.toThrow('CAMERA_UNAVAILABLE: Permission denied');
    expect(getUserMedia).toHaveBeenCalledWith({audio:false,
      video:{width:{ideal:320},height:{ideal:240},facingMode:'user'}});
    expect(tracker.isRunning()).toBe(false);
  });

  it('stops a late stream if cancelled during the permission prompt', async () => {
    const {stream,tracks} = fixture();
    vi.stubGlobal('navigator',{mediaDevices:{getUserMedia:async () => stream}});
    const tracker = createCameraHeadTracker();
    const pending = tracker.start();
    tracker.stop();
    await expect(pending).rejects.toThrow('CAMERA_UNAVAILABLE:');
    for (const t of tracks) expect(t.stop).toHaveBeenCalledOnce();
    expect(tracker.isRunning()).toBe(false);
  });
});
