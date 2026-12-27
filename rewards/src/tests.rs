use super::*;
use immune_pilot::{Immune, ImmuneClient, Member, Record};
#[path = "../../lab/fixtures.rs"]
mod fx;
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger, MockAuth, MockAuthInvoke},
    token::StellarAssetClient,
    IntoVal,
};
struct Lab {
    e: Env,
    v: ImmuneClient<'static>,
    r: RewardsClient<'static>,
    t: TokenClient<'static>,
    to: Address,
}
impl Lab {
    fn new(cap: i128, budget: i128) -> Self {
        let e = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        e.ledger().set_timestamp(1000);
        e.mock_all_auths();
        let a = || Address::generate(&e);
        let asset = e.register_stellar_asset_contract_v2(a()).address();
        let vault = e.register(Immune, (&a(), &asset, &fx::panel(&e), &fx::h(&e, 99)));
        let pool = e.register(Rewards, (&vault, &cap));
        let mint = StellarAssetClient::new(&e, &asset);
        mint.mint(&vault, &1_000_000);
        if budget > 0 {
            mint.mint(&pool, &budget);
        }
        let v = ImmuneClient::new(&e, &vault);
        for i in 0..5 {
            v.enroll(&fx::member(&e, i, a()), &(0, 1), &(0, 1));
        }
        let r = RewardsClient::new(&e, &pool);
        let t = TokenClient::new(&e, &asset);
        let to = a();
        Self { e, v, r, t, to }
    }
    fn next(&self, dt: u64) {
        self.e
            .ledger()
            .set_timestamp(self.e.ledger().timestamp() + dt);
    }
    fn h(&self, n: u8) -> BytesN<32> {
        BytesN::from_array(&self.e, &[n; 32])
    }
    fn f(&self, k: u8) -> Finding {
        Finding {
            incident: self.h(10 + k),
            evidence: self.h(20 + k),
            replay: 300000,
            legitimate: 50000,
            offset: 30000,
            residual: 20000,
            credited: 11,
        }
    }
    fn simulation(&self, id: u64, index: u32) -> Report {
        let o = self.v.read(&id);
        Report {
            trace: self.h(140 + id as u8 * 2 + index as u8),
            source: self.h(11 + index as u8),
            replay: Replay {
                snapshot: self.h(99),
                baseline: self.v.policy().baseline,
                ledger: o.ledger,
                at: o.attempted_at,
                to: o.to,
                asset: self.v.policy().asset,
                vault_before: o.before,
                recipient_before: o.dest_before,
                held_out: 0,
                held_in: 0,
                reference_out: o.amount,
                reference_in: o.amount,
                prior_checks: true,
            },
        }
    }
    fn raw_hold(&self, to: &Address, k: u8) -> u64 {
        let id = self.v.queue(to, &300000);
        for i in [0, 1, 3] {
            self.v.flag(&id, &i, &self.h(30 + 5 * k + i as u8));
        }
        self.next(300);
        assert!(!self.v.settle(&id));
        self.next(1500);
        id
    }
    fn certify(&self, id: u64) {
        self.v.grade(&id, &true, &self.h(200 + id as u8), &(0, 1));
        self.both(id, self.simulation(id, 0), self.simulation(id, 1));
    }
    fn both(&self, id: u64, a: Report, b: Report) {
        for (i, x) in [(0, &a), (1, &b)] {
            self.r.commit(
                &id,
                &i,
                &self.r.commitment(&id, &i, x, &self.h(20 + i as u8)),
            );
        }
        for (i, x) in [(0, &a), (1, &b)] {
            self.r.attest(&id, &i, x, &self.h(20 + i as u8));
        }
    }
    fn hold(&self, to: &Address, k: u8) -> u64 {
        let id = self.raw_hold(to, k);
        self.certify(id);
        id
    }
    fn open(&self, k: u8) -> Finding {
        let id = self.hold(&self.to, k);
        let f = self.f(k);
        self.r.submit(&id, &0, &1, &f);
        f
    }
    fn vote(&self, id: u64, f: &Finding, yes: bool) {
        for i in 0..3 {
            self.r
                .judge(&id, &i, f, &yes, &self.h(90 + 5 * id as u8 + i as u8));
        }
    }
    fn notice(&self) -> Finding {
        let f = self.open(0);
        self.vote(0, &f, true);
        f
    }
    fn dispute(&self) -> Finding {
        let f = self.notice();
        self.r.challenge(&0, &self.to, &self.h(110));
        f
    }
    fn appeals(&self, f: &Finding, up: bool) {
        for i in 0..2 {
            self.r
                .appeal(&0, &i, f, &self.h(110), &6000, &up, &self.h(120 + i as u8));
        }
    }
}
fn lab() -> Lab {
    Lab::new(7500, 10000)
}
#[test]
fn paired_transfer_and_paid_once() {
    let control = lab();
    control.v.queue(&control.to, &300000);
    for i in [0, 1, 3] {
        control.v.review(&0, &i, &false);
    }
    control.next(300);
    assert!(control.v.settle(&0));
    assert!(control.v.try_settle(&0).is_err());
    assert_eq!(control.t.balance(&control.to), 300000);
    let l = lab();
    l.notice();
    let c = l.r.get(&0);
    assert_eq!(
        (c.loss, c.award, l.r.locked(), l.r.free()),
        (200000, 6000, 6000, 4000)
    );
    assert_eq!(l.t.balance(&l.to), 0);
    l.next(3 * DAY - 1);
    assert!(l.r.try_close(&0).is_err());
    assert!(l.r.try_collect(&0, &0).is_err());
    l.next(1);
    assert!(l.r.try_challenge(&0, &l.to, &l.h(180)).is_err());
    l.r.close(&0);
    assert!(l.r.try_collect(&0, &2).is_err());
    for i in [3, 0, 1] {
        assert_eq!(l.r.collect(&0, &i), 2000);
        assert_eq!(l.t.balance(&l.v.read(&0).seats.get(i).unwrap()), 2000);
        assert!(l.r.try_collect(&0, &i).is_err());
    }
    assert_eq!(
        (
            l.r.locked(),
            l.t.balance(&l.r.address),
            l.t.balance(&l.v.address)
        ),
        (0, 4000, 1000000)
    );
}
#[test]
fn no_intent_or_no_funds() {
    let l = lab();
    for amount in [300000, 1000001] {
        let id = l.v.queue(&l.to, &amount);
        for i in [0, 1, 3] {
            l.v.flag(&id, &i, &l.h(50 + i as u8));
        }
        assert!(l.v.try_settle(&id).is_err());
        l.next(300);
        if amount > 1000000 {
            assert!(l.v.try_settle(&id).is_err());
        }
        l.next(1500);
        let mut f = l.f(0);
        f.replay = amount;
        assert!(l.r.try_submit(&id, &0, &1, &f).is_err());
    }
}
#[test]
fn owner_guardian_and_juror_cannot_receive_suspicious_transfer_for_premium() {
    let l = lab();
    for a in [
        l.v.policy().owner,
        l.v.policy().panel.get(6).unwrap(),
        l.r.policy().judges.get(1).unwrap(),
        l.r.policy().appeal.get(2).unwrap(),
        l.r.address.clone(),
    ] {
        let id = l.hold(&a, 0);
        assert!(l.r.try_submit(&id, &0, &1, &l.f(0)).is_err());
    }
}
#[test]
fn missing_note_and_same_note() {
    let l = lab();
    l.v.queue(&l.to, &300000);
    l.v.flag(&0, &0, &l.h(1));
    assert!(l.v.try_flag(&0, &1, &l.h(1)).is_err());
    l.v.flag(&0, &1, &l.h(2));
    l.v.review(&0, &3, &true);
    l.next(300);
    assert!(!l.v.settle(&0));
    assert!(l.v.try_settle(&0).is_err());
    l.next(1500);
    l.certify(0);
    assert!(l.r.try_submit(&0, &0, &1, &l.f(0)).is_err());
}
#[test]
fn reject_false_amounts_and_credit() {
    let l = lab();
    l.hold(&l.to, 0);
    let f = l.f(0);
    for bad in [
        Finding {
            replay: 300001,
            ..f.clone()
        },
        Finding {
            replay: 1,
            ..f.clone()
        },
        Finding {
            offset: -1,
            ..f.clone()
        },
        Finding {
            residual: 250000,
            ..f.clone()
        },
        Finding {
            legitimate: 300000,
            ..f.clone()
        },
        Finding {
            credited: 13,
            ..f.clone()
        },
        Finding {
            incident: l.h(0),
            ..f.clone()
        },
    ] {
        assert!(l.r.try_submit(&0, &0, &1, &bad).is_err());
    }
    assert!(l.r.try_submit(&0, &0, &0, &f).is_err());
    l.r.submit(&0, &0, &1, &f);
}
#[test]
fn duplicate_file_incident_evidence_or_note() {
    let l = lab();
    let f = l.open(0);
    l.vote(0, &f, false);
    assert_eq!(l.r.get(&0).status, Status::Denied);
    assert!(l.r.try_submit(&0, &1, &2, &l.f(1)).is_err());
    l.hold(&l.to, 1);
    for bad in [
        Finding {
            evidence: f.evidence,
            ..l.f(1)
        },
        Finding {
            incident: f.incident,
            ..l.f(1)
        },
    ] {
        assert!(l.r.try_submit(&1, &0, &1, &bad).is_err());
    }
    l.hold(&l.to, 0);
    assert!(l.r.try_submit(&2, &0, &1, &l.f(2)).is_err());
    l.r.submit(&1, &0, &1, &l.f(1));
}
#[test]
fn guardian_cannot_vote_as_judge() {
    let l = lab();
    let f = l.open(0);
    let report = l.h(170);
    let call = MockAuthInvoke {
        contract: &l.r.address,
        fn_name: "judge",
        args: (0u64, 0u32, f.clone(), true, report.clone()).into_val(&l.e),
        sub_invokes: &[],
    };
    let guardian = l.v.read(&0).seats.get(0).unwrap();
    let judge = l.r.policy().judges.get(0).unwrap();
    assert!(l
        .r
        .mock_auths(&[MockAuth {
            address: &guardian,
            invoke: &call
        }])
        .try_judge(&0, &0, &f, &true, &report)
        .is_err());
    l.r.mock_auths(&[MockAuth {
        address: &judge,
        invoke: &call,
    }])
    .judge(&0, &0, &f, &true, &report);
    assert_eq!(l.r.get(&0).yes, 1);
}
#[test]
fn conflicting_votes_and_timeout() {
    let l = lab();
    let f = l.open(0);
    l.r.judge(&0, &0, &f, &true, &l.h(80));
    assert_eq!(l.r.opinion(&0, &0), Some(l.h(80)));
    assert!(l.r.try_judge(&0, &0, &f, &false, &l.h(81)).is_err());
    assert!(l.r.try_judge(&0, &1, &f, &true, &l.h(80)).is_err());
    assert!(l
        .r
        .try_judge(&0, &1, &Finding { offset: 0, ..f }, &true, &l.h(82))
        .is_err());
    l.next(7 * DAY);
    l.r.close(&0);
    assert_eq!(l.r.get(&0).status, Status::Denied);
}
#[test]
fn cap_budget_and_rounding() {
    let l = Lab::new(5002, 6003);
    l.notice();
    let f = l.open(1);
    l.vote(1, &f, true);
    assert_eq!(
        (l.r.locked(), l.r.free(), l.r.get(&1).award),
        (6003, 0, 1001)
    );
    let f = l.open(2);
    l.vote(2, &f, true);
    assert_eq!(l.r.get(&2).status, Status::Denied);
    l.next(3 * DAY);
    l.r.close(&0);
    l.r.close(&1);
    for id in [0, 1] {
        let total: i128 = [0, 1, 3].iter().map(|i| l.r.collect(&id, i)).sum();
        assert_eq!(total, l.r.get(&id).award);
    }
    assert_eq!(l.r.locked(), 0);
}
#[test]
fn dispute_reject_or_silence() {
    for negative in [false, true] {
        let l = lab();
        let f = l.dispute();
        assert!(l.r.try_challenge(&0, &l.to, &l.h(152)).is_err());
        if negative {
            l.appeals(&f, false);
        } else {
            l.next(7 * DAY);
            l.r.close(&0);
        }
        assert_eq!(
            (l.r.get(&0).status, l.r.locked(), l.r.free()),
            (Status::Denied, 0, 10000)
        );
        assert!(l.r.try_collect(&0, &0).is_err());
    }
}
#[test]
fn dispute_upheld_after_window() {
    let l = lab();
    let f = l.dispute();
    assert!(l
        .r
        .try_appeal(&0, &0, &f, &l.h(110), &7000, &true, &l.h(120))
        .is_err());
    l.appeals(&f, true);
    assert!(l.r.try_close(&0).is_err());
    l.next(7 * DAY);
    l.r.close(&0);
    assert_eq!(l.r.collect(&0, &3), 2000);
}
#[test]
fn challenger_recusal() {
    let l = lab();
    let f = l.notice();
    l.r.challenge(&0, &l.r.policy().appeal.get(0).unwrap(), &l.h(110));
    assert!(l
        .r
        .try_appeal(&0, &0, &f, &l.h(110), &6000, &true, &l.h(120))
        .is_err());
}
#[test]
fn extreme_values_floor_and_nonnegative() {
    assert_eq!(premium(133), 3);
    assert_eq!(premium(134), 4);
    assert!(premium(i128::MAX) > 0);
    let l = lab();
    assert_eq!(
        loss(
            300000,
            &Finding {
                offset: i128::MAX,
                residual: i128::MAX,
                ..l.f(0)
            }
        ),
        0
    );
}

