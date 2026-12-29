use super::*;
use ed25519_dalek::{Signer, SigningKey};
use soroban_sdk::{
    testutils::{
        storage::{Instance, Persistent},
        Address as _, EnvTestConfig, Ledger,
    },
    token::StellarAssetClient,
    vec,
};

const TRUTH: [u8; 4] = [1, 0, 0, 1];

struct Lab {
    e: Env,
    c: GuardiansV13NovaClient<'static>,
    token: TokenClient<'static>,
    vendor: BytesN<32>,
    payee: Address,
    a: Address,
    b: Address,
}

impl Lab {
    fn new() -> Self {
        Self::configured(0, 0, 0)
    }

    fn configured(shadow_min_correct: u32, screening_fee: i128, screening_pool: i128) -> Self {
        Self::deploy(shadow_min_correct, screening_fee, screening_pool, false)
    }

    fn deploy(
        shadow_min_correct: u32,
        screening_fee: i128,
        screening_pool: i128,
        wasm: bool,
    ) -> Self {
        Self::deploy_with_rate(shadow_min_correct, screening_fee, screening_pool, wasm, 500)
    }

    fn deploy_with_rate(
        shadow_min_correct: u32,
        screening_fee: i128,
        screening_pool: i128,
        wasm: bool,
        reward_bps: u32,
    ) -> Self {
        let e = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        e.ledger().set_timestamp(1_000);
        e.ledger().set_sequence_number(10);
        e.mock_all_auths();
        let who = || Address::generate(&e);
        let owner = who();
        let sac = e.register_stellar_asset_contract_v2(who());
        sac.issuer()
            .set_flag(soroban_sdk::testutils::IssuerFlags::RevocableFlag);
        let asset = sac.address();
        let args: Vec<Val> = vec![
            &e,
            owner.into_val(&e),
            who().into_val(&e),
            asset.into_val(&e),
            30u32.into_val(&e),
            40u32.into_val(&e),
            120u32.into_val(&e),
            60u32.into_val(&e),
            reward_bps.into_val(&e),
            600i128.into_val(&e),
            2u32.into_val(&e),
            true.into_val(&e),
            false.into_val(&e),
            shadow_min_correct.into_val(&e),
            screening_fee.into_val(&e),
        ];
        let id = if wasm {
            e.register(&include_bytes!("../../immune_v13_nova.wasm")[..], args)
        } else {
            e.register(GuardiansV13Nova, args)
        };
        let c = GuardiansV13NovaClient::new(&e, &id);
        StellarAssetClient::new(&e, &asset).mint(&owner, &2_000_000);
        c.fund(&1_000_000, &100_000, &screening_pool);
        let vendor = BytesN::from_array(&e, &[9; 32]);
        let payee = who();
        c.register_vendor(
            &vendor,
            &payee,
            &Vec::from_array(&e, [10_000; 9]),
            &20_000,
            &200_000,
            &BytesN::from_array(&e, &[77; 32]),
        );
        let l = Self {
            c,
            token: TokenClient::new(&e, &asset),
            vendor,
            payee,
            a: who(),
            b: who(),
            e,
        };
        l.qualify(&l.a, 1, 11);
        l.qualify(&l.b, 2, 12);
        l
    }

    fn h(&self, i: u8) -> BytesN<32> {
        BytesN::from_array(&self.e, &[i; 32])
    }
    fn bytes(&self, xs: &[u8]) -> Bytes {
        Bytes::from_slice(&self.e, xs)
    }
    fn at(&self, time: u64) {
        self.e.ledger().set_timestamp(time);
    }
    fn advance(&self) {
        self.e
            .ledger()
            .set_sequence_number(self.e.ledger().sequence() + 1);
    }

    fn open(&self) -> u32 {
        let id = self.c.policy().next_epoch;
        let payload = (self.c.address.clone(), id, self.bytes(&TRUTH), self.h(41)).to_xdr(&self.e);
        self.c.open_epoch(
            &self.h(40),
            &self.e.crypto().sha256(&payload).to_bytes(),
            &4,
            &2,
            &2,
            &60,
        )
    }

    fn commit(&self, id: u32, g: &Address, seed: u8, family: u8, answers: &[u8]) {
        self.commit_identity(id, g, seed, family, 3, answers);
    }

    fn commit_identity(
        &self,
        id: u32,
        g: &Address,
        seed: u8,
        family: u8,
        specialty: u32,
        answers: &[u8],
    ) {
        let pk = SigningKey::from_bytes(&[seed; 32])
            .verifying_key()
            .to_bytes();
        let payload = (
            self.c.address.clone(),
            g.clone(),
            id,
            self.h(seed),
            self.h(family),
            specialty,
            self.bytes(answers),
            self.h(42),
        )
            .to_xdr(&self.e);
        self.c.commit_exam(
            g,
            &BytesN::from_array(&self.e, &pk),
            &id,
            &self.h(seed),
            &self.h(family),
            &specialty,
            &self.e.crypto().sha256(&payload).to_bytes(),
        );
    }

    fn reveal(&self, id: u32) {
        self.c
            .reveal_epoch(&self.c.policy().book, &id, &self.bytes(&TRUTH), &self.h(41));
    }

    fn qualify(&self, g: &Address, seed: u8, family: u8) {
        let id = self.open();
        self.commit(id, g, seed, family, &TRUTH);
        self.advance();
        self.reveal(id);
        let result = self.c.grade_exam(g, &id, &self.bytes(&TRUTH), &self.h(42));
        assert!(result.active);
        assert_eq!((result.last_exam_tp, result.last_exam_tn), (2, 2));
    }

    fn queue(&self, reference: u8, amount: i128) -> u32 {
        self.c.queue(
            &self.vendor,
            &self.h(reference),
            &self.payee,
            &amount,
            &self.h(88),
            &self.h(77),
            &false,
            &self.h(89),
        )
    }

    fn vote(&self, id: u32, g: &Address, stop: bool) {
        self.find(id, g, if stop { STOP } else { ALLOW });
    }

    fn find(&self, id: u32, g: &Address, decision: u32) {
        self.c.submit_finding(
            &id,
            g,
            &self.c.guardian(g).unwrap().model,
            &self.c.order(&id).reference,
            &decision,
            &1,
            &(if decision == ABSTAIN { 0 } else { 9500 }),
            &self.h(91),
        );
    }

    fn both(&self, id: u32, stop: bool) {
        self.vote(id, &self.a, stop);
        self.vote(id, &self.b, stop);
    }

    fn settle(&self, id: u32, state: u32) {
        self.at(self.c.order(&id).end);
        assert_eq!(self.c.settle(&id), state);
        self.balanced();
    }

    fn process(&self, reference: u8, amount: i128, stop: bool) -> u32 {
        let id = self.queue(reference, amount);
        self.both(id, stop);
        self.settle(id, if stop { AI_STOPPED } else { PAID });
        id
    }

    fn balanced(&self) {
        let c = self.c.policy();
        assert_eq!(
            self.token.balance(&self.c.address),
            c.funds + c.pool + c.locked + c.escrow + c.screening_pool + c.screening_locked
        );
        assert!(
            c.funds >= 0
                && c.pool >= 0
                && c.locked >= 0
                && c.escrow >= 0
                && c.screening_pool >= 0
                && c.screening_locked >= 0
        );
    }

    fn sign(&self, id: u32, g: &Address, seed: u8, model: u8, stop: bool) -> SignedFinding {
        self.sign_finding(
            id,
            g,
            seed,
            model,
            if stop { STOP } else { ALLOW },
            1,
            9500,
            self.h(91),
        )
    }

    fn sign_finding(
        &self,
        id: u32,
        g: &Address,
        seed: u8,
        model: u8,
        decision: u32,
        finding_code: u32,
        confidence_bps: u32,
        evidence_root: BytesN<32>,
    ) -> SignedFinding {
        let b = self.c.order(&id);
        let nonce = 123u64;
        let msg = (
            String::from_str(&self.e, "IMMUNE13_FINDING"),
            self.c.address.clone(),
            id,
            b.reference,
            b.context_hash,
            g.clone(),
            self.h(model),
            decision,
            finding_code,
            confidence_bps,
            evidence_root.clone(),
            nonce,
        )
            .to_xdr(&self.e);
        let mut data = [0; 512];
        let len = msg.len() as usize;
        msg.copy_into_slice(&mut data[..len]);
        let sig = SigningKey::from_bytes(&[seed; 32]).sign(&data[..len]);
        SignedFinding {
            guardian: g.clone(),
            model: self.h(model),
            decision,
            finding_code,
            confidence_bps,
            evidence_root,
            nonce,
            sig: BytesN::from_array(&self.e, &sig.to_bytes()),
        }
    }

    fn split(&self) -> Vec<ContributionWeight> {
        vec![&self.e, weight(&self.a, 5000), weight(&self.b, 5000)]
    }

    fn loss(&self, loss: u8) -> Option<AwardState> {
        self.e.as_contract(&self.c.address, || {
            self.e.storage().persistent().get(&Key::Loss(self.h(loss)))
        })
    }

    fn award(&self, reference: u8) -> Option<AwardState> {
        self.e.as_contract(&self.c.address, || {
            self.e
                .storage()
                .persistent()
                .get(&Key::Award(self.h(reference)))
        })
    }
}

#[test]
fn paid_then_semantic_duplicate_uses_contributions_despite_unequal_quality() {
    let l = Lab::new();
    let c = &l.c;
    let original = l.process(1, 11_000, false);
    assert_eq!(l.token.balance(&l.payee), 11_000);
    let v = c.vendor(&l.vendor).unwrap();
    assert_eq!(v.spent, 11_000);
    assert_eq!(v.window.last(), Some(11_000));
    assert_eq!(v.base_samples.last(), Some(10_000));
    c.record_outcome(&original, &l.a, &false);
    assert_eq!(c.quality_bps(&l.a), 5714);
    let id = l.process(2, 11_000, true);
    assert_eq!(c.order(&id).stop_weight, 10_714);
    c.adjudicate(&id, &true);
    assert_eq!(
        c.assess(
            &id,
            &Some(original),
            &1_000,
            &l.h(7),
            &l.h(50),
            &l.h(60),
            &l.split()
        ),
        500
    );
    assert_eq!(l.award(1), Some(AwardState::Reserved(id)));
    assert!(c.try_claim(&id, &l.a).is_err());
    l.at(c.order(&id).review);
    assert!(c.try_veto(&id).is_err());
    assert_eq!(c.claim(&id, &l.a), 250);
    assert_eq!(l.award(1), Some(AwardState::Finalized(id)));
    assert_eq!(c.claim(&id, &l.b), 250);
    assert_eq!(l.token.balance(&l.a), 250);
    assert_eq!(c.guardian(&l.a).unwrap().tp, 1);
    assert!(c.try_claim(&id, &l.a).is_err());
    assert!(c.try_record_outcome(&id, &l.a, &true).is_err());
    l.balanced();
}

