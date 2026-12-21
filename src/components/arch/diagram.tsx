"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ReactFlow, Background, Controls, MiniMap, type Node, type Edge } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Badge } from "@/components/ui/primitives";

export interface ArchNode {
  id: string; code: string; name: string; type: string; zone: string; criticality: number; internet: boolean; owner: string; worst: string;
  controls: { capability: string; status: string; product: string | null }[]; findings: { code: string; title: string; severity: string }[];
  monitoring: string; tools: string[]; standards: string[];
}
export interface ArchEdge { from: string; to: string; kind: string }

const ZONES = ["Internet / edge", "Application tier", "Data tier", "Cloud accounts", "AI workloads", "Infrastructure"];
const TONE: Record<string, string> = { RED: "var(--bad)", AMBER: "var(--warn)", BLUE: "var(--info)", GREEN: "var(--ok)", GRAY: "var(--gray)" };

export function ArchDiagram({ nodes, edges, overlay }: { nodes: ArchNode[]; edges: ArchEdge[]; overlay: string }) {
  const [sel, setSel] = useState<ArchNode | null>(null);
  const { rfNodes, rfEdges } = useMemo(() => {
    const zones = ZONES.filter((z) => nodes.some((n) => n.zone === z));
    const rf: Node[] = [];
    let x = 0;
    zones.forEach((z, zi) => {
      const members = nodes.filter((n) => n.zone === z);
      const PER = 6, cols = Math.max(1, Math.ceil(members.length / PER)), rows = Math.min(PER, members.length);
      const width = cols * 218 + 12;
      rf.push({ id: `zone-${zi}`, type: "group", position: { x, y: 0 }, data: { label: z }, style: { width, height: Math.max(160, rows * 62 + 50), background: "color-mix(in oklab, var(--panel-2) 60%, transparent)", border: "1px dashed var(--border)", borderRadius: 8 }, selectable: false, draggable: false });
      rf.push({ id: `zone-label-${zi}`, parentId: `zone-${zi}`, position: { x: 10, y: 6 }, data: { label: `Trust boundary: ${z}` }, draggable: false, selectable: false, style: { background: "transparent", border: "none", fontSize: 10, color: "var(--muted)", width: 210, padding: 0, textAlign: "left" } });
      x += width + 30;
      members.forEach((n, i) => {
        const status = overlay === "worst" ? n.worst : (n.controls.find((c) => c.capability === overlay)?.status ?? "GRAY");
        rf.push({ id: n.id, parentId: `zone-${zi}`, extent: "parent", position: { x: 12 + Math.floor(i / PER) * 218, y: 32 + (i % PER) * 62 }, data: { label: `${n.name}\n${n.code}` },
          style: { width: 206, fontSize: 11, whiteSpace: "pre-line", background: "var(--panel)", color: "var(--fg)", border: `2px solid ${TONE[status] ?? "var(--border)"}`, borderRadius: 6, padding: 6, cursor: "pointer" } });
      });
    });
    const ids = new Set(nodes.map((n) => n.id));
    const re: Edge[] = edges.filter((e) => ids.has(e.from) && ids.has(e.to)).map((e, i) => ({ id: `e${i}`, source: e.from, target: e.to, label: e.kind === "depends_on" ? undefined : e.kind, style: { stroke: "var(--muted)" }, animated: false }));
    return { rfNodes: rf, rfEdges: re };
  }, [nodes, edges, overlay]);

  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_340px]">
      <div className="h-[560px] rounded-md border bg-panel">
        <ReactFlow nodes={rfNodes} edges={rfEdges} fitView onNodeClick={(_, n) => setSel(nodes.find((x) => x.id === n.id) ?? null)} proOptions={{ hideAttribution: true }}>
          <Background gap={16} color="var(--border)" />
          <MiniMap pannable zoomable style={{ background: "var(--panel-2)" }} />
          <Controls />
        </ReactFlow>
      </div>
      <aside className="rounded-md border bg-panel p-3 text-[13px]">
        {!sel ? <p className="text-muted">Select a component to see its owner, controls, standards, findings, monitoring and tools. Border colour shows the selected control overlay.</p> : (
          <div className="space-y-2">
            <div><div className="text-[14px] font-semibold">{sel.name}</div><div className="font-mono text-[12px] text-muted">{sel.code} · {sel.type} · criticality {sel.criticality}{sel.internet ? " · internet-facing" : ""}</div></div>
            <div><span className="text-muted">Owner:</span> {sel.owner}</div>
            <div><span className="text-muted">Monitoring coverage:</span> <Badge value={sel.monitoring} /></div>
            <div><div className="text-muted">Security controls</div><ul>{sel.controls.filter((c) => c.status !== "GRAY").map((c) => <li key={c.capability} className="flex justify-between"><span>{c.capability}</span><span className="flex items-center gap-1">{c.product && <span className="text-[11.5px] text-muted">{c.product}</span>}<Badge value={c.status} /></span></li>)}</ul></div>
            <div><span className="text-muted">Associated tools:</span> {sel.tools.join(", ") || "none"}</div>
            <div><span className="text-muted">Applicable standards:</span> {sel.standards.join("; ")}</div>
            <div><div className="text-muted">Existing findings</div>{sel.findings.length ? <ul>{sel.findings.map((f) => <li key={f.code}><Link className="font-mono text-[12px] text-accent" href={`/management/gap-analysis/${f.code}`}>{f.code}</Link> <Badge value={f.severity} /> {f.title}</li>)}</ul> : <span className="text-muted">none</span>}</div>
            <Link className="text-accent" href={`/management/coverage-matrix?asset=${sel.code}`}>Open in coverage matrix</Link>
          </div>
        )}
      </aside>
    </div>
  );
}
