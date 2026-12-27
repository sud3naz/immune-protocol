// Transactions are restricted to the two synthetic orders on this Testnet.
import {n,v,u,l,obj,num,call,addr,r,log} from './admin.mjs'
import {read} from './dist/core.js'
import {createHash,randomBytes} from 'node:crypto'
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {Networks,scValToNative} from '@stellar/stellar-sdk'
import assert from 'node:assert/strict'
const [op,idStr]=process.argv.slice(2),id=Number(idStr)
assert.ok([2,3].includes(id)&&['reports','file','collect','check'].includes(op))
const tag=id===2?'p5':'p6'
const hash=b=>createHash('sha256').update(b).digest()
const digest=b=>v(hash(b))
const hex=b=>Buffer.from(b).toString('hex')
const json=x=>JSON.stringify(x,(_,b)=>typeof b==='bigint'?String(b):b)
const get=async(t,m,...args)=>(await read(n,t,m,...args)).data
const pool=n.arenaRewards
assert.equal(pool,'CBDTNPFAKCP5QY6NT2VRDY5POILC4PMBGF4YKQMXRXEDRPRQE5EL6BQH')
const policy=await get('arenaRewards','policy')
assert.equal(policy.vault,n.arena)
const cfg=await get('arena','policy')
assert.equal(hex(cfg.baseline),hex(hash('immune-v5-arena-limit-500000')))
const o=await get('arena','read',l(id))
assert.ok(!o.done&&o.attempted_at&&o.stop===13&&o.funded&&o.amount===(id===2?800000n:400000n))
assert.ok(o.before>=o.amount&&o.ready-300n>=policy.deployed)
const notes=[0,2,3].map(seat=>{
 const text=readFileSync('site/'+tag+'note'+seat+'.json')
 assert.equal(hex(o.notes[seat]),hex(hash(text)))
 const note=JSON.parse(text)
 assert.ok(note.demo&&note.order===id&&note.who===o.seats[seat]&&note.seat===seat&&note.signal.repeat===(id===3))
 return hex(hash(text))
})
const snap={network:'Stellar Testnet',arena:n.arena,order:id,at:Number(o.attempted_at),ledger:o.ledger,amount:Number(o.amount),to:o.to,token:n.asset,before:String(o.before),dest:String(o.dest_before),notes,baseline:hex(cfg.baseline)}
const snapshot=digest(json(snap))
if(op==='reports'){
 const t=await r.getTransaction(log[tag+'settle'])
 assert.ok(t.status==='SUCCESS'&&t.ledger===o.ledger&&scValToNative(t.returnValue)===false)
 const wasm=readFileSync('../immune_pilot.wasm')
 assert.equal(hex(hash(wasm)),'24e9d1130bb8e11a1aed33ed6da6b7384133adde15e2b989f161a78ce5c788b0')
 const a=JSON.parse(execFileSync(process.env.CARGO_TARGET_DIR+'/debug/examples/v5',[o.amount,o.before,o.dest_before,o.attempted_at,o.ledger].map(String)))
 // Second implementation checks the same transfer as a native, single-asset balance delta.
 const checks=o.amount<=500000n&&o.amount>0n&&o.before>=o.amount
 const out=checks?o.amount:0n
 const b={checks,flows:[0,0,Number(o.before-(o.before-out)),Number((o.dest_before+out)-o.dest_before)]}
 assert.deepEqual(a,b)
 const traces=[{engine:'reduced-state-wasm-v5',hash:hex(hash(wasm)),result:a},{engine:'native-balance-deltas-v1',hash:hex(hash(readFileSync('claims.mjs'))),result:b}]
 const path=process.env.HOME+'/.immune-v4-cli/claim-'+pool+'-'+id+'.json'
 if(!existsSync(path))writeFileSync(path,json({salts:[hex(randomBytes(32)),hex(randomBytes(32))],traces}),{flag:'wx',mode:0o600})
 const stored=JSON.parse(readFileSync(path))
 const entries=stored.traces.map((trace,i)=>{
 assert.deepEqual(trace.result,b)
 const [held_out,held_in,reference_out,reference_in]=trace.result.flows.map(num)
 const replay=obj({snapshot,baseline:v(Buffer.from(cfg.baseline)),at:l(o.attempted_at),ledger:u(o.ledger),asset:addr(n.asset),to:addr(o.to),vault_before:num(o.before),recipient_before:num(o.dest_before),held_in,held_out,reference_in,reference_out,prior_checks:v(checks)})
 const report=obj({replay,trace:digest(json({snap,trace})),source:digest(trace.engine)})
 const salt=v(Buffer.from(stored.salts[i],'hex'))
 const domain=v([digest(Networks.TESTNET),addr(pool),l(id),u(i),report,salt])
 return {report,salt,commit:digest(domain.toXdr())}
 })
 for(const [i,x] of entries.entries())await call(tag+'commit'+i,pool,'commit',l(id),u(i),x.commit)
 for(const [i,x] of entries.entries()){
 const expected=await get('arenaRewards','commitment',l(id),u(i),x.report,x.salt)
 assert.equal(hex(scValToNative(x.commit)),hex(expected))
 await call(tag+'attest'+i,pool,'attest',l(id),u(i),x.report,x.salt)
 }
 const matched=await get('arenaRewards','matched',l(id))
 assert.equal(matched,id===3)
 writeFileSync('site/'+tag+'audit.json',json({snap,traces:stored.traces,matched}))
 console.log('Matched',matched)
}else if(op==='file'){
 assert.equal(id,3)
 assert.equal(await get('arenaRewards','matched',l(id)),true)
 assert.ok(BigInt((await r.getLatestLedger()).closeTime)>=o.expires,'Review only after expiry')
 const audit=JSON.parse(readFileSync('site/'+tag+'audit.json'))
 assert.deepEqual(audit.snap,snap)
 const evidence=digest(json(audit))
 const f=obj({incident:digest('IMMUNE-testnet-V5-demo-duplicate-3'),evidence,replay:num(o.amount),legitimate:num(0),offset:num(0),residual:num(0),credited:u(o.stop)})
 await call(tag+'grade',n.arena,'grade',l(id),v(true),evidence,v([u(0),u(1)]))
 await call(tag+'submit',pool,'submit',l(id),u(0),u(1),f)
 for(const i of [0,1,2])await call(tag+'judge'+i,pool,'judge',l(id),u(i),f,v(true),digest(json({audit,demoJudge:i})))
}else if(op==='collect'){
 assert.equal(id,3)
 const c=await get('arenaRewards','get',l(id))
 assert.ok(c.status[0]==='Final'||(c.status[0]==='Notice'&&BigInt((await r.getLatestLedger()).closeTime)>=c.until),'Not final or disputed')
 if(c.status[0]==='Notice')await call(tag+'close',pool,'close',l(id))
 for(const seat of [0,2,3])if(!(c.collected&(1<<seat)))await call(tag+'collect'+seat,pool,'collect',l(id),u(seat))
}
if(op!=='reports')console.log(json(await get('arenaRewards','get',l(id))))
