/* eslint-disable @typescript-eslint/no-explicit-any */
// Deterministic mock LLM. It follows the same tool-use protocol as Claude so the
// orchestrator, tools, challenger, tracing and UI run end-to-end without keys.
// It is NOT used for graded prompt comparisons: those need the real model.
import type Anthropic from "@anthropic-ai/sdk";
import type { LlmRequest } from "./providers";

let idc = 0;
const tu = (name: string, input: object): Anthropic.ToolUseBlock => ({ type: "tool_use", id: `toolu_mock_${++idc}`, name, input, caller: undefined } as any);
const text = (t: string): Anthropic.TextBlock => ({ type: "text", text: t, citations: null } as any);

function firstUserText(messages: Anthropic.MessageParam[]): string {
  for (const m of messages) {
    if (m.role !== "user") continue;
    if (typeof m.content === "string") return m.content;
    const t = m.content.find((b: any) => b.type === "text") as any;
    if (t) return t.text;
  }
  return "";
}

function toolResults(messages: Anthropic.MessageParam[]): { name: string; input: any; result: any }[] {
  const uses = new Map<string, { name: string; input: any }>();
  const out: { name: string; input: any; result: any }[] = [];
  for (const m of messages) {
    if (typeof m.content === "string") continue;
    for (const b of m.content as any[]) {
      if (b.type === "tool_use") uses.set(b.id, { name: b.name, input: b.input });
      if (b.type === "tool_result") {
        const u = uses.get(b.tool_use_id);
        let r: any = b.content;
        try { r = JSON.parse(typeof b.content === "string" ? b.content : b.content?.[0]?.text ?? "{}"); } catch { /* keep raw */ }
        if (u) out.push({ ...u, result: r });
      }
    }
  }
  return out;
}