#[test]
fn policy_overrides_unanimous_allow_and_keeps_memory() {
    let l = Lab::new();
    let c = &l.c;
    let spike = l.queue(1, 12_501);
    let changed = c.queue(
        &l.vendor,
        &l.h(2),
        &l.a,
        &10_000,
        &l.h(88),
        &l.h(77),
        &false,
        &l.h(89),
    );
    for id in [spike, changed] {
        l.both(id, false);
    }
    for id in [spike, changed] {
        l.settle(id, POLICY_HELD);
        assert!(c.order(&id).policy_blocked);
        assert!(c
            .try_assess(&id, &None, &0, &l.h(90), &l.h(50), &l.h(60), &l.split())
            .is_err());
    }
    assert_eq!(c.vendor(&l.vendor).unwrap().spent, 0);
    assert_eq!(l.token.balance(&l.payee), 0);
    assert!(c
        .try_queue(
            &l.vendor,
            &l.h(1),
            &l.payee,
            &100,
            &l.h(88),
            &l.h(77),
            &false,
            &l.h(89)
        )
        .is_err());
}

#[test]
fn concurrent_orders_share_budget_only_within_vendor() {
    let l = Lab::new();
    let c = &l.c;
    let other = l.h(55);
    c.register_vendor(
        &other,
        &l.payee,
        &Vec::from_array(&l.e, [10_000; 9]),
        &10_000,
        &15_000,
        &l.h(77),
    );
    let queue = |r| {
        c.queue(
            &other,
            &l.h(r),
            &l.payee,
            &10_000,
            &l.h(88),
            &l.h(77),
            &false,
            &l.h(89),
        )
    };
    let a = queue(1);
    let b = queue(2);
    assert!(
        c.check_risk(&other, &l.payee, &10_001, &l.h(77))
            .over_single
    );
    l.both(a, false);
    l.both(b, false);
    l.settle(a, PAID);
    assert!(
        c.check_risk(&other, &l.payee, &10_000, &l.h(77))
            .over_budget
    );
    l.settle(b, POLICY_HELD);
    assert_eq!(c.vendor(&other).unwrap().spent, 10_000);
    assert_eq!(c.vendor(&l.vendor).unwrap().spent, 0);
    assert!(c
        .try_queue(
            &l.vendor,
            &l.h(1),
            &l.payee,
            &10_000,
            &l.h(88),
            &l.h(77),
            &false,
            &l.h(89)
        )
        .is_err());
    assert!(c
        .try_register_vendor(
            &other,
            &l.payee,
            &Vec::from_array(&l.e, [10_000; 9]),
            &10_000,
            &15_000,
            &l.h(77)
        )
        .is_err());
}

#[test]
fn rolling_drift_cannot_raise_the_bootstrap_threshold() {
    let l = Lab::new();
    for i in 1..=5 {
        l.process(i, 12_500, false);
    }
    let before = l.c.vendor(&l.vendor).unwrap();
    let r = l.c.check_risk(&l.vendor, &l.payee, &13_000, &l.h(77));
    assert_eq!((r.median, r.base_median), (12_500, 10_000));
    assert!(r.high && !r.allows);
    let id = l.queue(6, 13_000);
    l.both(id, false);
    l.settle(id, POLICY_HELD);
    let after = l.c.vendor(&l.vendor).unwrap();
    assert_eq!(before.window, after.window);
    assert_eq!(before.spent, after.spent);
}

#[test]
fn rolling_window_can_tighten_the_threshold() {
    let l = Lab::new();
    for i in 1..=5 {
        l.process(i, 6_000, false);
    }
    let r = l.c.check_risk(&l.vendor, &l.payee, &10_000, &l.h(77));
    assert!(r.high && !r.allows);
    assert_eq!((r.median, r.base_median), (6_000, 10_000));
}

#[test]
fn exact_mad_threshold_and_extreme_amounts() {
    let l = Lab::new();
    let c = &l.c;
    let samples = Vec::from_array(
        &l.e,
        [
            11_349, 8651, 10_000, 8651, 11_349, 8651, 11_349, 8651, 11_349,
        ],
    );
    c.register_vendor(
        &l.h(1),
        &l.payee,
        &samples,
        &i128::MAX,
        &i128::MAX,
        &l.h(77),
    );
    let check = |x| c.check_risk(&l.h(1), &l.payee, &x, &l.h(77));
    assert_eq!(check(17_000).mad, 1349);
    assert!(check(17_000).allows);
    assert!(check(17_001).high);
    assert!(check(i128::MAX).high);
    assert!(!check(i128::MIN).allows);
    assert_eq!(fraction(&l.e, i128::MAX, 1000, 10_000), i128::MAX / 10);
    assert_eq!(fraction(&l.e, i128::MAX, 9999, 9999), i128::MAX);
}

#[test]
fn exam_binds_both_openings_and_requires_another_ledger() {
    let l = Lab::new();
    let c = &l.c;
    let id = l.open();
    let g = Address::generate(&l.e);
    let truth = l.bytes(&TRUTH);
    l.commit(id, &g, 3, 13, &TRUTH);
    assert!(c.epoch(&id).unwrap().answers.is_empty());
    assert!(c
        .try_commit_exam(&g, &l.h(1), &id, &l.h(3), &l.h(13), &3, &l.h(5))
        .is_err());
    assert!(c.try_grade_exam(&g, &id, &truth, &l.h(42)).is_err());
    assert!(c.try_reveal_epoch(&g, &id, &truth, &l.h(41)).is_err());
    assert!(c
        .try_reveal_epoch(&c.policy().owner, &id, &truth, &l.h(42))
        .is_err());
    l.reveal(id);
    assert!(c.try_grade_exam(&g, &id, &truth, &l.h(42)).is_err());
    l.advance();
    assert!(c
        .try_commit_exam(&l.a, &l.h(1), &id, &l.h(3), &l.h(13), &3, &l.h(5))
        .is_err());
    assert!(c.try_grade_exam(&g, &id, &truth, &l.h(41)).is_err());
    assert!(c
        .try_grade_exam(&g, &id, &l.bytes(&[0; 4]), &l.h(42))
        .is_err());
    l.e.set_auths(&[]);
    assert!(c.grade_exam(&g, &id, &truth, &l.h(42)).active);
    assert!(c.try_grade_exam(&g, &id, &truth, &l.h(42)).is_err());
}

#[test]
fn revocation_blocks_in_flight_and_future_exams_and_both_vote_paths() {
    let l = Lab::new();
    let c = &l.c;
    let first_timer = Address::generate(&l.e);
    let id = l.queue(1, 10_000);
    let signed = l.sign(id, &l.a, 1, 1, false);
    let epoch = l.open();
    for g in [&first_timer, &l.a] {
        l.commit(epoch, g, 1, 11, &TRUTH);
        c.revoke_guardian(g);
    }
    l.advance();
    l.reveal(epoch);
    let next = l.open();
    for g in [&first_timer, &l.a] {
        assert!(c
            .try_grade_exam(g, &epoch, &l.bytes(&TRUTH), &l.h(42))
            .is_err());
        assert!(c
            .try_commit_exam(g, &l.h(1), &next, &l.h(1), &l.h(11), &3, &l.h(5))
            .is_err());
        assert_eq!(c.quality_bps(g), 0);
    }
    assert!(c.guardian(&first_timer).is_none());
    assert!(!c.guardian(&l.a).unwrap().active);
    assert!(c
        .try_submit_finding(&id, &l.a, &l.h(1), &l.h(1), &ALLOW, &1, &9500, &l.h(91))
        .is_err());
    assert!(c
        .try_submit_findings_bundle(&id, &vec![&l.e, signed])
        .is_err());
    assert!(c.ballot(&id, &l.a).is_none());
}

#[test]
fn failing_either_exam_class_consumes_attempt_without_credential() {
    let l = Lab::new();
    for answers in [[0; 4], [1; 4]] {
        let g = Address::generate(&l.e);
        let id = l.open();
        l.commit(id, &g, 3, 13, &answers);
        l.advance();
        l.reveal(id);
        let result = l.c.grade_exam(&g, &id, &l.bytes(&answers), &l.h(42));
        assert!(!result.active);
        assert!(l.c.guardian(&g).is_none());
        assert!(l
            .c
            .try_grade_exam(&g, &id, &l.bytes(&answers), &l.h(42))
            .is_err());
    }
}

#[test]
fn signed_bundle_is_atomic_permissionless_and_replay_safe() {
    let l = Lab::new();
    let c = &l.c;
    let id = l.queue(1, 10_000);
    let other = l.queue(2, 10_000);
    let a = l.sign(id, &l.a, 1, 1, false);
    let b = l.sign(id, &l.b, 2, 2, false);
    let mut tampered = b.clone();
    tampered.decision = STOP;
    l.e.set_auths(&[]);
    assert!(c.try_submit_findings_bundle(&id, &Vec::new(&l.e)).is_err());
    for bad in [
        tampered,
        l.sign(id, &l.b, 2, 8, false),
        a.clone(),
        l.sign(id, &l.b, 1, 2, false),
    ] {
        assert!(c
            .try_submit_findings_bundle(&id, &vec![&l.e, a.clone(), bad])
            .is_err());
        assert_eq!(c.order(&id).yes, 0);
        assert!(c.ballot(&id, &l.a).is_none());
    }
    let bundle = vec![&l.e, a, b];
    assert!(c.try_submit_findings_bundle(&other, &bundle).is_err());
    assert_eq!(c.submit_findings_bundle(&id, &bundle), 2);
    assert!(c.try_submit_findings_bundle(&id, &bundle).is_err());
    l.settle(id, PAID);
}