// Runs the shipped VM artifacts, not the native implementations. Rebuild first.
#[test]
fn wasm_settlement() {
    let e = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    e.ledger().set_timestamp(1000);
    e.mock_all_auths();
    let a = || Address::generate(&e);
    let asset = e.register_stellar_asset_contract_v2(a()).address();
    let vault = e.register(
        &include_bytes!("../../immune_pilot.wasm")[..],
        (&a(), &asset, &fx::panel(&e), &fx::h(&e, 99)),
    );
    let pool = e.register(
        &include_bytes!("../../immune_rewards.wasm")[..],
        (&vault, &7500i128),
    );
    let mint = StellarAssetClient::new(&e, &asset);
    mint.mint(&vault, &1000000);
    mint.mint(&pool, &10000);
    let v = ImmuneClient::new(&e, &vault);
    for i in 0..5 {
        v.enroll(&fx::member(&e, i, a()), &(0, 1), &(0, 1));
    }
    let r = RewardsClient::new(&e, &pool);
    let t = TokenClient::new(&e, &asset);
    let to = a();
    let l = Lab { e, v, r, t, to };
    l.notice();
    l.next(3 * DAY);
    l.r.close(&0);
    for i in [0, 1, 3] {
        assert_eq!(l.r.collect(&0, &i), 2000);
    }
    assert_eq!(
        (l.r.locked(), l.t.balance(&pool), l.t.balance(&vault)),
        (0, 4000, 1000000)
    );
}

