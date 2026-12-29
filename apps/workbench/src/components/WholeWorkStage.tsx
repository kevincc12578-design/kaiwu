import { useLayoutEffect, useRef, useState } from 'react';
import type { WholeWorkDetail } from '../lib/api-client.js';

export function WholeWorkStage({ current, origin, actualSize }: {
  current: WholeWorkDetail;
  origin: string;
  actualSize: boolean;
}) {
  const areaRef = useRef<HTMLDivElement>(null);
  const { projectId, title, width, height, revision } = current.work;
  const [fit, setFit] = useState(1);
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const resize = () => setFit(Math.min(1, area.clientWidth / width, area.clientHeight / height));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(area);
    return () => observer.disconnect();
  }, [width, height]);
  const ratio = actualSize ? 1 : fit;
  return (
    <div ref={areaRef} className="kw-work-viewport kw-scroll" data-size={actualSize ? 'actual' : 'fit'}>
      <div className="kw-work-frame" style={{ width: width * ratio, height: height * ratio }}>
        <iframe
          title={title}
          key={projectId}
          src={`${origin}/preview/${encodeURIComponent(projectId)}?rev=${encodeURIComponent(revision)}`}
          sandbox="allow-scripts allow-forms allow-downloads"
          referrerPolicy="no-referrer"
          style={{ width, height, transform: `scale(${ratio})` }}
        />
      </div>
    </div>
  );
}
