import { requireSupabase } from "../../services/supabase";

export type AuditEventType =
  | "session_started"
  | "session_resumed"
  | "session_ended"
  | "report_exported";

export async function recordAuditEvent(eventType: AuditEventType): Promise<void> {
  const { error } = await requireSupabase().rpc("record_audit_event", {
    requested_event_type: eventType,
  });
  if (error) throw new Error("No se pudo guardar el evento de auditoría.");
}
