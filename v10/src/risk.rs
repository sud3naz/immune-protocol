use super::*;
use soroban_sdk::xdr::ToXdr;

// One immutable supplier mandate per pilot vault. Enrollment is not proof of
// beneficial ownership. Two registrars must vet every identity off chain.
#[contracttype]
#[derive(Clone)]
pub struct Mandate {
    pub recipient: Address,
    pub samples: Vec<i128>,
    pub transaction: BytesN<32>,
    pub ledger: u32,
    pub until: u64,
    pub orgs: Vec<BytesN<32>>,
    pub controls: Vec<BytesN<32>>,
    pub hosts: Vec<BytesN<32>>,
}
#[contracttype]
#[derive(Clone)]
pub struct Risk {
    pub median: i128,
    pub mad: i128,
    pub high: bool,
    pub changed: bool,
    pub spent: i128,
    pub budget: bool,
}
fn median(mut v: Vec<i128>) -> i128 {
    for i in 1..9 {
        let x = v.get(i).unwrap();
        let mut j = i;
        while j > 0 && v.get(j - 1).unwrap() > x {
            v.set(j, v.get(j - 1).unwrap());
            j -= 1;
        }
        v.set(j, x);
    }
    v.get(4).unwrap()
}
pub fn score(e: &Env, p: &Mandate, to: &Address, amount: i128, spent: i128) -> Risk {
    let m = median(p.samples.clone());
    let mut diffs = Vec::new(e);
    for x in p.samples.iter() {
        diffs.push_back((x - m).abs())
    }
    let mad = median(diffs);
    let delta = amount.min(LIMIT + 1) - m;
    Risk {
        median: m,
        mad,
        high: amount > LIMIT || (4 * delta > m && 6745 * delta > 35000 * mad),
        changed: to != &p.recipient,
        spent,
        budget: amount > 3 * m - spent,
    }
}
pub fn profile(e: &Env) -> Mandate {
    e.storage().persistent().get(&Key::Profile).unwrap()
}
pub fn total(e: &Env) -> i128 {
    e.storage().instance().get(&Key::Spent).unwrap_or(0)
}
pub fn active(e: &Env, p: &Mandate) -> bool {
    e.ledger().timestamp() < p.until && !e.storage().instance().has(&Key::Frozen)
}
pub fn window(e: &Env) -> Vec<i128> {
    e.storage()
        .instance()
        .get(&Key::Window)
        .unwrap_or_else(|| profile(e).samples)
}
// The signed bootstrap cap and budget cannot drift upward with repeated payments.
pub fn combined(
    e: &Env,
    base: &Mandate,
    current: &Mandate,
    to: &Address,
    amount: i128,
    spent: i128,
) -> Risk {
    let mut r = score(e, current, to, amount, spent);
    let floor = score(e, base, to, amount, spent);
    r.high |= floor.high;
    r.budget = floor.budget;
    r
}
pub fn allows(e: &Env, to: &Address, amount: i128) -> bool {
    let p = profile(e);
    let mut current = p.clone();
    current.samples = window(e);
    let r = combined(e, &p, &current, to, amount, total(e));
    active(e, &p) && !r.high && !r.changed && !r.budget
}
pub fn commitment(e: &Env, p: &Mandate) -> BytesN<32> {
    let g = gate(e);
    let c = config(e);
    let msg = (
        soroban_sdk::symbol_short!("JOIN10"),
        e.ledger().network_id(),
        e.current_contract_address(),
        c.owner,
        c.asset,
        g.engine,
        g.witnesses,
        g.books,
        p.clone(),
    )
        .to_xdr(e);
    e.crypto().sha256(&msg).into()
}
pub fn validate_profile(e: &Env, p: &Mandate) {
    assert!(p.samples.len() == 9 && p.samples.iter().all(|x| x > 0 && x <= LIMIT));
    assert!(p.ledger > 0 && p.ledger < e.ledger().sequence() && nonzero(e, &p.transaction));
    let now = e.ledger().timestamp();
    assert!(
        p.until > now + 1800
            && p.until <= now + 604800
            && p.recipient != e.current_contract_address()
    );
    for set in [&p.orgs, &p.controls, &p.hosts] {
        assert!(set.len() == 3);
        for (i, k) in set.iter().enumerate() {
            assert!(nonzero(e, &k) && set.first_index_of(&k) == Some(i as u32));
        }
    }
}
