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
    fn new() -> Self {
        let e = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        e.ledger().set_timestamp(1000);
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
            (a(), asset.clone(), panel, h(&e, 99), wit, h(&e, 98), false),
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
    fn start(&self, amt: i128) {
        for i in 1u32..=5 {
            self.c.mock_all_auths().admit7(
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
            .queue(&self.to, &amt, &Bytes::from_slice(&self.e, b"invoice"));
    }
    fn stamps(&self, seat: u32, stop: bool) -> Vec<Stamp> {
        let subject = self.c.subject(&0, &seat, &stop);
        let mut out = Vec::new(&self.e);
        for index in [0, 2] {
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
                .vote7(&0, &i, &stop, &self.stamps(i, stop));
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
            .try_admit7(&key, &first, &h(&x.e, 2), &1, &false, &(0, 1), &(1, 2))
            .is_err());
        assert_eq!(x.c.qualification(&key), None);
        assert!(x.c.candidates().is_empty());
    }
}
#[test]
fn require_two_different_keys_and_exact_subject() {
    let x = Lab::new();
    x.start(200000);
    let p = x.stamps(0, false);
    let a = p.get(0).unwrap();
    for pair in [
        vec![&x.e, a.clone()],
        vec![&x.e, a.clone(), a],
        x.stamps(1, false),
        x.stamps(0, true),
    ] {
        assert!(x
            .c
            .mock_all_auths()
            .try_vote7(&0, &0, &false, &pair)
            .is_err());
    }
    x.c.mock_all_auths()
        .queue(&x.to, &200000, &Bytes::from_slice(&x.e, b"next"));
    assert!(x.c.mock_all_auths().try_vote7(&1, &0, &false, &p).is_err());
    assert_eq!(x.c.read(&0).clear, 0);
    assert!(x.c.evidence(&0, &0).is_none());
}
#[test]
fn only_current_consensus_can_pay_once() {
    let x = Lab::new();
    x.start(200000);
    x.quorum(false);
    assert!(x.c.mock_all_auths().try_execute(&0).is_err());
    x.e.ledger().set_timestamp(1300);
    assert!(x.c.mock_all_auths().settle(&0));
    assert_eq!(x.token.balance(&x.to), 200000);
    assert!(x.c.mock_all_auths().try_execute(&0).is_err());
}
#[test]
fn revoke_removes_approval_at_both_exits() {
    let x = Lab::new();
    x.start(200000);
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
        .try_vote7(&0, &0, &false, &x.stamps(0, false))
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
    x.start(200000);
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
        .try_vote7(&0, &4, &false, &extra)
        .is_err());
    assert!(x.c.evidence(&0, &4).is_none());
    x.e.ledger().set_timestamp(1300);
    assert!(x.c.mock_all_auths().try_execute(&0).is_err());
    assert!(x.c.mock_all_auths().try_settle(&0).is_err());
    assert!(!x.c.read(&0).done);
    assert_eq!(x.token.balance(&x.to), 0);
}
