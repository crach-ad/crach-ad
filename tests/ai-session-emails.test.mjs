import assert from "node:assert/strict"
import test from "node:test"
import { buildAiSessionEmails } from "../lib/ai-session-emails.ts"

test("routes the owner alert and participant response with correct reply addresses", () => {
  const messages = buildAiSessionEmails({
    full_name: "Example Participant", email: "participant@example.com", phone: "555-0100",
    track: "business", ai_experience: "some", format: "in_person", time_slot: "either",
    days: ["tue"], goals: null, heard_from: null,
  })
  assert.equal(messages.notification.to, "crachad@lainglaing.com")
  assert.equal(messages.notification.replyTo, "participant@example.com")
  assert.equal(messages.confirmation.to, "participant@example.com")
  assert.equal(messages.confirmation.replyTo, "crachad@lainglaing.com")
  assert.match(messages.confirmation.text, /Tuesday/)
  assert.match(messages.confirmation.text, /booking is not yet confirmed/)
  assert.match(messages.notification.text, /https:\/\/crachad.com\/admin/)
})