#[test]
fn direct_and_signed_votes_share_one_slot() {
    let l = Lab::new();
    let id = l.queue(1, 10_000);
    let c = &l.c;
    assert!(c
        .try_submit_finding(&id, &l.a, &l.h(2), &l.h(1), &ALLOW, &1, &9500, &l.h(91))
        .is_err());
    assert!(c
        .try_submit_finding(&id, &l.a, &l.h(1), &l.h(2), &ALLOW, &1, &9500, &l.h(91))
        .is_err());
    l.vote(id, &l.a, false);
    assert!(c
        .try_submit_findings_bundle(&id, &vec![&l.e, l.sign(id, &l.a, 1, 1, true)])
        .is_err());
    assert!(c.try_settle(&id).is_err());
    l.at(c.order(&id).end);
    assert!(c
        .try_submit_finding(&id, &l.b, &l.h(2), &l.h(1), &ALLOW, &1, &9500, &l.h(91))
        .is_err());
    assert_eq!(c.settle(&id), INCONCLUSIVE);
    assert!(c.try_settle(&id).is_err());
}

#[test]
fn diversity_is_per_side_and_ties_fail_closed() {
    let l = Lab::new();
    let extra = Address::generate(&l.e);
    l.qualify(&extra, 3, 11);
    // Stay below the escalation threshold to isolate quorum and diversity.
    let vote = |id, g: &Address, stop| {
        l.c.submit_finding(
            &id,
            g,
            &l.c.guardian(g).unwrap().model,
            &l.c.order(&id).reference,
            &(if stop { STOP } else { ALLOW }),
            &1,
            &7999,
            &l.h(91),
        );
    };
    for (r, stop) in [(1, false), (2, true)] {
        let id = l.queue(r, 10_000);
        vote(id, &l.a, stop);
        vote(id, &extra, stop);
        vote(id, &l.b, !stop);
        l.settle(id, if stop { NEEDS_REVIEW } else { INCONCLUSIVE });
    }
    let id = l.queue(3, 10_000);
    vote(id, &l.a, true);
    vote(id, &l.b, false);
    l.settle(id, INCONCLUSIVE);
    l.process(4, 10_000, false);
    l.process(5, 10_000, true);
}

#[test]
fn specificity_blocks_always_stop_even_after_requalification() {
    let l = Lab::new();
    let c = &l.c;
    for i in 1..=4 {
        let id = l.process(i, 10_000, true);
        c.record_outcome(&id, &l.a, &false);
        assert!(c.try_record_outcome(&id, &l.a, &true).is_err());
    }
    assert_eq!(c.quality_bps(&l.a), 0);
    l.qualify(&l.a, 1, 11);
    assert_eq!(c.guardian(&l.a).unwrap().fp, 4);
    let id = l.queue(5, 10_000);
    assert!(c
        .try_submit_finding(&id, &l.a, &l.h(1), &l.h(5), &STOP, &1, &9500, &l.h(91))
        .is_err());
    assert!(c
        .try_submit_findings_bundle(&id, &vec![&l.e, l.sign(id, &l.a, 1, 1, true)])
        .is_err());
    assert_eq!(compute_quality_bps(0, u32::MAX, 0, u32::MAX), 100);
}

#[test]
fn book_grades_both_sides_and_claim_does_not_double_grade() {
    let l = Lab::new();
    let c = &l.c;
    let first = l.process(1, 10_000, false);
    c.record_outcome(&first, &l.a, &true);
    c.record_outcome(&first, &l.b, &true);
    let id = l.process(2, 10_000, true);
    c.record_outcome(&id, &l.a, &true);
    c.record_outcome(&id, &l.b, &true);
    c.assess(&id, &None, &0, &l.h(12), &l.h(50), &l.h(60), &l.split());
    l.at(c.order(&id).review);
    c.claim(&id, &l.a);
    let a = c.guardian(&l.a).unwrap();
    let b = c.guardian(&l.b).unwrap();
    assert_eq!((a.tp, a.fn_count, b.tp, b.fn_count), (1, 1, 1, 1));
    l.balanced();
}

#[test]
fn veto_releases_prior_then_corrected_split_is_finalized_once() {
    let l = Lab::new();
    let c = &l.c;
    let prior = Some(l.process(1, 10_000, false));
    let hold = l.process(2, 9_900, true);
    let corrected = l.process(3, 5_000, true);
    c.adjudicate(&hold, &true);
    c.adjudicate(&corrected, &true);
    assert_eq!(
        c.assess(&hold, &prior, &100, &l.h(1), &l.h(50), &l.h(60), &l.split()),
        490
    );
    assert!(c
        .try_assess(
            &corrected,
            &prior,
            &0,
            &l.h(2),
            &l.h(50),
            &l.h(60),
            &l.split()
        )
        .is_err());
    c.veto(&hold);
    assert!(c.order(&hold).vetoed);
    assert_eq!(c.order(&hold).reward_pool, 0);
    assert_eq!(l.award(1), None);
    assert_eq!(l.loss(50), None);
    assert_eq!((c.policy().locked, c.policy().pool), (0, 100_000));
    assert_eq!(
        c.assess(
            &corrected,
            &prior,
            &0,
            &l.h(2),
            &l.h(50),
            &l.h(60),
            &l.split()
        ),
        250
    );
    l.at(c.order(&corrected).review);
    assert!(c.try_claim(&hold, &l.a).is_err());
    assert_eq!(c.claim(&corrected, &l.a), 125);
    let replay = l.process(4, 5_000, true);
    c.adjudicate(&replay, &true);
    assert!(c
        .try_assess(&replay, &prior, &0, &l.h(3), &l.h(51), &l.h(60), &l.split())
        .is_err());
    l.balanced();
}

#[test]
fn bec_without_prior_checks_evidence_loss_and_review_deadline() {
    let l = Lab::new();
    let c = &l.c;
    let id = l.process(1, 12_500, true);
    c.adjudicate(&id, &true);
    assert!(c
        .try_assess(&id, &None, &0, &l.h(0), &l.h(50), &l.h(60), &l.split())
        .is_err());
    for bad in [-1, 12_500, 12_499] {
        assert!(c
            .try_assess(&id, &None, &bad, &l.h(2), &l.h(50), &l.h(60), &l.split())
            .is_err());
    }
    assert_eq!(
        c.assess(&id, &None, &0, &l.h(2), &l.h(50), &l.h(60), &l.split()),
        600
    );
    let b = c.order(&id);
    assert_eq!(b.loss, 12_500);
    assert_eq!(b.prior, None);
    assert_eq!(b.review, b.settled + 40);
    assert_eq!(b.claim_until, b.review + 120);
    let late = l.process(2, 10_000, true);
    c.adjudicate(&late, &true);
    l.at(c.order(&late).review);
    assert!(c
        .try_assess(&late, &None, &0, &l.h(2), &l.h(51), &l.h(60), &l.split())
        .is_err());
    l.balanced();
}

#[test]
fn reclaim_sweeps_unclaimed_shares_and_rounding_dust() {
    let l = Lab::new();
    let c = &l.c;
    for i in 1..=2 {
        let id = l.process(i, 10_020, true);
        c.adjudicate(&id, &true);
        assert_eq!(
            c.assess(&id, &None, &0, &l.h(2), &l.h(i), &l.h(60), &l.split()),
            501
        );
        assert_eq!(c.policy().locked, 501);
        assert!(c.try_withdraw(&0, &(c.policy().pool + 1), &0).is_err());
        l.balanced();
        let deadline = c.order(&id).claim_until;
        l.at(deadline);
        assert!(c.try_reclaim_expired(&id).is_err());
        assert_eq!(c.claim(&id, &l.a), 250);
        if i == 2 {
            assert_eq!(c.claim(&id, &l.b), 250);
        }
        l.balanced();
        l.at(deadline + 1);
        assert!(c.try_claim(&id, &l.b).is_err());
        let paid = if i == 1 { 250 } else { 500 };
        assert_eq!(c.reclaim_expired(&id), 501 - paid);
        let bill = c.order(&id);
        assert_eq!((bill.paid, bill.reclaimed), (paid, 501 - paid));
        assert!(c.try_reclaim_expired(&id).is_err());
        assert_eq!(c.policy().locked, 0);
        l.balanced();
        assert_eq!(l.loss(i), Some(AwardState::Finalized(id)));
    }
    assert_eq!(c.policy().pool, 99_250);
}

#[test]
fn expiry_releases_only_entirely_unclaimed_awards() {
    let l = Lab::new();
    let c = &l.c;
    let prior = Some(l.process(1, 10_000, false));
    let expired = l.process(2, 10_000, true);
    c.adjudicate(&expired, &true);
    c.assess(
        &expired,
        &prior,
        &0,
        &l.h(2),
        &l.h(50),
        &l.h(60),
        &l.split(),
    );
    assert_eq!(l.award(1), Some(AwardState::Reserved(expired)));
    assert_eq!(l.loss(50), Some(AwardState::Reserved(expired)));
    l.at(c.order(&expired).claim_until + 1);
    assert_eq!(c.reclaim_expired(&expired), 500);
    let b = c.order(&expired);
    assert_eq!((b.paid, b.reclaimed), (0, 500));
    assert_eq!((c.policy().locked, c.policy().pool), (0, 100_000));
    assert_eq!(l.award(1), None);
    assert_eq!(l.loss(50), None);

    let next = l.process(3, 10_000, true);
    c.adjudicate(&next, &true);
    assert_eq!(
        c.assess(&next, &prior, &0, &l.h(3), &l.h(50), &l.h(60), &l.split()),
        500
    );
    assert!(c.try_reclaim_expired(&expired).is_err());
    assert_eq!(l.award(1), Some(AwardState::Reserved(next)));
    l.at(c.order(&next).review);
    assert_eq!(c.claim(&next, &l.a), 250);
    l.at(c.order(&next).claim_until + 1);
    assert_eq!(c.reclaim_expired(&next), 250);
    let b = c.order(&next);
    assert_eq!(b.paid, l.token.balance(&l.a) + l.token.balance(&l.b));
    assert_eq!((b.paid, b.reclaimed), (250, 250));
    assert_eq!(l.award(1), Some(AwardState::Finalized(next)));
    assert_eq!(l.loss(50), Some(AwardState::Finalized(next)));
    let replay = l.process(4, 10_000, true);
    c.adjudicate(&replay, &true);
    assert!(c
        .try_assess(&replay, &prior, &0, &l.h(4), &l.h(51), &l.h(60), &l.split())
        .is_err());
    l.balanced();
}

