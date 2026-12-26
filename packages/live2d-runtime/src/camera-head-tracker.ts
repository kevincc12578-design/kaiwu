import { createHeadTrackFilterBank } from './one-euro-filter.js';

export interface CameraHeadPose {
  x: number;
  y: number; // Positive is up. Convert to top-left UV when driving the stage.
  confidence: number;
  frameMs: number;
}

export interface CameraHeadTracker {
  start(videoOrStream?: HTMLVideoElement | MediaStream): Promise<void>;
  recenter(): void;
  sample(): CameraHeadPose;
  isRunning(): boolean;
  stop(): void;
}

export function createCameraHeadTracker(): CameraHeadTracker {
  const width = 64, height = 48;
  const previous = new Uint8Array(width*height);
  let video: HTMLVideoElement | undefined, stream: MediaStream | undefined;
  let ctx: CanvasRenderingContext2D | null = null;
  let generation = 0, haveFrame = false, ownedVideo = false;
  const filters = createHeadTrackFilterBank();
  let cx = 0, cy = 0, originX = 0, originY = 0, lastMs = 0;

  function stop() {
    ++generation;
    stream?.getTracks().forEach(track => track.stop());
    if (ownedVideo && video) video.srcObject = null;
    if (ctx) ctx.canvas.width = ctx.canvas.height = 0;
    video = stream = undefined;
    ctx = null;
    previous.fill(0);
    haveFrame = ownedVideo = false;
    cx = cy = 0;
    recenter();
  }

  async function start(source?: HTMLVideoElement | MediaStream) {
    stop();
    const token = generation;
    try {
      if (source && !('getTracks' in source)) {
        video = source;
        if (source.srcObject && 'getTracks' in source.srcObject) stream = source.srcObject;
      } else {
        if (!source && !globalThis.navigator?.mediaDevices?.getUserMedia) throw Error('mediaDevices unavailable');
        const acquired = source ?? await navigator.mediaDevices.getUserMedia({
          video:{width:{ideal:320},height:{ideal:240},facingMode:'user'}, audio:false,
        });
        // A permission prompt may resolve after Stop or a newer Start.
        if (token !== generation) {
          acquired.getTracks().forEach(track => track.stop());
          throw Error('start cancelled');
        }
        stream = acquired;
        video = document.createElement('video');
        ownedVideo = true;
        video.muted = video.playsInline = true;
        video.srcObject = stream;
      }
      if (stream && !stream.getVideoTracks().some(t => t.readyState !== 'ended')) throw Error('no live video track');
      if (ownedVideo || video.paused) await video.play();
      if (token !== generation) throw Error('start cancelled');
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      ctx = canvas.getContext('2d',{willReadFrequently:true,alpha:false});
      if (!ctx) throw Error('canvas unavailable');
    } catch (err) {
      if (token === generation) stop();
      throw Error('CAMERA_UNAVAILABLE: '+(err instanceof Error ? err.message : String(err)));
    }
  }

  function recenter() {
    originX = cx;
    originY = cy;
    filters.reset(0);
    lastMs = 0;
  }

  function axis(delta: number, scale: number) {
    return Math.sign(delta)*Math.min(1,Math.max(0,Math.abs(delta)-.8)/scale);
  }

  function sample(): CameraHeadPose {
    const startMs = performance.now();
    if (stream && !stream.active) stop();
    if (!ctx || !video || video.readyState < 2) return {x:0,y:0,confidence:0,frameMs:0};
    ctx.drawImage(video,0,0,width,height);
    const pixels = ctx.getImageData(0,0,width,height).data;
    let mass = 0, sx = 0, sy = 0, skinCount = 0;
    for (let row = 0, i = 0; row < height; row++) {
      for (let col = 0; col < width; col++, i++) {
        const r = pixels[i*4]!, g = pixels[i*4+1]!, b = pixels[i*4+2]!;
        const luma = .299*r+.587*g+.114*b;
        const motion = haveFrame ? Math.min(1,Math.max(0,Math.abs(luma-previous[i]!)-12)/48) : 0;
        previous[i] = luma;
        const cb = 128+.564*(b-luma), cr = 128+.713*(r-luma);
        if (cb < 77 || cb > 127 || cr < 133 || cr > 173) continue;
        // Only count motion on the current silhouette, never the vacated side.
        // Retain a baseline weight so a stationary head stays tracked.
        const weight = 1+3*motion;
        mass += weight;
        sx += weight*col;
        sy += weight*row;
        skinCount++;
      }
    }
    haveFrame = true;
    const confidence = skinCount < 12 ? 0 : Math.min(1,skinCount/160);
    if (confidence) {
      // Mirror in centroid space to avoid a second image pass.
      cx = (width-1)/2-sx/mass;
      cy = (height-1)/2-sy/mass;
    }
    const dt = lastMs ? Math.max(1/144, Math.min(.1, (startMs-lastMs)/1000)) : 1/60;
    lastMs = startMs;
    const x = filters.headX.filter(confidence ? axis(cx-originX,width*.3) : 0, dt);
    const y = filters.headY.filter(confidence ? axis(cy-originY,height*.3) : 0, dt);
    return {x,y,confidence,frameMs:performance.now()-startMs};
  }

  return {start,stop,recenter,sample,isRunning:() => !!ctx && (!stream || stream.active)};
}
