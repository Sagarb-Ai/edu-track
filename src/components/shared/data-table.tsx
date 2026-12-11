"use client";

import type { ReactNode } from "react";
import { Search } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, ErrorState, TableSkeleton } from "./state-views";

export interface DataTableColumn {
  key: string;
  label: string;
  className?: string;
}

export function DataTableCard({
  title,
  description,
  columns,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  filterSlot,
  headerActions,
  isLoading = false,
  errorMessage,
  onRetry,
  isEmpty = false,
  emptyTitle = "No records found",
  emptyDescription = "There are no matching items to display right now.",
  children,
}: {
  title: string;
  description?: string;
  columns: DataTableColumn[];
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filterSlot?: ReactNode;
  headerActions?: ReactNode;
  isLoading?: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0">
      <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base">{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {headerActions && <div className="flex flex-wrap gap-2">{headerActions}</div>}
      </CardHeader>
      <CardContent className="space-y-4">
        {(onSearchChange || filterSlot) && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {onSearchChange && (
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
                <Input
                  value={searchValue ?? ""}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="pl-8"
                  aria-label={searchPlaceholder}
                />
              </div>
            )}
            {filterSlot && (
              <div className="flex flex-wrap items-center gap-2">{filterSlot}</div>
            )}
          </div>
        )}

        {isLoading ? (
          <TableSkeleton rows={4} />
        ) : errorMessage ? (
          <ErrorState message={errorMessage} onRetry={onRetry} />
        ) : isEmpty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40">
                  {columns.map((col) => (
                    <TableHead key={col.key} className={col.className}>
                      {col.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>{children}</TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
