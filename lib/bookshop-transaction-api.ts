import type { Order } from './demo-store'
const ENDPOINT = 'https://master.soltarx.com/api/v1/transactions'
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

/** The caller supplies its server-verified, signed order, never browser amounts. */
export async function verifyBookshopPayment(order: Order, request: typeof fetch = fetch): Promise<'paid' | 'unpaid' | 'pending'> {
  const key = process.env.SOLTARX_TRANSACTION_API_KEY
  if (!key || !/^stx_[a-f0-9]{64}$/.test(key)) throw Error('Transaction verification is not configured')
  if (order.gateway !== '654e35a1' || order.currency !== 'USD' || !/^SHOP-[a-f0-9-]{36}$/.test(order.ref) || !Number.isSafeInteger(order.totalCents)) throw Error('Invalid store order')
  const references = [order.ref, 'QR-' + order.ref.slice(5)]
  let found = false
  let paid = false
  for (const reference of references) {
    let cursor: string | null = null
    const seen = new Set<string>()
    for (let page = 0; page < 5; page++) {
      const url = new URL(ENDPOINT)
      url.searchParams.set('reference', reference)
      url.searchParams.set('limit', '100')
      if (cursor) url.searchParams.set('cursor', cursor)
      const response = await request(url.toString(), {
        headers: { Authorization: `Bearer ${key}` }, cache: 'no-store', signal: AbortSignal.timeout(12000),
      })
      if (!response.ok) throw Error('Transaction verification unavailable')
      const result = await response.json()
      if (!Array.isArray(result.data) || result.data.length > 100 || !Object.hasOwn(result, 'next_cursor')) throw Error('Invalid verification response')
      for (const transaction of result.data) {
        if (transaction.reference !== reference || transaction.gateway_id !== order.gateway || transaction.environment !== 'staging' || transaction.provider !== 'crossmint') throw Error('Unexpected transaction route')
        found = true
        const amount = transaction.amount?.value
        if (transaction.confirmed === true && transaction.status === 'confirmed' && UUID.test(transaction.id || '') && typeof transaction.sale_id === 'string' && transaction.sale_id && transaction.amount?.currency === 'USD' && typeof amount === 'string' && /^\d{1,12}\.\d{2}$/.test(amount) && Number(amount.replace('.', '')) === order.totalCents) paid = true
      }
      cursor = result.next_cursor
      if (cursor === null) break
      if (typeof cursor !== 'string' || !UUID.test(cursor) || seen.has(cursor) || page === 4) throw Error('Incomplete transaction history')
      seen.add(cursor)
    }
  }
  return paid ? 'paid' : found ? 'pending' : 'unpaid'
}
