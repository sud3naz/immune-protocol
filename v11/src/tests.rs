use super::*;
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger},
    token::StellarAssetClient,
};
fn h(e: &Env, i: u8) -> BytesN<32> {
    BytesN::from_array(e, &[i; 32])
}
struct Lab {
    e: Env,
    c: GuardiansClient<'static>,
    a: Address,
    b: Address,
    t: TokenClient<'static>,
}
impl Lab {
    fn new() -> Self {
        let e = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        e.ledger().set_timestamp(1000);
        e.ledger().set_sequence_number(5);
        e.mock_all_auths();
        let who = || Address::generate(&e);
        let owner = who();
        let asset = e.register_stellar_asset_contract_v2(who()).address();
        let id = e.register(Guardians, (&owner, &who(), &who(), &asset, 30u32));
        let c = GuardiansClient::new(&e, &id);
        StellarAssetClient::new(&e, &asset).mint(&owner, &3_000_000);
        c.fund(&2_000_000, &100_000);
        Self {
            a: who(),
            b: who(),
            c,
            t: TokenClient::new(&e, &asset),
            e,
        }
    }
    fn qualify(&self, g: &Address, bad: bool) {
        let e = &self.e;
        let c = &self.c;
        let model = h(e, 11);
        let n = c.begin(g, &model);
        let mut answers = Bytes::new(e);
        let x = c.paper(g).unwrap();
        for r in x.rows.iter() {
            answers.push_back(u8::from(!bad && (r & 255) >= 4))
        }
        let salt = h(e, 17);
        let payload = (
            c.address.clone(),
            g.clone(),
            n,
            model,
            answers.clone(),
            salt.clone(),
        )
            .to_xdr(e);
        c.seal(g, &n, &e.crypto().sha256(&payload).to_bytes());
        assert!(c.try_grade(g, &answers, &salt).is_err());
        e.ledger().set_sequence_number(e.ledger().sequence() + 1);
        assert!(c.try_grade(g, &answers, &h(e, 2)).is_err());
        assert_eq!(c.grade(g, &answers, &salt).valid > 0, !bad);
        assert!(c.try_grade(g, &answers, &salt).is_err())
    }
    fn process(&self, i: u8, stop: bool) -> u32 {
        let c = &self.c;
        let e = &self.e;
        let reference = h(e, i);
        let id = c.queue(&reference, &400000, &1);
        for g in [&self.a, &self.b] {
            assert!(c.try_vote(&id, g, &h(e, 9), &reference, &stop).is_err());
            assert!(c.try_vote(&id, g, &h(e, 11), &h(e, 12), &stop).is_err());
            c.vote(&id, g, &h(e, 11), &reference, &stop);
            assert!(c.try_vote(&id, g, &h(e, 11), &reference, &stop).is_err())
        }
        assert!(c.try_settle(&id).is_err());
        e.ledger().set_timestamp(c.order(&id).end);
        assert_eq!(c.settle(&id), if stop { 2 } else { 1 });
        assert!(c.try_settle(&id).is_err());
        id
    }
}
#[test]
fn payouts_and_double_claim() {
    let l = Lab::new();
    let c = &l.c;
    let e = &l.e;
    l.qualify(&l.a, false);
    l.qualify(&l.b, false);
    let p = l.process(1, false);
    assert_eq!(l.t.balance(&c.policy().payee), 400000);
    assert!(c.try_queue(&h(e, 1), &400000, &5).is_err());
    let id = l.process(2, true);
    assert!(c.try_claim(&id, &l.a).is_err());
    assert!(c.try_assess(&id, &p, &400000, &h(e, 77)).is_err());
    assert_eq!(c.assess(&id, &p, &100000, &h(e, 77)), 9000);
    assert!(c.try_claim(&id, &l.a).is_err());
    e.ledger().set_timestamp(c.order(&id).review);
    assert!(c.try_veto(&id).is_err());
    assert_eq!(c.claim(&id, &l.a), 4500);
    assert!(c.try_claim(&id, &l.a).is_err());
    assert!(c.try_claim(&id, &c.policy().owner).is_err());
    assert_eq!(c.claim(&id, &l.b), 4500);
    assert_eq!(c.policy().locked, 0);
    assert_eq!(l.t.balance(&c.address), c.policy().funds + c.policy().pool);
    let other = l.process(3, true);
    assert!(c.try_assess(&other, &p, &0, &h(e, 87)).is_err());
}
#[test]
fn review_and_veto() {
    let l = Lab::new();
    let c = &l.c;
    let e = &l.e;
    l.qualify(&l.a, false);
    l.qualify(&l.b, false);
    let p = l.process(1, false);
    let id = l.process(2, true);
    assert_eq!(c.assess(&id, &p, &0, &h(e, 33)), 12000);
    c.veto(&id);
    assert_eq!(c.policy().pool, 100000);
    e.ledger().set_timestamp(c.order(&id).review);
    assert!(c.try_claim(&id, &l.a).is_err());
}
#[test]
fn fail_closed() {
    let l = Lab::new();
    let c = &l.c;
    let e = &l.e;
    l.qualify(&l.a, true);
    l.qualify(&l.b, false);
    let id = c.queue(&h(e, 1), &25000, &0);
    assert!(c.try_vote(&id, &l.a, &h(e, 11), &h(e, 1), &true).is_err());
    c.vote(&id, &l.b, &h(e, 11), &h(e, 1), &false);
    e.ledger().set_timestamp(c.order(&id).end);
    assert_eq!(c.settle(&id), 3);
    assert_eq!(c.policy().funds, 2000000);
    assert_eq!(l.t.balance(&c.policy().payee), 0);
    e.ledger().set_timestamp(c.paper(&l.b).unwrap().valid);
    let id = c.queue(&h(e, 2), &300, &1);
    assert!(c.try_vote(&id, &l.b, &h(e, 11), &h(e, 2), &true).is_err());
}
#[test]
fn tie_and_retry_delay() {
    let l = Lab::new();
    let c = &l.c;
    let e = &l.e;
    let retry = Address::generate(e);
    let fourth = Address::generate(e);
    l.qualify(&retry, true);
    assert!(c.try_begin(&retry, &h(e, 11)).is_err());
    e.ledger().set_sequence_number(e.ledger().sequence() + 11);
    l.qualify(&retry, false);
    assert_eq!(c.paper(&retry).unwrap().attempt, 2);
    for a in [&l.a, &l.b, &fourth] {
        l.qualify(a, false);
    }
    let id = c.queue(&h(e, 18), &100000, &1);
    for (g, stop) in [
        (&l.a, true),
        (&l.b, true),
        (&retry, false),
        (&fourth, false),
    ] {
        c.vote(&id, g, &h(e, 11), &h(e, 18), &stop);
    }
    e.ledger().set_timestamp(c.order(&id).end);
    assert_eq!(c.settle(&id), 3);
    assert_eq!(c.policy().pool, 100000);
    assert_eq!(c.policy().funds, 2000000);
    assert_eq!(l.t.balance(&c.policy().payee), 0);
}
