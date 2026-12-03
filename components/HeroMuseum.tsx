'use client';
import { useEffect, useRef, useState } from 'react';

// Hosts the rotating 3D museum model. The three.js scene is a separate chunk loaded after mount,
// so it never delays the page; without WebGL a drawn museum is shown instead.
export default function HeroMuseum() {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true, scene: { dispose(): void } | null = null;
    import('./museumScene')
      .then(({ mountMuseum }) => {
        if (!alive || !host.current) return;
        scene = mountMuseum(host.current);
        if (!scene) setFailed(true);
      })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; scene?.dispose(); };
  }, []);
  if (failed) return (
    <svg className="brandak-pad-fallback museum-fallback" viewBox="0 0 200 160" aria-hidden="true">
      <path d="M97 14h6v8h-6zM70 52a30 30 0 0 1 60 0zM66 54h68v8H66z" />
      <path d="M22 72a18 18 0 0 1 36 0zM142 72a18 18 0 0 1 36 0zM14 74h58v54H14zM128 74h58v54h-58zM72 64h56v8H72z" />
      <path d="M68 76 100 60l32 16z" />
      {[74, 85, 96, 104, 115, 126].map(x => <path key={x} d={`M${x - 3} 80h6v44h-6z`} />)}
      <path d="M8 128h184v8H8zM60 136h80v6H60z" />
    </svg>
  );
  return <div className="brandak-pad-stage" ref={host} />;
}
