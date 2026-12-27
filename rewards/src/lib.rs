#![no_std]
// One isolated reward account per pilot vault. All amounts in its native
// token's smallest unit. No price oracle, admin withdrawals or fallback payee.
use soroban_sdk::{
    contract, contractclient, contractimpl, contracttype, token::TokenClient, Address, BytesN, Env,
    Vec,
};
#[path = "../../src/shared.rs"]
mod shared;
use shared::{Config, Order};
pub use shared::{Replay, Report};
#[contractclient(name = "VaultClient")]
pub trait Vault {
    fn policy(e: Env) -> Config;
    fn registered(e: Env, key: Address) -> bool;
    fn label(e: Env, id: u64) -> Option<(bool, BytesN<32>)>;
    fn read(e: Env, id: u64) -> Order;
}
const DAY: u64 = 86400;
#[contracttype]
#[derive(Clone)]
pub struct Rules {
    pub vault: Address,
    pub asset: Address,
    pub judges: Vec<Address>,
    pub appeal: Vec<Address>,
    pub ceiling: i128,
    pub deployed: u64,
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Finding {
    pub incident: BytesN<32>,
    pub evidence: BytesN<32>,
    pub replay: i128,
    pub legitimate: i128,
    pub offset: i128,
    pub residual: i128,
    pub credited: u32,
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum Status {
    Review,
    Notice,
    Dispute,
    Denied,
    Final,
}
#[contracttype]
#[derive(Clone)]
pub struct Case {
    pub finding: Finding,
    pub status: Status,
    pub loss: i128,
    pub award: i128,
    pub until: u64,
    pub yes: u32,
    pub no: u32,
    pub challenge: Option<BytesN<32>>,
    pub challenger: Option<Address>,
    pub uphold: u32,
    pub reject: u32,
    pub collected: u32,
}
#[contracttype]
enum Key {
    Vote(u64, u32),
    Simulation(u64, u32),
    Commit(u64, u32),
    Trace(BytesN<32>),
    Rules,
    Reserved,
    File(u64),
    Incident(BytesN<32>),
    Evidence(BytesN<32>),
    Note(BytesN<32>),
    Opinion(BytesN<32>),
}
fn rules(e: &Env) -> Rules {
    e.storage().instance().get(&Key::Rules).unwrap()
}
fn file(e: &Env, id: u64) -> Case {
    e.storage().persistent().get(&Key::File(id)).unwrap()
}
fn save(e: &Env, id: u64, c: &Case) {
    e.storage().persistent().set(&Key::File(id), c);
}
fn reserved(e: &Env) -> i128 {
    e.storage().instance().get(&Key::Reserved).unwrap_or(0)
}
fn reserve(e: &Env, v: i128) {
    assert!(v >= 0);
    e.storage().instance().set(&Key::Reserved, &v)
}
fn valid(e: &Env, v: &BytesN<32>) -> bool {
    *v != BytesN::from_array(e, &[0; 32])
}
fn unique(e: &Env, k: Key) {
    let s = e.storage().persistent();
    assert!(!s.has(&k));
    s.set(&k, &true);
}
fn denial(e: &Env, c: &mut Case) {
    if c.award > 0 {
        reserve(e, reserved(e) - c.award);
    }
    c.status = Status::Denied;
    c.award = 0;
}
fn loss(a: i128, f: &Finding) -> i128 {
    assert!(f.replay > 0 && f.replay == a && f.legitimate >= 0 && f.offset >= 0 && f.residual >= 0);
    f.replay
        .saturating_sub(f.legitimate)
        .saturating_sub(f.offset)
        .saturating_sub(f.residual)
        .max(0)
}
fn premium(n: i128) -> i128 {
    (n / 100) * 3 + ((n % 100) * 3) / 100
}
fn part(c: &Case, i: u32) -> i128 {
    let mask = c.finding.credited;
    assert!(i < 5 && mask & (1 << i) != 0);
    let n = mask.count_ones() as i128;
    let rank = (mask & ((1 << i) - 1)).count_ones() as i128;
    c.award / n + (rank < c.award % n) as i128
}
#[contract]
pub struct Rewards;
#[contractimpl]
impl Rewards {
    pub fn __constructor(e: Env, vault: Address, ceiling: i128) {
        assert!(ceiling > 0);
        let cfg = VaultClient::new(&e, &vault).policy();
        assert!(!cfg.panel.contains(e.current_contract_address()));
        e.storage().instance().set(
            &Key::Rules,
            &Rules {
                vault,
                asset: cfg.asset,
                judges: cfg.panel.slice(8..13),
                appeal: cfg.panel.slice(13..16),
                ceiling,
                deployed: e.ledger().timestamp(),
            },
        );
    }
    pub fn report(e: Env, id: u64, index: u32) -> Option<Report> {
        e.storage().persistent().get(&Key::Simulation(id, index))
    }
    // Operators compute this locally. Never publish the report or salt before both commitments.
    pub fn commitment(e: Env, id: u64, index: u32, report: Report, salt: BytesN<32>) -> BytesN<32> {
        use soroban_sdk::xdr::ToXdr;
        let domain = (
            e.ledger().network_id(),
            e.current_contract_address(),
            id,
            index,
            report,
            salt,
        );
        e.crypto().sha256(&domain.to_xdr(&e)).into()
    }
    pub fn commit(e: Env, id: u64, index: u32, digest: BytesN<32>) {
        assert!(index < 2 && valid(&e, &digest));
        let r = rules(&e);
        let v = VaultClient::new(&e, &r.vault);
        v.policy().panel.get(6 + index).unwrap().require_auth();
        let o = v.read(&id);
        assert!(
            o.attempted_at != 0
                && !o.done
                && o.ready - 300 >= r.deployed
                && e.ledger().timestamp() < o.expires + 7 * DAY
        );
        let key = Key::Commit(id, index);
        let p = e.storage().persistent();
        assert!(!p.has(&key));
        p.set(&key, &digest);
    }
    pub fn attest(e: Env, id: u64, index: u32, report: Report, salt: BytesN<32>) {
        assert!(index < 2 && valid(&e, &salt));
        let state = e.storage().persistent();
        assert!(state.has(&Key::Commit(id, 1 - index)));
        let expected: BytesN<32> = state.get(&Key::Commit(id, index)).unwrap();
        assert_eq!(
            expected,
            Self::commitment(e.clone(), id, index, report.clone(), salt)
        );
        let r = rules(&e);
        let v = VaultClient::new(&e, &r.vault);
        let cfg = v.policy();
        cfg.panel.get(6 + index).unwrap().require_auth();
        let o = v.read(&id);
        let a = &report.replay;
        assert!(
            o.attempted_at != 0
                && !o.done
                && o.ready - 300 >= r.deployed
                && e.ledger().timestamp() < o.expires + 7 * DAY
        );
        assert!(
            a.baseline == cfg.baseline
                && a.ledger == o.ledger
                && a.at == o.attempted_at
                && a.to == o.to
                && a.asset == r.asset
        );
        assert!(a.vault_before == o.before && a.recipient_before == o.dest_before);
        assert!(valid(&e, &a.snapshot) && valid(&e, &report.trace) && valid(&e, &report.source));
        let p = e.storage().persistent();
        let key = Key::Simulation(id, index);
        assert!(!p.has(&key));
        unique(&e, Key::Trace(report.trace.clone()));
        p.set(&key, &report);
    }
    pub fn matched(e: Env, id: u64) -> bool {
        let Some(left) = Self::report(e.clone(), id, 0) else {
            return false;
        };
        let Some(right) = Self::report(e.clone(), id, 1) else {
            return false;
        };
        let a = &left.replay;
        left.source != right.source
            && *a == right.replay
            && a.prior_checks
            && a.held_in == 0
            && a.held_out == 0
            && a.reference_in == a.reference_out
            && a.reference_out == VaultClient::new(&e, &rules(&e).vault).read(&id).amount
    }
    pub fn policy(e: Env) -> Rules {
        rules(&e)
    }
    pub fn get(e: Env, id: u64) -> Case {
        file(&e, id)
    }
    pub fn locked(e: Env) -> i128 {
        reserved(&e)
    }
    pub fn free(e: Env) -> i128 {
        let r = rules(&e);
        (TokenClient::new(&e, &r.asset).balance(&e.current_contract_address()) - reserved(&e))
            .max(0)
    }
    // Two different reviewers register a file. Registration is NOT an approval.
    pub fn submit(e: Env, id: u64, seat: u32, cosigner: u32, f: Finding) {
        let r = rules(&e);
        r.judges.get(seat).unwrap().require_auth();
        assert!(seat != cosigner);
        r.judges.get(cosigner).unwrap().require_auth();
        assert!(!e.storage().persistent().has(&Key::File(id)));
        let v = VaultClient::new(&e, &r.vault);
        let o = v.read(&id);
        assert!(Self::matched(e.clone(), id) && matches!(v.label(&id), Some((true, _))));
        let cfg = v.policy();
        let now = e.ledger().timestamp();
        assert!(o.ready - 300 >= r.deployed && now >= o.expires && now < o.expires + 7 * DAY);
        assert!(
            o.attempted_at >= o.ready
                && o.attempted_at < o.expires
                && !o.done
                && o.funded
                && o.balance_at_hold >= o.amount
        );
        assert!(o.to != cfg.owner && o.to != r.asset && o.to != e.current_contract_address());
        assert!(
            !o.seats.contains(&o.to)
                && !o.seats.contains(e.current_contract_address())
                && !cfg.panel.contains(&o.to)
        );
        assert!(!v.registered(&o.to));
        let mask = f.credited;
        assert!(mask == o.stop && mask & 7 != 0 && mask & 24 != 0 && mask.count_ones() >= 3);
        assert!(valid(&e, &f.incident) && valid(&e, &f.evidence));
        let amount = loss(o.amount, &f);
        assert!(premium(amount) >= mask.count_ones() as i128);
        unique(&e, Key::Incident(f.incident.clone()));
        unique(&e, Key::Evidence(f.evidence.clone()));
        for i in 0..5 {
            if mask & (1 << i) != 0 {
                let note = o.notes.get(i).unwrap();
                assert!(valid(&e, &note));
                unique(&e, Key::Note(note));
            }
        }
        save(
            &e,
            id,
            &Case {
                finding: f,
                status: Status::Review,
                loss: amount,
                award: 0,
                until: now + 7 * DAY,
                yes: 0,
                no: 0,
                challenge: None,
                challenger: None,
                uphold: 0,
                reject: 0,
                collected: 0,
            },
        );
    }
    // Each juror signs the exact finding, order ID and their own report reference.
    pub fn judge(e: Env, id: u64, seat: u32, f: Finding, yes: bool, report: BytesN<32>) {
        let r = rules(&e);
        r.judges.get(seat).unwrap().require_auth();
        let now = e.ledger().timestamp();
        let mut c = file(&e, id);
        assert!(c.status == Status::Review && now < c.until && c.finding == f);
        let b = 1u32 << seat;
        assert!((c.yes | c.no) & b == 0 && valid(&e, &report));
        unique(&e, Key::Opinion(report.clone()));
        e.storage().persistent().set(&Key::Vote(id, seat), &report);
        if yes {
            c.yes |= b
        } else {
            c.no |= b
        }
        if c.no.count_ones() >= 3 {
            denial(&e, &mut c)
        } else if c.yes.count_ones() >= 3 {
            let a = premium(c.loss).min(r.ceiling).min(Self::free(e.clone()));
            if a < c.finding.credited.count_ones() as i128 {
                denial(&e, &mut c)
            } else {
                reserve(&e, reserved(&e) + a);
                c.award = a;
                c.status = Status::Notice;
                c.until = now + 3 * DAY;
            }
        }
        save(&e, id, &c);
    }
    pub fn challenge(e: Env, id: u64, who: Address, reason: BytesN<32>) {
        who.require_auth();
        let mut c = file(&e, id);
        let now = e.ledger().timestamp();
        assert!(c.status == Status::Notice && now < c.until && valid(&e, &reason));
        c.status = Status::Dispute;
        c.challenge = Some(reason);
        c.challenger = Some(who);
        c.until = now + 7 * DAY;
        save(&e, id, &c);
    }
    // Appeals bind the challenged facts, reason and amount. Never finalize
    // early, even if the appeal is upheld immediately.
    #[allow(clippy::too_many_arguments)]
    pub fn appeal(
        e: Env,
        id: u64,
        seat: u32,
        f: Finding,
        reason: BytesN<32>,
        award: i128,
        uphold: bool,
        report: BytesN<32>,
    ) {
        let r = rules(&e);
        let judge = r.appeal.get(seat).unwrap();
        judge.require_auth();
        let mut c = file(&e, id);
        let now = e.ledger().timestamp();
        assert!(
            c.status == Status::Dispute
                && now < c.until
                && c.challenge == Some(reason)
                && c.finding == f
                && c.award == award
        );
        assert!(c.challenger != Some(judge) && valid(&e, &report));
        let b = 1u32 << seat;
        assert!((c.uphold | c.reject) & b == 0);
        unique(&e, Key::Opinion(report.clone()));
        e.storage()
            .persistent()
            .set(&Key::Vote(id, seat + 5), &report);
        if uphold {
            c.uphold |= b
        } else {
            c.reject |= b
        }
        if c.reject.count_ones() >= 2 {
            denial(&e, &mut c)
        }
        save(&e, id, &c);
    }
    pub fn opinion(e: Env, id: u64, index: u32) -> Option<BytesN<32>> {
        e.storage().persistent().get(&Key::Vote(id, index))
    }
    pub fn close(e: Env, id: u64) {
        let mut c = file(&e, id);
        assert!(e.ledger().timestamp() >= c.until);
        match c.status {
            Status::Notice => c.status = Status::Final,
            Status::Dispute if c.uphold.count_ones() >= 2 => c.status = Status::Final,
            Status::Review | Status::Dispute => denial(&e, &mut c),
            _ => panic!("closed"),
        }
        save(&e, id, &c);
    }
    // Anyone can trigger settlement. Recipient is fixed by the original vault.
    pub fn collect(e: Env, id: u64, seat: u32) -> i128 {
        let r = rules(&e);
        let mut c = file(&e, id);
        assert!(c.status == Status::Final);
        let pay = part(&c, seat);
        let b = 1u32 << seat;
        assert!(c.collected & b == 0);
        let to = VaultClient::new(&e, &r.vault)
            .read(&id)
            .seats
            .get(seat)
            .unwrap();
        let token = TokenClient::new(&e, &r.asset);
        assert!(token.balance(&e.current_contract_address()) >= reserved(&e));
        c.collected |= b;
        save(&e, id, &c);
        reserve(&e, reserved(&e) - pay);
        token.transfer(&e.current_contract_address(), &to, &pay);
        pay
    }
}
#[cfg(test)]
mod tests;
