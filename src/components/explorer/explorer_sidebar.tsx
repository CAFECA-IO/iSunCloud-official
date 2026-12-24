'use client';

import { useLanguage } from '@/contexts/language_context';
import type { INetworkSummary, IRegion } from '@/lib/network';

interface IExplorerSidebarProps {
  summary: INetworkSummary | null;
  offline: boolean;
  selected?: string;
  onSelect: (region: IRegion) => void;
}

export function ExplorerSidebar({ summary, offline, selected, onSelect }: IExplorerSidebarProps) {
  const { t, locale } = useLanguage();
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return (
    <section className="region-panel relative shrink-0 max-h-[43dvh] overflow-y-auto border-t border-zinc-800 bg-black">
      <div className="region-summary flex flex-wrap items-center gap-x-7 gap-y-2 border-b border-zinc-800 px-4 md:px-8 py-3">
        <h2 className="grow font-bold tracking-widest uppercase text-cyan-300 text-base md:text-xl">
          {t('explorer.global')}
        </h2>
        <div className="flex items-center gap-5 md:gap-12">
          <div>
            <div className="text-[10px] text-zinc-400 uppercase tracking-wider">{t('home.activeNodes')}</div>
            <div className="font-mono text-xl">{summary?.total_nodes.toLocaleString(locale) ?? '—'}</div>
          </div>
          <div>
            <div className="text-[10px] text-zinc-400 uppercase tracking-wider">{t('home.computePower')}</div>
            <div className="font-mono text-xl text-cyan-400">
              {summary ? number.format(summary.stats.flops / 1000) : '—'} <span className="text-xs text-zinc-400">PFLOPS</span>
            </div>
          </div>
        </div>
      </div>
      <div className="region-list flex overflow-x-auto gap-3 px-4 md:px-8 py-3 snap-x">
        {summary?.countries.map(region => (
          <button key={region.name} type="button" aria-pressed={selected === region.name}
            onClick={() => onSelect(region)}
            className="min-w-[248px] snap-center rounded-sm border border-white/10 bg-zinc-900/60 text-left p-3 hover:border-cyan-500/60 focus-visible:outline-cyan-400 aria-pressed:border-cyan-300 aria-pressed:bg-cyan-950/60">
            <span className="flex items-center justify-between gap-2">
              <span className="font-semibold text-zinc-100">{region.name}</span>
              <span className="font-mono text-lg">{region.count.toLocaleString(locale)}</span>
            </span>
            <span className="flex justify-between gap-1 text-[10px] text-zinc-400 uppercase">
              <span className={region.count ? 'text-green-400' : ''}>
                {region.count ? t('home.online') : t('explorer.inactive')}
              </span>
              <span>{t('home.activeNodes')}</span>
            </span>
            <span className="mt-2 grid grid-cols-3 gap-1 border-t border-white/10 pt-2 text-xs text-center font-mono">
              {(['flops', 'storage', 'ram'] as const).map((key, index) => (
                <span key={key} className={['text-cyan-200', 'text-purple-200', 'text-blue-200'][index]}>
                  <span className="block text-[10px] text-zinc-400">{['TFLOPS', 'TB', 'GB RAM'][index]}</span>
                  {number.format(region[key])}
                </span>
              ))}
            </span>
          </button>
        ))}
      </div>
      <div className="text-center text-xs text-zinc-400 px-3 pb-3" role="status">
        {offline ? t('explorer.offline') : summary ? t('explorer.telemetry') : t('explorer.loading')}
        {!!summary?.simulated && ` · ${t('explorer.simulated')} ${summary.simulated.toLocaleString(locale)}`}
        {!!summary?.unlocated && ` · ${t('explorer.unlocated')} ${summary.unlocated.toLocaleString(locale)}`}
      </div>
    </section>
  );
}
