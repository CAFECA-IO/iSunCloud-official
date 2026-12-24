"use client";

import { WhitepaperLinks } from '@/components/whitepaper';
import Link from 'next/link';
import { EarthScene } from "@/components/earth_scene";
import { useNodes } from '@/hooks/use_nodes';
import { JoinNetworkButton } from "@/components/join_network_button";
import { useLanguage } from "@/contexts/language_context";
import { Header } from "@/components/header";

export default function Home() {
  const { t, locale } = useLanguage();
  const { summary, offline } = useNodes();
  const available = !offline && !!summary;
  const status = offline ? 'explorer.offline' : summary ? 'home.online' : 'explorer.loading';

  return (
    <main className="w-full h-dvh relative bg-black overflow-y-auto overflow-x-hidden text-white selection:bg-cyan-500/30">
      {/* Header */}
      <Header />

      {/* Fixed Background Scene */}
      <div className="fixed top-0 left-0 w-full h-full z-0 pointer-events-none">
        <EarthScene regions={summary?.countries ?? []} />
      </div>

      {/* Scrollable Content Overlay */}
      <div className="relative z-10 flex flex-col justify-between gap-12 px-6 pb-10 min-h-dvh pt-28 md:px-8 md:pt-32">

        {/* Hero Content */}
        <div className="max-w-4xl space-y-6 self-start md:self-center md:text-center mt-8 md:mt-16 pointer-events-auto">
          <h2 className="text-4xl sm:text-5xl md:text-7xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-cyan-300 via-blue-500 to-purple-600 drop-shadow-[0_0_10px_rgba(0,100,255,0.5)]">
            {t('home.heroTitle')}
          </h2>
          <p className="text-gray-300 text-lg md:text-xl max-w-2xl mx-auto leading-relaxed">
            {t('home.heroSubtitle')}
            <br />
          </p>

          <div className="pt-8 flex flex-col md:flex-row gap-4 justify-center">
            <JoinNetworkButton />
            <Link href="/explorer" className="px-8 py-3 bg-white/10 border border-white/20 hover:bg-white/20 text-white rounded-sm uppercase tracking-widest text-sm font-semibold transition-all hover:shadow-[0_0_15px_rgba(255,255,255,0.3)] flex justify-center items-center text-center">
              {t('home.viewExplorer')}
            </Link>
          </div>
          <WhitepaperLinks />
        </div>

        {/* Footer Stats / Ticker */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 border-t border-white/10 pt-6 backdrop-blur-[2px]">
          <div className="text-center">
            <div className="text-xs text-gray-400 uppercase tracking-widest mb-1">{t('home.activeNodes')}</div>
            <div className="text-xl md:text-2xl font-mono text-cyan-400">{summary?.total_nodes.toLocaleString(locale) ?? '—'}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-gray-400 uppercase tracking-widest mb-1">{t('home.totalStorage')}</div>
            <div className="text-xl md:text-2xl font-mono text-purple-400">{summary ? (summary.stats.storage / 1000).toFixed(1) : '—'} PB</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-gray-400 uppercase tracking-widest mb-1">{t('home.computePower')}</div>
            <div className="text-xl md:text-2xl font-mono text-blue-400">{summary ? (summary.stats.flops / 1000).toFixed(1) : '—'} PFLOPS</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-gray-400 uppercase tracking-widest mb-1">{t('home.networkStatus')}</div>
            <div className={`font-mono text-lg md:text-xl ${available ? 'text-green-400' : 'text-zinc-400'}`}>
              {available && <span aria-hidden className="inline-block w-2 h-2 rounded-full bg-green-400 mr-2" />}
              {t(status)}
            </div>
            {!!summary?.simulated && (
              <span className="text-xs text-zinc-400">{t('explorer.simulated')} {summary.simulated.toLocaleString(locale)}</span>
            )}
          </div>
        </div>

      </div>
    </main>
  );
}
