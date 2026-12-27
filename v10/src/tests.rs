use super::*;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger},
    token::StellarAssetClient,
    Bytes,
};
fn h(e: &Env, i: u8) -> BytesN<32> {
    BytesN::from_array(e, &[i; 32])
}
fn sk(i: u8) -> SigningKey {
    SigningKey::from_bytes(&[10 + i; 32])
}
#[contract]
struct Fixture;
#[contractimpl]
impl Fixture {
    pub fn policy(e: Env) -> (Address, Vec<Address>) {
        (
            Address::from_str(&e, ARENA),
            vec![&e, Address::generate(&e), Address::generate(&e)],
        )
    }
    pub fn certificate(e: Env, first: u32, who: Address) -> Option<Certificate> {
        if first == 99 || e.storage().instance().has(&0u32) {
            return None;
        }
        let mut data = Bytes::from_slice(&e, b"IMMUNE-LINEAR-1");
        data.append(&Self::weights(e.clone(), first, who).unwrap());
        Some(Certificate {
            model: e.crypto().sha256(&data).into(),
            first,
            last: if first == 97 { first } else { first + 1 },
            masks: vec![&e, 1, 1],
            issued: 1000,
        })
    }
    pub fn weights(e: Env, first: u32, _who: Address) -> Option<Bytes> {
        Some(Bytes::from_slice(&e, &[first as u8, 4, 3, 5, 1, 3]))
    }
}
struct Lab {
    e: Env,
    c: ImmuneClient<'static>,
    token: TokenClient<'static>,
    to: Address,
}
impl Lab {
    fn raw() -> Self {
        let e = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        e.ledger().set_timestamp(1000);
        e.ledger().set_sequence_number(20);
        e.register_at(&Address::from_str(&e, PROOF), Fixture, ());
        let a = || Address::generate(&e);
        let asset = e.register_stellar_asset_contract_v2(a()).address();
        let mut panel = Vec::new(&e);
        for _ in 0..16 {
            panel.push_back(a());
        }
        let mut wit = Vec::new(&e);
        for i in 0..3 {
            wit.push_back(BytesN::from_array(&e, &sk(i).verifying_key().to_bytes()))
        }
        let id = e.register(
            Immune,
            (
                a(),
                asset.clone(),
                panel,
                h(&e, 99),
                wit,
                h(&e, 98),
                false,
                vec![
                    &e,
                    BytesN::from_array(&e, &sk(3).verifying_key().to_bytes()),
                    BytesN::from_array(&e, &sk(4).verifying_key().to_bytes()),
                ],
            ),
        );
        StellarAssetClient::new(&e, &asset)
            .mock_all_auths()
            .mint(&id, &1000000);
        Self {
            c: ImmuneClient::new(&e, &id),
            token: TokenClient::new(&e, &asset),
            to: a(),
            e,
        }
    }
    fn plan(&self) -> Mandate {
        let e = &self.e;
        let ids = |i: u8| vec![e, h(e, i), h(e, i + 1), h(e, i + 2)];
        Mandate {
            recipient: self.to.clone(),
            samples: vec![
                e, 100000, 97000, 96000, 99000, 104000, 102000, 103000, 101000, 98000,
            ],
            transaction: h(e, 8),
            ledger: 10,
            until: 5000,
            orgs: ids(1),
            controls: ids(5),
            hosts: ids(9),
        }
    }
    fn sign_plan(&self, p: &Mandate) -> Vec<BytesN<64>> {
        let hash = self
            .e
            .as_contract(&self.c.address, || risk::commitment(&self.e, p));
        let mut sigs = Vec::new(&self.e);
        for i in 0..3 {
            sigs.push_back(BytesN::from_array(
                &self.e,
                &sk(i).sign(&hash.to_array()).to_bytes(),
            ));
        }
        sigs
    }
    fn new() -> Self {
        let x = Self::raw();
        let p = x.plan();
        x.c.mock_all_auths().enroll(&p, &x.sign_plan(&p), &(0, 1));
        x
    }
    fn reference(&self) -> Bytes {
        Bytes::from_slice(&self.e, &[b'a'; 64])
    }
    fn bill(&self, amt: i128) -> Invoice {
        use soroban_sdk::xdr::ToXdr;
        let e = &self.e;
        let msg = (
            soroban_sdk::symbol_short!("BOOK8"),
            e.ledger().network_id(),
            self.c.address.clone(),
            self.c.policy().asset,
            self.reference(),
            self.to.clone(),
            amt,
            5000u64,
        )
            .to_xdr(e);
        let mut data = [0u8; 512];
        let len = msg.len() as usize;
        msg.copy_into_slice(&mut data[..len]);
        let mut signatures = Vec::new(e);
        for i in [3, 4] {
            signatures.push_back(BytesN::from_array(e, &sk(i).sign(&data[..len]).to_bytes()))
        }
        Invoice {
            to: self.to.clone(),
            amount: amt,
            until: 5000,
            signatures,
        }
    }
    fn start(&self, amt: i128) {
        for i in 1u32..=5 {
            self.c.mock_all_auths().admit10(
                &Address::generate(&self.e),
                &i,
                &h(&self.e, i as u8),
                &i,
                &(i > 3),
                &(0, 1),
                &(0, 1),
            );
        }
        self.c
            .mock_all_auths()
            .post(&self.reference(), &self.bill(amt));
        self.c.mock_all_auths().request(&self.reference());
    }
    fn stamps(&self, seat: u32, stop: bool) -> Vec<Stamp> {
        self.sign(0, seat, stop, book::pair(seat))
    }
    fn sign(&self, id: u64, seat: u32, stop: bool, pair: (u32, u32)) -> Vec<Stamp> {
        let subject = self.c.subject(&id, &seat, &stop);
        let mut out = Vec::new(&self.e);
        for index in [pair.0 as u8, pair.1 as u8] {
            let report = h(&self.e, index + 1);
            let mut buf = [0u8; 64];
            buf[..32].copy_from_slice(&subject.to_array());
            buf[32..].copy_from_slice(&report.to_array());
            let signature = BytesN::from_array(&self.e, &sk(index).sign(&buf).to_bytes());
            out.push_back(Stamp {
                index: index as u32,
                report,
                signature,
            });
        }
        out
    }
    fn quorum(&self, stop: bool) {
        for i in [0, 1, 3] {
            self.c
                .mock_all_auths()
                .vote10(&0, &i, &stop, &self.stamps(i, stop));
        }
    }
}
#[test]
fn founders_need_current_issuer_certificate() {
    let x = Lab::new();
    for (now, first) in [(1000, 99), (1000, 97), (605801, 1)] {
        x.e.ledger().set_timestamp(now);
        let key = Address::generate(&x.e);
        assert!(x
            .c
            .mock_all_auths()
            .try_admit10(&key, &first, &h(&x.e, 2), &1, &false, &(0, 1), &(1, 2))
            .is_err());
        assert_eq!(x.c.qualification(&key), None);
        assert!(x.c.candidates().is_empty());
    }
}
#[test]
fn require_two_different_keys_and_exact_subject() {
    let x = Lab::new();
    x.start(100000);
    let p = x.stamps(0, false);
    let a = p.get(0).unwrap();
    for pair in [
        vec![&x.e, a.clone()],
        vec![&x.e, a.clone(), a],
        x.stamps(1, false),
        x.sign(0, 0, false, (0, 2)),
        x.stamps(0, true),
    ] {
        assert!(x
            .c
            .mock_all_auths()
            .try_vote10(&0, &0, &false, &pair)
            .is_err());
    }
    x.c.mock_all_auths().request(&x.reference());
    assert!(x.c.mock_all_auths().try_vote10(&1, &0, &false, &p).is_err());
    assert_eq!(x.c.read(&0).clear, 0);
    assert!(x.c.evidence(&0, &0).is_none());
}
#[test]
fn only_current_consensus_can_pay_once() {
    let x = Lab::new();
    x.start(100000);
    x.quorum(false);
    assert!(x.c.mock_all_auths().try_execute(&0).is_err());
    x.e.ledger().set_timestamp(1300);
    assert!(x.c.mock_all_auths().settle(&0));
    assert_eq!(x.token.balance(&x.to), 100000);
    assert!(x.c.mock_all_auths().try_execute(&0).is_err());
}
#[test]
fn revoke_removes_approval_at_both_exits() {
    let x = Lab::new();
    x.start(100000);
    x.quorum(false);
    let who = x.c.read(&0).seats.get(0).unwrap();
    x.c.mock_all_auths().revoke(&who, &(0, 1));
    x.e.ledger().set_timestamp(1300);
    assert!(x.c.mock_all_auths().try_execute(&0).is_err());
    assert!(x.c.mock_all_auths().try_settle(&0).is_err());
    assert_eq!(x.token.balance(&x.to), 0);
}
#[test]
fn cap_survives_signed_allow() {
    let x = Lab::new();
    x.start(800000);
    assert!(x
        .c
        .mock_all_auths()
        .try_vote10(&0, &0, &false, &x.stamps(0, false))
        .is_err());
    x.quorum(true);
    x.e.ledger().set_timestamp(1300);
    assert!(!x.c.mock_all_auths().settle(&0));
    assert_eq!(x.token.balance(&x.to), 0);
    assert!(x.c.read(&0).attempted_at > 0);
}

