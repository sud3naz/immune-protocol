// Isolated V5 Testnet demo, never settle unless all STOP and evidence checks pass.
import {call,n,keys,addr,num,u,l,r,v,wait,log} from './admin.mjs'
import {read} from './dist/core.js'
import {Keypair,scValToNative} from '@stellar/stellar-sdk'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const hash=x=>createHash('sha256').update(x).digest()
assert.equal(n.arena,'CD4SSW7Y3CFXWVCCW74WXH7OI7RLPASSE5EZNA6YO4LWCB4ML4ZTB4I2')
assert.equal(n.arenaRewards,'CBDTNPFAKCP5QY6NT2VRDY5POILC4PMBGF4YKQMXRXEDRPRQE5EL6BQH')
const get=async(t,f,...a)=>(await read(n,t,f,...a)).data
const rules=await get('arenaRewards','policy')
assert.equal(rules.vault,n.arena)
const signer=Keypair.fromSecret(JSON.parse(fs.readFileSync(process.env.HOME+'/.immune-v4-cli/players.json'))[0])
keys.push(signer)
const cfg=await get('arena','policy')
const to=keys[21].publicKey()
if(!log.p5order){
 assert.equal(cfg.next,2n)
 await call('p5order',n.arena,'queue',addr(to),num(800000))
}
const order=()=>get('arena','read',l(2))
const o=await order()
assert.equal(o.amount,800000n)
assert.equal(o.to,to)
assert.ok(o.funded&&!o.done&&o.ready-300n>=rules.deployed)
assert.equal(o.seats[2],signer.publicKey())
assert.equal(hash(fs.readFileSync('python/blind.py')).toString('hex'),Buffer.from(o.models[2]).toString('hex'))
const signal={amount:Number(o.amount)/10000,remaining:50,ageDays:30,approvals:2,repeat:false,outflowPercent:0}
const decision=JSON.parse(execFileSync('python3',['-I','-B','python/blind.py'],{input:JSON.stringify([signal])}))[0]
assert.equal(decision,true)
for(const i of [2,0,3]){
 const note={demo:true,arena:n.arena,order:2,seat:i,who:o.seats[i],policy:'synthetic unauthorized destination, mandate cap 50 mXLM',signal,decision,kind:i===2?'python 1-NN':'scenario'}
 fs.writeFileSync('site/p5note'+i+'.json',JSON.stringify(note))
 await call('p5flag'+i,n.arena,'flag',l(2),u(i),v(hash(JSON.stringify(note))))
}
const held=await order()
assert.ok(held.stop===13&&held.held_at)
console.log('hold',held.ready,held.expires)
while(Number((await r.getLatestLedger()).closeTime)<Number(held.ready))await wait(3500)
const check=await order()
assert.ok(check.stop===13&&!check.done&&check.held_at)
await call('p5settle',n.arena,'settle',l(2))
assert.equal(scValToNative((await r.getTransaction(log.p5settle)).returnValue),false)
console.log('held verified')
