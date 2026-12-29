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
    c: GuardiansV13Client<'static>,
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
            500u32.into_val(&e),
            600i128.into_val(&e),
            2u32.into_val(&e),
            true.into_val(&e),
            false.into_val(&e),
            shadow_min_correct.into_val(&e),
            screening_fee.into_val(&e),
        ];
        let id = e.register(GuardiansV13, args);
        let c = GuardiansV13Client::new(&e, &id);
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
        let pk = SigningKey::from_bytes(&[seed; 32])
            .verifying_key()
            .to_bytes();
        let payload = (
            self.c.address.clone(),
            g.clone(),
            id,
            self.h(seed),
            self.h(family),
            3u32,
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
            &3,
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
fn paid_then_semantic_duplicate_uses_snapshot_weights() {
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
    assert_eq!(
        c.assess(&id, &Some(original), &1_000, &l.h(7), &Vec::new(&l.e)),
        500
    );
    assert_eq!(l.award(1), Some(AwardState::Reserved(id)));
    assert!(c.try_claim(&id, &l.a).is_err());
    l.at(c.order(&id).review);
    assert!(c.try_veto(&id).is_err());
    assert_eq!(c.claim(&id, &l.a), 500 * 5714 / 10714);
    assert_eq!(l.award(1), Some(AwardState::Finalized(id)));
    assert_eq!(c.claim(&id, &l.b), 500 * 5000 / 10714);
    assert_eq!(l.token.balance(&l.a), 266);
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
    let changed = c.queue(&l.vendor, &l.h(2), &l.a, &10_000, &l.h(88), &l.h(77));
    for id in [spike, changed] {
        l.both(id, false);
    }
    for id in [spike, changed] {
        l.settle(id, POLICY_HELD);
        assert!(c.order(&id).policy_blocked);
        assert!(c
            .try_assess(&id, &None, &0, &l.h(90), &Vec::new(&l.e))
            .is_err());
    }
    assert_eq!(c.vendor(&l.vendor).unwrap().spent, 0);
    assert_eq!(l.token.balance(&l.payee), 0);
    assert!(c
        .try_queue(&l.vendor, &l.h(1), &l.payee, &100, &l.h(88), &l.h(77))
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
    let queue = |r| c.queue(&other, &l.h(r), &l.payee, &10_000, &l.h(88), &l.h(77));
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
        .try_queue(&l.vendor, &l.h(1), &l.payee, &10_000, &l.h(88), &l.h(77))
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
    for (r, stop) in [(1, false), (2, true)] {
        let id = l.queue(r, 10_000);
        l.vote(id, &l.a, stop);
        l.vote(id, &extra, stop);
        l.vote(id, &l.b, !stop);
        l.settle(id, if stop { NEEDS_REVIEW } else { INCONCLUSIVE });
    }
    let id = l.queue(3, 10_000);
    l.vote(id, &l.a, true);
    l.vote(id, &l.b, false);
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
    l.qualify(&l.a, 5, 15);
    assert_eq!(c.guardian(&l.a).unwrap().fp, 4);
    let id = l.queue(5, 10_000);
    assert!(c
        .try_submit_finding(&id, &l.a, &l.h(5), &l.h(5), &STOP, &1, &9500, &l.h(91))
        .is_err());
    assert!(c
        .try_submit_findings_bundle(&id, &vec![&l.e, l.sign(id, &l.a, 5, 5, true)])
        .is_err());
    assert_eq!(compute_quality_bps(0, u32::MAX, 0, u32::MAX), 100);
}

#[test]
fn book_grades_both_sides_and_claim_does_not_double_grade() {
    let l = Lab::new();
    let c = &l.c;
    let first = l.process(1, 10_000, false);
    c.record_outcome(&first, &l.a, &true);
    c.record_outcome(&first, &l.b, &false);
    let id = l.process(2, 10_000, true);
    c.record_outcome(&id, &l.a, &true);
    c.record_outcome(&id, &l.b, &false);
    c.assess(&id, &None, &0, &l.h(12), &Vec::new(&l.e));
    l.at(c.order(&id).review);
    c.claim(&id, &l.a);
    let a = c.guardian(&l.a).unwrap();
    let b = c.guardian(&l.b).unwrap();
    assert_eq!((a.tp, a.fn_count, b.tn, b.fp), (1, 1, 1, 1));
    l.balanced();
}

#[test]
fn veto_releases_prior_then_corrected_split_is_finalized_once() {
    let l = Lab::new();
    let c = &l.c;
    let prior = Some(l.process(1, 10_000, false));
    let hold = l.process(2, 9_900, true);
    let corrected = l.process(3, 5_000, true);
    assert_eq!(c.assess(&hold, &prior, &100, &l.h(1), &Vec::new(&l.e)), 490);
    assert!(c
        .try_assess(&corrected, &prior, &0, &l.h(2), &Vec::new(&l.e))
        .is_err());
    c.veto(&hold);
    assert!(c.order(&hold).vetoed);
    assert_eq!(c.order(&hold).reward_pool, 0);
    assert_eq!(l.award(1), None);
    assert_eq!((c.policy().locked, c.policy().pool), (0, 100_000));
    assert_eq!(
        c.assess(&corrected, &prior, &0, &l.h(2), &Vec::new(&l.e)),
        250
    );
    l.at(c.order(&corrected).review);
    assert!(c.try_claim(&hold, &l.a).is_err());
    assert_eq!(c.claim(&corrected, &l.a), 125);
    let replay = l.process(4, 5_000, true);
    assert!(c
        .try_assess(&replay, &prior, &0, &l.h(3), &Vec::new(&l.e))
        .is_err());
    l.balanced();
}

#[test]
fn bec_without_prior_checks_evidence_loss_and_review_deadline() {
    let l = Lab::new();
    let c = &l.c;
    let id = l.process(1, 12_500, true);
    assert!(c
        .try_assess(&id, &None, &0, &l.h(0), &Vec::new(&l.e))
        .is_err());
    for bad in [-1, 12_500, 12_499] {
        assert!(c
            .try_assess(&id, &None, &bad, &l.h(2), &Vec::new(&l.e))
            .is_err());
    }
    assert_eq!(c.assess(&id, &None, &0, &l.h(2), &Vec::new(&l.e)), 600);
    let b = c.order(&id);
    assert_eq!(b.loss, 12_500);
    assert_eq!(b.prior, None);
    assert_eq!(b.review, b.settled + 40);
    assert_eq!(b.claim_until, b.review + 120);
    let late = l.process(2, 10_000, true);
    l.at(c.order(&late).review);
    assert!(c
        .try_assess(&late, &None, &0, &l.h(2), &Vec::new(&l.e))
        .is_err());
    l.balanced();
}

#[test]
fn reclaim_sweeps_unclaimed_shares_and_rounding_dust() {
    let l = Lab::new();
    let c = &l.c;
    for i in 1..=2 {
        let id = l.process(i, 10_020, true);
        assert_eq!(c.assess(&id, &None, &0, &l.h(2), &Vec::new(&l.e)), 501);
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
        // Equalize the next vote weights after the first unclaimed share.
        if i == 1 {
            c.record_outcome(&id, &l.b, &true);
        }
    }
    assert_eq!(c.policy().pool, 99_250);
}

#[test]
fn expiry_releases_only_entirely_unclaimed_awards() {
    let l = Lab::new();
    let c = &l.c;
    let prior = Some(l.process(1, 10_000, false));
    let expired = l.process(2, 10_000, true);
    c.assess(&expired, &prior, &0, &l.h(2), &Vec::new(&l.e));
    assert_eq!(l.award(1), Some(AwardState::Reserved(expired)));
    l.at(c.order(&expired).claim_until + 1);
    assert_eq!(c.reclaim_expired(&expired), 500);
    let b = c.order(&expired);
    assert_eq!((b.paid, b.reclaimed), (0, 500));
    assert_eq!((c.policy().locked, c.policy().pool), (0, 100_000));
    assert_eq!(l.award(1), None);

    let next = l.process(3, 10_000, true);
    assert_eq!(c.assess(&next, &prior, &0, &l.h(3), &Vec::new(&l.e)), 500);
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
    let replay = l.process(4, 10_000, true);
    assert!(c
        .try_assess(&replay, &prior, &0, &l.h(4), &Vec::new(&l.e))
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
        .try_queue(&l.vendor, &l.h(1), &l.payee, &1, &l.h(9), &l.h(77))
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
        .try_assess(&hold, &None, &0, &l.h(7), &Vec::new(&l.e))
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
        .try_queue(&l.vendor, &l.h(2), &l.payee, &1, &l.h(2), &l.h(77))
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
            (0, 0, 1_000_000)
        );
        assert!(l
            .c
            .try_assess(&id, &None, &0, &l.h(2), &Vec::new(&l.e))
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
        );
        l.both(id, false);
        l.at(c.order(&id).end + if reference == 1 { 0 } else { 60 });
        assert_eq!(c.settle(&id), POLICY_HELD);
        assert!(c.order(&id).policy_blocked);
        assert!(c
            .try_assess(&id, &None, &0, &l.h(10), &Vec::new(&l.e))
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
        .try_assess(&id, &None, &0, &l.h(2), &Vec::new(&l.e))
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
    l.qualify(&l.a, 5, 15);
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
    for specialty in [0, 16, 17] {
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
    c.record_outcome(&allow, &l.b, &true);
    assert_eq!(
        (c.policy().screening_pool, c.policy().screening_locked),
        (13, 7)
    );
    l.balanced();
    let stop = l.process(2, 10_000, true);
    c.record_outcome(&stop, &l.a, &true);
    c.record_outcome(&stop, &l.b, &false);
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
    c.assess(&stop, &None, &0, &l.h(7), &Vec::new(&l.e));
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
    for invalid in [
        weight(&other, 1),
        weight(&l.a, 2),
        weight(&l.b, 0),
        weight(&l.payee, 1),
    ] {
        let bad = vec![&l.e, weight(&l.a, 7000), invalid];
        assert!(c.try_assess(&id, &None, &0, &l.h(5), &bad).is_err());
        assert_eq!(c.ballot(&id, &l.a).unwrap().contrib_weight, 0);
        assert_eq!(c.order(&id).state, AI_STOPPED);
        assert_eq!(c.policy().locked, 0);
    }
    let weights = vec![&l.e, weight(&l.a, 6000), weight(&l.b, 2000)];
    assert_eq!(c.assess(&id, &None, &0, &l.h(5), &weights), 500);
    assert_eq!(c.order(&id).stop_weight, 8000);
    assert_eq!(c.ballot(&id, &l.a).unwrap().contrib_weight, 6000);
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
    l.c.assess(&id, &None, &0, &l.h(7), &vec![&l.e, weight(&l.b, 1)]);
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
    assert!(l
        .c
        .try_assess(&id, &None, &0, &l.h(2), &vec![&l.e, weight(&shadow, 1)])
        .is_err());
    l.c.assess(&id, &None, &0, &l.h(2), &Vec::new(&l.e));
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
