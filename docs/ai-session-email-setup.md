# AI session sign-up emails

Each new row in `public.ai_session_registrations` triggers two emails, sent through Gmail SMTP as `crachad@lainglaing.com` (Google Workspace):

- **Owner alert** to `crachad@lainglaing.com` (reply-to = the registrant).
- **Confirmation** to the registrant (reply-to = `crachad@lainglaing.com`).

Both appear in that mailbox's Sent folder.

## How it works

1. A Supabase Database Webhook (INSERT only) on `ai_session_registrations` POSTs to `https://crachad.com/api/ai-session-emails` with `Authorization: Bearer <AI_SESSION_WEBHOOK_SECRET>`.
2. The route (`app/api/ai-session-emails/route.ts`) re-reads the stored row with the service-role key (never trusts the payload's contents), sends each email that has no receipt yet, and records `notification_sent_at` / `confirmation_sent_at`.

Registration is saved before any email is attempted, so email problems never lose a sign-up.

## Configuration (Vercel, production)

- `GMAIL_APP_PASSWORD`: a Google app password for `crachad@lainglaing.com` (myaccount.google.com/apppasswords; requires 2-Step Verification). Revoke it there at any time.
- `AI_SESSION_WEBHOOK_SECRET`: random secret; the same value goes in the Supabase webhook's Authorization header.
- `SUPABASE_SERVICE_ROLE_KEY`: already present.

If any is missing, the route returns 503 and sends nothing.

## Retries

The webhook does not retry on its own. If a send fails (check Vercel logs for "AI session email delivery needs retry"), fix the cause and replay that INSERT event from the Supabase webhook logs. Only emails without a receipt are re-sent. Rare edge case: if Gmail accepted an email but saving the receipt failed, a replay sends that email again.

Existing sign-ups are not emailed automatically. Never use a real registrant for a setup test.