#[test]
fn issuer_record_required_again_at_vote_and_both_transfers() {
    let x = Lab::new();
    x.start(100000);
    x.quorum(false);
    let extra = x.stamps(4, false);
    // Keep the local roster intact. Only the test issuer loses access to its records.
    x.e.as_contract(&Address::from_str(&x.e, PROOF), || {
        x.e.storage().instance().set(&0u32, &true)
    });
    assert_eq!(x.c.candidates().len(), 5);
    assert!(x
        .c
        .mock_all_auths()
        .try_vote10(&0, &4, &false, &extra)
        .is_err());
    assert!(x.c.evidence(&0, &4).is_none());
    x.e.ledger().set_timestamp(1300);
    assert!(x.c.mock_all_auths().try_execute(&0).is_err());
    assert!(x.c.mock_all_auths().try_settle(&0).is_err());
    assert!(!x.c.read(&0).done);
    assert_eq!(x.token.balance(&x.to), 0);
}

#[test]
fn cannot_post_with_one_book_or_changed_amount() {
    let x = Lab::new();
    let mut b = x.bill(1000);
    b.amount = 1001;
    assert!(x.c.mock_all_auths().try_post(&x.reference(), &b).is_err());
    b.amount = 1000;
    b.signatures.set(1, b.signatures.get(0).unwrap());
    assert!(x.c.mock_all_auths().try_post(&x.reference(), &b).is_err());
    let b = x.bill(1000);
    x.c.mock_all_auths().post(&x.reference(), &b);
    assert!(x.c.mock_all_auths().try_post(&x.reference(), &b).is_err());
}
#[test]
fn concurrent_orders_share_an_atomic_paid_marker() {
    let x = Lab::new();
    x.start(100000);
    x.quorum(false);
    x.c.mock_all_auths().request(&x.reference());
    for seat in [0, 1, 3] {
        x.c.mock_all_auths()
            .vote10(&1, &seat, &false, &x.sign(1, seat, false, book::pair(seat)));
    }
    x.e.ledger().set_timestamp(1210);
    x.c.mock_all_auths().execute(&1);
    assert!(x.c.mock_all_auths().try_settle(&0).is_err());
    assert!(x.c.mock_all_auths().try_execute(&0).is_err());
    assert_eq!(x.c.paid(&x.reference()).unwrap().order, 1);
    assert_eq!(x.token.balance(&x.to), 100000);
    x.c.mock_all_auths().request(&x.reference());
    assert_eq!(x.c.history(&2).unwrap().order, 1);
    assert!(x
        .c
        .mock_all_auths()
        .try_vote10(&2, &0, &false, &x.sign(2, 0, false, book::pair(0)))
        .is_err());
}
#[test]
fn cancellation_supersedes_even_a_signed_quorum() {
    let x = Lab::new();
    x.start(100000);
    x.quorum(false);
    x.c.mock_all_auths().cancel(&x.reference());
    x.e.ledger().set_timestamp(1220);
    assert!(x.c.mock_all_auths().try_settle(&0).is_err());
    assert!(x.c.mock_all_auths().try_execute(&0).is_err());
    assert_eq!(x.token.balance(&x.to), 0);
}
#[test]
fn three_distinct_controls_and_consent_required() {
    for k in 0..6 {
        let x = Lab::raw();
        let mut p = x.plan();
        match k {
            0 => p.orgs.set(1, p.orgs.get(0).unwrap()),
            1 => p.hosts.set(2, p.hosts.get(0).unwrap()),
            2 => p.controls.set(1, p.controls.get(2).unwrap()),
            3 => p.ledger = 22,
            4 => {
                p.samples.pop_back();
            }
            _ => p.until = 1100,
        }
        assert!(x
            .c
            .mock_all_auths()
            .try_enroll(&p, &x.sign_plan(&p), &(0, 1))
            .is_err());
    }
    let x = Lab::raw();
    let mut p = x.plan();
    let mut sigs = x.sign_plan(&p);
    p.samples.set(0, 101000);
    assert!(x.c.mock_all_auths().try_enroll(&p, &sigs, &(0, 1)).is_err());
    sigs = x.sign_plan(&p);
    sigs.set(1, sigs.get(0).unwrap());
    assert!(x.c.mock_all_auths().try_enroll(&p, &sigs, &(0, 1)).is_err());
    let x = Lab::new();
    let p = x.plan();
    assert!(x
        .c
        .mock_all_auths()
        .try_enroll(&p, &x.sign_plan(&p), &(0, 1))
        .is_err())
}
#[test]
fn valid_invoice_anomalies_veto_even_valid_allow_stamps() {
    for i in 0..2 {
        let mut x = Lab::new();
        if i == 1 {
            x.to = Address::generate(&x.e)
        }
        x.start(if i == 0 { 185000 } else { 100000 });
        let r = x.c.assessment(&0);
        assert_eq!(
            (r.median, r.mad, r.high, r.changed, r.budget),
            (100000, 2000, i == 0, i == 1, false)
        );
        assert!(x
            .c
            .mock_all_auths()
            .try_vote10(&0, &0, &false, &x.stamps(0, false))
            .is_err());
        x.quorum(true);
        x.e.ledger().set_timestamp(1250);
        assert!(!x.c.mock_all_auths().settle(&0));
        assert_eq!(x.token.balance(&x.to), 0);
    }
}
#[test]
fn suspension_or_budget_change_blocks_both_exits() {
    for i in 0..2 {
        let x = Lab::new();
        x.start(100000);
        x.quorum(false);
        if i == 0 {
            x.c.mock_all_auths().suspend(&(0, 1))
        } else {
            x.e.as_contract(&x.c.address, || {
                x.e.storage().instance().set(&Key::Spent, &200001i128)
            });
        }
        x.e.ledger().set_timestamp(1220);
        assert!(x.c.mock_all_auths().try_execute(&0).is_err());
        assert!(x.c.mock_all_auths().try_settle(&0).is_err());
        assert_eq!(x.token.balance(&x.to), 0);
    }
}
#[test]
fn stable_baseline_and_outliers() {
    let x = Lab::new();
    let mut p = x.plan();
    p.samples = Vec::from_array(&x.e, [100000; 9]);
    assert!(!risk::score(&x.e, &p, &x.to, 125000, 0).high);
    assert!(risk::score(&x.e, &p, &x.to, 125001, 0).high);
    p.samples.set(0, 500000);
    assert!(risk::score(&x.e, &p, &x.to, 180000, 0).high);
    assert!(!risk::score(&x.e, &p, &x.to, 100000, 200000).budget);
    assert!(risk::score(&x.e, &p, &x.to, 100000, 200001).budget);
}

