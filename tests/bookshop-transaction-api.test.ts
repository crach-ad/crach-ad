import assert from 'node:assert/strict'
import { verifyBookshopPayment } from '../lib/bookshop-transaction-api'
import type { Order } from '../lib/demo-store'
const key='stx_'+'a'.repeat(64)
process.env.SOLTARX_TRANSACTION_API_KEY=key
const order={ref:'SHOP-00000000-0000-4000-8000-000000000001',gateway:'654e35a1',currency:'USD',totalCents:315} as Order
const id='00000000-0000-4000-8000-000000000002'
const paid={id,reference:order.ref,gateway_id:order.gateway,environment:'staging',provider:'crossmint',status:'confirmed',confirmed:true,sale_id:'SALE-test',amount:{value:'3.15',currency:'USD'}}
const response=(data:any[],next_cursor:string|null=null)=>new Response(JSON.stringify({data,next_cursor}),{status:200})
async function main(){
 let calls:any[]=[]
 const empty=(async(url:any,init:any)=>{calls.push([url,init]);return response([])}) as typeof fetch
 assert.equal(await verifyBookshopPayment(order,empty),'unpaid')
 assert.equal(calls.length,2)
 assert.equal(new URL(calls[1][0]).searchParams.get('reference'),'QR-'+order.ref.slice(5))
 assert.equal(calls[0][1].headers.Authorization,'Bearer '+key)
 assert.ok(!calls[0][0].includes(key))
 for(const reference of [order.ref,'QR-'+order.ref.slice(5)]){
  const fetcher=(async(url:any)=>response(new URL(url).searchParams.get('reference')===reference?[{...paid,reference}]:[])) as typeof fetch
  assert.equal(await verifyBookshopPayment(order,fetcher),'paid')
 }
 for(const change of [{amount:{value:'3.14',currency:'USD'}},{amount:{value:'3.15',currency:'CAD'}},{confirmed:false},{status:'refunded'},{sale_id:null},{id:'bad'},{status:'processing'}]){
  const fetcher=(async(url:any)=>response(new URL(url).searchParams.get('reference')===order.ref?[{...paid,...change}]:[])) as typeof fetch
  assert.equal(await verifyBookshopPayment(order,fetcher),'pending')
 }
 for(const change of [{gateway_id:'other'},{environment:'production'},{provider:'mock'},{reference:'other'}])await assert.rejects(()=>verifyBookshopPayment(order,(async()=>response([{...paid,...change}])) as typeof fetch))
 await assert.rejects(()=>verifyBookshopPayment(order,(async()=>new Response('{}',{status:429})) as typeof fetch))
 await assert.rejects(()=>verifyBookshopPayment(order,(async()=>new Response('{}',{status:401})) as typeof fetch))
 await assert.rejects(()=>verifyBookshopPayment(order,(async()=>response([],id)) as typeof fetch))
 let page=0
 const pages=(async()=>++page===1?response([{...paid,status:'pending',confirmed:false}],id):page===2?response([paid]):response([])) as typeof fetch
 assert.equal(await verifyBookshopPayment(order,pages),'paid')
 assert.equal(page,3)
 delete process.env.SOLTARX_TRANSACTION_API_KEY
 await assert.rejects(()=>verifyBookshopPayment(order,empty))
 console.log('PASS: card and QR references, authentication, pagination, pending/refunded/mismatch refusal, route isolation, unavailable API, missing key')
}
main().catch(error=>{console.error(error);process.exitCode=1})
