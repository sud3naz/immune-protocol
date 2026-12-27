use super::*;
use soroban_sdk::{address_payload::AddressPayload, contractclient, xdr::ToXdr, Bytes};

#[contracttype]
#[derive(Clone)]
pub struct Certificate {
    pub model: BytesN<32>,
    pub first: u32,
    pub last: u32,
    pub masks: Vec<u32>,
    pub issued: u64,
}
#[contracttype]
#[derive(Clone)]
pub struct Gate {
    pub books: Vec<BytesN<32>>,
    pub witnesses: Vec<BytesN<32>>,
    pub engine: BytesN<32>,
    pub tee: bool,
    pub proof: Address,
    pub authors: Vec<Address>,
}
#[contracttype]
#[derive(Clone)]
pub struct Stamp {
    pub index: u32,
    pub report: BytesN<32>,
    pub signature: BytesN<64>,
}
#[contractclient(name = "IssuerClient")]
pub trait Issuer {
    fn policy(e: Env) -> (Address, Vec<Address>);
    fn certificate(e: Env, first: u32, who: Address) -> Option<Certificate>;
    fn weights(e: Env, first: u32, who: Address) -> Option<Bytes>;
}
pub const PROOF: &str = "CCPTFTKRMM5T26LH2RNFXXMYLGN2JH7H2D4NTJL6S4CUJJ3LL3SGRLGD";
pub const ARENA: &str = "CD4SSW7Y3CFXWVCCW74WXH7OI7RLPASSE5EZNA6YO4LWCB4ML4ZTB4I2";
pub const LIMIT: i128 = 500000;
pub fn gate(e: &Env) -> Gate {
    e.storage().instance().get(&Key::Gate).unwrap()
}
// Witnesses are raw detached verification keys. Never use them for account auth.
pub(crate) fn account(e: &Env, k: BytesN<32>) -> Address {
    Address::from_payload(e, AddressPayload::AccountIdPublicKeyEd25519(k))
}
pub fn setup(
    e: &Env,
    mut used: Vec<Address>,
    witnesses: Vec<BytesN<32>>,
    engine: BytesN<32>,
    tee: bool,
    books: Vec<BytesN<32>>,
) {
    let proof = Address::from_str(e, PROOF);
    let (arena, authors) = IssuerClient::new(e, &proof).policy();
    assert!(
        arena == Address::from_str(e, ARENA)
            && authors.len() == 2
            && witnesses.len() == 3
            && books.len() == 2
            && nonzero(e, &engine)
    );
    for a in authors.iter() {
        assert!(!used.contains(&a));
        used.push_back(a);
    }
    for k in witnesses.iter().chain(books.iter()) {
        assert!(nonzero(e, &k));
        let a = account(e, k);
        assert!(!used.contains(&a));
        used.push_back(a);
    }
    e.storage().instance().set(
        &Key::Gate,
        &Gate {
            books,
            proof,
            authors,
            engine,
            tee,
            witnesses,
        },
    );
}
pub fn fetch(e: &Env, first: u32, key: &Address) -> Certificate {
    let c = IssuerClient::new(e, &gate(e).proof)
        .certificate(&first, key)
        .unwrap();
    let now = e.ledger().timestamp();
    assert!(
        first > 0
            && c.first == first
            && c.last == first + 1
            && c.masks.len() == 2
            && nonzero(e, &c.model)
            && c.issued <= now
            && now < c.issued + 30 * 86400
    );
    c
}
pub fn verified(e: &Env, key: &Address, model: &BytesN<32>) -> Certificate {
    let first = e
        .storage()
        .persistent()
        .get(&Key::Round(key.clone()))
        .unwrap();
    let c = fetch(e, first, key);
    assert!(c.model == *model);
    c
}
pub fn new_member(
    e: &Env,
    key: Address,
    first: u32,
    operator: BytesN<32>,
    family: u32,
    flow: bool,
) -> Member {
    let g = gate(e);
    assert!(
        !g.authors.contains(&key)
            && !g
                .witnesses
                .iter()
                .chain(g.books.iter())
                .any(|k| account(e, k) == key)
    );
    let c = fetch(e, first, &key);
    assert!(e.ledger().timestamp() <= c.issued + 604800);
    let benchmark = e
        .crypto()
        .sha256(&(g.proof, key.clone(), first, c.model.clone()).to_xdr(e))
        .into();
    e.storage()
        .persistent()
        .set(&Key::Round(key.clone()), &first);
    // Worst passing outcome per class, not applicant-supplied metrics.
    Member {
        key,
        operator,
        family,
        flow,
        model: c.model,
        benchmark,
        expires: c.issued + 30 * 86400,
        revoked: false,
        history: Record {
            caught: 18,
            allowed: 18,
            missed: 2,
            false_alarm: 2,
            offline_bad: 0,
            offline_good: 0,
        },
    }
}
pub fn message(e: &Env, id: u64, seat: u32, stop: bool, o: &Order) -> BytesN<32> {
    let g = gate(e);
    let who = o.seats.get(seat).unwrap();
    let model = o.models.get(seat).unwrap();
    let cert = verified(e, &who, &model);
    let domain = (
        soroban_sdk::symbol_short!("IMMUNE10"),
        e.ledger().network_id(),
        e.current_contract_address(),
        g.proof,
        g.engine,
        g.tee,
        LIMIT,
        risk::commitment(e, &risk::profile(e)),
        Immune::assessment(e.clone(), id).spent,
        Immune::inputs(e.clone(), id),
    );
    let order = (
        id,
        o.to.clone(),
        o.amount,
        o.ready,
        o.expires,
        Immune::memo(e.clone(), id),
        Immune::history(e.clone(), id).map(|r| r.order),
    );
    let assignment = (seat, who, model, cert.first, cert.issued, stop);
    e.crypto()
        .sha256(&(domain, order, assignment).to_xdr(e))
        .into()
}
pub fn validate(
    e: &Env,
    id: u64,
    seat: u32,
    stop: bool,
    o: &Order,
    stamps: &Vec<Stamp>,
) -> BytesN<32> {
    assert!(Immune::active(e.clone()));
    let msg = message(e, id, seat, stop, o);
    let g = gate(e);
    let who = o.seats.get(seat).unwrap();
    let first = e
        .storage()
        .persistent()
        .get(&Key::Round(who.clone()))
        .unwrap();
    let w = IssuerClient::new(e, &g.proof)
        .weights(&first, &who)
        .unwrap();
    let mut b = Bytes::from_slice(e, b"IMMUNE-LINEAR-1");
    b.append(&w);
    let h: BytesN<32> = e.crypto().sha256(&b).into();
    assert!(w.len() == 6 && w.get(5).unwrap() > 0 && h == o.models.get(seat).unwrap());
    // Score only observable excess and duplicate features. Other features are masked.
    let prior = Immune::history(e.clone(), id).is_some();
    let score = (o.amount > LIMIT) as u32 * w.get(0).unwrap() as u32
        + prior as u32 * w.get(3).unwrap() as u32;
    assert!(stop || (score < (w.get(5).unwrap() as u32) && book::payable(e, id, o)));
    assert_eq!(
        (stamps.get(0).unwrap().index, stamps.get(1).unwrap().index),
        book::pair(seat)
    );
    assert!(
        stamps.len() == 2
            && stamps.get(0).unwrap().index < stamps.get(1).unwrap().index
            && stamps.get(0).unwrap().report != stamps.get(1).unwrap().report
    );
    for s in stamps.iter() {
        assert!(nonzero(e, &s.report));
        let mut payload: Bytes = msg.clone().into();
        payload.append(&s.report.into());
        e.crypto()
            .ed25519_verify(&g.witnesses.get(s.index).unwrap(), &payload, &s.signature);
    }
    e.crypto().sha256(&(msg, stamps.clone()).to_xdr(e)).into()
}