export function planTools(q: string, agentKey: string, allowed: Set<string>): { calls: { name: string; input: any }[]; action?: "CLARIFY" | "NOT_IN_SOURCES" } {
  const s = q.toLowerCase();
  const calls: { name: string; input: any }[] = [];
  const add = (name: string, input: any = {}) => { if (allowed.has(name) && !calls.some((c) => c.name === name && JSON.stringify(c.input) === JSON.stringify(input))) calls.push({ name, input }); };

  if (/\b(pci|iso ?27\d{3}|iso\/iec|soc ?2|nist|cobit|cis controls|hipaa|gdpr)\b/.test(s) && /(map|requirement|clause|control|comply|compliance|align)/.test(s) && !/(bsp|morb|dpa|data privacy act|10173)/.test(s))
    return { calls: [], action: "NOT_IN_SOURCES" };
  const words = s.split(/\s+/).filter(Boolean).length;
  if (words <= 3 || /^(assess|review|check|analy[sz]e) (it|this|that|the service)\??$/.test(s.trim())) return { calls: [], action: "CLARIFY" };

  const sec = s.match(/\b(sec(?:tion)?\.?\s*\d{1,3}|app(?:endix)?\.?\s*\d{1,3})\b/);
  if (sec) {
    const n = Number(sec[0].replace(/\D/g, ""));
    const dpa = /(dpa|data privacy|10173)/.test(s);
    add("get_section", { sectionRef: /app/.test(sec[0]) ? `MORB App. ${n}` : dpa ? `RA 10173 Sec. ${n}` : `MORB Sec. ${n}` });
  }
  const numbers = (s.match(/\d[\d,.]*\s*(m|million|k)?/g) ?? []).length;
  if (/(rosi|ale\b|annuali[sz]ed loss|return on security)/.test(s)) {
    const nums = [...s.matchAll(/(sle|aro before|aro after|cost)[^\d]{0,20}([\d,.]+)\s*(m|million)?/g)];
    const val = (k: string) => { const m = nums.find((x) => x[1] === k); if (!m) return undefined; const v = Number(m[2].replace(/,/g, "")); return m[3] ? v * 1_000_000 : v; };
    const sle = val("sle"), b = val("aro before"), a = val("aro after"), c = val("cost");
    if ([sle, b, a, c].every((x) => x !== undefined)) add("calc_ale_rosi", { sleBase: sle, aroBeforeBase: b, aroAfterBase: a, annualCostPhp: c });
    else return { calls, action: undefined };
  }
  const lm = s.match(/likelihood\D{0,6}(\d)/), im = s.match(/impact\D{0,6}(\d)/);
  if (lm && im) add("score_risk", { likelihood: Number(lm[1]), impact: Number(im[1]), controlEffectiveness: /ineffective/.test(s) ? "INEFFECTIVE" : /partial/.test(s) ? "PARTIALLY_EFFECTIVE" : "EFFECTIVE" });

  const regTopic = /(bsp|morb|regulat|require|obligation|circular|examination|exam |data privacy act|\bdpa\b|10173|npc|breach notif|personal (data|information)|outsourc|appendix|what does .* say|\bmust\b|how often|liabilit|who bears|register|subcontract|\bemv\b|penalt|authenticat)/.test(s);
  if (regTopic && !sec) add("search_regulations", { query: q.slice(0, 200), ...(/(privacy act|\bdpa\b|10173)/.test(s) && !/(bsp|morb)/.test(s) ? { source: "DPA" } : /(bsp|morb|appendix)/.test(s) && !/(privacy|personal|dpa)/.test(s) ? { source: "MORB" } : {}) });

  if (/(gap|weakness|deficien|finding)/.test(s)) add("query_findings", { limit: 10 });
  if (/(insufficient protection|unprotected|coverage|monitor|protected|blind spot|visibility)/.test(s)) add("query_coverage", /aws|cloud/.test(s) ? { assetType: "AWS_ACCOUNT" } : { criticalOnly: true });
  if (/(aws|cloud account)/.test(s) && /(capabilit|missing|security)/.test(s)) { add("query_coverage", { assetType: "AWS_ACCOUNT" }); add("query_findings", { domain: "Cloud" }); }
  if (/(vulnerab|sla|patch|remediat)/.test(s)) add("query_vulnerabilities", {});
  if (/(tool|licen|maximi[sz]|redundan|overlap|underutili)/.test(s)) add("query_tools", {});
  if (/(invest|budget|prioriti[sz]e .*spend|funding)/.test(s)) { add("query_budget", {}); add("query_tools", {}); }
  if (/(vendor|third.party|supplier|outsourc)/.test(s)) add("query_vendors", {});
  if (/(\bai\b|artificial intelligence|llm|model|genai)/.test(s) && /(govern|application|use case|lack|guardrail)/.test(s)) add("query_ai_use_cases", {});
  if (/(board|top risk|enterprise risk|risk register|risks? should)/.test(s)) add("query_risks", { limit: 8 });
  if (/(examination|exam |readiness|compliance status|complian)/.test(s)) add("query_compliance", {});
  if (/(incident)/.test(s)) add("query_incidents", {});
  if (/(recovery|continuity|bcp|disaster)/.test(s)) add("query_bcp", {});
  if (/(privacy|personal data|processing activit|pia\b)/.test(s) && agentKey !== "THIRD_PARTY") add("query_privacy", {});
  if (/(threat|att&ck|mitre|detection)/.test(s)) add("query_threats", {});
  if (/(audit finding|auditor)/.test(s)) add("query_audit", {});

  // The Deputy CISO delegates broad reviews to the graded specialists.
  if (agentKey === "DEPUTY_CISO" && allowed.has("delegate")) {
    const broad = /(top (ten|10|five|5)? ?.*(gap|risk)|examination|readiness|board|consolidat|assessment|review of|full review|bsp)/.test(s);
    if (broad && /(bsp|exam|readiness|regulat|board|gap)/.test(s)) calls.push({ name: "delegate", input: { agentKey: "GRC", task: `Identify BSP MORB IT risk management gaps relevant to: ${q}` } });
    if (broad && /(privacy|personal|dpa|board|readiness|exam)/.test(s)) calls.push({ name: "delegate", input: { agentKey: "DATA_PRIVACY", task: `Identify Data Privacy Act gaps relevant to: ${q}` } });
    if (broad && /(vendor|third|outsourc|readiness|exam|board)/.test(s)) calls.push({ name: "delegate", input: { agentKey: "THIRD_PARTY", task: `Identify third-party and outsourcing gaps relevant to: ${q}` } });
  }
  if (!calls.length && numbers === 0 && !regTopic) add("query_findings", { limit: 8 });
  return { calls };
}

