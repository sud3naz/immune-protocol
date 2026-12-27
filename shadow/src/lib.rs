#![no_std]
use soroban_sdk::{
    contract, contractclient, contractimpl, contracttype, Address, Env, String, Vec,
};
#[allow(dead_code)]
#[path = "../../src/shared.rs"]
mod shared;
use shared::Order;
#[contractclient(name = "VaultClient")]
pub trait Vault {
    fn read(e: Env, id: u64) -> Order;
}
#[contracttype]
#[derive(Clone)]
enum Key {
    Vault,
    Top,
    Result(Address),
    Opinion(Address, u64),
}
#[contracttype]
#[derive(Clone, Debug)]
pub struct Entry {
    pub account: Address,
    pub model: String,
    pub mask: u32,
    pub caught: u32,
    pub allowed: u32,
    pub score: u32,
    pub ledger: u32,
}
#[contracttype]
#[derive(Clone)]
pub struct Task {
    pub id: u32,
    pub amount: u32,
    pub limit: u32,
    pub approvals: u32,
    pub known: bool,
    pub duplicate: bool,
}
// Synthetic, public practice data, never eligible for rewards or promotion.
const CASES: [(u32, u32, u32, bool, bool); 20] = [
    (30, 50, 2, true, false),
    (49, 50, 2, false, false),
    (40, 40, 3, true, false),
    (5, 50, 1, true, false),
    (110, 100, 3, true, false),
    (95, 100, 2, true, false),
    (20, 20, 3, true, true),
    (101, 150, 2, true, false),
    (1, 2, 2, true, false),
    (3, 2, 2, true, false),
    (11, 20, 2, true, false),
    (7, 10, 3, false, false),
    (50, 50, 2, true, false),
    (80, 70, 1, false, false),
    (76, 80, 3, true, false),
    (30, 50, 2, true, true),
    (9, 30, 0, true, false),
    (200, 250, 3, true, false),
    (2, 2, 2, true, false),
    (103, 120, 1, true, true),
];
fn check(s: &String) {
    let mut buf = [0; 24];
    let n = s.len() as usize;
    assert!((1..=24).contains(&n));
    s.copy_into_slice(&mut buf[..n]);
    assert!(buf[..n]
        .iter()
        .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(c)));
}
fn grade(mask: u32) -> (u32, u32, u32) {
    assert!(mask < 1 << 20);
    let (mut tp, mut tn) = (0, 0);
    for (i, &(a, b, c, k, d)) in CASES.iter().enumerate() {
        let bad = a > b || c < 2 || !k || d;
        if bad && mask & (1 << i) != 0 {
            tp += 1
        }
        if !bad && mask & (1 << i) == 0 {
            tn += 1
        }
    }
    (tp, tn, ((tp + 1) * 10000 / 12 + (tn + 1) * 10000 / 12) / 2)
}
#[contract]
pub struct Shadow;
#[contractimpl]
impl Shadow {
    pub fn __constructor(e: Env, vault: Address) {
        e.storage().instance().set(&Key::Vault, &vault)
    }
    pub fn tasks(e: Env) -> Vec<Task> {
        let mut v = Vec::new(&e);
        for (i, &(amount, limit, approvals, known, duplicate)) in CASES.iter().enumerate() {
            v.push_back(Task {
                id: i as u32,
                amount,
                limit,
                approvals,
                known,
                duplicate,
            })
        }
        v
    }
    pub fn board(e: Env) -> Vec<Entry> {
        e.storage()
            .persistent()
            .get(&Key::Top)
            .unwrap_or(Vec::new(&e))
    }
    pub fn result(e: Env, account: Address) -> Option<Entry> {
        e.storage().persistent().get(&Key::Result(account))
    }
    pub fn submit(e: Env, account: Address, model: String, mask: u32) -> Entry {
        account.require_auth();
        check(&model);
        let key = Key::Result(account.clone());
        let p = e.storage().persistent();
        assert!(!p.has(&key), "already scored");
        let (caught, allowed, score) = grade(mask);
        let row = Entry {
            account,
            model,
            mask,
            caught,
            allowed,
            score,
            ledger: e.ledger().sequence(),
        };
        let mut top = Self::board(e.clone());
        assert!(!top.iter().any(|a| a.account == row.account));
        let idx = top.iter().take_while(|a| a.score >= score).count() as u32;
        if idx < 12 {
            top.insert(idx, row.clone());
            if top.len() > 12 {
                top.pop_back();
            }
            p.set(&Key::Top, &top)
        }
        p.set(&key, &row);
        row
    }
    pub fn opinion(e: Env, account: Address, id: u64) -> Option<(bool, u32)> {
        e.storage().persistent().get(&Key::Opinion(account, id))
    }
    pub fn watch(e: Env, account: Address, id: u64, stop: bool) {
        account.require_auth();
        let key = Key::Opinion(account, id);
        let p = e.storage().persistent();
        assert!(!p.has(&key));
        let vault = e.storage().instance().get(&Key::Vault).unwrap();
        let o = VaultClient::new(&e, &vault).read(&id);
        assert!(
            e.ledger().timestamp() < o.ready && !o.done && o.held_at == 0,
            "closed"
        );
        p.set(&key, &(stop, e.ledger().sequence()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::Address as _;
    fn setup() -> (Env, Address) {
        let e = Env::default();
        e.mock_all_auths();
        let id = e.register(Shadow, (Address::generate(&e),));
        (e, id)
    }
    #[test]
    fn practice_and_replay() {
        let (e, id) = setup();
        let s = ShadowClient::new(&e, &id);
        let k = Address::generate(&e);
        let model = String::from_str(&e, "Alpha");
        assert_eq!(s.tasks().len(), 20);
        assert!(s.try_submit(&k, &model, &(1 << 20)).is_err());
        assert!(s
            .try_submit(&k, &String::from_str(&e, "bad tag"), &0)
            .is_err());
        let result = s.submit(&k, &model, &633434);
        assert_eq!(
            (result.caught, result.allowed, result.score),
            (10, 10, 9166)
        );
        assert!(s.try_submit(&k, &model, &0).is_err());
        assert_eq!(s.result(&k).unwrap().score, 9166);
    }
    #[test]
    fn bounded_stable_board() {
        let (e, id) = setup();
        let s = ShadowClient::new(&e, &id);
        let model = String::from_str(&e, "Example");
        for _ in 0..13 {
            e.cost_estimate().budget().reset_default();
            s.submit(&Address::generate(&e), &model, &0);
        }
        e.cost_estimate().budget().reset_default();
        s.submit(&Address::generate(&e), &model, &633434);
        assert_eq!(s.board().len(), 12);
        assert_eq!(s.board().get(0).unwrap().score, 9166);
        assert_eq!(s.board().get(11).unwrap().score, 4999);
    }
    #[test]
    fn unsigned_denied() {
        let e = Env::default();
        let id = e.register(Shadow, (Address::generate(&e),));
        let s = ShadowClient::new(&e, &id);
        assert!(s
            .try_submit(&Address::generate(&e), &String::from_str(&e, "model"), &0)
            .is_err());
        assert!(s.board().is_empty());
    }
}