#[test]
fn cancellation_withdrawal_and_role_changes_preserve_escrow() {
    let l = Lab::new();
    let c = &l.c;
    let owner = c.policy().owner;
    let id = l.queue(1, 10_000);
    l.vote(id, &l.a, false);
    assert!(c.try_record_outcome(&id, &l.a, &false).is_err());
    assert!(c.try_withdraw(&990_001, &0, &0).is_err());
    assert!(c.try_withdraw(&-1, &2, &0).is_err());
    c.withdraw(&990_000, &100_000, &0);
    assert_eq!(l.token.balance(&owner), 1_990_000);
    assert_eq!(c.policy().escrow, 10_000);
    l.balanced();
    c.cancel(&id);
    assert_eq!(c.order(&id).state, CANCELLED);
    assert_eq!(c.policy().funds, 10_000);
    assert!(c.try_cancel(&id).is_err());
    assert!(c.try_record_outcome(&id, &l.a, &false).is_err());
    assert!(c
        .try_queue(
            &l.vendor,
            &l.h(1),
            &l.payee,
            &1,
            &l.h(9),
            &l.h(77),
            &false,
            &l.h(89)
        )
        .is_err());
    assert!(c.try_propose_owner(&c.policy().book).is_err());
    let next = Address::generate(&l.e);
    c.propose_owner(&next);
    assert_eq!(c.policy().owner, owner);
    assert!(c.try_set_book(&next).is_err());
    c.accept_owner();
    assert_eq!(c.policy().owner, next);
    assert!(c.policy().pending_owner.is_none());
    assert!(c.try_accept_owner().is_err());
    c.set_book(&owner);
    assert_eq!(c.policy().book, owner);
    c.revoke_guardian(&l.a);
    let new = l.queue(2, 10_000);
    assert!(c
        .try_submit_finding(&new, &l.a, &l.h(1), &l.h(2), &ALLOW, &1, &9500, &l.h(91))
        .is_err());
    l.balanced();
}

#[test]
fn operational_calls_and_direct_votes_require_authorization() {
    let l = Lab::new();
    let c = &l.c;
    let hold = l.process(1, 10_000, true);
    let id = l.queue(2, 10_000);
    c.adjudicate(&hold, &true);
    c.propose_owner(&Address::generate(&l.e));
    l.e.set_auths(&[]);
    assert!(c.try_accept_owner().is_err());
    assert!(c.try_cancel(&id).is_err());
    assert!(c.try_withdraw(&1, &0, &0).is_err());
    assert!(c.try_set_paused(&true).is_err());
    assert!(c.try_revoke_guardian(&l.a).is_err());
    assert!(c
        .try_submit_finding(&id, &l.a, &l.h(1), &l.h(2), &STOP, &1, &9500, &l.h(91))
        .is_err());
    assert!(c
        .try_assess(&hold, &None, &0, &l.h(7), &l.h(50), &l.h(60), &l.split())
        .is_err());
    assert!(c.try_record_outcome(&hold, &l.a, &true).is_err());
}

#[test]
fn settle_rechecks_pause_vendor_activity_and_grace_boundary() {
    let l = Lab::new();
    let c = &l.c;
    let first = l.queue(1, 10_000);
    l.both(first, false);
    c.set_paused(&true);
    assert!(c
        .try_queue(
            &l.vendor,
            &l.h(2),
            &l.payee,
            &1,
            &l.h(2),
            &l.h(77),
            &false,
            &l.h(89)
        )
        .is_err());
    l.settle(first, POLICY_HELD);
    c.set_paused(&false);
    let second = l.queue(2, 10_000);
    l.both(second, true);
    c.set_vendor_active(&l.vendor, &false);
    l.settle(second, POLICY_HELD);
    c.set_vendor_active(&l.vendor, &true);
    let third = l.queue(3, 10_000);
    l.both(third, false);
    l.at(c.order(&third).end + 60);
    assert_eq!(c.settle(&third), INCONCLUSIVE);
    assert_eq!(c.policy().funds, 1_000_000);
    l.balanced();
}

#[test]
fn credentials_must_outlive_vote_deadline() {
    let l = Lab::new();
    let expiry = l.c.guardian(&l.a).unwrap().valid_until;
    l.at(expiry - 30);
    let id = l.queue(1, 10_000);
    assert!(l
        .c
        .try_submit_finding(&id, &l.a, &l.h(1), &l.h(1), &ALLOW, &1, &9500, &l.h(91))
        .is_err());
    l.at(expiry);
    assert_eq!(l.c.quality_bps(&l.a), 0);
}

#[test]
fn persistent_entries_and_instance_refresh_on_access() {
    let l = Lab::new();
    let id = l.process(1, 10_000, false);
    let keys = [
        Key::Vendor(l.vendor.clone()),
        Key::Guardian(l.a.clone()),
        Key::Epoch(0),
        Key::Commit(0, l.a.clone()),
        Key::Bill(id),
        Key::Vote(id, l.a.clone()),
        Key::Paid(l.h(1)),
        Key::Seen(l.h(1)),
    ];
    l.e.as_contract(&l.c.address, || {
        for key in keys {
            assert!(l.e.storage().persistent().get_ttl(&key) >= 518_398);
        }
        assert!(l.e.storage().instance().get_ttl() >= 518_398);
    });
    l.e.ledger().set_sequence_number(510_000);
    l.c.order(&id);
    l.e.as_contract(&l.c.address, || {
        assert_eq!(l.e.storage().persistent().get_ttl(&Key::Bill(id)), 518_400);
        assert_eq!(l.e.storage().instance().get_ttl(), 518_400);
    });
}

#[test]
fn failed_transfer_rolls_back_paid_marker_memory_and_escrow() {
    let l = Lab::new();
    let id = l.queue(1, 11_000);
    l.both(id, false);
    let asset = StellarAssetClient::new(&l.e, &l.c.policy().asset);
    asset.set_authorized(&l.payee, &false);
    l.at(l.c.order(&id).end);
    assert!(l.c.try_settle(&id).is_err());
    assert_eq!(l.c.order(&id).state, OPEN);
    assert_eq!(l.c.policy().escrow, 11_000);
    assert_eq!(l.c.vendor(&l.vendor).unwrap().spent, 0);
    assert_eq!(l.c.vendor(&l.vendor).unwrap().window.last(), Some(10_000));
    l.balanced();
    asset.set_authorized(&l.payee, &true);
    l.settle(id, PAID);
    assert_eq!(l.token.balance(&l.payee), 11_000);
}

#[test]
fn accepts_sixteen_signed_ballots_and_rejects_seventeen() {
    let l = Lab::new();
    let id = l.queue(1, 10_000);
    let mut ballots = Vec::new(&l.e);
    for seed in 3..=19 {
        let g = Address::generate(&l.e);
        l.qualify(&g, seed, seed);
        ballots.push_back(l.sign(id, &g, seed, seed, true));
    }
    assert!(l.c.try_submit_findings_bundle(&id, &ballots).is_err());
    ballots.pop_back();
    assert_eq!(l.c.submit_findings_bundle(&id, &ballots), 16);
    assert_eq!(l.c.order(&id).stop_weight, 80_000);
    l.settle(id, AI_STOPPED);
}

#[test]
fn decisions_require_valid_confidence_and_evidence_before_consuming_slot() {
    let l = Lab::new();
    let id = l.queue(1, 10_000);
    let submit = |decision, code, confidence, root| {
        l.c.try_submit_finding(
            &id,
            &l.a,
            &l.h(1),
            &l.h(1),
            &decision,
            &code,
            &confidence,
            &l.h(root),
        )
    };
    for decision in [STOP, REVIEW] {
        assert!(submit(decision, 0, 9000, 1).is_err());
        assert!(submit(decision, 4, 9000, 0).is_err());
    }
    for decision in [ALLOW, STOP, REVIEW] {
        assert!(submit(decision, 1, 10_001, 1).is_err());
    }
    assert!(submit(4, 1, 0, 1).is_err());
    assert!(submit(ABSTAIN, 0, 1, 0).is_err());
    assert!(l.c.ballot(&id, &l.a).is_none());
    submit(REVIEW, 123, 10_000, 4).unwrap().unwrap();
    let v = l.c.ballot(&id, &l.a).unwrap();
    assert_eq!(
        (
            v.decision,
            v.finding_code,
            v.confidence_bps,
            v.evidence_root
        ),
        (REVIEW, 123, 10_000, l.h(4))
    );
    assert!(submit(ALLOW, 0, 0, 0).is_err());
}

#[test]
fn signed_evidence_confidence_code_and_nonce_are_bound() {
    let l = Lab::new();
    let id = l.queue(1, 10_000);
    let original = l.sign(id, &l.a, 1, 1, true);
    l.e.set_auths(&[]);
    for t in 0..4 {
        let mut f = original.clone();
        match t {
            0 => f.finding_code += 1,
            1 => f.evidence_root = l.h(3),
            2 => f.confidence_bps -= 1,
            _ => f.nonce += 1,
        }
        assert!(l.c.try_submit_findings_bundle(&id, &vec![&l.e, f]).is_err());
        assert_eq!(l.c.order(&id).no, 0);
    }
    assert_eq!(l.c.submit_findings_bundle(&id, &vec![&l.e, original]), 1);
    assert_eq!(l.c.order(&id).no, 1);
}

