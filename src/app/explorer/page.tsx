'use client';

import { useCallback, useState } from 'react';
import { Header } from '@/components/header';
import { EarthScene } from '@/components/earth_scene';
import { ExplorerSidebar } from '@/components/explorer/explorer_sidebar';
import { useLanguage } from '@/contexts/language_context';
import { useNodes } from '@/hooks/use_nodes';
import type { IRegion } from '@/lib/network';

export default function ExplorerPage() {
  const { t } = useLanguage();
  const { summary, offline } = useNodes();
  const [selected, setSelected] = useState<IRegion | null>(null);
  const [paused, setPaused] = useState(false);
  const clear = useCallback(() => setSelected(null), []);
  const hold = paused || !!selected;

  return (
    <main className="network-explorer flex flex-col h-dvh bg-black text-white overflow-hidden">
      <Header />
      <div className="globe-area relative min-h-0 flex-1 mt-20 md:mt-24">
        <EarthScene regions={summary?.countries ?? []} focus={selected} onManual={clear} paused={paused} />
        <button type="button"
          className="earth-rotate absolute bottom-3 right-4 rounded-sm text-xs border border-cyan-400/30 bg-black/80 text-cyan-200 px-3 py-2 hover:border-cyan-300 motion-reduce:hidden"
          onClick={() => { clear(); setPaused(!hold); }}>
          {hold ? t('explorer.rotate') : t('explorer.pause')}
        </button>
      </div>
      <ExplorerSidebar summary={summary} offline={offline} selected={selected?.name}
        onSelect={region => setSelected(region.name === selected?.name ? null : region)} />
    </main>
  );
}
