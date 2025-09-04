import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Area, AreaChart, CartesianGrid, XAxis, YAxis, Tooltip } from "recharts";
import type { LlmTimeseriesPoint } from "@shared/api";

export function SessionsTimeseries({ points }: { points: LlmTimeseriesPoint[] }) {
  const config = {
    sessions: { label: "Sessions", color: "hsl(var(--primary))" },
  } satisfies ChartConfig;
  const data = points.map((p) => ({ date: p.date, sessions: p.sessions }));
  return (
    <ChartContainer config={config} className="h-64 w-full">
      <AreaChart data={data} margin={{ left: 12, right: 12 }}>
        <defs>
          <linearGradient id="fillSessions" x1="0" x2="0" y1="0" y2="1">
            <stop offset="5%" stopColor="var(--color-sessions)" stopOpacity={0.3} />
            <stop offset="95%" stopColor="var(--color-sessions)" stopOpacity={0.05} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis tickLine={false} axisLine={false} />
        <Area dataKey="sessions" type="monotone" stroke="var(--color-sessions)" fill="url(#fillSessions)" strokeWidth={2} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
      </AreaChart>
    </ChartContainer>
  );
}

export function DurationTimeseries({ points }: { points: LlmTimeseriesPoint[] }) {
  const config = { duration: { label: "Avg duration (s)", color: "hsl(var(--accent))" } } satisfies ChartConfig;
  const data = points.map((p) => ({ date: p.date, duration: Math.round(p.averageSessionDuration) }));
  return (
    <ChartContainer config={config} className="h-64 w-full">
      <AreaChart data={data} margin={{ left: 12, right: 12 }}>
        <defs>
          <linearGradient id="fillDuration" x1="0" x2="0" y1="0" y2="1">
            <stop offset="5%" stopColor="var(--color-duration)" stopOpacity={0.3} />
            <stop offset="95%" stopColor="var(--color-duration)" stopOpacity={0.05} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis tickLine={false} axisLine={false} />
        <Area dataKey="duration" type="monotone" stroke="var(--color-duration)" fill="url(#fillDuration)" strokeWidth={2} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
      </AreaChart>
    </ChartContainer>
  );
}

export function EngagementTimeseries({ points }: { points: LlmTimeseriesPoint[] }) {
  const config = { engagement: { label: "Engagement rate %", color: "hsl(var(--ring))" } } satisfies ChartConfig;
  const data = points.map((p) => ({ date: p.date, engagement: Math.round(p.engagementRate * 100) }));
  return (
    <ChartContainer config={config} className="h-64 w-full">
      <AreaChart data={data} margin={{ left: 12, right: 12 }}>
        <defs>
          <linearGradient id="fillEng" x1="0" x2="0" y1="0" y2="1">
            <stop offset="5%" stopColor="var(--color-engagement)" stopOpacity={0.3} />
            <stop offset="95%" stopColor="var(--color-engagement)" stopOpacity={0.05} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={24} />
        <YAxis tickLine={false} axisLine={false} />
        <Area dataKey="engagement" type="monotone" stroke="var(--color-engagement)" fill="url(#fillEng)" strokeWidth={2} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
      </AreaChart>
    </ChartContainer>
  );
}