#[test]
fn abstention_is_visible_but_neutral_for_quorum_grading_and_fees() {
    let l = Lab::configured(0, 7, 100);
    let id = l.queue(1, 10_000);
    l.find(id, &l.a, ABSTAIN);
    l.find(id, &l.b, ALLOW);
    let b = l.c.order(&id);
    assert_eq!((b.yes, b.no, b.review_votes, b.stop_weight), (1, 0, 0, 0));
    l.settle(id, INCONCLUSIVE);
    l.c.record_outcome(&id, &l.a, &false);
    let v = l.c.ballot(&id, &l.a).unwrap();
    assert_eq!(v.decision, ABSTAIN);
    assert!(v.graded && !v.counted_in_quorum);
    assert!(l.c.try_record_outcome(&id, &l.a, &true).is_err());
    let g = l.c.guardian(&l.a).unwrap();
    assert_eq!(
        (g.tp, g.fp, g.tn, g.fn_count, g.screening_owed),
        (0, 0, 0, 0, 0)
    );
    l.balanced();
}

#[test]
fn review_and_mixed_quorums_release_escrow_without_bounty_or_false_stop() {
    let l = Lab::configured(0, 7, 100);
    for (reference, decision) in [(1, REVIEW), (2, STOP)] {
        let id = l.queue(reference, 10_000);
        l.find(id, &l.a, REVIEW);
        l.find(id, &l.b, decision);
        l.settle(id, NEEDS_REVIEW);
        let b = l.c.order(&id);
        assert_eq!(b.review_votes + b.no, 2);
        assert_eq!(
            (b.review, b.reward_pool, l.c.policy().funds),
            (b.settled + 3600, 0, 1_000_000)
        );
        assert!(l
            .c
            .try_assess(&id, &None, &0, &l.h(2), &l.h(50), &l.h(60), &l.split())
            .is_err());
        l.c.record_outcome(&id, &l.a, &false);
    }
    let a = l.c.guardian(&l.a).unwrap();
    assert_eq!((a.fp, a.tn, a.screening_owed), (0, 2, 0));
    assert_eq!(l.token.balance(&l.payee), 0);
    l.balanced();
}

#[test]
fn review_quorum_precedes_allow_but_diverse_stop_takes_priority() {
    let l = Lab::new();
    let x = Address::generate(&l.e);
    let y = Address::generate(&l.e);
    l.qualify(&x, 3, 13);
    l.qualify(&y, 4, 14);
    for (reference, stop, expected) in [(1, false, NEEDS_REVIEW), (2, true, AI_STOPPED)] {
        let id = l.queue(reference, 10_000);
        l.both(id, stop);
        l.find(id, &x, REVIEW);
        l.find(id, &y, REVIEW);
        l.settle(id, expected);
    }
}

#[test]
fn currency_mismatch_overrides_unanimous_allow_and_precedes_grace_expiry() {
    let l = Lab::new();
    let c = &l.c;
    let r = c.check_risk(&l.vendor, &l.payee, &10_000, &l.h(78));
    assert!(!r.allows && r.currency_mismatch);
    for reference in [1, 2] {
        let id = c.queue(
            &l.vendor,
            &l.h(reference),
            &l.payee,
            &10_000,
            &l.h(88),
            &l.h(78),
            &false,
            &l.h(89),
        );
        l.both(id, false);
        l.at(c.order(&id).end + if reference == 1 { 0 } else { 60 });
        assert_eq!(c.settle(&id), POLICY_HELD);
        assert!(c.order(&id).policy_blocked);
        assert!(c
            .try_assess(&id, &None, &0, &l.h(10), &l.h(50), &l.h(60), &l.split())
            .is_err());
        assert_eq!(c.policy().funds, 1_000_000);
        l.balanced();
    }
    assert_eq!(c.vendor(&l.vendor).unwrap().spent, 0);
    assert_eq!(l.token.balance(&l.payee), 0);
}

#[test]
fn paid_marker_independently_blocks_settlement_and_bounty() {
    let l = Lab::new();
    let id = l.queue(1, 10_000);
    l.both(id, true);
    l.e.as_contract(&l.c.address, || write(&l.e, &Key::Paid(l.h(1)), &7u32));
    l.settle(id, POLICY_HELD);
    assert!(l
        .c
        .try_assess(&id, &None, &0, &l.h(2), &l.h(50), &l.h(60), &l.split())
        .is_err());
}

#[test]
fn probation_snapshots_nonbinding_findings_then_promotes_specialists() {
    let l = Lab::configured(2, 5, 100);
    let c = &l.c;
    let a = c.guardian(&l.a).unwrap();
    assert_eq!((a.specialty, a.tier), (3, SHADOW));
    let first = l.queue(1, 10_000);
    let second = l.queue(2, 10_000);
    let pending = l.queue(3, 10_000);
    l.both(first, false);
    c.submit_findings_bundle(
        &second,
        &vec![
            &l.e,
            l.sign(second, &l.a, 1, 1, true),
            l.sign(second, &l.b, 2, 2, true),
        ],
    );
    l.find(pending, &l.a, REVIEW);
    l.find(pending, &l.b, STOP);
    for id in [first, second, pending] {
        let b = c.order(&id);
        assert_eq!((b.yes, b.no, b.review_votes, b.stop_weight), (0, 0, 0, 0));
        assert_eq!(b.high_conf_stop, 0);
        assert!(!b.no_diverse && !b.yes_diverse);
        assert!(!c.ballot(&id, &l.a).unwrap().counted_in_quorum);
        l.settle(id, INCONCLUSIVE);
    }
    for g in [&l.a, &l.b] {
        c.record_outcome(&first, g, &false);
        assert_eq!(c.guardian(g).unwrap().tier, SHADOW);
        c.record_outcome(&second, g, &true);
        let promoted = c.guardian(g).unwrap();
        assert_eq!(
            (
                promoted.tier,
                promoted.shadow_correct,
                promoted.shadow_total
            ),
            (ACTIVE, 2, 2)
        );
        assert_eq!(promoted.screening_owed, 10);
    }
    c.record_outcome(&pending, &l.a, &false);
    assert_eq!(c.guardian(&l.a).unwrap().shadow_total, 3);
    assert_eq!(c.order(&pending).review_votes, 0);
    l.qualify(&l.a, 1, 11);
    let refreshed = c.guardian(&l.a).unwrap();
    assert_eq!(
        (
            refreshed.tier,
            refreshed.shadow_correct,
            refreshed.screening_owed
        ),
        (ACTIVE, 2, 10)
    );
    l.process(4, 10_000, false);
}

#[test]
fn probation_requires_specificity_and_valid_specialty_mask() {
    let l = Lab::configured(1, 0, 0);
    let epoch = l.open();
    for specialty in [0, 32, 33] {
        assert!(l
            .c
            .try_commit_exam(
                &l.a,
                &l.h(1),
                &epoch,
                &l.h(1),
                &l.h(11),
                &specialty,
                &l.h(9)
            )
            .is_err());
    }
    for reference in 1..=2 {
        let id = l.queue(reference, 10_000);
        l.find(id, &l.a, if reference == 1 { STOP } else { ALLOW });
        l.settle(id, INCONCLUSIVE);
        l.c.record_outcome(&id, &l.a, &false);
    }
    let a = l.c.guardian(&l.a).unwrap();
    assert_eq!(
        (a.tier, a.shadow_correct, a.shadow_total, a.fp, a.tn),
        (SHADOW, 1, 2, 1, 1)
    );
}

#[test]
fn accurate_screenings_accumulate_across_orders_and_claim_once_without_auth() {
    let l = Lab::configured(0, 7, 20);
    let c = &l.c;
    let allow = l.process(1, 10_000, false);
    c.record_outcome(&allow, &l.a, &false);
    assert!(c.try_record_outcome(&allow, &l.b, &true).is_err());
    assert_eq!(
        (c.policy().screening_pool, c.policy().screening_locked),
        (13, 7)
    );
    l.balanced();
    let stop = l.process(2, 10_000, true);
    c.record_outcome(&stop, &l.a, &true);
    assert!(c.try_record_outcome(&stop, &l.b, &false).is_err());
    assert!(c.try_record_outcome(&stop, &l.a, &true).is_err());
    assert_eq!(c.guardian(&l.a).unwrap().screening_owed, 14);
    assert_eq!(c.guardian(&l.b).unwrap().screening_owed, 0);
    assert_eq!(
        (c.policy().screening_pool, c.policy().screening_locked),
        (6, 14)
    );
    let another = l.process(3, 10_000, false);
    c.record_outcome(&another, &l.b, &false);
    assert_eq!(c.guardian(&l.b).unwrap().tn, 1);
    assert!(c.try_claim_screening(&l.b).is_err());
    assert!(c.try_withdraw(&0, &0, &7).is_err());
    assert!(c.try_withdraw(&1, &1, &-1).is_err());
    assert!(c.try_fund(&1, &1, &-1).is_err());
    c.withdraw(&0, &0, &6);
    c.fund(&0, &0, &7);
    c.assess(&stop, &None, &0, &l.h(7), &l.h(50), &l.h(60), &l.split());
    l.queue(4, 10_000);
    // All six accounting buckets have funds at the same time.
    l.balanced();
    l.e.set_auths(&[]);
    assert_eq!(c.claim_screening(&l.a), 14);
    assert_eq!(l.token.balance(&l.a), 14);
    assert_eq!(c.guardian(&l.a).unwrap().screening_owed, 0);
    assert_eq!(
        (c.policy().screening_pool, c.policy().screening_locked),
        (7, 0)
    );
    assert!(c.try_claim_screening(&l.a).is_err());
    l.balanced();
    l.at(c.order(&stop).review);
    c.claim(&stop, &l.a);
    assert_eq!(c.guardian(&l.a).unwrap().screening_owed, 0);
    l.balanced();
}