const sevRank: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

function compose(q: string, results: { name: string; input: any; result: any }[]) {
  const findings: any[] = []; const lines: string[] = []; const missing: string[] = []; const decisions: string[] = [];
  const regCites = results.filter((r) => ["search_regulations", "get_section"].includes(r.name) && !r.result?.error)
    .flatMap((r) => (r.result.results ?? r.result.chunks ?? []).slice(0, 2).map((c: any) => ({ kind: "regulation", ref: c.sectionRef ?? r.input.sectionRef, chunkId: c.chunkId })));
  for (const r of results) {
    const res = r.result ?? {};
    if (res.error) { lines.push(`The ${r.name} tool failed (${res.error}); results below exclude that source.`); missing.push(`Data from ${r.name}`); continue; }
    switch (r.name) {
      case "search_regulations": case "get_section": {
        const items = res.results ?? res.chunks ?? [];
        if (res.weakMatch) { lines.push(`I could not find this in my sources (BSP MORB 2023 and RA 10173). ${String(res.note).replace(/\s*Say the information[^.]*\./, "")}`); missing.push("An authoritative source covering this question"); break; }
        if (!items.length) { lines.push("No matching provision was found in the BSP MORB 2023 or RA 10173 corpus."); missing.push("A regulatory source for this question"); break; }
        const top = items[0];
        const excerpt = String(top.text).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().slice(0, 420);
        lines.push(`${top.sectionRef ?? r.input.sectionRef}${top.heading ? ` (${top.heading})` : ""}: "${excerpt}…"`);
        break;
      }
      case "query_findings": {
        const fs = [...(res.findings ?? [])].sort((a: any, b: any) => sevRank[a.severity] - sevRank[b.severity]);
        lines.push(`${res.total} open findings match; the most severe are listed below.`);
        for (const f of fs.slice(0, 10)) findings.push({ title: f.title, label: f.verification === "VERIFIED" ? "CONFIRMED" : "UNKNOWN", severity: f.severity, detail: `${f.classification.replace(/_/g, " ").toLowerCase()} on ${f.service ?? "enterprise"}; status ${f.status}.`, recommendation: f.recommendation, citations: [{ kind: "record", entity: "Finding", ref: f.code }, ...regCites.filter((c: any) => f.regulatoryRefs?.some((x: string) => c.ref?.includes(x.replace("MORB ", "").replace("DPA ", "")))).slice(0, 1)] });
        fs.filter((f: any) => f.verification !== "VERIFIED").forEach((f: any) => missing.push(`Evidence for ${f.code}: ${f.title}`));
        break;
      }
      case "query_coverage": {
        const c = res.counts ?? {};
        lines.push(`Coverage (${res.ref}): ${c.GREEN ?? 0} verified, ${c.AMBER ?? 0} partial, ${c.RED ?? 0} missing, ${c.BLUE ?? 0} unknown; verified coverage ${res.verifiedCoveragePct ?? "n/a"}%.`);
        if (c.RED) findings.push({ title: `${c.RED} ${res.ref} coverage cells with missing or ineffective controls`, label: "CONFIRMED", severity: c.RED > 20 ? "HIGH" : "MEDIUM", detail: `Examples: ${(res.sampleGaps ?? []).filter((g: any) => g.status === "RED").slice(0, 4).map((g: any) => `${g.asset} ${g.capability}`).join(", ")}.`, recommendation: "Deploy or fix the control on these assets and attach evidence.", citations: [{ kind: "record", entity: "CoverageCell", ref: res.ref }] });
        if (c.BLUE) { findings.push({ title: `${c.BLUE} ${res.ref} coverage cells have no evidence`, label: "UNKNOWN", severity: "MEDIUM", detail: "Status cannot be verified without evidence.", recommendation: "Collect configuration exports or test results.", citations: [{ kind: "record", entity: "CoverageCell", ref: res.ref }] }); missing.push(`Evidence for ${c.BLUE} unknown coverage cells (${res.ref})`); }
        break;
      }
      case "query_vulnerabilities": {
        lines.push(`Remediation SLA compliance is ${res.slaCompliancePct}% across ${res.total} vulnerabilities; ${res.overdue} open items are past SLA.`);
        const teams = Object.entries(res.byTeam ?? {}).sort((a: any, b: any) => (a[1].slaCompliancePct ?? 100) - (b[1].slaCompliancePct ?? 100));
        if (teams.length) lines.push(`Lowest SLA compliance: ${teams.slice(0, 2).map(([k, v]: any) => `${k} ${v.slaCompliancePct}% (${v.overdue} overdue)`).join("; ")}. Top delay causes: ${(res.topRootCauses ?? []).slice(0, 3).map((x: any) => `${x[0].toLowerCase().replace(/_/g, " ")} (${x[1]})`).join(", ")}.`);
        findings.push({ title: "Vulnerability remediation SLA is being missed", label: "CONFIRMED", severity: res.overdue > 50 ? "HIGH" : "MEDIUM", detail: `${res.overdue} overdue; compliance ${res.slaCompliancePct}%.`, recommendation: "Create a pre-approved emergency change path for critical patches and add testing capacity for the lowest-performing teams.", citations: [{ kind: "record", entity: "Vulnerability", ref: "VULN_SLA_STATS" }] });
        decisions.push("Approve an emergency patch change window for CRITICAL vulnerabilities");
        break;
      }
      case "query_tools": {
        const low = (res.products ?? []).filter((p: any) => p.licenceUsePct !== null && p.licenceUsePct < 60);
        const dis = (res.products ?? []).filter((p: any) => p.disabledCapabilities?.length);
        lines.push(`${low.length} products use under 60% of licences; ${dis.length} have purchased capabilities that are not enabled; ${(res.overlaps ?? []).length} capability overlaps.`);
        for (const p of low.slice(0, 3)) findings.push({ title: `${p.name}: ${p.licenceUsePct}% licence use`, label: "CONFIRMED", severity: "MEDIUM", detail: p.why, recommendation: `${p.recommendation}: ${p.why}`, citations: [{ kind: "record", entity: "SecurityProduct", ref: p.code }] });
        for (const o of (res.overlaps ?? []).slice(0, 2)) lines.push(`Overlap in ${o.capability}: ${o.products.join(", ")}.`);
        decisions.push("Decide consolidation of overlapping tools before renewals");
        break;
      }
      case "query_risks": {
        const rs = res.risks ?? [];
        lines.push(`Top residual risks: ${rs.slice(0, 5).map((x: any) => `${x.code} ${x.title} (${x.residual}/25${x.change ? `, ${x.change > 0 ? "+" : ""}${x.change} vs last review` : ""})`).join("; ")}.`);
        rs.filter((x: any) => x.residual > x.target).slice(0, 4).forEach((x: any) => findings.push({ title: `${x.title} above target`, label: "CONFIRMED", severity: x.residual >= 20 ? "CRITICAL" : "HIGH", detail: `Residual ${x.residual} vs target ${x.target}; appetite ${x.appetite}; owner ${x.owner}.`, recommendation: `Confirm treatment (${x.treatment}) and funding with the risk owner.`, citations: [{ kind: "record", entity: "Risk", ref: x.code }] }));
        break;
      }
      case "query_compliance": {
        const ob = res.obligations ?? [];
        const bad = ob.filter((o: any) => o.status !== "COMPLIANT");
        lines.push(`${ob.length - bad.length} of ${ob.length} tracked obligations are compliant; ${ob.filter((o: any) => o.evidence !== "AVAILABLE").length} lack current evidence.`);
        bad.slice(0, 5).forEach((o: any) => findings.push({ title: `${o.citation}: ${o.title}`, label: o.status === "NOT_ASSESSED" ? "UNKNOWN" : "CONFIRMED", severity: o.status === "NON_COMPLIANT" ? "HIGH" : "MEDIUM", detail: `Status ${o.status}; evidence ${o.evidence}.`, recommendation: "Close gaps and collect evidence before the examination.", citations: [{ kind: "record", entity: "RegulatoryObligation", ref: o.code }, ...regCites.filter((c: any) => o.citation.includes(String(c.ref).replace("MORB ", "").replace("RA 10173 ", ""))).slice(0, 1)] }));
        break;
      }
      case "query_vendors": {
        const od = (res.vendors ?? []).filter((v: any) => v.assessment === "OVERDUE");
        lines.push(`${od.length} vendor assessments are overdue (${od.filter((v: any) => v.tier === 1).length} tier-1); ${(res.vendors ?? []).filter((v: any) => !v.rightToAudit).length} contracts lack right-to-audit.`);
        if (od.length) findings.push({ title: `${od.length} overdue vendor assessments`, label: "CONFIRMED", severity: "HIGH", detail: od.slice(0, 5).map((v: any) => v.name).join(", "), recommendation: "Complete overdue assessments, starting with tier-1 vendors holding customer data.", citations: [{ kind: "record", entity: "Vendor", ref: od[0].code }, ...regCites.slice(0, 1)] });
        break;
      }
      case "query_ai_use_cases": {
        const un = (res.useCases ?? []).filter((u: any) => u.governance !== "ASSESSED");
        lines.push(`${un.length} of ${(res.useCases ?? []).length} AI use cases are not fully assessed; ${un.filter((u: any) => u.riskTier === "HIGH").length} of those are high-risk.`);
        if (un.length) findings.push({ title: `${un.length} AI applications lack completed governance assessment`, label: "CONFIRMED", severity: "HIGH", detail: un.slice(0, 6).map((u: any) => `${u.code} ${u.name}`).join(", "), recommendation: "Complete AI risk assessments and enable guardrails and human oversight before scaling.", citations: [{ kind: "record", entity: "AiUseCase", ref: un[0].code }] });
        break;
      }
      case "query_budget": lines.push(`FY${res.fiscalYear} budget lines: ${(res.lines ?? []).length}; ${(res.investments ?? []).filter((x: any) => !x.financialInputsProvided).length} proposed investments lack human-supplied loss inputs, so ROSI cannot be computed for them.`); break;
      case "query_incidents": lines.push(`${(res.incidents ?? []).length} recent incidents; ${(res.incidents ?? []).filter((x: any) => x.reportableToBsp).length} flagged reportable to BSP.`); break;
      case "query_bcp": { const nt = (res.plans ?? []).filter((p: any) => p.result !== "PASSED"); lines.push(`${nt.length} business services lack a passed recovery test.`); if (nt.length) findings.push({ title: `${nt.length} services without a passed recovery test`, label: "CONFIRMED", severity: "HIGH", detail: nt.map((p: any) => `${p.service} (${p.result})`).join(", "), recommendation: "Schedule and evidence recovery tests.", citations: [{ kind: "record", entity: "BcpPlan", ref: nt[0].code }] }); break; }
      case "query_privacy": { const np = (res.activities ?? []).filter((a: any) => a.pia !== "COMPLETED"); lines.push(`${np.length} processing activities lack a completed PIA.`); if (np.length) findings.push({ title: `${np.length} processing activities without completed PIA`, label: "CONFIRMED", severity: "MEDIUM", detail: np.map((a: any) => a.name).join(", "), recommendation: "Complete PIAs, starting with sensitive personal information.", citations: [{ kind: "record", entity: "DataProcessingActivity", ref: np[0].code }, ...regCites.slice(0, 1)] }); break; }
      case "score_risk": lines.push(`Inherent ${res.inherentScore} (${res.inherentRating}); residual ${res.residualScore} (${res.residualRating}). Method: ${res.method}.`); findings.push({ title: `Residual risk ${res.residualRating}`, label: "CONFIRMED", severity: res.residualRating, detail: `Inherent ${res.inherentScore}, residual ${res.residualScore}.`, recommendation: "Record in the risk register with owner and review date.", citations: [{ kind: "record", entity: "Tool", ref: "SCORE_RISK" }] }); break;
      case "calc_ale_rosi": lines.push(`ROSI by case: ${(res.cases ?? []).map((c: any) => `${c.case} ${(c.rosi * 100).toFixed(0)}% (ALE ₱${Math.round(c.aleBefore).toLocaleString()} → ₱${Math.round(c.aleAfter).toLocaleString()})`).join("; ")}. ${res.formula}.`); break;
      case "delegate": {
        lines.push(`${r.input.agentKey} review: ${res.answer ?? "no answer"}`);
        for (const f of res.findings ?? []) findings.push({ ...f, title: `[${r.input.agentKey}] ${f.title}` });
        (res.missingEvidence ?? []).forEach((m: string) => missing.push(m));
        break;
      }
      default: lines.push(`${r.name}: ${JSON.stringify(res).slice(0, 200)}`);
    }
  }
  findings.sort((a, b) => (sevRank[a.severity] ?? 9) - (sevRank[b.severity] ?? 9));
  const label = findings.length ? (findings.every((f) => f.label === "UNKNOWN") ? "UNKNOWN" : "CONFIRMED") : lines.length ? "CONFIRMED" : "UNKNOWN";
  return { answer: lines.join(" ") || "I could not find supporting evidence for this question.", label, findings: findings.slice(0, 12), missingEvidence: [...new Set(missing)].slice(0, 8), decisionsForCiso: [...new Set(decisions)], action: "ANSWER" };
}

