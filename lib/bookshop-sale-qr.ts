import { createHmac } from 'node:crypto'
import { priceBookshop, readCart } from './bookshop-cart'
import type { Order } from './demo-store'

export function orderSummary(order: Order) {
  const cart = readCart(Object.fromEntries(order.lines.map(line => [line.id, line.quantity])))
  const priced = priceBookshop(cart)
  if (priced.totalCents !== order.totalCents) throw Error('Cart pricing changed')
  return { cart, item: priced.item }
}

export async function saleQr(action: 'open' | 'cancel', token: string, order: Order) {
  const { item } = orderSummary(order)
  const payload = JSON.stringify({ action, token, item })
  const signature = createHmac('sha256', process.env.DEMO_STOREFRONT_SECRET!)
    .update('bookshop-sale-qr-v1\n').update(payload).digest('base64url')
  const response = await fetch('https://master.soltarx.com/api/demo-store/sale-qr', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(12000),
    headers: { 'Content-Type': 'application/json', 'x-bookshop-signature': signature }, body: payload,
  })
  const result = await response.json()
  if (response.status === 409 && result.status === 'pending') return { status: 'pending' }
  if (!response.ok) throw Error('Sale service unavailable')
  if (action === 'cancel' && result.status === 'cancelled') return { status: 'cancelled' }
  const url = 'https://master.soltarx.com/on-ramp/link/' + order.ref.slice(5)
  if (action !== 'open' || result.status !== 'ready' || result.url !== url) throw Error('Unexpected sale link')
  return { status: 'qr', url, item, totalCents: order.totalCents, ref: order.ref }
}
