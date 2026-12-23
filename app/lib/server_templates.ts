/**
 * server_templates.ts — Client-side helpers for the job-template API
 * (`GET/POST/DELETE /api/templates`). Issue #1117.
 *
 * Templates let a user save a create-job configuration (counterparties, token,
 * deadline, milestones) under a name and re-apply it later. Persistence is
 * handled by the backend; this module is the thin fetch layer that validates
 * responses with Zod (matching the pattern in `app/lib/api_schemas.ts`).
 */

import { z } from "zod";
import { BACKEND_URL } from "@/app/lib/transactions";
import { validateResponse } from "@/app/lib/api_schemas";

export interface JobTemplate {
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

export interface CreateTemplateInput {
  name: string;
  freelancer: string;
  arbiter: string;
  token: string;
  autoReleaseDays: string;
  milestones: { amount: string }[];
}

const TemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  freelancer: z.string().min(1),
  arbiter: z.string().min(1),
  token: z.string().min(1),
  autoReleaseDays: z.string().min(1),
  milestones: z.array(z.object({ amount: z.string().min(1) })),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type Template = z.infer<typeof TemplateSchema>;

const TemplatesResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({ templates: z.array(TemplateSchema) }),
});

const TemplateResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({ template: TemplateSchema }),
});

/** GET /api/templates — list all saved templates. */
export async function fetchTemplates(): Promise<Template[]> {
  const res = await fetch(`${BACKEND_URL}/api/templates`, {
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch templates (${res.status})`);
  }
  const body = await res.json();
  const validated = validateResponse(TemplatesResponseSchema, body, "/api/templates");
  return validated.data.templates;
}

/** POST /api/templates — create a new template. */
export async function createTemplate(input: CreateTemplateInput): Promise<Template> {
  const res = await fetch(`${BACKEND_URL}/api/templates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(`Failed to create template (${res.status})`);
  }
  const body = await res.json();
  const validated = validateResponse(TemplateResponseSchema, body, "/api/templates");
  return validated.data.template;
}

/** DELETE /api/templates/:id — delete a template by id. */
export async function deleteTemplate(id: string): Promise<void> {
  const res = await fetch(`${BACKEND_URL}/api/templates/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    throw new Error(`Failed to delete template (${res.status})`);
  }
}
