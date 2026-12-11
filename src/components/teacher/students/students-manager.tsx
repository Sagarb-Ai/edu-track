"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FolderPlus,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import {
  assignClassesToStudentAction,
  createStudentAction,
  deleteStudentAction,
  listStudentsAction,
  updateStudentAction,
} from "@/lib/actions/teacher-students";
import {
  createStudentSchema,
  updateStudentSchema,
  type CreateStudentInput,
  type UpdateStudentInput,
} from "@/lib/validations/academic";
import type { ClassSummary, StudentWithClasses } from "@/types/academic";
import { DataTableCard } from "@/components/shared/data-table";
import { ConfirmDeleteDialog } from "@/components/shared/confirm-delete-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import { TableCell, TableRow } from "@/components/ui/table";
import { cn } from "cn";

export function StudentsManager({
  initialStudents,
  classes,
}: {
  initialStudents: StudentWithClasses[];
  classes: ClassSummary[];
}) {
  const [students, setStudents] = useState<StudentWithClasses[]>(initialStudents);
  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [classFilter, setClassFilter] = useState("all");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [isLoadingList, setIsLoadingList] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentWithClasses | null>(
    null,
  );
  const [assigningStudent, setAssigningStudent] =
    useState<StudentWithClasses | null>(null);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [deletingStudent, setDeletingStudent] =
    useState<StudentWithClasses | null>(null);
  const [isPending, startTransition] = useTransition();

  const departments = useMemo(() => {
    const set = new Set<string>();
    for (const s of students) {
      if (s.department) set.add(s.department);
    }
    return Array.from(set).sort();
  }, [students]);

  const filteredStudents = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students.filter((s) => {
      if (departmentFilter !== "all" && s.department !== departmentFilter) {
        return false;
      }
      if (
        classFilter !== "all" &&
        !s.classes.some((c) => c.id === classFilter)
      ) {
        return false;
      }
      if (!term) return true;
      return (
        s.fullName.toLowerCase().includes(term) ||
        s.email.toLowerCase().includes(term) ||
        (s.studentIdNumber ?? "").toLowerCase().includes(term)
      );
    });
  }, [students, search, departmentFilter, classFilter]);

  const createForm = useForm<CreateStudentInput>({
    resolver: zodResolver(createStudentSchema) as never,
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      studentIdNumber: "",
      department: "Computer Science",
      classIds: [],
    },
  });

  const createClassIds = useWatch({
    control: createForm.control,
    name: "classIds",
  });

  const editForm = useForm<UpdateStudentInput>({
    resolver: zodResolver(updateStudentSchema),
    defaultValues: {
      id: "",
      fullName: "",
      studentIdNumber: "",
      department: "",
    },
  });

  async function refreshStudents() {
    setIsLoadingList(true);
    const res = await listStudentsAction();
    if (res.ok) {
      setStudents(res.data);
    } else {
      setFeedback({ type: "error", message: res.error });
    }
    setIsLoadingList(false);
  }

  function handleCreateSubmit(values: CreateStudentInput) {
    setFeedback(null);
    startTransition(async () => {
      const res = await createStudentAction(values);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setCreateOpen(false);
      createForm.reset();
      setFeedback({ type: "success", message: "Student created successfully." });
      await refreshStudents();
    });
  }

  function openEditDialog(student: StudentWithClasses) {
    setEditingStudent(student);
    editForm.reset({
      id: student.id,
      fullName: student.fullName,
      studentIdNumber: student.studentIdNumber ?? "",
      department: student.department ?? "",
    });
  }

  function handleEditSubmit(values: UpdateStudentInput) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateStudentAction(values);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setEditingStudent(null);
      setFeedback({ type: "success", message: "Student details updated." });
      await refreshStudents();
    });
  }

  function openAssignDialog(student: StudentWithClasses) {
    setAssigningStudent(student);
    setSelectedClassIds(student.classes.map((c) => c.id));
  }

  function handleSaveClassAssignments() {
    if (!assigningStudent) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await assignClassesToStudentAction({
        studentId: assigningStudent.id,
        classIds: selectedClassIds,
      });
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setAssigningStudent(null);
      setFeedback({
        type: "success",
        message: "Student class enrollments updated.",
      });
      await refreshStudents();
    });
  }

  function handleConfirmDelete() {
    if (!deletingStudent) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteStudentAction(deletingStudent.id);
      if (!res.ok) {
        setFeedback({ type: "error", message: res.error });
        return;
      }
      setDeletingStudent(null);
      setFeedback({ type: "success", message: "Student account deleted." });
      await refreshStudents();
    });
  }

  const classLabelById = useMemo(
    () => new Map(classes.map((c) => [c.id, `${c.code} — ${c.name}`])),
    [classes],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Student Management</h1>
          <p className="text-sm text-muted-foreground">
            Provision student accounts, update details, and assign classes.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1.5 size-4" />
          Add Student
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
        title="Enrolled Students"
        description={`${filteredStudents.length} student(s) matching current filters`}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search name, email, or student ID..."
        isLoading={isLoadingList}
        isEmpty={filteredStudents.length === 0}
        emptyTitle="No students found"
        emptyDescription="Add a student account or clear your search/filter criteria."
        filterSlot={
          <>
            <Select
              value={departmentFilter}
              onValueChange={(v) => setDepartmentFilter(v ?? "all")}
            >
              <SelectTrigger className="w-44">
                <SelectValue>
                  {(v) => (v === "all" || !v ? "All Departments" : v)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Departments</SelectItem>
                {departments.map((dept) => (
                  <SelectItem key={dept} value={dept}>
                    {dept}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={classFilter}
              onValueChange={(v) => setClassFilter(v ?? "all")}
            >
              <SelectTrigger className="w-48">
                <SelectValue>
                  {(v) =>
                    v === "all" || !v
                      ? "All Classes"
                      : (classLabelById.get(v) ?? v)
                  }
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Classes</SelectItem>
                {classes.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>
                    {cls.code} — {cls.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        }
        columns={[
          { key: "student", label: "Student" },
          { key: "idNumber", label: "Student ID" },
          { key: "department", label: "Department" },
          { key: "classes", label: "Assigned Classes" },
          { key: "actions", label: "Actions", className: "text-right" },
        ]}
      >
        {filteredStudents.map((stu) => (
          <TableRow key={stu.id}>
            <TableCell>
              <div className="font-medium text-foreground">{stu.fullName}</div>
              <div className="text-xs text-muted-foreground">{stu.email}</div>
            </TableCell>
            <TableCell className="font-mono text-xs">
              {stu.studentIdNumber ?? "—"}
            </TableCell>
            <TableCell>{stu.department ?? "—"}</TableCell>
            <TableCell>
              <div className="flex flex-wrap gap-1">
                {stu.classes.length === 0 ? (
                  <span className="text-xs text-muted-foreground">Unassigned</span>
                ) : (
                  stu.classes.map((c) => (
                    <Badge key={c.id} variant="secondary">
                      {c.code}
                    </Badge>
                  ))
                )}
              </div>
            </TableCell>
            <TableCell className="text-right">
              <div className="flex justify-end gap-1">
                <Link
                  href={`/teacher/students/${stu.id}`}
                  className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }))}
                  aria-label={`View ${stu.fullName}`}
                >
                  <Eye className="size-4" />
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => openAssignDialog(stu)}
                  aria-label={`Assign classes for ${stu.fullName}`}
                >
                  <FolderPlus className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => openEditDialog(stu)}
                  aria-label={`Edit ${stu.fullName}`}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeletingStudent(stu)}
                  aria-label={`Delete ${stu.fullName}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </TableCell>
          </TableRow>
        ))}
      </DataTableCard>

      {/* Create Student Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Provision New Student</DialogTitle>
            <DialogDescription>
              Creates an authenticated student account and profile.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={createForm.handleSubmit(handleCreateSubmit)}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="create-fullName">Full Name</Label>
                <Input
                  id="create-fullName"
                  {...createForm.register("fullName")}
                  placeholder="Alex Rivera"
                />
                {createForm.formState.errors.fullName && (
                  <p className="text-xs text-destructive">
                    {createForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-studentId">Student ID</Label>
                <Input
                  id="create-studentId"
                  {...createForm.register("studentIdNumber")}
                  placeholder="CS23045"
                />
                {createForm.formState.errors.studentIdNumber && (
                  <p className="text-xs text-destructive">
                    {createForm.formState.errors.studentIdNumber.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="create-email">Email</Label>
                <Input
                  id="create-email"
                  type="email"
                  {...createForm.register("email")}
                  placeholder="alex@edutrack.local"
                />
                {createForm.formState.errors.email && (
                  <p className="text-xs text-destructive">
                    {createForm.formState.errors.email.message}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="create-department">Department</Label>
                <Input
                  id="create-department"
                  {...createForm.register("department")}
                  placeholder="Computer Science"
                />
                {createForm.formState.errors.department && (
                  <p className="text-xs text-destructive">
                    {createForm.formState.errors.department.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-password">Temporary Password</Label>
              <Input
                id="create-password"
                type="password"
                {...createForm.register("password")}
                placeholder="Minimum 8 characters"
              />
              {createForm.formState.errors.password && (
                <p className="text-xs text-destructive">
                  {createForm.formState.errors.password.message}
                </p>
              )}
            </div>

            {classes.length > 0 && (
              <div className="space-y-2">
                <Label>Initial Class Enrollments</Label>
                <div className="grid max-h-36 gap-2 overflow-y-auto rounded-lg border p-3">
                  {classes.map((cls) => {
                    const checked = (createClassIds ?? []).includes(cls.id);
                    return (
                      <label
                        key={cls.id}
                        className="flex cursor-pointer items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(isChecked) => {
                            const current = createForm.getValues("classIds");
                            createForm.setValue(
                              "classIds",
                              isChecked
                                ? [...current, cls.id]
                                : current.filter((id) => id !== cls.id),
                            );
                          }}
                        />
                        <span>
                          {cls.code} — {cls.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                Create Student
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Student Dialog */}
      <Dialog
        open={Boolean(editingStudent)}
        onOpenChange={(open) => !open && setEditingStudent(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Student Details</DialogTitle>
            <DialogDescription>
              Update profile metadata for {editingStudent?.email}.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={editForm.handleSubmit(handleEditSubmit)}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="edit-fullName">Full Name</Label>
              <Input id="edit-fullName" {...editForm.register("fullName")} />
              {editForm.formState.errors.fullName && (
                <p className="text-xs text-destructive">
                  {editForm.formState.errors.fullName.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-studentId">Student ID</Label>
              <Input
                id="edit-studentId"
                {...editForm.register("studentIdNumber")}
              />
              {editForm.formState.errors.studentIdNumber && (
                <p className="text-xs text-destructive">
                  {editForm.formState.errors.studentIdNumber.message}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-department">Department</Label>
              <Input id="edit-department" {...editForm.register("department")} />
              {editForm.formState.errors.department && (
                <p className="text-xs text-destructive">
                  {editForm.formState.errors.department.message}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingStudent(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Classes Dialog */}
      <Dialog
        open={Boolean(assigningStudent)}
        onOpenChange={(open) => !open && setAssigningStudent(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Classes</DialogTitle>
            <DialogDescription>
              Select class enrollments for {assigningStudent?.fullName}.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg border p-3">
            {classes.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Create a class first before assigning students.
              </p>
            ) : (
              classes.map((cls) => {
                const checked = selectedClassIds.includes(cls.id);
                return (
                  <label
                    key={cls.id}
                    className="flex cursor-pointer items-center gap-2.5 text-sm"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(isChecked) => {
                        setSelectedClassIds((prev) =>
                          isChecked
                            ? [...prev, cls.id]
                            : prev.filter((id) => id !== cls.id),
                        );
                      }}
                    />
                    <span>
                      {cls.code} — {cls.name}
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
              onClick={() => setAssigningStudent(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isPending}
              onClick={handleSaveClassAssignments}
            >
              {isPending && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Save Enrollments
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDeleteDialog
        open={Boolean(deletingStudent)}
        onOpenChange={(open) => !open && setDeletingStudent(null)}
        title="Delete Student Account"
        description={`Are you sure you want to permanently remove ${deletingStudent?.fullName}? This deletes their login account, enrollments, and attendance records.`}
        confirmLabel="Delete Student"
        isPending={isPending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
