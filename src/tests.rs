use super::*;
#[path = "../lab/fixtures.rs"]
mod fx;
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    IntoVal,
};
struct Lab {
    e: Env,
    c: ImmuneClient<'static>,
    t: TokenClient<'static>,
    to: Address,
    g: Vec<Address>,
    owner: Address,
}
impl Lab {
    fn new() -> Self {
        let e = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        let a = || Address::generate(&e);
        let owner = a();
        let to = a();
        let asset = e.register_stellar_asset_contract_v2(a()).address();
        let g = Vec::from_array(&e, [a(), a(), a(), a(), a()]);
        let id = e.register(Immune, (&owner, &asset, &fx::panel(&e), &fx::h(&e, 99)));
        let c = ImmuneClient::new(&e, &id);
        for i in 0..5 {
            c.mock_all_auths().enroll(
                &fx::member(&e, i, g.get(i as u32).unwrap()),
                &(0, 1),
                &(0, 1),
            );
        }
        StellarAssetClient::new(&e, &asset)
            .mock_all_auths()
            .mint(&id, &1_000_000);
        let c = ImmuneClient::new(&e, &id);
        e.ledger().set_timestamp(1000);
        c.mock_all_auths().queue(&to, &300_000);
        let t = TokenClient::new(&e, &asset);
        Self {
            e,
            c,
            t,
            to,
            g,
            owner,
        }
    }
    fn review(&self, id: u64, seat: u32, stop: bool, signer: u32) -> bool {
        self.c
            .mock_auths(&[MockAuth {
                address: &self.g.get(signer).unwrap(),
                invoke: &MockAuthInvoke {
                    contract: &self.c.address,
                    fn_name: "review",
                    args: (id, seat, stop).into_val(&self.e),
                    sub_invokes: &[],
                },
            }])
            .try_review(&id, &seat, &stop)
            .is_ok()
    }
    fn pay(&self, id: u64, signer: &Address) -> bool {
        self.c
            .mock_auths(&[MockAuth {
                address: signer,
                invoke: &MockAuthInvoke {
                    contract: &self.c.address,
                    fn_name: "execute",
                    args: (id,).into_val(&self.e),
                    sub_invokes: &[],
                },
            }])
            .try_execute(&id)
            .is_ok()
    }
    fn votes(&self, id: u64, stop: bool) {
        for i in [0, 1, 3] {
            assert!(self.review(id, i, stop, i));
        }
    }
    fn balances(&self) -> (i128, i128) {
        (self.t.balance(&self.c.address), self.t.balance(&self.to))
    }
}
#[test]
fn hold_is_local() {
    let l = Lab::new();
    l.votes(0, true);
    assert_eq!(l.c.stage(&0), Stage::Held);
    let other = l.c.mock_all_auths().queue(&l.to, &100);
    l.votes(other, false);
    l.e.ledger().set_timestamp(1300);
    assert!(!l.pay(0, &l.owner));
    assert_eq!(l.balances(), (1000000, 0));
    assert!(l.pay(other, &l.owner));
    assert_eq!(l.balances(), (999900, 100));
    l.e.ledger().set_timestamp(2800);
    assert_eq!(l.c.stage(&0), Stage::Expired);
    assert!(!l.pay(0, &l.owner));
}
#[test]
fn one_dissent_and_valid_owner() {
    let l = Lab::new();
    assert!(l.review(0, 4, true, 4));
    l.votes(0, false);
    l.e.ledger().set_timestamp(1299);
    assert!(!l.pay(0, &l.owner));
    l.e.ledger().set_timestamp(1300);
    assert!(!l.pay(0, &l.g.get(0).unwrap()));
    assert!(l.pay(0, &l.owner));
    assert_eq!(l.balances(), (700000, 300000));
    assert!(!l.pay(0, &l.owner));
    assert_eq!(l.c.stage(&0), Stage::Paid);
}
#[test]
fn silence_expires() {
    let l = Lab::new();
    l.e.ledger().set_timestamp(1300);
    assert_eq!(l.c.stage(&0), Stage::Incomplete);
    assert!(!l.review(0, 1, false, 1));
    assert!(!l.pay(0, &l.owner));
    l.e.ledger().set_timestamp(2800);
    assert_eq!(l.c.stage(&0), Stage::Expired);
    assert!(!l.pay(0, &l.owner));
}
#[test]
fn wrong_and_double_votes() {
    let l = Lab::new();
    assert!(!l.review(0, 0, true, 1));
    assert!(l.review(0, 0, true, 0));
    assert!(!l.review(0, 0, false, 0));
}
#[test]
fn single_role_three_is_insufficient() {
    let l = Lab::new();
    for i in 0..3 {
        assert!(l.review(0, i, false, i));
    }
    l.e.ledger().set_timestamp(1300);
    assert_eq!(l.c.stage(&0), Stage::Incomplete);
    assert!(!l.pay(0, &l.owner));
}
#[test]
fn delayed_call_expired() {
    let l = Lab::new();
    l.votes(0, false);
    l.e.ledger().set_timestamp(2800);
    assert!(!l.pay(0, &l.owner));
}
#[test]
fn all_vote_combinations() {
    for mut pattern in 0..243 {
        let (mut stop, mut clear) = (0u32, 0u32);
        for i in 0..5 {
            match pattern % 3 {
                1 => stop |= 1 << i,
                2 => clear |= 1 << i,
                _ => {}
            }
            pattern /= 3;
        }
        assert!(!(quorum(stop) && quorum(clear)));
    }
}

