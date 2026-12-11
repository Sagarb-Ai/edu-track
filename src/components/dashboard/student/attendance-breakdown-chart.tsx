"use client";

import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { ChartCard } from "@/components/dashboard/chart-card";

const COLORS = ["#10b981", "#f43f5e"];

export function StudentAttendanceBreakdownChart({
  presentCount,
  absentCount,
  isLoading = false,
}: {
  presentCount: number;
  absentCount: number;
  isLoading?: boolean;
}) {
  const total = presentCount + absentCount;
  const data = [
    { name: "Present", value: presentCount },
    { name: "Absent", value: absentCount },
  ];

  return (
    <ChartCard
      title="Attendance Distribution"
      description="Present vs Absent across completed sessions"
      isLoading={isLoading}
      isEmpty={total === 0}
      emptyTitle="No completed sessions yet"
      emptyDescription="Your attendance distribution will appear after your teacher closes a session."
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={56}
            outerRadius={86}
            paddingAngle={3}
          >
            {data.map((entry, idx) => (
              <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) => [`${Number(value ?? 0)} session(s)`, "Count"]}
          />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
