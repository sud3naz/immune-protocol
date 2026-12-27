#![no_std]
// Lab only. One pre-funded asset. Every outgoing transfer is delayed.
// Immutable seats 0..2: treasury mandate, 3..4: cash flow.
// Guardian seats can file a verdict, never authorize a payment.
use soroban_sdk::{contract, contractimpl, contracttype, token::TokenClient, Address, Env, Vec};
mod arena;
pub use arena::{Challenge, Ticket};
mod selection;
use selection::{dual, nonzero, pick, roster, save};
pub use selection::{Member, Record};
pub mod shared;
pub use shared::{Config, Order};
use soroban_sdk::{vec, BytesN};
#[contracttype]
enum Key {
    Config,
    Roster,
    Label(u64),
    Used(BytesN<32>),
    Order(u64),
}
#[contracttype]
#[derive(Debug, PartialEq, Eq, Clone)]
pub enum Stage {
    Waiting,
    Held,
    Incomplete,
    Ready,
    Expired,
    Paid,
}
#[contract]
pub struct Immune;
fn config(e: &Env) -> Config {
    e.storage().instance().get(&Key::Config).unwrap()
}
fn quorum(bits: u32) -> bool {
    bits.count_ones() >= 3 && bits & 7 != 0 && bits & 24 != 0
}
fn state(now: u64, o: &Order) -> Stage {
    if o.done {
        Stage::Paid
    } else if now >= o.expires {
        Stage::Expired
    } else if quorum(o.stop) {
        Stage::Held
    } else if now < o.ready {
        Stage::Waiting
    } else if !quorum(o.clear) {
        Stage::Incomplete
    } else {
        Stage::Ready
    }
}
#[contractimpl]
impl Immune {
    // 0..3 registrars, 3..6 assessors, 6..8 simulation witnesses,
    // 8..13 claims board, 13..16 appeals board.
    pub fn __constructor(
        e: Env,
        owner: Address,
        asset: Address,
        panel: Vec<Address>,
        baseline: BytesN<32>,
    ) {
        assert_eq!(panel.len(), 16);
        assert!(nonzero(&e, &baseline) && owner != asset);
        let mut used = vec![&e, owner.clone(), asset.clone()];
        for k in panel.iter() {
            assert!(!used.contains(&k));
            used.push_back(k);
        }
        assert!(!used.contains(e.current_contract_address()));
        e.storage().instance().set(
            &Key::Config,
            &Config {
                owner,
                asset,
                panel,
                baseline,
                next: 0,
            },
        );
    }
    pub fn registered(e: Env, key: Address) -> bool {
        roster(&e).iter().any(|m| m.key == key)
    }
    pub fn candidates(e: Env) -> Vec<Member> {
        roster(&e)
    }
    pub fn enroll(e: Env, m: Member, issuers: (u32, u32), raters: (u32, u32)) {
        assert!(!arena::locked(&e), "direct enrollment closed");
        admit(e, m, issuers, raters)
    }
    pub fn renew(e: Env, key: Address, expires: u64, issuers: (u32, u32)) {
        dual(&config(&e), 0, issuers.0, issuers.1);
        assert!(!arena::graduate(&e, &key), "new qualification required");
        key.require_auth();
        let mut g = roster(&e);
        for i in 0..g.len() {
            let mut m = g.get(i).unwrap();
            if m.key == key {
                assert!(
                    !m.revoked
                        && expires > m.expires
                        && expires >= e.ledger().timestamp() + 1800
                        && expires <= e.ledger().timestamp() + 90 * 86400
                );
                m.expires = expires;
                g.set(i, m);
                save(&e, &g);
                return;
            }
        }
        panic!("unknown key")
    }
    pub fn revoke(e: Env, key: Address, issuers: (u32, u32)) {
        dual(&config(&e), 0, issuers.0, issuers.1);
        let mut g = roster(&e);
        for i in 0..g.len() {
            let mut m = g.get(i).unwrap();
            if m.key == key {
                m.revoked = true;
                g.set(i, m);
                save(&e, &g);
                return;
            }
        }
        panic!("unknown key")
    }
    pub fn label(e: Env, id: u64) -> Option<(bool, BytesN<32>)> {
        e.storage().persistent().get(&Key::Label(id))
    }
    // Outcome labels are independent of the premium decision. Never infer
    // a benign outcome from missing evidence or a rejected claim.
    pub fn grade(e: Env, id: u64, bad: bool, evidence: BytesN<32>, raters: (u32, u32)) {
        dual(&config(&e), 3, raters.0, raters.1);
        let o = Self::read(e.clone(), id);
        let p = e.storage().persistent();
        assert!(
            e.ledger().timestamp() >= o.expires
                && !p.has(&Key::Label(id))
                && nonzero(&e, &evidence)
                && !p.has(&Key::Used(evidence.clone()))
        );
        let mut g = roster(&e);
        for j in 0..g.len() {
            let mut m = g.get(j).unwrap();
            if let Some(i) = o.seats.first_index_of(&m.key) {
                assert_eq!(o.models.get(i).unwrap(), m.model);
                let h = &mut m.history;
                if o.stop & (1 << i) != 0 {
                    if bad {
                        h.caught += 1
                    } else {
                        h.false_alarm += 1
                    }
                } else if o.clear & (1 << i) != 0 {
                    if bad {
                        h.missed += 1
                    } else {
                        h.allowed += 1
                    }
                } else if !quorum(o.stop) {
                    if bad {
                        h.offline_bad += 1
                    } else {
                        h.offline_good += 1
                    }
                }
                g.set(j, m);
            }
        }
        save(&e, &g);
        p.set(&Key::Used(evidence.clone()), &true);
        p.set(&Key::Label(id), &(bad, evidence));
    }
    pub fn policy(e: Env) -> Config {
        config(&e)
    }
    pub fn queue(e: Env, to: Address, amount: i128) -> u64 {
        let mut c = config(&e);
        c.owner.require_auth();
        assert!(to != e.current_contract_address() && amount > 0);
        let id = c.next;
        c.next = c.next.checked_add(1).unwrap();
        let now = e.ledger().timestamp();
        let (seats, models, scores) = pick(&e, &to, now + 1800);
        let o = Order {
            seats,
            models,
            scores,
            ledger: 0,
            before: 0,
            dest_before: 0,
            to,
            amount,
            ready: now + 300,
            expires: now + 1800,
            clear: 0,
            stop: 0,
            done: false,
            funded: TokenClient::new(&e, &c.asset).balance(&e.current_contract_address()) >= amount,
            held_at: 0,
            balance_at_hold: 0,
            attempted_at: 0,
            notes: vec![
                &e,
                BytesN::from_array(&e, &[0; 32]),
                BytesN::from_array(&e, &[0; 32]),
                BytesN::from_array(&e, &[0; 32]),
                BytesN::from_array(&e, &[0; 32]),
                BytesN::from_array(&e, &[0; 32]),
            ],
        };
        e.storage().instance().set(&Key::Config, &c);
        e.storage().persistent().set(&Key::Order(id), &o);
        id
    }
    pub fn read(e: Env, id: u64) -> Order {
        e.storage().persistent().get(&Key::Order(id)).unwrap()
    }
    pub fn stage(e: Env, id: u64) -> Stage {
        let o = Self::read(e.clone(), id);
        let s = state(e.ledger().timestamp(), &o);
        if s == Stage::Ready && !valid_approval(&e, &o) {
            return Stage::Incomplete;
        }
        s
    }
    pub fn review(e: Env, id: u64, seat: u32, stop: bool) {
        vote(e, id, seat, stop, None)
    }
    pub fn flag(e: Env, id: u64, seat: u32, note: BytesN<32>) {
        vote(e, id, seat, true, Some(note))
    }
    // The same signed operation pays an approved order or records a hold.
    // A reverted transfer would not persist a receipt. False means NOT PAID.
    pub fn settle(e: Env, id: u64) -> bool {
        let c = config(&e);
        c.owner.require_auth();
        let mut o = Self::read(e.clone(), id);
        let now = e.ledger().timestamp();
        if state(now, &o) == Stage::Ready {
            transfer(&e, id, o, &c.asset);
            return true;
        }
        assert!(quorum(o.stop) && o.funded && o.balance_at_hold >= o.amount && !o.done);
        assert!(now >= o.ready && now < o.expires && o.attempted_at == 0);
        let token = TokenClient::new(&e, &c.asset);
        o.before = token.balance(&e.current_contract_address());
        o.dest_before = token.balance(&o.to);
        o.ledger = e.ledger().sequence();
        assert!(o.before >= o.amount);
        o.attempted_at = now;
        e.storage().persistent().set(&Key::Order(id), &o);
        false
    }
    pub fn execute(e: Env, id: u64) {
        let c = config(&e);
        c.owner.require_auth();
        let o = Immune::read(e.clone(), id);
        assert!(state(e.ledger().timestamp(), &o) == Stage::Ready);
        transfer(&e, id, o, &c.asset);
    }
}
fn transfer(e: &Env, id: u64, mut o: Order, asset: &Address) {
    assert!(valid_approval(e, &o));
    o.done = true;
    e.storage().persistent().set(&Key::Order(id), &o);
    TokenClient::new(e, asset).transfer(&e.current_contract_address(), &o.to, &o.amount);
}

