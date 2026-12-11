"use client";

import { useMemo, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import {
  assignStudentsToClassAction,
  createClassAction,
  deleteClassAction,
  getClassStudentIdsAction,
  listClassesAction,
  updateClassAction,
} from "@/lib/actions/teacher-classes";
import { classSchema, type ClassInput } from "@/lib/validations/academic";
import type { ClassSummary, StudentWithClasses } from "@/types/academic";
import { DataTableCard } from "@/components/shared/data-table";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TableCell, TableRow } from "@/components/ui/table";

export function ClassesManager({
  initialClasses,
  students,
}: {
  initialClasses: ClassSummary[];
  students: StudentWithClasses[];
}) {
  const [classes, setClasses] = useState<ClassSummary[]>(initialClasses);
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassSummary | null>(null);
  const [deletingClass, setDeletingClass] = useState<ClassSummary | null>(null);
  const [assigningClass, setAssigningClass] = useState<ClassSummary | null>(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();

  const filteredClasses = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return classes;
    return classes.filter(
      (c) =>
        c.code.toLowerCase().includes(term) ||
        c.name.toLowerCase().includes(term) ||
        c.semester.toLowerCase().includes(term),
    );
  }, [classes, search]);

  const form = useForm<ClassInput>({
    resolver: zodResolver(classSchema),
    defaultValues: {
      code: "",
      name: "",
      academicYear: "2026-2027",
      semester: "Semester 1",
      description: "",
    },
  });

  async function refreshClasses() {
    setIsLoadingList(true);
    const res = await listClassesAction();
    if (res.ok) setClasses(res.data);
    else setFeedback({ type: "error", message: res.error });
    setIsLoadingList(false);
  }

  function openCreate() {
    setEditingClass(null);
    form.reset({
      code: "",
      name: "",
      academicYear: "2026-2027",
      semester: "Semester 1",
      description: "",
    });
    setFormOpen(true);
  }

  function openEdit(cls: ClassSummary) {
    setEditingClass(cls);
    form.reset({
      id: cls.id,
      code: cls.code,
      name: cls.name,
      academicYear: cls.academicYear,
      semester: cls.semester,
      description: cls.description ?? "",
    });
    setFormOpen(true);
  }

  function handleSaveClass(values: ClassInput) {
    setFeedback(null);
    startTransition(async () => {
      const res = editingClass
        ? await updateClassAction({ ...values, id: editingClass.id })
        : await createClassAction(values);

      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFormOpen(false);
      setFeedback({
        type: "success",
        message: editingClass ? "Class updated." : "Class created.",
      });
      await refreshClasses();
    });
  }

  function openAssignStudents(cls: ClassSummary) {
    setAssigningClass(cls);
    startTransition(async () => {
      const res = await getClassStudentIdsAction(cls.id);
      if (res.ok) {
        setSelectedStudentIds(res.data);
      } else {
        setFeedback({ type: "error", message: res.error });
      }
    });
  }

  function handleSaveEnrollments() {
    if (!assigningClass) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await assignStudentsToClassAction({
        classId: assigningClass.id,
        studentIds: selectedStudentIds,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setAssigningClass(null);
      setFeedback({
        type: "success",
        message: "Class student roster updated.",
      });
      await refreshClasses();
    });
  }

  function handleConfirmDelete() {
    if (!deletingClass) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteClassAction(deletingClass.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setDeletingClass(null);
      setFeedback({ type: "success", message: "Class deleted." });
      await refreshClasses();
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Class Management</h1>
          <p className="text-sm text-muted-foreground">
            Create academic cohorts and manage enrolled student rosters.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-1.5 size-4" />
          New Class
        </Button>
      </div>

      {feedback && (
        <Alert variant={feedback.type === "error" ? "destructive" : "default"}>
          {feedback.type === "error" ? (
            <AlertCircle className="size-4" />
          ) : (
            <CheckCircle2 className="size-4 text-emerald-600" />
          )}
          <AlertDescription>{feedback.message}</AlertDescription>
        </Alert>
      )}

      <DataTableCard
        title="Classes & Cohorts"
        description={`${filteredClasses.length} class(es) configured`}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search class code, name, or semester..."
        isLoading={isLoadingList}
        isEmpty={filteredClasses.length === 0}
        emptyTitle="No classes yet"
        emptyDescription="Create a class to organize students and subjects."
        columns={[
          { key: "code", label: "Code" },
          { key: "name", label: "Class Name" },
          { key: "term", label: "Term" },
          { key: "students", label: "Students" },
          { key: "subjects", label: "Subjects" },
          { key: "actions", label: "Actions", className: "text-right" },
        ]}
      >
        {filteredClasses.map((cls) => (
          <TableRow key={cls.id}>
            <TableCell>
              <Badge variant="outline" className="font-mono">
                {cls.code}
              </Badge>
            </TableCell>
            <TableCell>
              <div className="font-medium">{cls.name}</div>
              {cls.description && (
                <div className="line-clamp-1 text-xs text-muted-foreground">
                  {cls.description}
                </div>
              )}
            </TableCell>
            <TableCell className="text-xs text-muted-foreground">
              {cls.academicYear} • {cls.semester}
            </TableCell>
            <TableCell>{cls.studentCount}</TableCell>
            <TableCell>{cls.subjectCount}</TableCell>
            <TableCell className="text-right">
              <div className="flex justify-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => openAssignStudents(cls)}
                  aria-label={`Assign students to ${cls.name}`}
                >
                  <Users className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => openEdit(cls)}
                  aria-label={`Edit ${cls.name}`}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeletingClass(cls)}
                  aria-label={`Delete ${cls.name}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </DataTableCard>

      {/* Create / Edit Class Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingClass ? "Edit Class" : "Create New Class"}
            </DialogTitle>
            <DialogDescription>
              Define the class code, cohort name, and academic term.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={form.handleSubmit(handleSaveClass)}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cls-code">Class Code</Label>
                <Input
                  id="cls-code"
                  {...form.register("code")}
                  placeholder="CS-2026-A"
                />
                {form.formState.errors.code && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.code.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cls-year">Academic Year</Label>
                <Input
                  id="cls-year"
                  {...form.register("academicYear")}
                  placeholder="2026-2027"
                />
                {form.formState.errors.academicYear && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.academicYear.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cls-name">Class Name</Label>
                <Input
                  id="cls-name"
                  {...form.register("name")}
                  placeholder="B.Sc. Computer Science - A"
                />
                {form.formState.errors.name && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.name.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cls-sem">Semester</Label>
                <Input
                  id="cls-sem"
                  {...form.register("semester")}
                  placeholder="Semester 5"
                />
                {form.formState.errors.semester && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.semester.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cls-desc">Description</Label>
              <Textarea
                id="cls-desc"
                rows={3}
                {...form.register("description")}
                placeholder="Optional cohort notes..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                {editingClass ? "Save Changes" : "Create Class"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Students Dialog */}
      <Dialog
        open={Boolean(assigningClass)}
        onOpenChange={(open) => !open && setAssigningClass(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Assign Students — {assigningClass?.code}
            </DialogTitle>
            <DialogDescription>
              Select students enrolled in {assigningClass?.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border p-3">
            {students.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No students provisioned yet.
              </p>
            ) : (
              students.map((stu) => {
                const checked = selectedStudentIds.includes(stu.id);
                return (
                  <label
                    key={stu.id}
                    className="flex cursor-pointer items-center justify-between gap-2 text-sm"
                  >
                    <span className="flex items-center gap-2.5">
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(isChecked) => {
                          setSelectedStudentIds((prev) =>
                            isChecked
                              ? [...prev, stu.id]
                              : prev.filter((id) => id !== stu.id),
                          );
                        }}
                      />
                      <span>{stu.fullName}</span>
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {stu.studentIdNumber ?? ""}
                    </span>
                  </label>
                );
              })
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAssigningClass(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isPending}
              onClick={handleSaveEnrollments}
            >
              {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Save Roster
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(deletingClass)}
        onOpenChange={(open) => !open && setDeletingClass(null)}
        title="Delete Class"
        description={`Delete ${deletingClass?.code} (${deletingClass?.name})? Class enrollments and attendance sessions linked to this class will be removed.`}
        confirmLabel="Delete Class"
        isPending={isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
