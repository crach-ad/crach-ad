-- Persistent send receipts keep webhook replays from resending successful emails.
-- No backfill: existing registrations are emailed only by deliberate replay.
alter table public.ai_session_registrations
  add column notification_sent_at timestamptz,
  add column confirmation_sent_at timestamptz;
notify pgrst, 'reload schema';
