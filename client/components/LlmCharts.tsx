import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import type { LlmSourceMetrics } from "@shared/api";

export function SessionsBySourceChart({ data }: { data: LlmSourceMetrics[] }) {
  const config = {
    sessions: {
      label: "Sessions",
      color: "hsl(var(--primary))",
    },
  } satisfies ChartConfig;

  const chartData = data.map((d) => ({ source: d.source, sessions: d.sessions }));

  return (
    <ChartContainer config={config} className="h-80 w-full">
      <BarChart data={chartData}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="source" tickLine={false} axisLine={false} interval={0} angle={-20} textAnchor="end" height={60} />
        <YAxis tickLine={false} axisLine={false} />
        <Bar dataKey="sessions" fill="var(--color-sessions)" radius={6} />
        <ChartTooltip cursor={{ fill: "hsl(var(--muted))" }} content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
      </BarChart>
    </ChartContainer>
  );
}
