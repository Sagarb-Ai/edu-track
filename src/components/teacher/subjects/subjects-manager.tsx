"use client";

import { useMemo, useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
} from "lucide-react";
import {
  assignTeachersToSubjectAction,
  createSubjectAction,
  deleteSubjectAction,
  listSubjectsAction,
  updateSubjectAction,
} from "@/lib/actions/teacher-subjects";
import { subjectSchema, type SubjectInput } from "@/lib/validations/academic";
import type {
  ClassSummary,
  SubjectSummary,
  TeacherDirectoryEntry,
} from "@/types/academic";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { TableCell, TableRow } from "@/components/ui/table";

export function SubjectsManager({
  initialSubjects,
  classes,
  teachers,
}: {
  initialSubjects: SubjectSummary[];
  classes: ClassSummary[];
  teachers: TeacherDirectoryEntry[];
}) {
  const [subjects, setSubjects] = useState<SubjectSummary[]>(initialSubjects);
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectSummary | null>(
    null,
  );
  const [deletingSubject, setDeletingSubject] = useState<SubjectSummary | null>(
    null,
  );
  const [assigningSubject, setAssigningSubject] =
    useState<SubjectSummary | null>(null);
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
  const [isPending, startTransition] = useTransition();

  const filteredSubjects = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return subjects;
    return subjects.filter(
      (s) =>
        s.code.toLowerCase().includes(term) ||
        s.name.toLowerCase().includes(term) ||
        (s.className ?? "").toLowerCase().includes(term),
    );
  }, [subjects, search]);

  const form = useForm<SubjectInput>({
    resolver: zodResolver(subjectSchema),
    defaultValues: {
      code: "",
      name: "",
      classId: null,
      credits: 3,
      description: "",
    },
  });

  const classLabelById = useMemo(
    () => new Map(classes.map((c) => [c.id, `${c.code} — ${c.name}`])),
    [classes],
  );

  async function refreshSubjects() {
    setIsLoadingList(true);
    const res = await listSubjectsAction();
    if (res.ok) setSubjects(res.data);
    else setFeedback({ type: "error", message: res.error });
    setIsLoadingList(false);
  }

  function openCreate() {
    setEditingSubject(null);
    form.reset({
      code: "",
      name: "",
      classId: classes[0]?.id ?? null,
      credits: 3,
      description: "",
    });
    setFormOpen(true);
  }

  function openEdit(subj: SubjectSummary) {
    setEditingSubject(subj);
    form.reset({
      id: subj.id,
      code: subj.code,
      name: subj.name,
      classId: subj.classId,
      credits: subj.credits,
      description: subj.description ?? "",
    });
    setFormOpen(true);
  }

  function handleSaveSubject(values: SubjectInput) {
    setFeedback(null);
    startTransition(async () => {
      const res = editingSubject
        ? await updateSubjectAction({ ...values, id: editingSubject.id })
        : await createSubjectAction(values);

      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setFormOpen(false);
      setFeedback({
        type: "success",
        message: editingSubject ? "Subject updated." : "Subject created.",
      });
      await refreshSubjects();
    });
  }

  function openAssignTeachers(subj: SubjectSummary) {
    setAssigningSubject(subj);
    setSelectedTeacherIds(subj.teachers.map((t) => t.id));
  }

  function handleSaveTeachers() {
    if (!assigningSubject) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await assignTeachersToSubjectAction({
        subjectId: assigningSubject.id,
        teacherIds: selectedTeacherIds,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setAssigningSubject(null);
      setFeedback({
        type: "success",
        message: "Assigned teachers updated.",
      });
      await refreshSubjects();
    });
  }

  function handleConfirmDelete() {
    if (!deletingSubject) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteSubjectAction(deletingSubject.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setDeletingSubject(null);
      setFeedback({ type: "success", message: "Subject deleted." });
      await refreshSubjects();
    });
  }

  const rawWatchedClassId = useWatch({
    control: form.control,
    name: "classId",
  });
  const watchedClassId = rawWatchedClassId ?? "none";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Subject Management</h1>
          <p className="text-sm text-muted-foreground">
            Create subjects, link them to classes, and assign responsible teachers.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="mr-1.5 size-4" />
          New Subject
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
        title="Academic Subjects"
        description={`${filteredSubjects.length} subject(s) configured`}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search subject code, title, or class..."
        isLoading={isLoadingList}
        isEmpty={filteredSubjects.length === 0}
        emptyTitle="No subjects yet"
        emptyDescription="Create a subject and link it to a class."
        columns={[
          { key: "code", label: "Code" },
          { key: "name", label: "Subject Name" },
          { key: "class", label: "Class" },
          { key: "credits", label: "Credits" },
          { key: "teachers", label: "Assigned Teachers" },
          { key: "actions", label: "Actions", className: "text-right" },
        ]}
      >
        {filteredSubjects.map((subj) => (
          <TableRow key={subj.id}>
            <TableCell>
              <Badge variant="outline" className="font-mono">
                {subj.code}
              </Badge>
            </TableCell>
            <TableCell>
              <div className="font-medium">{subj.name}</div>
              {subj.description && (
                <div className="line-clamp-1 text-xs text-muted-foreground">
                  {subj.description}
                </div>
              )}
            </TableCell>
            <TableCell>
              {subj.classCode ? (
                <Badge variant="secondary">{subj.classCode}</Badge>
              ) : (
                <span className="text-xs text-muted-foreground">Unlinked</span>
              )}
            </TableCell>
            <TableCell>{subj.credits}</TableCell>
            <TableCell>
              <div className="flex flex-wrap gap-1">
                {subj.teachers.length === 0 ? (
                  <span className="text-xs text-muted-foreground">
                    Unassigned
                  </span>
                ) : (
                  subj.teachers.map((t) => (
                    <Badge key={t.id} variant="outline">
                      {t.fullName}
                    </Badge>
                  ))
                )}
              </div>
            </TableCell>
            <TableCell className="text-right">
              <div className="flex justify-end gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => openAssignTeachers(subj)}
                  aria-label={`Assign teachers to ${subj.name}`}
                >
                  <UserPlus className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => openEdit(subj)}
                  aria-label={`Edit ${subj.name}`}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeletingSubject(subj)}
                  aria-label={`Delete ${subj.name}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </DataTableCard>

      {/* Create / Edit Subject Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingSubject ? "Edit Subject" : "Create New Subject"}
            </DialogTitle>
            <DialogDescription>
              Configure subject code, credits, and primary class link.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={form.handleSubmit(handleSaveSubject)}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="subj-code">Subject Code</Label>
                <Input
                  id="subj-code"
                  {...form.register("code")}
                  placeholder="CS-304"
                />
                {form.formState.errors.code && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.code.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="subj-credits">Credits</Label>
                <Input
                  id="subj-credits"
                  type="number"
                  min={1}
                  max={12}
                  {...form.register("credits", { valueAsNumber: true })}
                />
                {form.formState.errors.credits && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.credits.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subj-name">Subject Name</Label>
              <Input
                id="subj-name"
                {...form.register("name")}
                placeholder="Operating Systems"
              />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">
                  {form.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Linked Class</Label>
              <Select
                value={watchedClassId}
                onValueChange={(v) =>
                  form.setValue("classId", !v || v === "none" ? null : v)
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(v) =>
                      !v || v === "none"
                        ? "No class linked"
                        : (classLabelById.get(v) ?? v)
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No class linked</SelectItem>
                  {classes.map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.code} — {cls.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="subj-desc">Description</Label>
              <Textarea
                id="subj-desc"
                rows={3}
                {...form.register("description")}
                placeholder="Course syllabus overview..."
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
                {editingSubject ? "Save Changes" : "Create Subject"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Teachers Dialog */}
      <Dialog
        open={Boolean(assigningSubject)}
        onOpenChange={(open) => !open && setAssigningSubject(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Assign Teachers — {assigningSubject?.code}
            </DialogTitle>
            <DialogDescription>
              Select faculty responsible for {assigningSubject?.name}.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg border p-3">
            {teachers.map((teacher) => {
              const checked = selectedTeacherIds.includes(teacher.id);
              return (
                <label
                  key={teacher.id}
                  className="flex cursor-pointer items-center justify-between gap-2 text-sm"
                >
                  <span className="flex items-center gap-2.5">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(isChecked) => {
                        setSelectedTeacherIds((prev) =>
                          isChecked
                            ? [...prev, teacher.id]
                            : prev.filter((id) => id !== teacher.id),
                        );
                      }}
                    />
                    <span>{teacher.fullName}</span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {teacher.department ?? ""}
                  </span>
                </label>
              );
            })}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAssigningSubject(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isPending}
              onClick={handleSaveTeachers}
            >
              {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Save Assignments
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(deletingSubject)}
        onOpenChange={(open) => !open && setDeletingSubject(null)}
        title="Delete Subject"
        description={`Delete ${deletingSubject?.code} (${deletingSubject?.name})? Attendance sessions tied to this subject will also be removed.`}
        confirmLabel="Delete Subject"
        isPending={isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