fn admit(e: Env, m: Member, issuers: (u32, u32), raters: (u32, u32)) {
    let c = config(&e);
    dual(&c, 0, issuers.0, issuers.1);
    dual(&c, 3, raters.0, raters.1);
    m.key.require_auth();
    assert!(
        m.key != c.owner
            && m.key != c.asset
            && m.key != e.current_contract_address()
            && !c.panel.contains(&m.key)
    );
    assert!(
        !m.revoked
            && m.expires >= e.ledger().timestamp() + 1800
            && m.expires <= e.ledger().timestamp() + 90 * 86400
    );
    assert!(
        nonzero(&e, &m.operator)
            && nonzero(&e, &m.model)
            && nonzero(&e, &m.benchmark)
            && m.family != 0
    );
    let mut g = roster(&e);
    assert!(g.len() < 8);
    for v in g.iter() {
        assert!(
            m.key != v.key
                && m.operator != v.operator
                && m.model != v.model
                && m.benchmark != v.benchmark
        );
    }
    let h = &m.history;
    let total = h.caught as u64
        + h.missed as u64
        + h.allowed as u64
        + h.false_alarm as u64
        + h.offline_bad as u64
        + h.offline_good as u64;
    assert!(total <= 10000);
    g.push_back(m);
    save(&e, &g);
}

