'use client';
import { useEffect, useRef, useState } from 'react';

// Hosts the rotating 3D controller. The three.js scene is a separate chunk loaded after mount,
// so it never delays the page; without WebGL the product photo is shown instead.
export default function HeroPad({ fallbackSrc, fallbackAlt }: { fallbackSrc: string; fallbackAlt: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true, scene: { dispose(): void } | null = null;
    import('./padScene')
      .then(({ mountPad }) => {
        if (!alive || !host.current) return;
        scene = mountPad(host.current);
        if (!scene) setFailed(true);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; scene?.dispose(); };
  }, []);
  if (failed) return <img className="brandak-pad-fallback" src={fallbackSrc} alt={fallbackAlt} />;
  return <div className="brandak-pad-stage" ref={host} />;
}