#[test]
fn cannot_register_guardian_as_judge() {
    let l = lab();
    let key = l.r.policy().judges.get(0).unwrap();
    assert!(l
        .v
        .try_enroll(&fx::member(&l.e, 6, key), &(0, 1), &(0, 1))
        .is_err());
}
#[test]
fn two_signers_required_to_file() {
    let l = lab();
    l.hold(&l.to, 0);
    let f = l.f(0);
    let args = (0u64, 0u32, 1u32, f.clone()).into_val(&l.e);
    let req = MockAuthInvoke {
        contract: &l.r.address,
        fn_name: "submit",
        args,
        sub_invokes: &[],
    };
    let judges = l.r.policy().judges;
    let j0 = judges.get(0).unwrap();
    let j1 = judges.get(1).unwrap();
    assert!(l
        .r
        .mock_auths(&[MockAuth {
            address: &j0,
            invoke: &req
        }])
        .try_submit(&0, &0, &1, &f)
        .is_err());
    l.r.mock_auths(&[
        MockAuth {
            address: &j0,
            invoke: &req,
        },
        MockAuth {
            address: &j1,
            invoke: &req,
        },
    ])
    .submit(&0, &0, &1, &f);
}

#[test]
fn reveal_needs_two_commitments_and_correct_salt() {
    let l = lab();
    l.raw_hold(&l.to, 0);
    let a = l.simulation(0, 0);
    let b = l.simulation(0, 1);
    let x = l.r.commitment(&0, &0, &a, &l.h(77));
    let y = l.r.commitment(&0, &1, &b, &l.h(78));
    assert!(l.r.mock_auths(&[]).try_commit(&0, &0, &x).is_err());
    l.r.commit(&0, &0, &x);
    assert!(l.r.try_commit(&0, &0, &y).is_err());
    assert!(l.r.try_attest(&0, &0, &a, &l.h(77)).is_err());
    l.r.commit(&0, &1, &y);
    assert!(l.r.try_attest(&0, &0, &a, &l.h(78)).is_err());
    assert!(l.r.try_attest(&0, &0, &b, &l.h(77)).is_err());
    l.r.attest(&0, &0, &a, &l.h(77));
    assert!(!l.r.matched(&0));
    assert!(l.r.try_attest(&0, &0, &a, &l.h(77)).is_err());
    l.r.attest(&0, &1, &b, &l.h(78));
    assert!(l.r.matched(&0));
}
#[test]
fn reports_cannot_replace_independent_label() {
    let l = lab();
    l.raw_hold(&l.to, 0);
    l.both(0, l.simulation(0, 0), l.simulation(0, 1));
    assert!(l.r.matched(&0));
    assert!(l.r.try_submit(&0, &0, &1, &l.f(0)).is_err());
    l.v.grade(&0, &false, &l.h(89), &(0, 1));
    assert!(l.r.try_submit(&0, &0, &1, &l.f(0)).is_err());
}
#[test]
fn duplicate_source_disagreement_or_independent_limit_prevent_reward() {
    for mode in 0..5 {
        let l = lab();
        l.raw_hold(&l.to, 0);
        l.v.grade(&0, &true, &l.h(79), &(0, 2));
        let mut a = l.simulation(0, 0);
        let mut b = l.simulation(0, 1);
        match mode {
            0 => b.source = a.source.clone(),
            1 => b.replay.snapshot = l.h(42),
            2 => {
                a.replay.prior_checks = false;
                b.replay.prior_checks = false;
            }
            3 => {
                a.replay.reference_in = 290000;
                b.replay.reference_in = 290000;
            }
            _ => {
                a.replay.held_out = 100;
                b.replay.held_out = 100;
            }
        }
        l.both(0, a, b);
        assert!(!l.r.matched(&0));
        assert!(l.r.try_submit(&0, &0, &1, &l.f(0)).is_err());
        assert_eq!(l.r.locked(), 0);
    }
}
#[test]
fn wrong_ledger_or_wrong_policy_is_rejected() {
    let l = lab();
    l.raw_hold(&l.to, 0);
    for i in 0..2 {
        let mut x = l.simulation(0, i);
        if i == 0 {
            x.replay.ledger += 1
        } else {
            x.replay.baseline = l.h(33);
        }
        l.r.commit(&0, &i, &l.r.commitment(&0, &i, &x, &l.h(3)));
    }
    for i in 0..2 {
        let mut x = l.simulation(0, i);
        if i == 0 {
            x.replay.ledger += 1
        } else {
            x.replay.baseline = l.h(33);
        }
        assert!(l.r.try_attest(&0, &i, &x, &l.h(3)).is_err());
    }
}
#[test]
fn rotation_preserves_reward_recipient() {
    let l = lab();
    l.notice();
    let old = l.v.read(&0).seats.get(0).unwrap();
    let mut m = fx::member(&l.e, 6, Address::generate(&l.e));
    m.flow = false;
    l.v.enroll(&m, &(0, 1), &(0, 2));
    l.v.revoke(&old, &(0, 1));
    assert!(!l.v.read(&l.v.queue(&l.to, &100)).seats.contains(&old));
    l.next(3 * DAY);
    l.r.close(&0);
    l.r.collect(&0, &0);
    assert_eq!(l.t.balance(&old), 2000);
    assert_eq!(l.t.balance(&m.key), 0);
}
#[test]
fn recipient_is_not_allowed_to_benefit_even_as_alternate() {
    let l = lab();
    let mut m = fx::member(&l.e, 5, l.to.clone());
    m.flow = false;
    l.v.enroll(&m, &(0, 2), &(1, 2));
    l.hold(&l.to, 0);
    assert!(!l.v.read(&0).seats.contains(&l.to));
    assert!(l.r.try_submit(&0, &0, &1, &l.f(0)).is_err());
}

