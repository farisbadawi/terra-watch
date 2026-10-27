import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useFrame, useInView } from '../../kit';
import { Scene, type ObjectId } from './Scene';
import type { DamageState } from './science';
import { EfWorld } from './scene3d/world';

/**
 * The EF scale block in real time 3D: a frame house, a mobile home, trees, a
 * car, and power lines under a tornadic sky, with a funnel that crosses the
 * block and does exactly the damage each rating describes. Falls back to the
 * flat SVG scene when WebGL is unavailable.
 */

interface SceneProps {
  rating: number;
  damage: DamageState;
  /** Changing this number starts a fresh pass of the tornado across the block. */
  passKey: number;
  reducedMotion: boolean;
  highlight: ObjectId | null;
  onPassEnd?: () => void;
}

function webglAvailable(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

export function Scene3D(props: SceneProps) {
  const [webgl, setWebgl] = useState(webglAvailable);
  if (!webgl) return <Scene {...props} />;
  return <WebGLScene {...props} onFail={() => setWebgl(false)} />;
}

function WebGLScene({
  rating,
  damage,
  passKey,
  reducedMotion,
  highlight,
  onPassEnd,
  onFail,
}: SceneProps & { onFail: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const world = useRef<EfWorld | null>(null);
  const inView = useInView(host);
  const passEnded = useEffectEvent(() => onPassEnd?.());
  const failed = useEffectEvent(() => onFail());

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let w: EfWorld;
    try {
      w = new EfWorld(
        el,
        () => passEnded(),
        () => failed(),
      );
    } catch (err) {
      console.warn('EF scale 3D scene unavailable, using the 2D scene', err);
      failed();
      return;
    }
    world.current = w;
    // Debug handle for local development only (inspecting debris, driving passes in tests).
    const debug = window as unknown as { __efWorld?: EfWorld };
    if (import.meta.env.DEV) debug.__efWorld = w;
    return () => {
      world.current = null;
      if (debug.__efWorld === w) delete debug.__efWorld;
      w.dispose();
    };
  }, []);

  // A new pass whenever the host asks for one (rating change or replay).
  useEffect(() => {
    world.current?.play(rating, damage, !reducedMotion && passKey > 0);
  }, [rating, damage, passKey, reducedMotion]);

  useEffect(() => {
    world.current?.setHighlight(highlight);
  }, [highlight]);

  useFrame((dt) => world.current?.frame(dt), inView && !reducedMotion);

  return (
    <div className="absolute inset-0 bg-[#3d443f]">
      <div ref={host} className="absolute inset-0" />
      {/* Lens vignette, darkening the corners like a real camera. */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_95%_at_50%_45%,transparent_55%,rgb(0_0_0/0.38)_100%)]" />
    </div>
  );
}
