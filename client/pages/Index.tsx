import { useEffect, useMemo, useState } from "react";
import { AuthMethodSelector } from "@/components/AuthMethodSelector";
import { ConnectionStatus } from "@/components/ConnectionStatus";
import { KpiCard } from "@/components/KpiCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { GAStatusResponse, LlmMetricsResponse, LlmSourceMetrics } from "@shared/api";
import { useQuery } from "@tanstack/react-query";
import { SessionsBySourceChart } from "@/components/LlmCharts";
import PageTable from "@/components/PageTable";
import type { LlmPagesResponse, LlmTimeseriesResponse } from "@shared/api";
import { SessionsTimeseries, DurationTimeseries, EngagementTimeseries } from "@/components/TimeSeriesCharts";
import { Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext, PaginationLink } from "@/components/ui/pagination";
import { toast } from "sonner";

export default function Index() {
  async function fetchWithRetry(input: RequestInfo | URL, init?: RequestInit, retries = 1) {
    let lastErr: any;
    for (let i = 0; i <= retries; i++) {
      try {
        const res = await fetch(input, { cache: "no-store", keepalive: true, ...init });
        return res;
      } catch (e) {
        lastErr = e;
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    throw lastErr;
  }
  const [connected, setConnected] = useState<boolean | null>(null);

  const { data: status, refetch: refetchStatus } = useQuery<GAStatusResponse>({
    queryKey: ["ga-status"],
    queryFn: async () => {
      try {
        const res = await fetchWithRetry(`/api/ga/status`, { credentials: "same-origin" });
        if (!res.ok) throw new Error("status error");
        return (await res.json()) as GAStatusResponse;
      } catch {
        return { connected: false, propertyId: null, authType: null } as GAStatusResponse;
      }
    },
    retry: 0,
    staleTime: 30_000,
  });

  useEffect(() => {
    if (status) setConnected(status.connected);
  }, [status]);

  // Handle OAuth callback
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const connected = urlParams.get('connected');
    const error = urlParams.get('error');

    if (connected === 'oauth') {
      toast.success("Successfully connected with Google OAuth!");
      refetchStatus();
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (error) {
      toast.error(`Connection failed: ${decodeURIComponent(error)}`);
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [refetchStatus]);

  const [range, setRange] = useState("28days");
  const { startDate, endDate } = useMemo(() => {
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    if (range === "7days") {
      const start = new Date(today);
      start.setDate(start.getDate() - 7);
      return { startDate: fmt(start), endDate: fmt(today) };
    }
    if (range === "90days") {
      const start = new Date(today);
      start.setDate(start.getDate() - 90);
      return { startDate: fmt(start), endDate: fmt(today) };
    }
    const start = new Date(today);
    start.setDate(start.getDate() - 28);
    return { startDate: fmt(start), endDate: fmt(today) };
  }, [range]);

  const { data: metrics, isLoading: loadingMetrics, error: metricsError, refetch: refetchMetrics, isFetching } = useQuery<LlmMetricsResponse>({
    queryKey: ["llm-metrics", startDate, endDate],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({ startDate, endDate });
        const res = await fetchWithRetry(`/api/ga/llm-metrics?${params.toString()}`, { credentials: "same-origin" });
        if (res.status === 401) {
          setConnected(false);
          return { totals: { sessions: 0, averageSessionDuration: 0, engagementRate: 0 }, sources: [] };
        }
        if (!res.ok) {
          let message = "Failed to load metrics";
          try {
            const j = await res.json();
            if (j?.error) message = j.error;
          } catch {
            message = await res.text().catch(() => message);
          }
          throw new Error(message);
        }
        return (await res.json()) as LlmMetricsResponse;
      } catch (e) {
        return { totals: { sessions: 0, averageSessionDuration: 0, engagementRate: 0 }, sources: [] } as LlmMetricsResponse;
      }
    },
    enabled: !!connected,
    retry: 0,
  });

  const onConnected = async () => {
    await refetchStatus();
    await refetchMetrics();
    await refetchPages();
  };

  const { data: pagesData, refetch: refetchPages, isFetching: fetchingPages, error: pagesError } = useQuery<LlmPagesResponse>({
    queryKey: ["llm-pages", startDate, endDate],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({ startDate, endDate });
        const res = await fetchWithRetry(`/api/ga/llm-pages?${params.toString()}`, { credentials: "same-origin" });
        if (res.status === 401) {
          setConnected(false);
          return { totals: { sessions: 0, averageSessionDuration: 0, engagementRate: 0 }, pages: [] };
        }
        if (!res.ok) {
          let message = "Failed to load pages";
          try {
            const j = await res.json();
            if (j?.error) message = j.error;
          } catch {
            message = await res.text().catch(() => message);
          }
          throw new Error(message);
        }
        return (await res.json()) as LlmPagesResponse;
      } catch (e) {
        return { totals: { sessions: 0, averageSessionDuration: 0, engagementRate: 0 }, pages: [] } as LlmPagesResponse;
      }
    },
    enabled: !!connected,
    retry: 0,
  });

  const { data: timeseries, refetch: refetchTimeseries } = useQuery<LlmTimeseriesResponse>({
    queryKey: ["llm-timeseries", startDate, endDate],
    queryFn: async () => {
      try {
        const params = new URLSearchParams({ startDate, endDate });
        const res = await fetchWithRetry(`/api/ga/llm-timeseries?${params.toString()}`, { credentials: "same-origin" });
        if (res.status === 401) {
          setConnected(false);
          return { points: [] } as LlmTimeseriesResponse;
        }
        if (!res.ok) throw new Error(await res.text());
        return (await res.json()) as LlmTimeseriesResponse;
      } catch {
        return { points: [] } as LlmTimeseriesResponse;
      }
    },
    enabled: !!connected,
    retry: 0,
  });

  const [selectedPage, setSelectedPage] = useState<string>("");
  const [pageIndex, setPageIndex] = useState<number>(1);
  const pageSize = 15;
  useEffect(() => { setPageIndex(1); }, [startDate, endDate]);
  useEffect(() => { setPageIndex(1); }, [pagesData?.pages?.length]);
  const totalRows = pagesData?.pages?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  const startRow = totalRows === 0 ? 0 : (pageIndex - 1) * pageSize + 1;
  const endRow = Math.min(totalRows, pageIndex * pageSize);
  const pagedRows = useMemo(() => (pagesData?.pages ?? []).slice((pageIndex - 1) * pageSize, pageIndex * pageSize), [pagesData, pageIndex]);
  const { data: pageSources, refetch: refetchPageSources } = useQuery<{ sources: LlmSourceMetrics[] }>({
    queryKey: ["llm-sources", selectedPage, startDate, endDate],
    queryFn: async () => {
      if (!selectedPage) return { sources: [] };
      try {
        const params = new URLSearchParams({ startDate, endDate, pagePath: selectedPage });
        const res = await fetchWithRetry(`/api/ga/llm-sources?${params.toString()}`, { credentials: "same-origin" });
        if (res.status === 401) {
          setConnected(false);
          return { sources: [] };
        }
        if (!res.ok) throw new Error(await res.text());
        return (await res.json()) as { sources: LlmSourceMetrics[] };
      } catch {
        return { sources: [] };
      }
    },
    enabled: !!connected && !!selectedPage,
    retry: 0,
  });

  function exportCsv(filename: string, rows: any[]) {
    const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
    const escape = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [keys.join(","), ...rows.map((r) => keys.map((k) => escape(r[k])).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted/30">
      <main className="mx-auto max-w-7xl px-4 py-10">
        {connected && status ? (
          <ConnectionStatus
            status={status}
            onDisconnected={() => {
              setConnected(false);
              refetchStatus();
            }}
          />
        ) : null}

        {connected ? (
          <section id="scorecards" className="mb-10">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold tracking-wide text-muted-foreground">Overview</h2>
              <div className="flex items-center gap-2">
                <RangeSelector value={range} onChange={setRange} />
                <Button variant="ghost" size="sm" onClick={() => { refetchMetrics(); refetchPages(); refetchTimeseries(); }}>Refresh</Button>
              </div>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard label="Sessions from LLMs" value={loadingMetrics ? "—" : (metrics?.totals.sessions ?? 0).toLocaleString()} />
              <KpiCard label="Active LLM sources" value={loadingMetrics ? "—" : String((metrics?.sources ?? []).filter((s) => s.sessions > 0).length)} />
              <KpiCard label="Pages with LLM traffic" value={String(pagesData?.pages.length ?? 0)} />
              <KpiCard
                label="Top referrer"
                value={(metrics?.sources?.[0]?.source ?? "—")}
                helper={(() => {
                  const top = metrics?.sources?.[0];
                  const total = metrics?.totals.sessions ?? 0;
                  const pct = top && total > 0 ? Math.round((top.sessions / total) * 100) : null;
                  return pct !== null ? `${pct}% of sessions` : undefined;
                })()}
              />
            </div>
          </section>
        ) : null}

        <section className="grid gap-8 lg:grid-cols-2 lg:items-center">
          <div className="space-y-6">
            <div>
              <span className="inline-flex items-center rounded-full border px-3 py-1 text-xs text-muted-foreground">
                GA4 + LLM Referrer Intelligence
              </span>
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
              Track website traffic driven by ChatGPT, Perplexity, Claude, Gemini, and more
            </h1>
            <p className="text-lg text-muted-foreground">
              Connect your GA4 property to automatically filter referrers from top LLMs and monitor sessions, average
              session duration, and engagement rate—no manual tagging required.
            </p>
            <div className="flex items-center gap-3">
              <Button asChild size="lg">
                <a href="#connect">Get started</a>
              </Button>
              <Button variant="outline" size="lg" onClick={() => setRange("28days")}>Last 28 days</Button>
            </div>
          </div>
          <Card className="relative overflow-hidden border-0 bg-gradient-to-br from-violet-500/10 via-indigo-500/10 to-cyan-500/10 p-0 shadow-none">
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(124,58,237,0.15),transparent_50%),radial-gradient(ellipse_at_bottom_right,rgba(99,102,241,0.15),transparent_50%)]" />
            <CardHeader>
              <CardTitle className="text-sm text-muted-foreground">
                {connected && (metrics?.sources?.length ?? 0) > 0 ? "LLM traffic share (your GA4)" : "LLM traffic share (example)"}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <SessionsBySourceChart
                data={
                  connected && (metrics?.sources?.length ?? 0) > 0
                    ? metrics!.sources
                    : [
                        { source: "ChatGPT", sessions: 1240, averageSessionDuration: 0, engagementRate: 0 },
                        { source: "Perplexity", sessions: 980, averageSessionDuration: 0, engagementRate: 0 },
                        { source: "Claude", sessions: 640, averageSessionDuration: 0, engagementRate: 0 },
                        { source: "Gemini", sessions: 420, averageSessionDuration: 0, engagementRate: 0 },
                        { source: "Copilot", sessions: 210, averageSessionDuration: 0, engagementRate: 0 },
                      ]
                }
              />
              {connected && (metrics?.sources?.length ?? 0) === 0 ? (
                <p className="mt-4 text-sm text-muted-foreground">No LLM referrer traffic for the selected range.</p>
              ) : null}
            </CardContent>
          </Card>
        </section>

        <section className="mt-12 grid gap-6" id="metrics">
          {connected ? (
            <>
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle>Sessions by LLM source</CardTitle>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => { refetchMetrics(); refetchPages(); }} disabled={isFetching || fetchingPages}>Refresh</Button>
                  </div>
                </CardHeader>
                <CardContent>
                  {metricsError ? (
                    <p className="text-sm text-destructive">{(metricsError as Error).message}</p>
                  ) : (
                    <SessionsBySourceChart data={metrics?.sources ?? []} />
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle>Pages receiving LLM traffic</CardTitle>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => exportCsv("llm-pages.csv", pagesData?.pages ?? [])}>Export CSV</Button>
                    <select
                      className="h-9 max-w-[320px] truncate rounded-md border px-2 text-sm"
                      value={selectedPage}
                      onChange={(e) => setSelectedPage(e.target.value)}
                    >
                      <option value="">Drilldown: choose a page…</option>
                      {pagedRows.map((p) => (
                        <option key={p.pagePath} value={p.pagePath}>{p.pagePath}</option>
                      ))}
                    </select>
                  </div>
                </CardHeader>
                <CardContent>
                  {pagesError ? (
                    <p className="text-sm text-destructive">{(pagesError as Error).message}</p>
                  ) : (
                    <div className="max-h-[520px] overflow-y-auto">
                      <PageTable rows={pagedRows} startDate={startDate} endDate={endDate} />
                    </div>
                  )}
                </CardContent>
                <div className="border-t px-6 py-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-muted-foreground">{totalRows ? `Showing ${startRow}–${endRow} of ${totalRows}` : "No results"}</div>
                    {totalRows > pageSize ? (
                      <Pagination>
                        <PaginationContent>
                          <PaginationItem>
                            <PaginationPrevious href="#" onClick={(e: any) => { e.preventDefault(); setPageIndex((p) => Math.max(1, p - 1)); }} />
                          </PaginationItem>
                          <PaginationItem>
                            <PaginationLink href="#" isActive>{pageIndex}</PaginationLink>
                          </PaginationItem>
                          {pageIndex + 1 <= totalPages ? (
                            <PaginationItem>
                              <PaginationLink href="#" onClick={(e: any) => { e.preventDefault(); setPageIndex(pageIndex + 1); }}>{pageIndex + 1}</PaginationLink>
                            </PaginationItem>
                          ) : null}
                          <PaginationItem>
                            <PaginationNext href="#" onClick={(e: any) => { e.preventDefault(); setPageIndex((p) => Math.min(totalPages, p + 1)); }} />
                          </PaginationItem>
                        </PaginationContent>
                      </Pagination>
                    ) : null}
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <CardTitle>LLM traffic over time</CardTitle>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => exportCsv("llm-timeseries.csv", (timeseries?.points ?? []))}>Export CSV</Button>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-6 lg:grid-cols-3">
                  <SessionsTimeseries points={timeseries?.points ?? []} />
                  <DurationTimeseries points={timeseries?.points ?? []} />
                  <EngagementTimeseries points={timeseries?.points ?? []} />
                </CardContent>
              </Card>

              {selectedPage ? (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0">
                    <CardTitle>Top LLM sources for {selectedPage}</CardTitle>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => exportCsv("llm-sources-page.csv", pageSources?.sources ?? [])}>Export CSV</Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <SessionsBySourceChart data={pageSources?.sources ?? []} />
                  </CardContent>
                </Card>
              ) : null}
            </>
          ) : (
            <AuthMethodSelector onConnected={onConnected} />
          )}
        </section>

        <section id="how-it-works" className="mt-16 grid gap-6 sm:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Connect GA4</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Grant a service account Viewer access to your GA4 property and paste the JSON here.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Auto-filter LLM referrers</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              We filter the page referrer dimension to detect visits from ChatGPT, Perplexity, Claude, Gemini, and more.
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Monitor key metrics</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Track sessions, average session duration, engagement rate, and compare sources over time.
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}

function RangeSelector({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="inline-flex items-center gap-1 rounded-md border p-1 text-xs">
      <Button variant={value === "7days" ? "default" : "ghost"} size="sm" onClick={() => onChange("7days")}>
        7d
      </Button>
      <Button variant={value === "28days" ? "default" : "ghost"} size="sm" onClick={() => onChange("28days")}>
        28d
      </Button>
      <Button variant={value === "90days" ? "default" : "ghost"} size="sm" onClick={() => onChange("90days")}>
        90d
      </Button>
    </div>
  );
}

function secondsToClock(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  const parts = [h, m, sec].map((n) => String(n).padStart(2, "0"));
  return `${parts[0]}:${parts[1]}:${parts[2]}`;
}
