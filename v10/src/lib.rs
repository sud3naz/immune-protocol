#![no_std]
// Lab only. One pre-funded asset. Every outgoing transfer is delayed.
// Immutable seats 0..2: treasury mandate, 3..4: cash flow.
// Guardian seats can file a verdict, never authorize a payment.
use soroban_sdk::{contract, contractimpl, contracttype, token::TokenClient, Address, Env, Vec};
mod book;
mod gate;
mod risk;
pub use book::{Invoice, Receipt};
pub use gate::*;
pub use risk::{Mandate, Risk};
use soroban_sdk::Bytes;
#[path = "../../src/selection.rs"]
mod selection;
use selection::{dual, nonzero, pick, roster, save};
pub use selection::{Member, Record};
#[path = "../../src/shared.rs"]
pub mod shared;
pub use shared::{Config, Order};
use soroban_sdk::{vec, BytesN};
#[contracttype]
enum Key {
    Profile,
    Window,
    At(u64),
    Consent,
    Spent,
    Frozen,
    Snapshot(u64),
    Gate,
    Bill(Bytes),
    Cancelled(Bytes),
    Paid(Bytes),
    History(u64),
    Round(Address),
    Evidence(u64, u32),
    Memo(u64),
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
        witnesses: Vec<BytesN<32>>,
        engine: BytesN<32>,
        tee: bool,
        books: Vec<BytesN<32>>,
    ) {
        assert_eq!(panel.len(), 16);
        assert!(nonzero(&e, &baseline) && owner != asset);
        let mut used = vec![&e, owner.clone(), asset.clone()];
        for k in panel.iter() {
            assert!(!used.contains(&k));
            used.push_back(k);
        }
        assert!(!used.contains(e.current_contract_address()));
        assert!(!tee);
        setup(&e, used, witnesses, engine, tee, books);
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
    pub fn enroll(e: Env, mandate: Mandate, signatures: Vec<BytesN<64>>, registrars: (u32, u32)) {
        let c = config(&e);
        c.owner.require_auth();
        dual(&c, 0, registrars.0, registrars.1);
        let store = e.storage().persistent();
        assert!(!store.has(&Key::Profile) && signatures.len() == 3);
        risk::validate_profile(&e, &mandate);
        let hash = risk::commitment(&e, &mandate);
        for (i, k) in gate(&e).witnesses.iter().enumerate() {
            e.crypto()
                .ed25519_verify(&k, &hash.clone().into(), &signatures.get(i as u32).unwrap());
        }
        store.set(&Key::Profile, &mandate);
        store.set(&Key::Consent, &signatures);
    }
    pub fn mandate(e: Env) -> Mandate {
        risk::profile(&e)
    }
    pub fn consent(e: Env) -> Vec<BytesN<64>> {
        e.storage().persistent().get(&Key::Consent).unwrap()
    }
    pub fn suspend(e: Env, registrars: (u32, u32)) {
        dual(&config(&e), 0, registrars.0, registrars.1);
        e.storage().instance().set(&Key::Frozen, &true);
    }
    pub fn active(e: Env) -> bool {
        risk::active(&e, &risk::profile(&e))
    }
    pub fn window(e: Env) -> Vec<i128> {
        risk::window(&e)
    }
    pub fn inputs(e: Env, id: u64) -> Vec<i128> {
        e.storage().persistent().get(&Key::At(id)).unwrap()
    }
    pub fn spent(e: Env) -> i128 {
        risk::total(&e)
    }
    pub fn assessment(e: Env, id: u64) -> Risk {
        e.storage().persistent().get(&Key::Snapshot(id)).unwrap()
    }
    pub fn registered(e: Env, key: Address) -> bool {
        roster(&e).iter().any(|m| m.key == key)
    }
    pub fn candidates(e: Env) -> Vec<Member> {
        roster(&e)
    }

    pub fn gate(e: Env) -> Gate {
        gate(&e)
    }
    pub fn qualification(e: Env, key: Address) -> Option<u32> {
        e.storage().persistent().get(&Key::Round(key))
    }
    pub fn admit10(
        e: Env,
        key: Address,
        first: u32,
        operator: BytesN<32>,
        family: u32,
        flow: bool,
        issuers: (u32, u32),
        raters: (u32, u32),
    ) {
        let m = new_member(&e, key, first, operator, family, flow);
        admit(e, m, issuers, raters);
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
    pub fn memo(e: Env, id: u64) -> soroban_sdk::Bytes {
        e.storage().persistent().get(&Key::Memo(id)).unwrap()
    }
    pub fn post(e: Env, reference: Bytes, invoice: Invoice) {
        book::register(&e, &reference, &invoice);
    }
    pub fn invoice(e: Env, reference: Bytes) -> Invoice {
        book::load(&e, &reference)
    }
    pub fn paid(e: Env, reference: Bytes) -> Option<Receipt> {
        book::prior(&e, &reference)
    }
    pub fn history(e: Env, id: u64) -> Option<Receipt> {
        e.storage()
            .persistent()
            .get::<_, (Option<Receipt>,)>(&Key::History(id))
            .unwrap()
            .0
    }
    pub fn cancelled(e: Env, reference: Bytes) -> bool {
        e.storage().persistent().has(&Key::Cancelled(reference))
    }
    pub fn cancel(e: Env, reference: Bytes) {
        config(&e).owner.require_auth();
        book::load(&e, &reference);
        assert!(book::prior(&e, &reference).is_none());
        e.storage()
            .persistent()
            .set(&Key::Cancelled(reference), &true);
    }
    pub fn request(e: Env, reference: Bytes) -> u64 {
        let memo = reference;
        let b = book::load(&e, &memo);
        assert!(book::open(&e, &memo, &b) && b.until > e.ledger().timestamp() + 1800);
        let to = b.to;
        let amount = b.amount;
        let mut c = config(&e);
        c.owner.require_auth();
        assert!(to != e.current_contract_address() && amount > 0);
        let id = c.next;
        let mut p = risk::profile(&e);
        let anchor = p.clone();
        p.samples = risk::window(&e);
        e.storage().persistent().set(&Key::At(id), &p.samples);
        assert!(risk::active(&e, &p) && p.until >= e.ledger().timestamp() + 1800);
        e.storage().persistent().set(
            &Key::Snapshot(id),
            &risk::combined(&e, &anchor, &p, &to, amount, risk::total(&e)),
        );
        let prev = book::prior(&e, &memo);
        e.storage().persistent().set(&Key::History(id), &(prev,));
        e.storage().persistent().set(&Key::Memo(id), &memo);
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
            ready: now + 210,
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
        if s == Stage::Ready && (!valid_votes(&e, &o, o.clear) || !book::payable(&e, id, &o)) {
            return Stage::Incomplete;
        }
        s
    }

    pub fn subject(e: Env, id: u64, seat: u32, stop: bool) -> BytesN<32> {
        message(&e, id, seat, stop, &Self::read(e.clone(), id))
    }
    pub fn evidence(e: Env, id: u64, seat: u32) -> Option<Vec<Stamp>> {
        e.storage().persistent().get(&Key::Evidence(id, seat))
    }
    pub fn vote10(e: Env, id: u64, seat: u32, stop: bool, stamps: Vec<Stamp>) {
        let o = Self::read(e.clone(), id);
        let note = validate(&e, id, seat, stop, &o, &stamps);
        vote(e.clone(), id, seat, stop, note);
        e.storage()
            .persistent()
            .set(&Key::Evidence(id, seat), &stamps);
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
        assert!(
            valid_votes(&e, &o, o.stop) && o.funded && o.balance_at_hold >= o.amount && !o.done
        );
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
    assert!(valid_votes(e, &o, o.clear));
    assert!(book::payable(e, id, &o));
    let ref_id = book::doc(e, id);
    e.storage().persistent().set(
        &Key::Paid(ref_id),
        &Receipt {
            order: id,
            ledger: e.ledger().sequence(),
        },
    );
    e.storage()
        .instance()
        .set(&Key::Spent, &(risk::total(e) + o.amount));
    // Atomic with the actual token transfer. Never ingest a queued or held request.
    let mut window = risk::window(e);
    window.pop_front().unwrap();
    window.push_back(o.amount);
    e.storage().instance().set(&Key::Window, &window);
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

fn vote(e: Env, id: u64, seat: u32, stop: bool, note: BytesN<32>) {
    let c = config(&e);
    let mut o = Immune::read(e.clone(), id);
    let g = o.seats.get(seat).unwrap();
    g.require_auth();
    assert!(roster(&e).iter().any(|m| m.key == g
        && !m.revoked
        && m.expires > e.ledger().timestamp()
        && m.model == o.models.get(seat).unwrap()));
    assert!(state(e.ledger().timestamp(), &o) == Stage::Waiting);
    let b = 1u32 << seat;
    assert_eq!((o.stop | o.clear) & b, 0);
    o.notes.set(seat, note);
    if stop {
        o.stop |= b;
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

fn valid_votes(e: &Env, o: &Order, bits: u32) -> bool {
    // Never rely on an approval that has been revoked before settlement.
    let mut eligible = 0;
    for m in roster(e).iter() {
        if !m.revoked {
            if let Some(i) = o.seats.first_index_of(&m.key) {
                if bits & (1 << i) != 0
                    && m.expires > e.ledger().timestamp()
                    && o.models.get(i).unwrap() == m.model
                {
                    verified(e, &m.key, &m.model);
                    eligible |= 1 << i;
                }
            }
        }
    }
    let mut seen = 0u32;
    for i in 0..5 {
        if eligible & (1 << i) != 0 {
            let (a, b) = book::pair(i);
            seen |= (1 << a) | (1 << b);
        }
    }
    seen == 7 && quorum(bits & eligible)
}

#[cfg(test)]
mod tests;
