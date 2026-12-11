"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard } from "@/components/dashboard/chart-card";
import type { WeeklyAttendancePoint } from "@/types/attendance";

export function AttendanceTrendChart({
  data,
  isLoading = false,
  errorMessage,
}: {
  data: WeeklyAttendancePoint[];
  isLoading?: boolean;
  errorMessage?: string | null;
}) {
  return (
    <ChartCard
      title="Attendance Trend (Completed Sessions)"
      description="Session-by-session present percentage across recent teaching dates"
      isLoading={isLoading}
      isEmpty={data.length === 0}
      emptyTitle="No completed sessions yet"
      emptyDescription="Complete an attendance session to plot historical attendance trends."
      errorMessage={errorMessage}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="presentFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#4f46e5" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 12, fill: "#64748b" }}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            domain={[0, 100]}
            unit="%"
            tick={{ fontSize: 12, fill: "#64748b" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            formatter={(value) => [`${Number(value ?? 0).toFixed(1)}%`, "Present Rate"]}
            contentStyle={{
              borderRadius: "8px",
              border: "1px solid #e2e8f0",
              fontSize: "12px",
            }}
          />
          <Area
            type="monotone"
            dataKey="presentRate"
            stroke="#4f46e5"
            strokeWidth={2.5}
            fill="url(#presentFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
