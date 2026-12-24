// Apply the same publication criteria to incoming questions, generated Markdown
// and archived reports. Technical terms such as API tokens and tokens/s are valid.
const excludedTopics = [
  /\b(?:bolt|isuncoin|tokenomics|token[\s-]*econom(?:y|ics?)|staking|apy|roi)\b/i,
  /\b(?:coin|token|crypto|node|runner|mining)\s+(?:price|sale|supply|distribution|rewards?|incentives?|yield|earnings?|income|payouts?)\b/i,
  /\b(?:earn|mint|issue|trade|stake|buy|sell)\w*\s+(?:\w+\s+){0,2}(?:tokens?|coins?|crypto)\b/i,
  /return on investment|monetiz\w* (?:your |the )?(?:idle |spare )?(?:resources|comput\w*)/i,
  /(?:算力|代|虛擬|虚拟|加密貨|加密货)[幣币]|通[證证][經经][濟济]|挖[礦矿]|投[資资]回[報报]|(?:節點|节点|算力|質押|质押)(?:收益|[獎奖][勵励]|分[潤润])/,
  /トークノミクス|トークン(?:経済|エコノミー|報酬|価格|配布|発行)|暗号資産|ステーキング|収益化|投資収益率/,
  /토크노믹스|토큰\s*(?:경제|이코노미|보상|분배|가격)|가상\s*화폐|스테이킹|수익화|투자\s*수익률/,
];

export function canPublishReport(text: string) {
  const plain = text.normalize('NFKC').replace(/[*_`~\u200B-\u200D\uFEFF]/gu, '');
  return !excludedTopics.some(pattern => pattern.test(plain));
}