#[test]
fn duplicate_operator_model_and_role_conflict() {
    let l = Lab::new();
    let c = l.c.mock_all_auths();
    let base = fx::member(&l.e, 5, Address::generate(&l.e));
    let first = c.candidates().get(0).unwrap();
    for x in [
        Member {
            operator: first.operator,
            ..base.clone()
        },
        Member {
            model: first.model,
            ..base.clone()
        },
        Member {
            key: c.policy().panel.get(4).unwrap(),
            ..base.clone()
        },
        Member {
            key: first.key,
            ..base.clone()
        },
        Member {
            benchmark: first.benchmark,
            ..base.clone()
        },
    ] {
        assert!(c.try_enroll(&x, &(0, 2), &(1, 2)).is_err());
    }
    assert!(c.try_enroll(&base, &(0, 0), &(0, 1)).is_err());
    assert!(c.try_enroll(&base, &(0, 1), &(2, 2)).is_err());
    assert!(l
        .c
        .mock_auths(&[])
        .try_enroll(&base, &(0, 1), &(0, 1))
        .is_err());
}
#[test]
fn model_cannot_self_label_or_repeat() {
    let l = Lab::new();
    let h = fx::h(&l.e, 220);
    let c = l.c.mock_all_auths();
    assert!(c.try_grade(&0, &true, &h, &(0, 1)).is_err());
    c.queue(&l.to, &1);
    l.e.ledger().set_timestamp(2800);
    assert!(l
        .c
        .mock_auths(&[])
        .try_grade(&0, &true, &h, &(0, 1))
        .is_err());
    assert!(c.try_grade(&0, &true, &h, &(1, 1)).is_err());
    c.grade(&0, &false, &h, &(0, 2));
    assert!(c.try_grade(&1, &true, &h, &(1, 2)).is_err());
    assert!(c.try_grade(&0, &true, &fx::h(&l.e, 221), &(1, 2)).is_err());
    assert_eq!(c.candidates().get(0).unwrap().history.offline_good, 1);
}
#[test]
fn wrong_alarm_changes_next_selection_preserves_order() {
    let l = Lab::new();
    let c = l.c.mock_all_auths();
    let mut m = fx::member(&l.e, 5, Address::generate(&l.e));
    m.flow = false;
    c.enroll(&m, &(0, 1), &(1, 2));
    let before = c.read(&0);
    let old = before.seats.get(0).unwrap();
    c.review(&0, &0, &true);
    for i in [1, 2, 3, 4] {
        c.review(&0, &i, &false);
    }
    l.e.ledger().set_timestamp(2800);
    c.grade(&0, &false, &fx::h(&l.e, 77), &(0, 1));
    assert!(c.candidates().get(0).unwrap().history.score() < before.scores.get(0).unwrap());
    let new = c.read(&c.queue(&l.to, &2));
    assert!(!new.seats.contains(&old));
    assert!(new.seats.contains(&m.key));
    assert_eq!(before.seats, c.read(&0).seats);
}
#[test]
fn missed_threat_early_hold_and_absence() {
    let l = Lab::new();
    let c = l.c.mock_all_auths();
    c.review(&0, &2, &false);
    for i in [0, 1, 3] {
        c.review(&0, &i, &true);
    }
    l.e.ledger().set_timestamp(2800);
    c.grade(&0, &true, &fx::h(&l.e, 80), &(0, 1));
    let g = c.candidates();
    assert_eq!(g.get(2).unwrap().history.missed, 3);
    assert_eq!(g.get(0).unwrap().history.caught, 19);
    assert_eq!(g.get(4).unwrap().history.offline_bad, 0);
}
#[test]
fn scarcity_expiry_and_renewal() {
    let l = Lab::new();
    let c = l.c.mock_all_auths();
    l.e.ledger().set_timestamp(80 * 86400 - 1000);
    assert!(c.try_queue(&l.to, &10).is_err());
    for k in l.g.iter() {
        c.renew(&k, &(100 * 86400), &(0, 2));
    }
    assert!(c.try_queue(&l.to, &10).is_ok());
    assert!(c.try_queue(&l.g.get(0).unwrap(), &1).is_err());
}
#[test]
fn revoked_approval_cannot_execute() {
    let l = Lab::new();
    l.votes(0, false);
    let c = l.c.mock_all_auths();
    let g = l.g.get(0).unwrap();
    c.revoke(&g, &(0, 1));
    assert!(c.try_renew(&g, &(88 * 86400), &(0, 2)).is_err());
    l.e.ledger().set_timestamp(1300);
    assert_eq!(c.stage(&0), Stage::Incomplete);
    assert!(c.try_execute(&0).is_err());
    assert!(c.try_settle(&0).is_err());
    assert!(c.try_queue(&l.to, &10).is_err());
}
#[test]
fn no_majority_from_one_family() {
    let l = Lab::new();
    let c = l.c.mock_all_auths();
    for i in 5..8 {
        let mut x = fx::member(&l.e, i, Address::generate(&l.e));
        x.flow = false;
        x.family = 1;
        x.history.caught = 30;
        c.enroll(&x, &(0, 1), &(0, 2));
    }
    let o = c.read(&c.queue(&l.to, &20));
    assert_eq!(
        c.candidates()
            .iter()
            .filter(|m| m.family == 1 && o.seats.contains(&m.key))
            .count(),
        2
    );
}
#[test]
fn low_samples_and_unbalanced_predictions() {
    let l = Lab::new();
    let x = l.c.candidates().get(0).unwrap().history;
    assert_eq!(x.score(), 8636);
    assert!(!Record {
        caught: 0,
        missed: 20,
        allowed: 9000,
        false_alarm: 0,
        ..x.clone()
    }
    .eligible());
    assert!(!Record {
        caught: 9,
        missed: 0,
        ..x.clone()
    }
    .eligible());
    assert!(!Record {
        allowed: 0,
        false_alarm: 20,
        ..x
    }
    .eligible());
}
