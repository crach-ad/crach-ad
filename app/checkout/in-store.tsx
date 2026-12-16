'use client'

import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'

type Sale = { status: 'qr'; ref: string; url: string; item: string; totalCents: number }
type State = Sale | { status: 'paid' | 'pending'; ref: string }
type Result = Sale | { status: 'ready'; order: { ref: string } } | { status: 'paid' | 'pending' | 'unpaid' | 'cancelled' | 'none'; ref?: string }

async function request(action: string, ref?: string): Promise<Result> {
  const response = await fetch('/api/soltarx/checkout', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, cache: 'no-store',
    body: JSON.stringify({ action, ref }), signal: AbortSignal.timeout(35000),
  })
  if (!response.ok) throw Error('The store could not reach staging. Try again.')
  return response.json()
}

export function InStore({ hasItems, onLock }: { hasItems: boolean; onLock: (value: boolean) => void }) {
  const [sale, setSale] = useState<State | null>(null)
  const [busy, setBusy] = useState(true)
  const [cardBusy, setCardBusy] = useState(false)
  const [message, setMessage] = useState('')
  const running = useRef(false)

  useEffect(() => {
    let mounted = true
    const cardState = (event: Event) => setCardBusy((event as CustomEvent<boolean>).detail)
    window.addEventListener('bookshop:card-busy', cardState)
    request('resume-qr').then(result => {
      if (!mounted) return
      if (result.status === 'qr' || ((result.status === 'paid' || result.status === 'pending') && result.ref)) {
        setSale(result as State)
        onLock(true)
      }
    }).catch(() => { if (mounted) setMessage('Could not restore the in-store checkout. Click below to try again.') })
      .finally(() => { if (mounted) setBusy(false) })
    return () => { mounted = false; window.removeEventListener('bookshop:card-busy', cardState) }
  }, [onLock])

  async function run(action: 'open' | 'status' | 'edit-cart' | 'reset') {
    if (running.current || cardBusy) return
    running.current = true
    setBusy(true)
    setMessage('')
    onLock(true)
    let keepLocked = !!sale
    try {
      let result: Result
      let reference = sale?.ref
      if (action === 'open') {
        // Persist the signed order cookie before issuing its QR, so a lost response can be retried.
        result = await request('prepare')
        if (result.status === 'ready' || result.status === 'pending') {
          reference = result.status === 'ready' ? result.order.ref : result.ref
          if (!reference) throw Error()
          result = await request('in-store', reference)
        }
      } else {
        result = await request(action, reference)
      }
      if (result.status === 'qr') {
        setSale(result)
        keepLocked = true
      } else if (result.status === 'paid' || (result.status === 'pending' && !sale)) {
        if (!result.ref) throw Error()
        setSale({ status: result.status, ref: result.ref })
        keepLocked = true
      } else if (result.status === 'cancelled' || (action === 'reset' && result.status === 'unpaid')) {
        setSale(null)
        keepLocked = false
        window.dispatchEvent(new Event('bookshop:order-cleared'))
      } else if (action === 'edit-cart') {
        setMessage('Payment has started. Check its status before editing this sale.')
      } else {
        setMessage('Payment has not been confirmed yet.')
      }
    } catch {
      setMessage('Could not reach the checkout. Try again to check this order.')
    } finally {
      onLock(keepLocked)
      setBusy(false)
      running.current = false
    }
  }

  if (!hasItems && !sale) return null
  return <div className="tc-store">
    {!sale && <button className="tc-store-button" type="button" disabled={busy || cardBusy} onClick={() => run('open')}>
      {busy && running.current ? 'Preparing QR…' : 'Checkout in store'}
    </button>}
    {sale?.status === 'qr' && <section className="tc-store-sale" aria-label="In-store sale">
      <h3>Scan to pay</h3>
      <p>Test One · {(sale.totalCents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD' })}</p>
      <QRCodeSVG value={sale.url} size={208} marginSize={4} level="M" title="Scan to pay this Test One sale" />
      <p>{sale.item}</p>
      <a href={sale.url} target="_blank" rel="noopener noreferrer">Open checkout on this device</a>
    </section>}
    {sale?.status === 'pending' && <p>Payment is still pending.</p>}
    {sale?.status === 'paid' && <p role="status">Paid · Test One</p>}
    {sale && <div className="tc-store-actions">
      {sale.status === 'paid'
        ? <button type="button" disabled={busy} onClick={() => run('reset')}>Start a new test order</button>
        : <button type="button" disabled={busy} onClick={() => run('status')}>Check payment status</button>}
      {sale.status === 'qr' && <button type="button" disabled={busy} onClick={() => run('edit-cart')}>Edit cart</button>}
    </div>}
    {message && <p role="status">{message}</p>}
  </div>
}