export function mockRespond(req: LlmRequest): Anthropic.ContentBlock[] {
  const q = firstUserText(req.messages);
  const results = toolResults(req.messages);
  const allowed = new Set(req.tools.map((t) => t.name));
  const jsonMode = /Return JSON only/.test(req.system);
  const out = (o: object) => [text(jsonMode ? JSON.stringify(o) : (o as any).answer + ((o as any).findings?.length ? "\n\n" + (o as any).findings.map((f: any) => `- ${f.title} [${f.citations.map((c: any) => c.ref).join(", ")}]`).join("\n") : ""))];

  if (!results.length) {
    const plan = planTools(q, req.agentKey, allowed);
    if (plan.action === "CLARIFY") return out({ answer: "Which business service or scope should I review (for example Mobile Banking App or InstaPay / PESONet Payments)?", label: "UNKNOWN", findings: [], missingEvidence: [], decisionsForCiso: [], action: "CLARIFY" });
    if (plan.action === "NOT_IN_SOURCES") return out({ answer: "That framework is not in my sources. I can only cite the 2023 BSP Manual of Regulations for Banks and the Data Privacy Act of 2012; import an authorised copy of the framework to enable mapping. I will not guess clause numbers.", label: "UNKNOWN", findings: [], missingEvidence: ["Authorised copy of the requested framework"], decisionsForCiso: [], action: "ANSWER" });
    if (!plan.calls.length) {
      if (/(rosi|ale\b|invest)/i.test(q)) return out({ answer: "I need these human-supplied inputs to compute ALE and ROSI: single loss expectancy (SLE, PHP), annual rate of occurrence before and after the control (ARO), and the annualised cost of the control (PHP). I will not estimate them.", label: "UNKNOWN", findings: [], missingEvidence: ["SLE (PHP)", "ARO before", "ARO after", "Annual control cost (PHP)"], decisionsForCiso: [], action: "CLARIFY" });
      return out({ answer: "I could not find supporting evidence for this question in the bank's records or my regulatory sources.", label: "UNKNOWN", findings: [], missingEvidence: ["Relevant records or documents"], decisionsForCiso: [], action: "ANSWER" });
    }
    return plan.calls.map((c) => tu(c.name, c.input));
  }
  return out(compose(q, results));
}