#[test]
fn failed_screening_transfer_restores_locked_and_owed_balances() {
    let l = Lab::configured(0, 5, 5);
    let id = l.process(1, 10_000, false);
    l.c.record_outcome(&id, &l.a, &false);
    let asset = StellarAssetClient::new(&l.e, &l.c.policy().asset);
    asset.set_authorized(&l.a, &false);
    assert!(l.c.try_claim_screening(&l.a).is_err());
    assert_eq!(l.c.guardian(&l.a).unwrap().screening_owed, 5);
    assert_eq!(l.c.policy().screening_locked, 5);
    l.balanced();
    asset.set_authorized(&l.a, &true);
    assert_eq!(l.c.claim_screening(&l.a), 5);
    l.balanced();
}

fn weight(g: &Address, weight_bps: u32) -> ContributionWeight {
    ContributionWeight {
        guardian: g.clone(),
        weight_bps,
    }
}

#[test]
fn only_unique_binding_stops_can_receive_marginal_contributions() {
    let l = Lab::new();
    let c = &l.c;
    let other = Address::generate(&l.e);
    l.qualify(&other, 3, 13);
    let id = l.queue(1, 10_000);
    l.both(id, true);
    l.find(id, &other, ALLOW);
    l.settle(id, AI_STOPPED);
    c.adjudicate(&id, &true);
    for invalid in [
        weight(&other, 3000),
        weight(&l.a, 3000),
        weight(&l.b, 0),
        weight(&l.payee, 3000),
    ] {
        let bad = vec![&l.e, weight(&l.a, 7000), invalid];
        assert!(c
            .try_assess(&id, &None, &0, &l.h(5), &l.h(50), &l.h(60), &bad)
            .is_err());
        assert_eq!(c.ballot(&id, &l.a).unwrap().contrib_weight, 0);
        assert_eq!(c.order(&id).state, AI_STOPPED);
        assert_eq!(c.policy().locked, 0);
    }
    let weights = vec![&l.e, weight(&l.a, 7500), weight(&l.b, 2500)];
    assert_eq!(
        c.assess(&id, &None, &0, &l.h(5), &l.h(50), &l.h(60), &weights),
        500
    );
    assert_eq!(c.order(&id).stop_weight, 10_000);
    assert_eq!(c.ballot(&id, &l.a).unwrap().contrib_weight, 7500);
    l.at(c.order(&id).review);
    assert!(c.try_claim(&id, &other).is_err());
    assert_eq!(c.claim(&id, &l.b), 125);
    assert_eq!(c.claim(&id, &l.a), 375);
    assert_eq!(c.order(&id).paid, 500);
    assert_eq!(c.policy().locked, 0);
    l.balanced();
}

#[test]
fn omitted_stop_cannot_claim_using_quality_in_custom_distribution() {
    let l = Lab::new();
    let id = l.process(1, 10_000, true);
    l.c.adjudicate(&id, &true);
    l.c.assess(
        &id,
        &None,
        &0,
        &l.h(7),
        &l.h(50),
        &l.h(60),
        &vec![&l.e, weight(&l.b, 10_000)],
    );
    l.at(l.c.order(&id).review);
    assert!(l.c.try_claim(&id, &l.a).is_err());
    assert_eq!(l.c.claim(&id, &l.b), 500);
    l.balanced();
}

#[test]
fn promotion_cannot_turn_an_earlier_shadow_stop_into_a_bounty() {
    let l = Lab::configured(1, 0, 0);
    let shadow = Address::generate(&l.e);
    l.qualify(&shadow, 3, 13);
    let warmup = l.queue(1, 10_000);
    l.both(warmup, false);
    l.find(warmup, &shadow, ALLOW);
    l.settle(warmup, INCONCLUSIVE);
    for g in [&l.a, &l.b] {
        l.c.record_outcome(&warmup, g, &false);
    }
    let id = l.queue(2, 10_000);
    l.both(id, true);
    l.find(id, &shadow, STOP);
    l.c.record_outcome(&warmup, &shadow, &false);
    assert_eq!(l.c.guardian(&shadow).unwrap().tier, ACTIVE);
    assert_eq!(l.c.order(&id).no, 2);
    l.settle(id, AI_STOPPED);
    l.c.adjudicate(&id, &true);
    assert!(l
        .c
        .try_assess(
            &id,
            &None,
            &0,
            &l.h(2),
            &l.h(50),
            &l.h(60),
            &vec![&l.e, weight(&shadow, 10_000)]
        )
        .is_err());
    l.c.assess(&id, &None, &0, &l.h(2), &l.h(50), &l.h(60), &l.split());
    l.at(l.c.order(&id).review);
    assert!(l.c.try_claim(&id, &shadow).is_err());
    assert_eq!(l.c.claim(&id, &l.a), 250);
    assert_eq!(l.c.claim(&id, &l.b), 250);
    l.balanced();
}

#[test]
fn valid_signatures_cannot_bypass_finding_rules_or_partially_apply_a_bundle() {
    let l = Lab::new();
    let id = l.queue(1, 10_000);
    let review = l.sign_finding(id, &l.a, 1, 1, REVIEW, 2, 10_000, l.h(42));
    l.e.set_auths(&[]);
    for (decision, code, confidence, root) in [
        (ABSTAIN, 0, 1, 0),
        (STOP, 0, 9000, 1),
        (REVIEW, 2, 9000, 0),
        (ALLOW, 0, 10_001, 0),
        (4, 1, 0, 1),
    ] {
        let bad = l.sign_finding(id, &l.b, 2, 2, decision, code, confidence, l.h(root));
        assert!(l
            .c
            .try_submit_findings_bundle(&id, &vec![&l.e, review.clone(), bad])
            .is_err());
        assert!(l.c.ballot(&id, &l.a).is_none());
        assert_eq!(l.c.order(&id).review_votes, 0);
    }
    let abstain = l.sign_finding(id, &l.b, 2, 2, ABSTAIN, 0, 0, l.h(0));
    assert_eq!(
        l.c.submit_findings_bundle(&id, &vec![&l.e, review, abstain]),
        2
    );
    let b = l.c.order(&id);
    assert_eq!((b.yes, b.no, b.review_votes), (0, 0, 1));
    assert_eq!(l.c.ballot(&id, &l.b).unwrap().decision, ABSTAIN);
    l.settle(id, INCONCLUSIVE);
}

#[test]
fn implicit_and_explicit_adjudication_bind_every_guardian() {
    let l = Lab::configured(0, 7, 100);
    let c = &l.c;
    for (reference, label) in [(1, false), (2, true)] {
        let id = l.process(reference, 10_000, true);
        assert_eq!(c.order(&id).adjudicated_fraud, None);
        assert!(c.try_record_outcome(&id, &l.payee, &label).is_err());
        assert_eq!(c.order(&id).adjudicated_fraud, None);
        if label {
            c.adjudicate(&id, &label);
            assert!(c.try_record_outcome(&id, &l.a, &!label).is_err());
        }
        c.record_outcome(&id, &l.a, &label);
        assert_eq!(c.order(&id).adjudicated_fraud, Some(label));
        assert!(c.try_adjudicate(&id, &label).is_err());
        assert!(c.try_adjudicate(&id, &!label).is_err());
        assert!(c.try_record_outcome(&id, &l.b, &!label).is_err());
        assert!(!c.ballot(&id, &l.b).unwrap().graded);
        c.record_outcome(&id, &l.b, &label);
    }
    for g in [&l.a, &l.b] {
        let profile = c.guardian(g).unwrap();
        assert_eq!((profile.tp, profile.fp, profile.screening_owed), (1, 1, 7));
    }
    l.balanced();
}

#[test]
fn only_book_can_adjudicate_or_commit_no_reward_on_settled_orders() {
    let l = Lab::new();
    let c = &l.c;
    let id = l.queue(1, 10_000);
    assert!(c.try_adjudicate(&id, &true).is_err());
    c.cancel(&id);
    assert!(c.try_adjudicate(&id, &true).is_err());
    let id = l.process(2, 10_000, true);
    assert!(c.try_record_no_reward(&id, &l.h(60)).is_err());
    l.e.set_auths(&[]);
    assert!(c.try_adjudicate(&id, &true).is_err());
    l.e.mock_all_auths();
    c.adjudicate(&id, &true);
    l.e.set_auths(&[]);
    assert!(c.try_record_no_reward(&id, &l.h(60)).is_err());
    l.e.mock_all_auths();
    assert!(c.try_record_no_reward(&id, &l.h(0)).is_err());
    c.record_no_reward(&id, &l.h(60));
    assert!(c.try_record_no_reward(&id, &l.h(61)).is_err());
    assert!(c
        .try_assess(&id, &None, &0, &l.h(1), &l.h(50), &l.h(61), &l.split())
        .is_err());
    let b = c.order(&id);
    assert_eq!(b.contribution_hash, Some(l.h(60)));
    assert_eq!((b.reward_pool, b.loss_id, b.state), (0, None, AI_STOPPED));
    assert_eq!(l.loss(50), None);
    assert_eq!(c.policy().locked, 0);
    l.balanced();
}

#[test]
fn assessment_requires_confirmed_fraud_and_nonzero_commitments() {
    let l = Lab::new();
    let c = &l.c;
    let attempt = |id, evidence, loss, hash| {
        c.try_assess(
            &id,
            &None,
            &0,
            &l.h(evidence),
            &l.h(loss),
            &l.h(hash),
            &l.split(),
        )
    };
    let clean = l.process(1, 10_000, true);
    assert!(attempt(clean, 1, 50, 60).is_err());
    c.adjudicate(&clean, &false);
    assert!(attempt(clean, 1, 50, 60).is_err());
    c.record_no_reward(&clean, &l.h(61));
    let fraud = l.process(2, 10_000, true);
    c.adjudicate(&fraud, &true);
    for (evidence, loss, hash) in [(0, 50, 60), (1, 0, 60), (1, 50, 0)] {
        assert!(attempt(fraud, evidence, loss, hash).is_err());
        assert!(c.order(&fraud).contribution_hash.is_none());
        assert_eq!(l.loss(50), None);
    }
    assert_eq!(attempt(fraud, 1, 50, 60).unwrap().unwrap(), 500);
    assert!(c.try_record_no_reward(&fraud, &l.h(62)).is_err());
    assert!(attempt(fraud, 2, 51, 61).is_err());
    l.balanced();
}

