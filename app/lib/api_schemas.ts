import { z } from "zod";

/**
 * api_schemas — Zod schemas validating backend API response shapes.
 *
 * Mirrors the contract documented in `docs/openapi.yaml` and implemented by
 * the backend. Each schema validates the exact payload the backend sends so
 * the frontend never trusts raw `res.json()` output.
 */

export const HistoryEventSchema = z.object({
  eventId: z.string(),
  eventType: z.string(),
  ledger: z.number().int().nonnegative(),
  timestamp: z.string().datetime(),
  txHash: z.string(),
  data: z.record(z.string(), z.any()).optional(),
});

export const HistoryDataSchema = z.object({
  events: z.array(HistoryEventSchema),
  page: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  nextCursor: z.string().nullable().optional(),
});

export const HistoryResponseSchema = z.object({
  success: z.boolean().default(true),
  data: HistoryDataSchema,
});

export type HistoryEvent = z.infer<typeof HistoryEventSchema>;
export type HistoryData = z.infer<typeof HistoryDataSchema>;
export type HistoryResponse = z.infer<typeof HistoryResponseSchema>;

/**
 * Parses and validates a raw history response. Throws a ZodError when the
 * payload does not match the backend contract.
 */
export function parseHistoryResponse(unknownPayload: unknown): HistoryResponse {
  return HistoryResponseSchema.parse(unknownPayload);
}

/**
 * Maps a backend HistoryEvent into the flat fields the timeline renders,
 * keeping the source event available for callers that need more detail.
 */
export function mapHistoryEvent(event: HistoryEvent) {
  return {
    id: event.eventId,
    type: event.eventType,
    ledger: event.ledger,
    timestamp: event.timestamp,
    txHash: event.txHash,
    data: event.data,
    source: event,
  };
}