fn vote(e: Env, id: u64, seat: u32, stop: bool, note: Option<BytesN<32>>) {
    let c = config(&e);
    let mut o = Immune::read(e.clone(), id);
    let g = o.seats.get(seat).unwrap();
    g.require_auth();
    assert!(roster(&e).iter().any(|m| m.key == g && !m.revoked));
    assert!(state(e.ledger().timestamp(), &o) == Stage::Waiting);
    let b = 1u32 << seat;
    assert_eq!((o.stop | o.clear) & b, 0);
    if stop {
        o.stop |= b;
        if let Some(n) = note {
            assert!(n != BytesN::from_array(&e, &[0; 32]) && !o.notes.contains(&n));
            o.notes.set(seat, n);
        }
        if quorum(o.stop) {
            o.held_at = e.ledger().timestamp();
            o.balance_at_hold =
                TokenClient::new(&e, &c.asset).balance(&e.current_contract_address());
        }
    } else {
        o.clear |= b
    }
    e.storage().persistent().set(&Key::Order(id), &o);
}

fn valid_approval(e: &Env, o: &Order) -> bool {
    // Never rely on an approval that has been revoked before settlement.
    let mut eligible = 0;
    for m in roster(e).iter() {
        if !m.revoked {
            if let Some(i) = o.seats.first_index_of(&m.key) {
                eligible |= 1 << i;
            }
        }
    }
    quorum(o.clear & eligible)
}

#[cfg(test)]
mod tests;
