import { Fragment, useCallback, useMemo, useState } from "react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { SessionsBySourceChart } from "@/components/LlmCharts";
import type { LlmPageRow, LlmSourceMetrics } from "@shared/api";
import { ChevronDown, ChevronRight } from "lucide-react";

function fmtClock(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return [h, m, sec].map((n) => String(n).padStart(2, "0")).join(":");
}

interface DetailsState {
  loading: boolean;
  error: string | null;
  sources: LlmSourceMetrics[];
}

export default function PageTable({ rows, startDate, endDate }: { rows: LlmPageRow[]; startDate?: string; endDate?: string }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [details, setDetails] = useState<Record<string, DetailsState>>({});

  const toggle = useCallback(
    async (pagePath: string) => {
      const next = !open[pagePath];
      setOpen((o) => ({ ...o, [pagePath]: next }));
      if (next && !details[pagePath]) {
        setDetails((d) => ({ ...d, [pagePath]: { loading: true, error: null, sources: [] } }));
        try {
          const params = new URLSearchParams();
          if (startDate) params.set("startDate", startDate);
          if (endDate) params.set("endDate", endDate);
          params.set("pagePath", pagePath);
          const res = await fetch(`/api/ga/llm-sources?${params.toString()}`, { credentials: "same-origin", cache: "no-store", keepalive: true });
          if (!res.ok) throw new Error(await res.text());
          const data = (await res.json()) as { sources: LlmSourceMetrics[] };
          setDetails((d) => ({ ...d, [pagePath]: { loading: false, error: null, sources: data.sources } }));
        } catch (e: any) {
          setDetails((d) => ({ ...d, [pagePath]: { loading: false, error: e?.message || "Failed to load", sources: [] } }));
        }
      }
    },
    [open, details, startDate, endDate],
  );

  const columns = useMemo(() => 5, []);

  return (
    <div className="overflow-x-auto text-sm">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[380px] min-w-[260px]">Page</TableHead>
            <TableHead className="w-[120px]">Sessions</TableHead>
            <TableHead className="w-[140px]">Avg duration</TableHead>
            <TableHead className="w-[150px]">Engagement rate</TableHead>
            <TableHead className="w-[220px]">Top LLM source</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const isOpen = !!open[r.pagePath];
            const det = details[r.pagePath];
            return (
              <Fragment key={r.pagePath}>
                <TableRow className="cursor-pointer hover:bg-muted/40 h-9" onClick={() => toggle(r.pagePath)}>
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      <span className="max-w-[320px] truncate" title={r.pagePath || "/"}>{r.pagePath || "/"}</span>
                    </div>
                  </TableCell>
                  <TableCell>{r.sessions.toLocaleString()}</TableCell>
                  <TableCell>{fmtClock(r.averageSessionDuration)}</TableCell>
                  <TableCell>{Math.round(r.engagementRate * 100)}%</TableCell>
                  <TableCell className="truncate" title={r.topSource ? `${r.topSource} (${(r.topSourceSessions || 0).toLocaleString()})` : undefined}>
                    {r.topSource ? `${r.topSource} (${(r.topSourceSessions || 0).toLocaleString()})` : "—"}
                  </TableCell>
                </TableRow>
                {isOpen ? (
                  <TableRow key={`${r.pagePath}__details`}>
                    <TableCell colSpan={columns} className="bg-muted/30">
                      {det?.loading ? (
                        <div className="py-4 text-sm text-muted-foreground">Loading…</div>
                      ) : det?.error ? (
                        <div className="py-4 text-sm text-destructive">{det.error}</div>
                      ) : det?.sources?.length ? (
                        <div className="py-3">
                          <div className="mb-3 flex items-center justify-between">
                            <div className="text-sm font-medium">Per‑page LLM sources</div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                const src = det.sources;
                                const keys = Array.from(new Set(src.flatMap((x) => Object.keys(x))));
                                const escape = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
                                const csv = [keys.join(","), ...src.map((row) => keys.map((k) => escape((row as any)[k])).join(","))].join("\n");
                                const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                                const a = document.createElement("a");
                                a.href = URL.createObjectURL(blob);
                                a.download = `llm-sources-${encodeURIComponent(r.pagePath || "root")}.csv`;
                                a.click();
                                URL.revokeObjectURL(a.href);
                              }}
                            >
                              Export CSV
                            </Button>
                          </div>
                          <div className="grid gap-4 md:grid-cols-2">
                            <div className="rounded-md border bg-background p-3">
                              <SessionsBySourceChart data={det.sources} />
                            </div>
                            <div className="overflow-x-auto rounded-md border bg-background">
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead>Source</TableHead>
                                    <TableHead>Sessions</TableHead>
                                    <TableHead>Avg duration</TableHead>
                                    <TableHead>Engagement</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {det.sources.map((s) => (
                                    <TableRow key={s.source}>
                                      <TableCell className="font-medium">{s.source}</TableCell>
                                      <TableCell>{s.sessions.toLocaleString()}</TableCell>
                                      <TableCell>{fmtClock(s.averageSessionDuration)}</TableCell>
                                      <TableCell>{Math.round(s.engagementRate * 100)}%</TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="py-4 text-sm text-muted-foreground">No LLM sources for this page.</div>
                      )}
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
