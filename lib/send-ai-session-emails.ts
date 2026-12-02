import { buildAiSessionEmails, type RegistrationEmailData } from "./ai-session-emails"

export type EmailRegistration = RegistrationEmailData & {
  id: string
  notification_sent_at: string | null
  confirmation_sent_at: string | null
}

export type OutgoingEmail = ReturnType<typeof buildAiSessionEmails>["notification"]

type Dependencies = {
  // Delivers one message; must throw if the mail server does not accept it.
  send: (message: OutgoingEmail) => Promise<void>
  markSent: (field: "notification_sent_at" | "confirmation_sent_at") => Promise<void>
}

// The database webhook can be replayed safely after a partial failure:
// each email has its own receipt, so only missing emails are sent again.
export async function sendAiSessionEmails(row: EmailRegistration, deps: Dependencies) {
  const messages = buildAiSessionEmails(row)
  const failures: string[] = []
  for (const kind of ["notification", "confirmation"] as const) {
    const field = `${kind}_sent_at` as const
    if (row[field]) continue
    try {
      await deps.send(messages[kind])
      await deps.markSent(field)
    } catch (error) {
      failures.push(`${kind} (${error instanceof Error ? error.message : "unknown error"})`)
    }
  }
  if (failures.length) throw new Error(`Email delivery incomplete: ${failures.join(", ")}`)
}
