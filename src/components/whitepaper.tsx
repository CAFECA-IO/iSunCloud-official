"use client";

import Image from 'next/image';
import Link from 'next/link';
import { LANGUAGES, type Locale } from '@/constants/languages';
import { useLanguage } from '@/contexts/language_context';

function pdfUrl(locale: Locale) {
  return `/whitepapers/iSunCloud-Technical-Whitepaper-${locale}.pdf`;
}

function DownloadIcon() {
  return (
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
    </svg>
  );
}

export function WhitepaperLinks() {
  const { locale, t } = useLanguage();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm md:justify-center">
      <a href={pdfUrl(locale)} hrefLang={locale} type="application/pdf" download
        className="inline-flex items-center gap-2 py-2 text-cyan-200 hover:text-white hover:underline underline-offset-4">
        <DownloadIcon />
        {t('whitepaper.title')} (PDF)
      </a>
      <Link href="/downloads#whitepaper" className="py-2 text-slate-300 hover:text-white underline underline-offset-4 decoration-slate-500">
        {t('whitepaper.allLanguages')}
      </Link>
    </div>
  );
}

export function WhitepaperDownloads() {
  const { locale, t } = useLanguage();
  const selected = LANGUAGES.find(({ code }) => code === locale) ?? LANGUAGES[0];

  return (
    <section id="whitepaper" aria-labelledby="whitepaper-title"
      className="scroll-mt-28 overflow-hidden rounded-2xl border border-cyan-300/25 bg-linear-to-br from-cyan-950/70 via-slate-950 to-slate-950">
      <div className="grid grid-cols-[4.5rem_1fr] items-center gap-x-5 gap-y-5 p-5 sm:grid-cols-[8.5rem_1fr] sm:gap-x-8 sm:p-8">
        <Image unoptimized src={`/whitepapers/cover-${locale}.webp`} alt="" width={272} height={385}
          className="w-full rounded-sm shadow-xl ring-1 ring-white/15 sm:row-span-3" />
        <div>
          <p className="mb-1.5 text-xs font-medium tracking-wider text-cyan-300">PDF · {t('whitepaper.pages')}</p>
          <h2 id="whitepaper-title" className="text-xl font-semibold tracking-tight text-white sm:text-3xl">
            {t('whitepaper.title')}
          </h2>
        </div>
        <p className="col-span-2 text-sm leading-relaxed text-pretty text-slate-300 sm:col-span-1 sm:text-base">
          {t('whitepaper.summary')}
        </p>
        <a href={pdfUrl(locale)} hrefLang={locale} type="application/pdf" download
          className="col-span-2 inline-flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-lg bg-cyan-300 px-2 py-3 text-[13px] font-semibold text-slate-950 hover:bg-cyan-200 sm:col-span-1 sm:justify-self-start sm:gap-2 sm:px-5 sm:text-sm">
          <DownloadIcon />
          {t('whitepaper.download')}
          <span aria-hidden="true">·</span>
          <span lang={locale}>{selected.label}</span>
        </a>
      </div>
      <div className="flex flex-col gap-3 border-t border-white/10 px-5 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-8">
        <p className="text-sm text-slate-300">{t('whitepaper.others')}</p>
        <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {LANGUAGES.filter(({ code }) => code !== locale).map(({ code, label }) => (
            <li key={code}>
              <a href={pdfUrl(code)} hrefLang={code} type="application/pdf" download
                className="flex min-h-11 items-center justify-center gap-2 rounded-lg border border-white/15 px-3 text-sm text-cyan-100 hover:border-cyan-400 hover:bg-cyan-400/10">
                <span className="sr-only">{t('whitepaper.download')} </span>
                <span lang={code}>{label}</span>
                <DownloadIcon />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
