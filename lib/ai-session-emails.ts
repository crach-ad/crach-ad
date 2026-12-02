// Provider-independent messages. Call only after a registration is saved.
export const AI_SESSION_EMAIL = "crachad@lainglaing.com"

export type RegistrationEmailData = {
  full_name: string
  email: string
  phone: string
  track: string
  ai_experience: string
  format: string
  time_slot: string
  days: string[]
  goals: string | null
  heard_from: string | null
}

const days: Record<string, string> = {
  mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday",
}
const slots: Record<string, string> = {
  early: "5:00–6:30 p.m.", late: "6:30–8:00 p.m.", either: "Either time slot",
}

export function buildAiSessionEmails(registration: RegistrationEmailData) {
  const preferences = [
    `Preferred days: ${registration.days.map(day => days[day] || day).join(", ")}`,
    `Preferred time: ${slots[registration.time_slot] || registration.time_slot}`,
    `Format: ${registration.format === "online" ? "Online" : "In person"}`,
  ].join("\n")

  return {
    notification: {
      from: `CRACHAD <${AI_SESSION_EMAIL}>`,
      to: AI_SESSION_EMAIL,
      replyTo: registration.email,
      subject: "New AI session registration",
      text: [
        "A new AI session request has been received.",
        `Name: ${registration.full_name}\nEmail: ${registration.email}\nPhone / WhatsApp: ${registration.phone}`,
        preferences,
        `Track: ${registration.track}\nAI experience: ${registration.ai_experience}`,
        `Goals: ${registration.goals || "Not provided"}\nHeard about us: ${registration.heard_from || "Not provided"}`,
        "Review and update this registration: https://crachad.com/admin",
      ].join("\n\n"),
    },
    confirmation: {
      from: `CRACHAD <${AI_SESSION_EMAIL}>`,
      to: registration.email,
      replyTo: AI_SESSION_EMAIL,
      subject: "We've received your AI session request",
      text: [
        `Hi ${registration.full_name},`,
        "Thanks for signing up for AI Sessions with CRACHAD! We've received your request.",
        preferences,
        "Sessions are $100 per session. Your booking is not yet confirmed. We'll follow up to agree on a date, time, and payment details.",
        "Questions or changes? Reply to this email and we'll help.",
        "CRACHAD",
      ].join("\n\n"),
    },
  }
}