#[test]
fn wasm_v5_three_percent_and_appeal_window() {
    let e = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    e.ledger().set_timestamp(1000);
    e.mock_all_auths();
    let a = || Address::generate(&e);
    let asset = e.register_stellar_asset_contract_v2(a()).address();
    let vault = e.register(
        &include_bytes!("../../immune_pilot.wasm")[..],
        (&a(), &asset, &fx::panel(&e), &fx::h(&e, 99)),
    );
    let pool = e.register(
        &include_bytes!("../../immune_rewards.wasm")[..],
        (&vault, &30000i128),
    );
    let mint = StellarAssetClient::new(&e, &asset);
    mint.mint(&vault, &1000000);
    mint.mint(&pool, &100000);
    let v = ImmuneClient::new(&e, &vault);
    for i in 0..5 {
        v.enroll(&fx::member(&e, i, a()), &(0, 1), &(0, 1));
    }
    let r = RewardsClient::new(&e, &pool);
    let t = TokenClient::new(&e, &asset);
    let to = a();
    let l = Lab { e, v, r, t, to };

    l.v.lock_arena();
    let id = l.v.queue(&l.to, &400000);
    let seats = l.v.read(&id).seats;
    for i in [0, 2, 3] {
        l.v.flag(&id, &i, &l.h(30 + i as u8));
    }
    l.next(300);
    assert!(!l.v.settle(&id));
    l.next(1500);
    l.certify(id);
    let f = Finding {
        replay: 400000,
        legitimate: 0,
        offset: 0,
        residual: 0,
        credited: 13,
        ..l.f(0)
    };
    l.r.submit(&id, &0, &1, &f);
    l.vote(id, &f, true);
    assert_eq!(l.r.get(&id).status, Status::Notice);
    assert_eq!((l.r.locked(), l.r.free()), (12000, 88000));
    l.next(3 * DAY - 1);
    assert!(l.r.try_close(&id).is_err());
    assert!(l.r.try_collect(&id, &0).is_err());
    l.next(1);
    l.r.close(&id);
    assert!(l.r.try_collect(&id, &1).is_err());
    for i in [0, 2, 3] {
        assert_eq!(l.r.collect(&id, &i), 4000);
        assert_eq!(l.t.balance(&seats.get(i).unwrap()), 4000);
        assert!(l.r.try_collect(&id, &i).is_err());
    }
    assert_eq!(
        (l.r.locked(), l.t.balance(&pool), l.t.balance(&vault)),
        (0, 88000, 1000000)
    );
}
