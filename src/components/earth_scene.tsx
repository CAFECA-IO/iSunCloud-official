'use client';

import { useEffect, useEffectEvent, useRef } from 'react';
import { useLanguage } from '@/contexts/language_context';
import { mountGlobe } from '@/lib/globe/viewer';
import type { IRegion } from '@/lib/network';
import '@/components/earth_scene.css';

interface IEarthProps {
  regions: IRegion[];
  focus?: IRegion | null;
  onManual?: () => void;
  paused?: boolean;
}

export function EarthScene({ regions, focus = null, onManual, paused = false }: IEarthProps) {
  const { t, locale } = useLanguage();
  const stage = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const viewer = useRef<ReturnType<typeof mountGlobe> | null>(null);

  const initialize = useEffectEvent(() => {
    if (!stage.current || !surface.current) return;
    viewer.current = mountGlobe(stage.current, surface.current, onManual);
    viewer.current.update(regions, focus, paused);
  });

  useEffect(() => {
    // Give the browser a paint opportunity for navigation, text and controls before
    // initializing the graphics driver, which can block on software-only displays.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(initialize);
    });
    return () => {
      cancelAnimationFrame(frame);
      viewer.current?.dispose();
      viewer.current = null;
    };
  }, [onManual]);

  useEffect(() => {
    viewer.current?.update(regions, focus, paused);
  }, [regions, focus, paused]);

  return (
    <div ref={stage} className={`earth-stage ${onManual ? 'explorable' : 'decorative'}`}
      role={onManual ? 'application' : undefined}
      tabIndex={onManual ? 0 : undefined} aria-hidden={!onManual}
      aria-label={onManual ? t('explorer.controls') : undefined}>
      <div ref={surface} className="earth-sphere" aria-hidden />
      {regions.map(region => (
        <div key={region.name} aria-hidden hidden
          className={`earth-marker${region.name === focus?.name ? ' selected' : ''}${region.count ? '' : ' inactive'}`}>
          <i style={{ width: 4 + Math.min(7, Math.log2(1 + region.count) * 0.68) }} />
          {onManual && (
            <span>{region.name}<b>{region.count.toLocaleString(locale)}</b></span>
          )}
        </div>
      ))}
    </div>
  );
}
