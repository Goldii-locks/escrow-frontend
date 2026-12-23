/**
 * `GET/POST/DELETE /api/templates` — Job template CRUD (Issue #1117).
 *
 * Templates let a user save a create-job configuration under a name and
 * re-apply it later. This route handler backs the client-side
 * `app/lib/server_templates.ts` module during local development. In
 * production, nginx proxies `/api/templates` to the Express backend, which
 * implements the same contract against persistent storage.
 *
 * The in-memory store here is reset on every server restart; it is a
 * development stand-in, not durable storage.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

interface Template {
  id: string;
  name: string;
  freelancer: string;
  arbiter: string;
  token: string;
  autoReleaseDays: string;
  milestones: { amount: string }[];
  createdAt: string;
  updatedAt: string;
}

interface CreateTemplateInput {
  name: string;
  freelancer: string;
  arbiter: string;
  token: string;
  autoReleaseDays: string;
  milestones: { amount: string }[];
}

const CreateTemplateSchema = z.object({
  name: z.string().min(1),
  freelancer: z.string().min(1),
  arbiter: z.string().min(1),
  token: z.string().min(1),
  autoReleaseDays: z.string().min(1),
  milestones: z.array(z.object({ amount: z.string().min(1) })).min(1),
});

const now = () => new Date().toISOString();

let templates: Template[] = [];

function nextId(): string {
  return `tpl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** GET /api/templates — list all saved templates. */
export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    success: true,
    data: { templates: [...templates].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) },
  });
}

/** POST /api/templates — create a new template. */
export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = CreateTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: "Validation error", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const input = parsed.data as CreateTemplateInput;
  const template: Template = {
    id: nextId(),
    name: input.name,
    freelancer: input.freelancer,
    arbiter: input.arbiter,
    token: input.token,
    autoReleaseDays: input.autoReleaseDays,
    milestones: input.milestones,
    createdAt: now(),
    updatedAt: now(),
  };

  templates.push(template);
  return NextResponse.json({ success: true, data: { template } }, { status: 201 });
}

/** DELETE /api/templates/:id — delete a template by id. */
export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const id = request.nextUrl.pathname.split("/").pop();
  if (!id) {
    return NextResponse.json({ success: false, error: "Template id required" }, { status: 400 });
  }

  const index = templates.findIndex((t) => t.id === id);
  if (index === -1) {
    return NextResponse.json({ success: false, error: "Template not found" }, { status: 404 });
  }

  templates.splice(index, 1);
  return NextResponse.json({ success: true });
}
