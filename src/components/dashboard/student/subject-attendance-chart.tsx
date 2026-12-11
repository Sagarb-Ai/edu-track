"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartCard } from "@/components/dashboard/chart-card";
import { ATTENDANCE_WARNING_THRESHOLD } from "@/lib/attendance/calculations";
import type { SubjectAttendanceStat } from "@/types/attendance";

export function StudentSubjectAttendanceChart({
  data,
  isLoading = false,
}: {
  data: SubjectAttendanceStat[];
  isLoading?: boolean;
}) {
  return (
    <ChartCard
      title="Subject-Wise Attendance"
      description="Your percentage per enrolled subject against the 75% target"
      isLoading={isLoading}
      isEmpty={data.length === 0}
      emptyTitle="No subject attendance yet"
      emptyDescription="Completed session statistics per subject will appear here."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          <XAxis
            dataKey="subjectCode"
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
            formatter={(value) => [`${Number(value ?? 0).toFixed(1)}%`, "Attendance"]}
          />
          <ReferenceLine
            y={ATTENDANCE_WARNING_THRESHOLD}
            stroke="#e11d48"
            strokeDasharray="4 4"
            label={{
              value: "75% Min",
              position: "insideTopRight",
              fill: "#e11d48",
              fontSize: 11,
            }}
          />
          <Bar
            dataKey="attendancePercentage"
            fill="#4f46e5"
            radius={[6, 6, 0, 0]}
            maxBarSize={48}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
