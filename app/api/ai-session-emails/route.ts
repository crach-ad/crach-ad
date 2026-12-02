import { timingSafeEqual } from "node:crypto"
import nodemailer from "nodemailer"
import { AI_SESSION_EMAIL } from "@/lib/ai-session-emails"
import { sendAiSessionEmails, type EmailRegistration } from "@/lib/send-ai-session-emails"

export const runtime = "nodejs"
export const maxDuration = 60
const databaseUrl = "https://wizfmnaxmbrcrrdrihpb.supabase.co/rest/v1/ai_session_registrations"

export async function POST(request: Request) {
  const secret = process.env.AI_SESSION_WEBHOOK_SECRET
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const appPassword = process.env.GMAIL_APP_PASSWORD
  if (!secret || !serviceKey || !appPassword) {
    return Response.json({ error: "Email service is not configured" }, { status: 503 })
  }
  const expected = Buffer.from(`Bearer ${secret}`)
  const supplied = Buffer.from(request.headers.get("authorization") || "")
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 })
  }
  const payload = await request.json().catch(() => null)
  if (payload?.type !== "INSERT" || payload?.schema !== "public" ||
      payload?.table !== "ai_session_registrations" ||
      typeof payload?.record?.id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payload.record.id)) {
    return Response.json({ error: "Invalid registration event" }, { status: 400 })
  }
  const url = `${databaseUrl}?id=eq.${payload.record.id}`
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" }
  try {
    // Use the stored registration, never caller-supplied recipients or message text.
    const response = await fetch(`${url}&select=*`, { headers, cache: "no-store", signal: AbortSignal.timeout(10000) })
    if (!response.ok) throw new Error("Registration lookup failed")
    const rows: EmailRegistration[] = await response.json()
    if (!rows[0]) return Response.json({ error: "Registration not found" }, { status: 404 })
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com", port: 465, secure: true,
      auth: { user: AI_SESSION_EMAIL, pass: appPassword.replace(/\s/g, "") },
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    })
    await sendAiSessionEmails(rows[0], {
      send: async message => {
        const info = await transport.sendMail(message)
        if (!info.accepted.length) throw new Error("Mail server rejected the message")
      },
      markSent: async field => {
        const result = await fetch(url, {
          method: "PATCH", headers,
          body: JSON.stringify({ [field]: new Date().toISOString() }),
          signal: AbortSignal.timeout(10000),
        })
        if (!result.ok) throw new Error("Email status update failed")
      },
    })
    return Response.json({ ok: true })
  } catch (error) {
    console.error("AI session email delivery needs retry", payload.record.id, error instanceof Error ? error.message : "")
    return Response.json({ error: "Email delivery needs retry" }, { status: 502 })
  }
}
