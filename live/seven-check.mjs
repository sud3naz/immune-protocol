// Time-limited check of fresh transaction receipts and the funded Testnet balance.
import {server,read,addr} from './dist/core.js'
import {scValToNative} from '@stellar/stellar-sdk'
import {net} from './dist/sdk.js'
import conf from './site/seven.json' with {type:'json'}
import log from './site/receipts.json' with {type:'json'}
import assert from 'node:assert/strict'
const checks=[]
for(const id of [0,1]){
 const hash=log['v7-'+id+'-settle']
 const tx=await server.getTransaction(hash)
 assert.equal(tx.status,'SUCCESS')
 const paid=scValToNative(tx.returnValue)
 assert.equal(paid,id===1)
 checks.push({hash,paid,ledger:tx.ledger})
}
const balance=async who=>String((await read(net,'asset','balance',addr(who))).data)
const vault=await balance(conf.vault),reserve=await balance(conf.rewards)
assert.equal(vault,'600000')
assert.equal(reserve,'100000')
const base={...net,arenaRewards:conf.rewards}
assert.equal((await read(base,'arenaRewards','policy')).data.vault,conf.vault)
console.log(JSON.stringify({checks,vault,reserve},null,2))