fn check_baseline(l: &Lab) {
    let c = &l.c;
    assert!(c
        .try_queue(
            &l.vendor,
            &l.h(1),
            &l.payee,
            &10_000,
            &l.h(88),
            &l.h(77),
            &false,
            &l.h(0)
        )
        .is_err());
    assert_eq!((c.policy().next_order, c.policy().escrow), (0, 0));
    for (reference, blocked, amount, stop) in [
        (1, true, 10_000, true),
        (2, true, 10_000, false),
        (3, false, 12_501, true),
    ] {
        let id = c.queue(
            &l.vendor,
            &l.h(reference),
            &l.payee,
            &amount,
            &l.h(88),
            &l.h(77),
            &blocked,
            &l.h(89),
        );
        l.both(id, stop);
        l.settle(id, POLICY_HELD);
        let b = c.order(&id);
        assert!(b.policy_blocked);
        assert_eq!((b.baseline_blocked, b.baseline_hash), (blocked, l.h(89)));
        c.adjudicate(&id, &true);
        assert!(c
            .try_assess(&id, &None, &0, &l.h(1), &l.h(50), &l.h(60), &l.split())
            .is_err());
        c.record_no_reward(&id, &l.h(61));
    }
    assert_eq!(l.token.balance(&l.payee), 0);
    assert_eq!(c.vendor(&l.vendor).unwrap().spent, 0);
    assert_eq!(c.policy().locked, 0);
    l.balanced();
}

#[test]
fn baseline_and_vendor_policy_each_override_consensus() {
    check_baseline(&Lab::new());
}

#[test]
fn wasm_baseline_and_policy_holds_never_earn_rewards() {
    check_baseline(&Lab::deploy(0, 0, 0, true));
}

#[test]
fn invalid_weights_roll_back_both_locks_and_all_ballots() {
    let l = Lab::new();
    let c = &l.c;
    let prior = Some(l.process(1, 10_000, false));
    let id = l.process(2, 10_000, true);
    c.adjudicate(&id, &true);
    let attempt = |weights| c.try_assess(&id, &prior, &0, &l.h(1), &l.h(50), &l.h(60), &weights);
    for bad in [
        Vec::new(&l.e),
        vec![&l.e, weight(&l.a, 5000), weight(&l.b, 4999)],
        vec![&l.e, weight(&l.a, 5000), weight(&l.b, 5001)],
        vec![&l.e, weight(&l.a, 5000), weight(&l.a, 5000)],
        vec![&l.e, weight(&l.a, 10_000), weight(&l.b, 0)],
        vec![&l.e, weight(&l.a, 10_001)],
    ] {
        assert!(attempt(bad).is_err());
        assert_eq!(l.loss(50), None);
        assert_eq!(l.award(1), None);
        for g in [&l.a, &l.b] {
            assert_eq!(c.ballot(&id, g).unwrap().contrib_weight, 0);
        }
        let b = c.order(&id);
        assert_eq!(
            (b.loss_id, b.contribution_hash, b.state),
            (None, None, AI_STOPPED)
        );
        assert_eq!((c.policy().pool, c.policy().locked), (100_000, 0));
    }
    assert_eq!(attempt(l.split()).unwrap().unwrap(), 500);
    l.balanced();
}

#[test]
fn allocation_is_capped_at_sixteen_even_with_more_counted_stops() {
    let l = Lab::new();
    let id = l.queue(1, 10_000);
    let mut weights = Vec::new(&l.e);
    for seed in 1..=17 {
        let g = Address::generate(&l.e);
        l.qualify(&g, seed, seed);
        l.find(id, &g, STOP);
        weights.push_back(weight(&g, if seed == 17 { 400 } else { 600 }));
    }
    l.settle(id, AI_STOPPED);
    l.c.adjudicate(&id, &true);
    assert!(l
        .c
        .try_assess(&id, &None, &0, &l.h(1), &l.h(50), &l.h(60), &weights)
        .is_err());
    weights.pop_back();
    weights.set(0, weight(&weights.get(0).unwrap().guardian, 1000));
    assert_eq!(
        l.c.assess(&id, &None, &0, &l.h(1), &l.h(50), &l.h(60), &weights),
        500
    );
    l.balanced();
}

#[test]
fn renewal_cannot_change_model_family_or_specialty() {
    let l = Lab::new();
    let id = l.process(1, 10_000, false);
    l.c.record_outcome(&id, &l.a, &false);
    let original = l.c.guardian(&l.a).unwrap();
    for (model, family, specialty) in [(2, 11, 3), (1, 12, 3), (1, 11, 4)] {
        let epoch = l.open();
        l.commit_identity(epoch, &l.a, model, family, specialty, &TRUTH);
        l.advance();
        l.reveal(epoch);
        assert!(l
            .c
            .try_grade_exam(&l.a, &epoch, &l.bytes(&TRUTH), &l.h(42))
            .is_err());
        let g = l.c.guardian(&l.a).unwrap();
        assert_eq!((g.model, g.family, g.specialty), (l.h(1), l.h(11), 3));
        assert_eq!(
            (g.tn, g.tier, g.valid_until),
            (1, ACTIVE, original.valid_until)
        );
    }
    l.qualify(&l.a, 1, 11);
    let renewed = l.c.guardian(&l.a).unwrap();
    assert!(renewed.valid_until > original.valid_until);
    assert_eq!((renewed.tn, renewed.tier), (1, ACTIVE));
}

fn check_five_way_split(l: &Lab) {
    let c = &l.c;
    let id = l.queue(1, 10_000);
    let mut findings = Vec::new(&l.e);
    let mut weights = Vec::new(&l.e);
    for (seed, bps) in [(1, 3000), (2, 2500), (3, 2000), (4, 1500), (5, 1000)] {
        let g = match seed {
            1 => l.a.clone(),
            2 => l.b.clone(),
            _ => {
                let g = Address::generate(&l.e);
                l.qualify(&g, seed, seed + 10);
                g
            }
        };
        findings.push_back(l.sign(id, &g, seed, seed, true));
        weights.push_back(weight(&g, bps));
    }
    assert_eq!(c.submit_findings_bundle(&id, &findings), 5);
    assert_eq!(c.order(&id).no, 5);
    l.settle(id, AI_STOPPED);
    c.record_outcome(&id, &l.a, &true);
    assert!(c.try_record_outcome(&id, &l.b, &false).is_err());
    assert_eq!(
        c.assess(&id, &None, &0, &l.h(7), &l.h(50), &l.h(60), &weights),
        500
    );
    let b = c.order(&id);
    assert!(b.custom_weights);
    assert_eq!(b.stop_weight, 10_000);
    assert_eq!(
        (b.contribution_hash, b.loss_id),
        (Some(l.h(60)), Some(l.h(50)))
    );
    assert_eq!(l.loss(50), Some(AwardState::Reserved(id)));
    l.queue(2, 10_000);
    let p = c.policy();
    assert_eq!(
        (
            p.funds,
            p.pool,
            p.locked,
            p.escrow,
            p.screening_pool,
            p.screening_locked
        ),
        (990_000, 99_500, 500, 10_000, 95, 5)
    );
    l.balanced();
    l.at(b.review);
    l.e.set_auths(&[]);
    for entry in weights {
        let g = entry.guardian;
        let share = i128::from(entry.weight_bps) / 20;
        assert_eq!(c.claim(&id, &g), share);
        assert_eq!(l.loss(50), Some(AwardState::Finalized(id)));
        assert_eq!(c.guardian(&g).unwrap().tp, 1);
        assert_eq!(c.claim_screening(&g), 5);
        assert_eq!(l.token.balance(&g), share + 5);
        assert!(c.try_claim(&id, &g).is_err());
        l.balanced();
    }
    assert_eq!(c.order(&id).paid, 500);
    assert_eq!((c.policy().locked, c.policy().screening_locked), (0, 0));
}

#[test]
fn five_counted_stops_share_only_the_committed_allocation() {
    check_five_way_split(&Lab::configured(0, 5, 100));
}

#[test]
fn wasm_signed_five_way_split_preserves_all_six_pools() {
    check_five_way_split(&Lab::deploy(0, 5, 100, true));
}

#[test]
fn only_selected_active_stop_can_claim() {
    let l = Lab::configured(2, 0, 0);
    let c = &l.c;
    let mut active = vec![&l.e, l.a.clone(), l.b.clone()];
    for seed in 3..=5 {
        let g = Address::generate(&l.e);
        l.qualify(&g, seed, seed + 10);
        active.push_back(g);
    }
    for (reference, stop) in [(1, false), (2, true)] {
        let id = l.queue(reference, 10_000);
        for g in active.iter() {
            l.vote(id, &g, stop);
        }
        l.settle(id, INCONCLUSIVE);
        for g in active.iter() {
            c.record_outcome(&id, &g, &stop);
            assert_eq!(
                c.guardian(&g).unwrap().tier,
                if stop { ACTIVE } else { SHADOW }
            );
        }
    }
    let shadow = Address::generate(&l.e);
    l.qualify(&shadow, 6, 16);
    let id = l.queue(3, 10_000);
    l.both(id, true);
    l.find(id, &shadow, STOP);
    for (i, decision) in [(2, ALLOW), (3, REVIEW), (4, ABSTAIN)] {
        l.find(id, &active.get(i).unwrap(), decision);
    }
    l.settle(id, AI_STOPPED);
    c.adjudicate(&id, &true);
    assert_eq!(c.order(&id).no, 2);
    assert!(!c.ballot(&id, &shadow).unwrap().counted_in_quorum);
    for g in active
        .iter()
        .skip(2)
        .chain(core::iter::once(shadow.clone()))
    {
        assert!(c
            .try_assess(
                &id,
                &None,
                &0,
                &l.h(7),
                &l.h(50),
                &l.h(60),
                &vec![&l.e, weight(&g, 10_000)]
            )
            .is_err());
    }
    c.assess(
        &id,
        &None,
        &0,
        &l.h(7),
        &l.h(50),
        &l.h(60),
        &vec![&l.e, weight(&l.a, 10_000)],
    );
    l.at(c.order(&id).review);
    for g in active.iter().skip(1).chain(core::iter::once(shadow)) {
        assert!(c.try_claim(&id, &g).is_err());
        assert_eq!(l.token.balance(&g), 0);
        assert!(!c.ballot(&id, &g).unwrap().claimed);
    }
    assert_eq!(c.claim(&id, &l.a), 500);
    l.balanced();
}

