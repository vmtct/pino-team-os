import {test} from 'node:test'
import assert from 'node:assert/strict'
import {bufferBase,phaseDelay} from '../app/pinoria-tv/wish-shell/playback'

const url = 'https://assets.pinohouse.art/base.mp4'
const signal = new AbortController().signal
const segment = (size: number, range: string, tag = 'a') =>
  new Response(new Uint8Array(size), {status:206, headers:{'Content-Range':'bytes '+range, ETag:tag}})

test('J bypasses pacing. L only waits to the 8 ms point of a fresh frame',()=>{
  assert.equal(phaseDelay('J',100,100),0)
  assert.equal(phaseDelay('L',100,100),8)
  assert.equal(phaseDelay('L',102,100),6)
  assert.equal(phaseDelay('L',110,100),0)
  assert.equal(phaseDelay('L',100,null),0)
})

test('assemble the complete Base without changing source frames',async()=>{
  const ranges:string[]=[]
  const blob=await bufferBase(url,signal,async (_,opts)=>{
    ranges.push(new Headers(opts?.headers).get('Range')!)
    return ranges.length===1?segment(2097152,'0-2097151/2097153'):segment(1,'2097152-2097152/2097153')
  })
  assert.deepEqual(ranges,['bytes=0-2097151','bytes=2097152-4194303'])
  assert.equal(blob?.size,2097153)
  assert.equal(blob.type,'video/mp4')
})

test('fall back to native playback for unavailable, oversized or incomplete ranges',async()=>{
  for(const res of [new Response('full'),segment(1,'0-0/90000000'),segment(1,'0-1/2'),segment(1,'1-1/2')]){
    assert.equal(await bufferBase(url,signal,async()=>res),null)
  }
})
test('reject a revision change mid-stream and ignore aborted reads',async()=>{
  let first=true
  assert.equal(await bufferBase(url,signal,async()=>{
    if(!first)return segment(1,'2097152-2097152/2097153','b')
    first=false
    return segment(2097152,'0-2097151/2097153')
  }),null)
  assert.equal(await bufferBase(url,AbortSignal.abort(),async()=>segment(1,'0-0/1')),null)
})
