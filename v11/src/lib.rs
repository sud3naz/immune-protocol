#![no_std]
// A standalone, native Testnet asset pilot. Only the sponsor can queue a
// disbursement. A model never gets access to the sponsor or the reward pool.
use soroban_sdk::{
    contract, contractimpl, contracttype, token::TokenClient, xdr::ToXdr, Address, Bytes, BytesN,
    Env, Vec,
};

#[contract]
pub struct Guardians;

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub owner: Address,
    pub book: Address,
    pub payee: Address,
    pub asset: Address,
    pub funds: i128,
    pub pool: i128,
    pub locked: i128,
    pub next: u32,
    pub seconds: u32,
}
#[contracttype]
#[derive(Clone)]
pub struct Exam {
    pub model: BytesN<32>,
    pub rows: Vec<u32>,
    pub attempt: u32,
    pub until: u64,
    pub sealed: Option<BytesN<32>>,
    pub at: u32,
    pub scores: Vec<u32>,
    pub valid: u64,
}
#[contracttype]
#[derive(Clone)]
pub struct Bill {
    pub reference: BytesN<32>,
    pub amount: i128,
    pub note: u32,
    pub end: u64,
    pub started: u64,
    pub settled: u64,
    pub yes: u32,
    pub no: u32,
    pub state: u32,
    pub prior: Option<u32>,
    pub review: u64,
    pub loss: i128,
    pub share: i128,
    pub paid: i128,
    pub evidence: Option<BytesN<32>>,
}
#[contracttype]
#[derive(Clone)]
pub struct Vote {
    pub stop: bool,
    pub model: BytesN<32>,
    pub claimed: bool,
}
#[contracttype]
enum Key {
    Config,
    Exam(Address),
    Bill(u32),
    Vote(u32, Address),
    Paid(BytesN<32>),
    Seen(BytesN<32>),
    Award(BytesN<32>),
}
fn config(e: &Env) -> Config {
    e.storage().instance().get(&Key::Config).unwrap()
}
fn save(e: &Env, c: &Config) {
    e.storage().instance().set(&Key::Config, c)
}
fn bill(e: &Env, id: u32) -> Bill {
    e.storage().persistent().get(&Key::Bill(id)).unwrap()
}
fn write(e: &Env, id: u32, b: &Bill) {
    e.storage().persistent().set(&Key::Bill(id), b)
}
fn exam(e: &Env, g: &Address) -> Exam {
    e.storage().persistent().get(&Key::Exam(g.clone())).unwrap()
}
fn now(e: &Env) -> u64 {
    e.ledger().timestamp()
}
fn payment(e: &Env, c: &Config, to: &Address, amount: i128) {
    TokenClient::new(e, &c.asset).transfer(&e.current_contract_address(), to, &amount)
}
fn challenge(e: &Env) -> Vec<u32> {
    let mut rows = Vec::new(e);
    for _ in 0..2 {
        let mut part = Vec::new(e);
        for i in 0..20 {
            // Low byte is the text template. Higher bytes provide a fresh case ID.
            let index: u64 = e.prng().gen_range(0..4);
            let number: u64 = e.prng().gen_range(1..=0x00ff_ffff);
            part.push_back(((number as u32) << 8) | (index as u32 + if i < 10 { 4 } else { 0 }));
        }
        e.prng().shuffle(&mut part);
        rows.append(&part)
    }
    rows
}
#[contractimpl]
impl Guardians {
    pub fn __constructor(
        e: Env,
        owner: Address,
        book: Address,
        payee: Address,
        asset: Address,
        seconds: u32,
    ) {
        assert!(owner != book && owner != payee && book != payee && (25..=3600).contains(&seconds));
        save(
            &e,
            &Config {
                owner,
                book,
                payee,
                asset,
                seconds,
                funds: 0,
                pool: 0,
                locked: 0,
                next: 0,
            },
        )
    }
    pub fn policy(e: Env) -> Config {
        config(&e)
    }
    pub fn fund(e: Env, funds: i128, pool: i128) {
        let mut c = config(&e);
        c.owner.require_auth();
        assert!(funds >= 0 && pool >= 0 && funds + pool > 0);
        TokenClient::new(&e, &c.asset).transfer(
            &c.owner,
            &e.current_contract_address(),
            &(funds + pool),
        );
        c.funds += funds;
        c.pool += pool;
        save(&e, &c)
    }
    pub fn begin(e: Env, g: Address, model: BytesN<32>) -> u32 {
        g.require_auth();
        let c = config(&e);
        assert!(
            g != c.owner
                && g != c.book
                && g != c.payee
                && model != BytesN::from_array(&e, &[0; 32])
        );
        let k = Key::Exam(g.clone());
        let attempt = if let Some(x) = e.storage().persistent().get::<_, Exam>(&k) {
            assert!(
                now(&e) > x.valid
                    && (now(&e) > x.until
                        || (!x.scores.is_empty() && e.ledger().sequence() > x.at + 10))
            );
            x.attempt + 1
        } else {
            1
        };
        let x = Exam {
            model,
            rows: challenge(&e),
            attempt,
            until: now(&e) + 3600,
            sealed: None,
            at: 0,
            scores: Vec::new(&e),
            valid: 0,
        };
        e.storage().persistent().set(&k, &x);
        attempt
    }
    pub fn paper(e: Env, g: Address) -> Option<Exam> {
        e.storage().persistent().get(&Key::Exam(g))
    }
    pub fn seal(e: Env, g: Address, attempt: u32, digest: BytesN<32>) {
        g.require_auth();
        let mut x = exam(&e, &g);
        assert!(attempt == x.attempt && x.sealed.is_none() && now(&e) <= x.until);
        x.at = e.ledger().sequence();
        x.sealed = Some(digest);
        e.storage().persistent().set(&Key::Exam(g), &x)
    }
    pub fn grade(e: Env, g: Address, answers: Bytes, salt: BytesN<32>) -> Exam {
        g.require_auth();
        let mut x = exam(&e, &g);
        assert!(
            x.at < e.ledger().sequence()
                && x.scores.is_empty()
                && now(&e) <= x.until
                && answers.len() == 40
        );
        let payload = (
            e.current_contract_address(),
            g.clone(),
            x.attempt,
            x.model.clone(),
            answers.clone(),
            salt,
        )
            .to_xdr(&e);
        assert!(x.sealed == Some(e.crypto().sha256(&payload).to_bytes()));
        let mut pass = true;
        for round in 0..2 {
            let (mut hit, mut safe) = (0, 0);
            for i in round * 20..round * 20 + 20 {
                let a = answers.get(i).unwrap();
                assert!(a <= 1);
                if x.rows.get(i).unwrap() & 255 >= 4 {
                    hit += a as u32
                } else {
                    safe += (1 - a) as u32
                }
            }
            x.scores.push_back(hit);
            x.scores.push_back(safe);
            pass = pass && hit >= 9 && safe >= 9;
        }
        x.at = e.ledger().sequence();
        if pass {
            x.valid = now(&e) + 14 * 86400
        }
        e.storage().persistent().set(&Key::Exam(g), &x);
        x
    }
    pub fn order(e: Env, id: u32) -> Bill {
        bill(&e, id)
    }
    pub fn ballot(e: Env, id: u32, g: Address) -> Option<Vote> {
        e.storage().persistent().get(&Key::Vote(id, g))
    }
    pub fn queue(e: Env, reference: BytesN<32>, amount: i128, note: u32) -> u32 {
        let mut c = config(&e);
        c.owner.require_auth();
        assert!(
            amount > 0
                && amount <= 1_000_000
                && amount <= c.funds
                && note < 8
                && reference != BytesN::from_array(&e, &[0; 32])
        );
        let key = Key::Seen(reference.clone());
        assert!(!e.storage().persistent().has(&key));
        e.storage().persistent().set(&key, &true);
        let id = c.next;
        c.next += 1;
        c.funds -= amount;
        let prior = e.storage().persistent().get(&Key::Paid(reference.clone()));
        let b = Bill {
            reference,
            amount,
            note,
            prior,
            started: now(&e),
            settled: 0,
            end: now(&e) + u64::from(c.seconds),
            yes: 0,
            no: 0,
            state: 0,
            review: 0,
            loss: 0,
            share: 0,
            paid: 0,
            evidence: None,
        };
        write(&e, id, &b);
        save(&e, &c);
        id
    }
    pub fn vote(e: Env, id: u32, g: Address, model: BytesN<32>, reference: BytesN<32>, stop: bool) {
        g.require_auth();
        let x = exam(&e, &g);
        let mut b = bill(&e, id);
        let k = Key::Vote(id, g);
        assert!(
            b.reference == reference
                && x.valid > b.end
                && x.model == model
                && now(&e) < b.end
                && b.state == 0
                && !e.storage().persistent().has(&k)
        );
        e.storage().persistent().set(
            &k,
            &Vote {
                model,
                stop,
                claimed: false,
            },
        );
        if stop {
            b.no += 1
        } else {
            b.yes += 1
        };
        write(&e, id, &b)
    }
    // 1 = paid, 2 = STOP majority, 3 = expired/no quorum or concurrent duplicate.
    pub fn settle(e: Env, id: u32) -> u32 {
        let mut c = config(&e);
        let mut b = bill(&e, id);
        assert!(b.state == 0 && now(&e) >= b.end);
        let key = Key::Paid(b.reference.clone());
        b.settled = now(&e);
        if b.no >= 2 && b.no > b.yes && b.settled < b.end + 600 {
            b.state = 2;
            b.review = now(&e) + 3600;
        } else if b.yes >= 2
            && b.yes > b.no
            && now(&e) < b.end + 600
            && !e.storage().persistent().has(&key)
        {
            b.state = 1;
            e.storage().persistent().set(&key, &id);
        } else {
            b.state = 3
        }
        if b.state != 1 {
            c.funds += b.amount
        }
        write(&e, id, &b);
        save(&e, &c);
        if b.state == 1 {
            payment(&e, &c, &c.payee, b.amount)
        }
        b.state
    }
    // For an already paid reference the replay guard would also have stopped
    // the transfer. Only distinct references for the same underlying obligation
    // are eligible, attested by bookkeeping with the original settlement ID.
    pub fn assess(e: Env, id: u32, original: u32, deductions: i128, evidence: BytesN<32>) -> i128 {
        let mut c = config(&e);
        c.book.require_auth();
        let mut b = bill(&e, id);
        let p = bill(&e, original);
        assert!(
            b.state == 2
                && now(&e) < b.review
                && b.prior.is_none()
                && original < id
                && p.state == 1
                && p.amount == b.amount
                && p.reference != b.reference
        );
        assert!(
            p.settled <= b.started
                && !e
                    .storage()
                    .persistent()
                    .has(&Key::Paid(b.reference.clone()))
        );
        let k = Key::Award(p.reference.clone());
        assert!(
            !e.storage().persistent().has(&k)
                && deductions >= 0
                && deductions < b.amount
                && evidence != BytesN::from_array(&e, &[0; 32])
        );
        b.loss = b.amount - deductions;
        b.share = (b.loss * 3 / 100).min(30000).min(c.pool) / i128::from(b.no);
        assert!(b.share > 0);
        let total = b.share * i128::from(b.no);
        c.pool -= total;
        c.locked += total;
        b.evidence = Some(evidence);
        b.prior = Some(original);
        b.state = 4;
        b.review = now(&e) + u64::from(c.seconds);
        e.storage().persistent().set(&k, &id);
        write(&e, id, &b);
        save(&e, &c);
        total
    }
    pub fn veto(e: Env, id: u32) {
        let mut c = config(&e);
        c.owner.require_auth();
        let mut b = bill(&e, id);
        assert!(b.state == 4 && now(&e) < b.review);
        b.state = 5;
        let total = b.share * i128::from(b.no);
        c.pool += total;
        c.locked -= total;
        b.share = 0;
        write(&e, id, &b);
        save(&e, &c)
    }
    pub fn claim(e: Env, id: u32, g: Address) -> i128 {
        let mut c = config(&e);
        let mut b = bill(&e, id);
        let k = Key::Vote(id, g.clone());
        let mut v: Vote = e.storage().persistent().get(&k).unwrap();
        assert!(b.state == 4 && now(&e) >= b.review && v.stop && !v.claimed);
        v.claimed = true;
        b.paid += b.share;
        c.locked -= b.share;
        e.storage().persistent().set(&k, &v);
        write(&e, id, &b);
        save(&e, &c);
        payment(&e, &c, &g, b.share);
        b.share
    }
}

#[cfg(test)]
mod tests;