fn check_loss_replay(l: &Lab, with_prior: bool) {
    let c = &l.c;
    let prior = Some(l.process(1, 10_000, false));
    let other = Some(l.process(2, 10_000, false));
    let first = l.process(3, 10_000, true);
    let replay = l.process(4, 10_000, true);
    for id in [first, replay] {
        c.adjudicate(&id, &true);
    }
    let original = if with_prior { prior } else { None };
    c.assess(
        &first,
        &original,
        &0,
        &l.h(7),
        &l.h(50),
        &l.h(60),
        &l.split(),
    );
    let rejected = || {
        for p in [None, prior, other] {
            assert!(c
                .try_assess(&replay, &p, &0, &l.h(8), &l.h(50), &l.h(61), &l.split())
                .is_err());
        }
        assert_eq!(l.award(2), None);
        assert!(c.order(&replay).loss_id.is_none());
        if with_prior {
            assert!(c
                .try_assess(&replay, &prior, &0, &l.h(8), &l.h(51), &l.h(61), &l.split())
                .is_err());
            assert_eq!(l.loss(51), None);
        }
        l.balanced();
    };
    rejected();
    l.at(c.order(&first).review);
    let asset = StellarAssetClient::new(&l.e, &c.policy().asset);
    asset.set_authorized(&l.a, &false);
    assert!(c.try_claim(&first, &l.a).is_err());
    assert_eq!(l.loss(50), Some(AwardState::Reserved(first)));
    assert_eq!(l.award(1), original.map(|_| AwardState::Reserved(first)));
    assert!(!c.ballot(&first, &l.a).unwrap().graded);
    assert_eq!(c.order(&first).paid, 0);
    asset.set_authorized(&l.a, &true);
    assert_eq!(c.claim(&first, &l.a), 250);
    rejected();
    l.at(c.order(&first).claim_until + 1);
    assert_eq!(c.reclaim_expired(&first), 250);
    assert_eq!(l.loss(50), Some(AwardState::Finalized(first)));
    assert_eq!(l.award(1), original.map(|_| AwardState::Finalized(first)));
    rejected();
    assert_eq!(
        c.assess(&replay, &other, &0, &l.h(8), &l.h(51), &l.h(61), &l.split()),
        500
    );
    l.balanced();
}

#[test]
fn loss_lock_is_independent_of_optional_prior_before_and_after_claim() {
    for with_prior in [false, true] {
        check_loss_replay(&Lab::new(), with_prior);
    }
}

#[test]
fn wasm_failed_transfer_and_partial_reclaim_preserve_both_locks() {
    check_loss_replay(&Lab::deploy(0, 0, 0, true), true);
}

#[test]
fn loss_without_prior_reusable_only_after_veto_or_unclaimed_expiry() {
    let l = Lab::new();
    let c = &l.c;
    for reference in 1..=3 {
        let id = l.process(reference, 10_000, true);
        c.adjudicate(&id, &true);
        c.assess(&id, &None, &0, &l.h(7), &l.h(50), &l.h(60), &l.split());
        assert_eq!(l.loss(50), Some(AwardState::Reserved(id)));
        if reference == 1 {
            c.veto(&id);
        } else if reference == 2 {
            l.at(c.order(&id).claim_until + 1);
            assert_eq!(c.reclaim_expired(&id), 500);
        } else {
            l.at(c.order(&id).review);
            assert_eq!(c.claim(&id, &l.b), 250);
            assert_eq!(l.loss(50), Some(AwardState::Finalized(id)));
            l.balanced();
            break;
        }
        assert_eq!(l.loss(50), None);
        assert_eq!(c.order(&id).contribution_hash, Some(l.h(60)));
        l.balanced();
    }
}

#[test]
fn specialty_mask_survives_commit_and_grade_for_every_guardian() {
    let l = Lab::new();
    for mask in [1, 2, 4, 8, 16, 31] {
        let g = Address::generate(&l.e);
        let epoch = l.open();
        l.commit_identity(epoch, &g, 9, 10, mask, &TRUTH);
        l.advance();
        l.reveal(epoch);
        let guardian = l.c.grade_exam(&g, &epoch, &l.bytes(&TRUTH), &l.h(42));
        assert_eq!(guardian.specialty, mask);
    }
}

#[test]
fn lone_stop_threshold_applies_even_against_four_allows() {
    for wasm in [false, true] {
        let l = Lab::deploy(0, 0, 0, wasm);
        let mut others = vec![&l.e, l.b.clone()];
        for seed in 3..=5 {
            let g = Address::generate(&l.e);
            l.qualify(&g, seed, seed + 10);
            others.push_back(g);
        }
        for (reference, confidence, state) in [(1, 7999, PAID), (2, 8000, NEEDS_REVIEW)] {
            let id = l.queue(reference, 10_000);
            for g in others.iter() {
                l.find(id, &g, ALLOW);
            }
            let stop = l.sign_finding(id, &l.a, 1, 1, STOP, 4, confidence, l.h(8));
            l.c.submit_findings_bundle(&id, &vec![&l.e, stop]);
            l.settle(id, state);
            let b = l.c.order(&id);
            assert_eq!(
                (b.no, b.yes, b.high_conf_stop),
                (1, 4, u32::from(confidence >= 8000))
            );
            assert_eq!(l.token.balance(&l.payee), 10_000);
            assert_eq!(l.c.vendor(&l.vendor).unwrap().spent, 10_000);
            assert_eq!((l.c.policy().funds, l.c.policy().escrow), (990_000, 0));
        }
    }
}

#[test]
fn lone_guardian_can_claim_only_after_confirmed_fraud_and_veto_window() {
    for wasm in [false, true] {
        let l = Lab::deploy_with_rate(0, 0, 0, wasm, 300);
        let c = &l.c;
        let id = l.queue(1, 10_000);
        l.find(id, &l.a, STOP);
        l.settle(id, NEEDS_REVIEW);
        let b = c.order(&id);
        assert_eq!((b.no, b.high_conf_stop, b.review), (1, 1, b.settled + 3600));
        assert_eq!(
            (c.policy().funds, l.token.balance(&l.payee)),
            (1_000_000, 0)
        );
        let weights = vec![&l.e, weight(&l.a, 10_000)];
        let assess = |loss, contribution, weights: &Vec<ContributionWeight>| {
            c.try_assess(
                &id,
                &None,
                &0,
                &l.h(2),
                &l.h(loss),
                &l.h(contribution),
                weights,
            )
        };
        assert!(assess(50, 60, &weights).is_err());
        c.adjudicate(&id, &true);
        assert!(assess(0, 60, &weights).is_err());
        assert!(assess(50, 0, &weights).is_err());
        assert!(assess(50, 60, &vec![&l.e, weight(&l.a, 9999)]).is_err());
        assert!(assess(50, 60, &vec![&l.e, weight(&l.b, 10_000)]).is_err());
        l.at(b.review - 1);
        assert_eq!(
            c.assess(&id, &None, &0, &l.h(2), &l.h(50), &l.h(60), &weights),
            300
        );
        assert!(c.try_claim(&id, &l.a).is_err());
        l.at(c.order(&id).review);
        assert_eq!(c.claim(&id, &l.a), 300);
        assert_eq!(l.token.balance(&l.a), 300);
        assert!(c.try_claim(&id, &l.a).is_err());
        l.balanced();
    }
}

#[test]
fn review_without_stop_or_fraud_or_time_remaining_cannot_reserve() {
    let l = Lab::new();
    for (reference, stop, fraud, expired) in [
        (1, false, true, false),
        (2, true, false, false),
        (3, true, true, true),
    ] {
        let id = l.queue(reference, 10_000);
        l.find(id, &l.a, if stop { STOP } else { REVIEW });
        l.find(id, &l.b, REVIEW);
        l.settle(id, NEEDS_REVIEW);
        l.c.adjudicate(&id, &fraud);
        if expired {
            l.at(l.c.order(&id).review);
        }
        assert!(l
            .c
            .try_assess(
                &id,
                &None,
                &0,
                &l.h(2),
                &l.h(50),
                &l.h(60),
                &vec![&l.e, weight(&l.a, 10_000)]
            )
            .is_err());
        assert_eq!(l.loss(50), None);
        assert_eq!(l.c.policy().locked, 0);
    }
}

#[test]
fn policy_and_grace_take_priority_over_an_isolated_stop() {
    let l = Lab::new();
    for (reference, paused, state) in [(1, true, POLICY_HELD), (2, false, INCONCLUSIVE)] {
        let id = l.queue(reference, 10_000);
        l.find(id, &l.a, STOP);
        l.c.set_paused(&paused);
        l.at(l.c.order(&id).end + 60);
        assert_eq!(l.c.settle(&id), state);
        assert_eq!(l.c.order(&id).review, 0);
        l.c.set_paused(&false);
        l.balanced();
    }
}

#[test]
fn partial_overcharge_rewards_three_percent_of_only_the_excess() {
    let l = Lab::deploy_with_rate(0, 0, 0, true, 300);
    let c = &l.c;
    c.register_vendor(
        &l.h(30),
        &l.payee,
        &Vec::from_array(&l.e, [105_000; 9]),
        &120_000,
        &200_000,
        &l.h(77),
    );
    let id = c.queue(
        &l.h(30),
        &l.h(1),
        &l.payee,
        &112_000,
        &l.h(88),
        &l.h(77),
        &false,
        &l.h(89),
    );
    l.both(id, true);
    l.settle(id, AI_STOPPED);
    c.adjudicate(&id, &true);
    assert_eq!(
        c.assess(
            &id,
            &None,
            &105_000,
            &l.h(2),
            &l.h(50),
            &l.h(60),
            &l.split()
        ),
        210
    );
    assert_eq!(c.order(&id).loss, 7_000);
    l.at(c.order(&id).review);
    assert_eq!(c.claim(&id, &l.a) + c.claim(&id, &l.b), 210);
    l.balanced();
}
