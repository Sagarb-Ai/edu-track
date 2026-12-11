import { NextResponse } from "next/server";
import { AuthGuardError, requireTeacherGuard } from "@/lib/auth/guards";
import {
  createStudentAction,
  listStudentsAction,
} from "@/lib/actions/teacher-students";

export async function GET() {
  try {
    await requireTeacherGuard();
    const result = await listStudentsAction();
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ students: result.data });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to list students." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    await requireTeacherGuard();
    const body = await request.json();
    const result = await createStudentAction(body);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error },
        { status: result.status ?? 400 },
      );
    }
    return NextResponse.json({ id: result.data.id }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthGuardError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Unable to create student." },
      { status: 500 },
    );
  }
}
