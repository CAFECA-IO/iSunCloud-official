export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'zh-TW', label: '繁體中文' },
  { code: 'zh-CN', label: '简体中文' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
] as const;

export type Locale = (typeof LANGUAGES)[number]['code'];

export function browserLocale(language: string): Locale {
  const tag = language.toLowerCase();
  if (tag.startsWith('zh')) {
    return /(^|-)hant(-|$)/.test(tag) || (!tag.includes('hans') && /-(tw|hk|mo)(-|$)/.test(tag))
      ? 'zh-TW'
      : 'zh-CN';
  }
  const base = tag.split('-')[0];
  return LANGUAGES.find(({ code }) => code === base)?.code ?? 'en';
}