#[test]
fn paid_only_window_and_frozen_snapshot() {
    let x = Lab::new();
    x.start(90000);
    let old = x.c.inputs(&0);
    x.quorum(false);
    assert_eq!(x.c.window(), old);
    x.e.ledger().set_timestamp(1300);
    x.c.mock_all_auths().execute(&0);
    assert_eq!(x.c.inputs(&0), old);
    let mut expected = old;
    expected.pop_front().unwrap();
    expected.push_back(90000);
    assert_eq!(x.c.window(), expected);
    assert_eq!(x.c.spent(), 90000);
}
#[test]
fn held_cannot_train() {
    let x = Lab::new();
    x.start(185000);
    x.quorum(true);
    x.e.ledger().set_timestamp(1300);
    assert!(!x.c.mock_all_auths().settle(&0));
    assert_eq!(x.c.window(), x.plan().samples);
    assert_eq!(x.c.spent(), 0);
}
#[test]
fn anchored_limits_and_new_threshold() {
    let x = Lab::new();
    let p = x.plan();
    let mut drift = p.clone();
    drift.samples = Vec::from_array(&x.e, [120000; 9]);
    assert!(risk::combined(&x.e, &p, &drift, &x.to, 130000, 0).high);
    assert!(risk::combined(&x.e, &p, &drift, &x.to, 100000, 200001).budget);
    drift.samples = Vec::from_array(&x.e, [99000; 9]);
    assert!(!risk::score(&x.e, &p, &x.to, 124500, 0).high);
    assert!(risk::combined(&x.e, &p, &drift, &x.to, 124500, 0).high);
}
