export type RenderLive2DFrame = (timeSec: number) => HTMLCanvasElement | Promise<HTMLCanvasElement>;

function failure(code: string, cause?: unknown) {
  return Object.assign(new Error(code, { cause }), { code });
}

async function capture<T>(renderFrame: RenderLive2DFrame, times: readonly number[],
  encode: (canvas: HTMLCanvasElement) => Promise<T>): Promise<T[]> {
  if (!times.every(t => Number.isFinite(t) && t >= 0)) throw failure('INVALID_FRAME_TIME');
  const frames: T[] = [];
  // The renderer may reuse one canvas. Finish each encode before drawing the next frame.
  for (const time of times) {
    const canvas = await renderFrame(time);
    if (!canvas.width || !canvas.height) throw failure('EMPTY_CANVAS');
    frames.push(await encode(canvas));
  }
  return frames;
}

export function captureKeyframePngs(renderFrame: RenderLive2DFrame, timesSec: readonly number[]): Promise<Blob[]> {
  return capture(renderFrame, timesSec, canvas => new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob(blob => {
        if (blob?.size && blob.type === 'image/png') resolve(blob);
        else reject(failure('PNG_ENCODING_FAILED'));
      }, 'image/png');
    } catch (error) { reject(failure('PNG_ENCODING_FAILED', error)); }
  }));
}

export function captureKeyframeDataUris(renderFrame: RenderLive2DFrame, timesSec: readonly number[]): Promise<string[]> {
  return capture(renderFrame, timesSec, async canvas => {
    try {
      const uri = canvas.toDataURL('image/png');
      if (!uri.startsWith('data:image/png;base64,iVBORw0KGgo')) throw new Error('Invalid PNG');
      return uri;
    } catch (error) { throw failure('PNG_ENCODING_FAILED', error); }
  });
}

/** Real-time recording of a canvas painted by the caller. Never return a renamed fallback format. */
export async function recordCanvasToWebm(canvas: HTMLCanvasElement, durationSec: number, fps = 60): Promise<Blob> {
  if (!Number.isFinite(durationSec) || durationSec <= 0 || durationSec * 1000 > 2147470000
    || !Number.isFinite(fps) || fps <= 0) throw failure('INVALID_RECORDING_OPTIONS');
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    throw failure('MEDIA_RECORDER_UNSUPPORTED');
  }
  if (typeof canvas.captureStream !== 'function') throw failure('CANVAS_CAPTURE_UNSUPPORTED');
  if (!canvas.width || !canvas.height) throw failure('EMPTY_CANVAS');
  const mimeType = ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm']
    .find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw failure('WEBM_UNSUPPORTED');
  let stream: MediaStream;
  try { stream = canvas.captureStream(fps); }
  catch (error) { throw failure('CANVAS_CAPTURE_FAILED', error); }
  let stop: ReturnType<typeof setTimeout> | undefined;
  let deadline: ReturnType<typeof setTimeout> | undefined;
  try {
    if (!stream.getVideoTracks().length) throw failure('MISSING_VIDEO_TRACK');
    const video = await new Promise<Blob>((resolve, reject) => {
      const chunks: Blob[] = [];
      let requestedStop = false;
      try {
        const recorder = new MediaRecorder(stream, { mimeType });
        recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        recorder.onerror = e => reject(failure('WEBM_RECORDING_FAILED', e));
        recorder.onstop = () => {
          if (!requestedStop) reject(failure('WEBM_EARLY_STOP'));
          else if (!chunks.length) reject(failure('WEBM_EMPTY'));
          else resolve(new Blob(chunks, { type: 'video/webm' }));
        };
        // Ask for streaming clusters. A single flush can yield only an EBML header on short captures.
        recorder.start(250);
        stop = setTimeout(() => {
          requestedStop = true;
          try { recorder.stop(); } catch (error) { reject(failure('WEBM_STOP_FAILED', error)); }
        }, durationSec * 1000);
        deadline = setTimeout(() => reject(failure('WEBM_TIMEOUT')), durationSec * 1000 + 10000);
      } catch (error) { reject(failure('WEBM_START_FAILED', error)); }
    });
    // Check the EBML signature and first Cluster, without copying a long recording into memory.
    const prefix = new Uint8Array(await video.slice(0, 65536).arrayBuffer());
    if (prefix.length < 4 || new DataView(prefix.buffer).getUint32(0) !== 0x1a45dfa3
      || !prefix.some((b, i) => b === 0x1f && prefix[i+1] === 0x43
        && prefix[i+2] === 0xb6 && prefix[i+3] === 0x75)) throw failure('WEBM_EMPTY');
    return video;
  } finally {
    clearTimeout(stop);
    clearTimeout(deadline);
    for (const track of stream.getTracks()) track.stop();
  }
}
