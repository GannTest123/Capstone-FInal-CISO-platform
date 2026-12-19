/** Map a citation reference to the page that shows it. */
export function refHref(ref: string): string | null {
  const r = ref.trim();
  const m: [RegExp, (x: string) => string][] = [
    [/^FND-\d+/, (x) => `/management/gap-analysis/${x}`], [/^RSK-\d+/, (x) => `/governance/risk-register/${x}`], [/^VUL-\d+/, (x) => `/operations/vulnerabilities/${x}`],
    [/^RA-\d+/, (x) => `/governance/risk-acceptance/${x}`], [/^INV-\d+/, (x) => `/management/investments/${x}`], [/^SP-\d+/, (x) => `/management/tools/${x}`],
    [/^(AUD|AF)-\d+/, () => `/governance/audit`], [/^VND-\d+/, () => `/governance/third-party`], [/^OBL-\d+/, () => `/governance/compliance`], [/^AI-\d+/, () => `/engineering/ai-security`],
    [/^INC-\d+/, () => `/operations/incidents`], [/^BCP-\d+/, () => `/governance/continuity`], [/^KPI /, () => `/executive/overview`],
  ];
  for (const [re, f] of m) { const x = r.match(re); if (x) return f(x[0]); }
  if (/^(MORB|RA 10173)/.test(r)) return `/intelligence/knowledge-base?ref=${encodeURIComponent(r)}`;
  return null;
}
