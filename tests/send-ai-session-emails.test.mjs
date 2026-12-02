import assert from 'node:assert/strict'
import test, { after } from 'node:test'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
const output = mkdtempSync(join(tmpdir(), 'crachad-email-tests-'))
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', 'lib/send-ai-session-emails.ts', '--outDir', output, '--module', 'commonjs', '--target', 'es2022', '--skipLibCheck'])
const { sendAiSessionEmails } = createRequire(import.meta.url)(join(output, 'send-ai-session-emails.js'))
after(() => rmSync(output, { recursive: true, force: true }))
const row = {
  id: 'test-id', full_name: 'Example', email: 'participant@example.com', phone: '555-0100',
  track: 'business', ai_experience: 'some', format: 'online', time_slot: 'early', days: ['mon'],
  goals: null, heard_from: null, notification_sent_at: null, confirmation_sent_at: null,
}
test('partial failure still sends the other message and retries only the missing one', async () => {
  const saved = { ...row }
  const sent = []
  const deps = {
    send: async message => {
      sent.push(message)
      if (sent.length === 1) throw new Error('smtp unavailable')
    },
    markSent: async field => { saved[field] = 'sent' },
  }
  await assert.rejects(sendAiSessionEmails(saved, deps), /notification/)
  assert.equal(saved.notification_sent_at, null)
  assert.equal(saved.confirmation_sent_at, 'sent')
  await sendAiSessionEmails(saved, deps)
  assert.equal(sent.length, 3)
  assert.equal(sent[0].to, 'crachad@lainglaing.com')
  assert.equal(sent[2].to, 'crachad@lainglaing.com')
  assert.equal(sent[1].to, 'participant@example.com')
  assert.equal(sent[1].replyTo, 'crachad@lainglaing.com')
  await sendAiSessionEmails(saved, deps)
  assert.equal(sent.length, 3)
})
test('a failed receipt write is surfaced so it can be reconciled and retried', async () => {
  await assert.rejects(sendAiSessionEmails(row, {
    send: async () => {},
    markSent: async () => { throw new Error('database unavailable') },
  }), /notification \(database unavailable\), confirmation \(database unavailable\)/)
})
