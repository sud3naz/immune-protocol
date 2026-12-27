use super::*;
use soroban_sdk::{xdr::ToXdr, Bytes};

#[contracttype]
#[derive(Clone)]
pub struct Invoice {
    pub to: Address,
    pub amount: i128,
    pub until: u64,
    pub signatures: Vec<BytesN<64>>,
}
#[contracttype]
#[derive(Clone)]
pub struct Receipt {
    pub order: u64,
    pub ledger: u32,
}
pub fn doc(e: &Env, id: u64) -> Bytes {
    Immune::memo(e.clone(), id)
}
pub fn load(e: &Env, k: &Bytes) -> Invoice {
    e.storage().persistent().get(&Key::Bill(k.clone())).unwrap()
}
pub fn prior(e: &Env, k: &Bytes) -> Option<Receipt> {
    e.storage().persistent().get(&Key::Paid(k.clone()))
}
pub fn open(e: &Env, k: &Bytes, b: &Invoice) -> bool {
    !e.storage().persistent().has(&Key::Cancelled(k.clone())) && e.ledger().timestamp() < b.until
}
pub fn register(e: &Env, k: &Bytes, b: &Invoice) {
    let c = config(e);
    c.owner.require_auth();
    assert!(
        k.len() == 64
            && k.iter()
                .all(|x| x.is_ascii_digit() || (b'a'..=b'f').contains(&x))
    );
    assert!(!e.storage().persistent().has(&Key::Bill(k.clone())));
    assert!(b.signatures.len() == 2 && b.amount > 0 && b.to != e.current_contract_address());
    let now = e.ledger().timestamp();
    assert!(b.until > now + 1800 && b.until <= now + 7 * 86400);
    let msg = (
        soroban_sdk::symbol_short!("BOOK8"),
        e.ledger().network_id(),
        e.current_contract_address(),
        c.asset,
        k.clone(),
        b.to.clone(),
        b.amount,
        b.until,
    )
        .to_xdr(e);
    for (i, pk) in gate(e).books.iter().enumerate() {
        assert!(account(e, pk.clone()) != b.to);
        e.crypto()
            .ed25519_verify(&pk, &msg, &b.signatures.get(i as u32).unwrap());
    }
    e.storage().persistent().set(&Key::Bill(k.clone()), b);
}
pub fn payable(e: &Env, id: u64, o: &Order) -> bool {
    let k = doc(e, id);
    let b = load(e, &k);
    open(e, &k, &b)
        && prior(e, &k).is_none()
        && b.to == o.to
        && b.amount == o.amount
        && o.amount <= LIMIT
        && risk::allows(e, &o.to, o.amount)
}
pub fn pair(seat: u32) -> (u32, u32) {
    match seat {
        0 | 4 => (0, 1),
        1 | 2 => (1, 2),
        3 => (0, 2),
        _ => panic!("seat"),
    }
}
