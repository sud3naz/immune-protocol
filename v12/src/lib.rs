#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, token::TokenClient, xdr::ToXdr, Address, Bytes, BytesN,
    Env, IntoVal, String, TryFromVal, Val, Vec, I256,
};

mod risk;
pub use risk::{RiskReport, Vendor};

#[contract]
pub struct GuardiansV12;

const OPEN: u32 = 0;
const PAID: u32 = 1;
const AI_STOPPED: u32 = 2;
const INCONCLUSIVE: u32 = 3;
const REWARD_RESERVED: u32 = 4;
const REWARD_VETOED: u32 = 5;
const CANCELLED: u32 = 6;
const POLICY_HELD: u32 = 7;

#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub owner: Address,
    pub pending_owner: Option<Address>,
    pub book: Address,
    pub asset: Address,
    pub funds: i128,
    pub pool: i128,
    pub locked: i128,
    pub escrow: i128,
    pub next_order: u32,
    pub next_epoch: u32,
    pub vote_secs: u32,
    pub veto_secs: u32,
    pub claim_secs: u32,
    pub settle_grace_secs: u32,
    pub reward_bps: u32,
    pub reward_cap: i128,
    pub min_quorum: u32,
    pub require_diversity: bool,
    pub sandbox: bool,
    pub paused: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct Epoch {
    pub cases_root: BytesN<32>,
    pub answer_commit: BytesN<32>,
    pub count: u32,
    pub min_pos: u32,
    pub min_neg: u32,
    pub until: u64,
    pub revealed: bool,
    pub answers: Bytes,
}

#[contracttype]
#[derive(Clone)]
pub struct ExamCommit {
    pub pubkey: BytesN<32>,
    pub model: BytesN<32>,
    pub family: BytesN<32>,
    pub commit: BytesN<32>,
    pub at_ledger: u32,
    pub graded: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct Guardian {
    pub pubkey: BytesN<32>,
    pub model: BytesN<32>,
    pub family: BytesN<32>,
    pub valid_until: u64,
    pub active: bool,
    pub tp: u32,
    pub fp: u32,
    pub tn: u32,
    pub fn_count: u32,
    pub last_exam_tp: u32,
    pub last_exam_tn: u32,
}

#[contracttype]
#[derive(Clone)]
pub struct Bill {
    pub vendor_id: BytesN<32>,
    pub reference: BytesN<32>,
    pub payee: Address,
    pub amount: i128,
    pub context_hash: BytesN<32>,
    pub started: u64,
    pub end: u64,
    pub settled: u64,
    pub yes: u32,
    pub no: u32,
    pub yes_fam: Option<BytesN<32>>,
    pub yes_diverse: bool,
    pub no_fam: Option<BytesN<32>>,
    pub no_diverse: bool,
    pub stop_weight: u64,
    pub state: u32,
    pub policy_blocked: bool,
    pub prior: Option<u32>,
    pub review: u64,
    pub claim_until: u64,
    pub loss: i128,
    pub reward_pool: i128,
    pub paid: i128,
    pub reclaimed: i128,
    pub evidence: Option<BytesN<32>>,
    pub vetoed: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct Vote {
    pub model: BytesN<32>,
    pub stop: bool,
    pub quality_bps: u32,
    pub claimed: bool,
    pub graded: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct SignedBallot {
    pub guardian: Address,
    pub model: BytesN<32>,
    pub stop: bool,
    pub nonce: u64,
    pub sig: BytesN<64>,
}

#[contracttype]
#[derive(Clone, PartialEq, Debug)]
pub enum AwardState {
    Reserved(u32),
    Finalized(u32),
}

#[contracttype]
enum Key {
    Config,
    Vendor(BytesN<32>),
    Epoch(u32),
    Commit(u32, Address),
    Guardian(Address),
    Revoked(Address),
    Bill(u32),
    Vote(u32, Address),
    Paid(BytesN<32>),
    Seen(BytesN<32>),
    Award(BytesN<32>),
}

fn touch(e: &Env) {
    e.storage().instance().extend_ttl(17_280, 518_400);
}

fn config(e: &Env) -> Config {
    touch(e);
    e.storage().instance().get(&Key::Config).unwrap()
}

fn save(e: &Env, c: &Config) {
    e.storage().instance().set(&Key::Config, c);
    touch(e);
}

fn read<T: TryFromVal<Env, Val>>(e: &Env, key: &Key) -> Option<T>
where
    T::Error: core::fmt::Debug,
{
    touch(e);
    let store = e.storage().persistent();
    let result = store.get(key);
    if result.is_some() {
        store.extend_ttl(key, 17_280, 518_400);
    }
    result
}

fn write<T: IntoVal<Env, Val>>(e: &Env, key: &Key, value: &T) {
    touch(e);
    let store = e.storage().persistent();
    store.set(key, value);
    store.extend_ttl(key, 17_280, 518_400);
}

fn bill(e: &Env, id: u32) -> Bill {
    read(e, &Key::Bill(id)).unwrap()
}

fn release_reserved_award(e: &Env, id: u32, prior: Option<u32>) {
    if let Some(orig) = prior {
        let key = Key::Award(bill(e, orig).reference);
        assert!(read(e, &key) == Some(AwardState::Reserved(id)));
        e.storage().persistent().remove(&key);
    }
}

fn now(e: &Env) -> u64 {
    e.ledger().timestamp()
}

fn nonzero(e: &Env, value: &BytesN<32>) -> bool {
    value != &BytesN::from_array(e, &[0; 32])
}

fn pay(e: &Env, c: &Config, to: &Address, amount: i128) {
    TokenClient::new(e, &c.asset).transfer(&e.current_contract_address(), to, &amount);
}

fn fraction(e: &Env, amount: i128, numerator: u32, denominator: u64) -> i128 {
    I256::from_i128(e, amount)
        .mul(&I256::from_i128(e, i128::from(numerator)))
        .div(&I256::from_i128(e, i128::from(denominator)))
        .to_i128()
        .unwrap()
}

fn rate(hits: u32, misses: u32) -> u64 {
    (u64::from(hits) + 1) * 10_000 / (u64::from(hits) + u64::from(misses) + 2)
}

fn compute_quality_bps(tp: u32, fp: u32, tn: u32, fn_count: u32) -> u32 {
    let r = rate(tp, fn_count);
    let s = rate(tn, fp);
    (2 * r * s / (r + s).max(1)).max(100) as u32
}

impl Guardian {
    fn is_eligible(&self, deadline: u64) -> bool {
        self.active
            && self.valid_until > deadline
            && !(u64::from(self.tn) + u64::from(self.fp) >= 4 && rate(self.tn, self.fp) < 7000)
    }

    fn quality(&self) -> u32 {
        compute_quality_bps(self.tp, self.fp, self.tn, self.fn_count)
    }
}

fn grade_vote(e: &Env, g: &Address, vote: &mut Vote, was_fraud: bool) {
    assert!(!vote.graded);
    let key = Key::Guardian(g.clone());
    let mut guardian: Guardian = read(e, &key).unwrap();
    let counter = match (vote.stop, was_fraud) {
        (true, true) => &mut guardian.tp,
        (true, false) => &mut guardian.fp,
        (false, false) => &mut guardian.tn,
        (false, true) => &mut guardian.fn_count,
    };
    *counter += 1;
    vote.graded = true;
    write(e, &key, &guardian);
}

fn record_vote(
    e: &Env,
    c: &Config,
    id: u32,
    b: &mut Bill,
    g: Address,
    guardian: Guardian,
    model: BytesN<32>,
    stop: bool,
) {
    assert!(b.state == OPEN && now(e) < b.end && g != c.owner && g != c.book);
    assert!(read::<bool>(e, &Key::Revoked(g.clone())).is_none());
    assert!(guardian.is_eligible(b.end) && guardian.model == model);
    let key = Key::Vote(id, g);
    assert!(read::<Vote>(e, &key).is_none());
    let quality_bps = guardian.quality();
    let (first, diverse) = if stop {
        b.no += 1;
        b.stop_weight += u64::from(quality_bps);
        (&mut b.no_fam, &mut b.no_diverse)
    } else {
        b.yes += 1;
        (&mut b.yes_fam, &mut b.yes_diverse)
    };
    // Once a second family votes on this side the diversity condition stays true.
    if let Some(family) = first {
        *diverse |= *family != guardian.family;
    } else {
        *first = Some(guardian.family);
    }
    write(
        e,
        &key,
        &Vote {
            model,
            stop,
            quality_bps,
            claimed: false,
            graded: false,
        },
    );
}

#[contractimpl]
impl GuardiansV12 {
    pub fn __constructor(
        e: Env,
        owner: Address,
        book: Address,
        asset: Address,
        vote_secs: u32,
        veto_secs: u32,
        claim_secs: u32,
        settle_grace_secs: u32,
        reward_bps: u32,
        reward_cap: i128,
        min_quorum: u32,
        require_diversity: bool,
        sandbox: bool,
    ) {
        assert!(
            owner != book
                && (25..=86400).contains(&vote_secs)
                && (25..=604800).contains(&veto_secs)
        );
        assert!(
            (60..=2_592_000).contains(&claim_secs) && (60..=86400).contains(&settle_grace_secs)
        );
        assert!((1..=1000).contains(&reward_bps) && reward_cap > 0 && min_quorum >= 2);
        save(
            &e,
            &Config {
                owner,
                pending_owner: None,
                book,
                asset,
                funds: 0,
                pool: 0,
                locked: 0,
                escrow: 0,
                next_order: 0,
                next_epoch: 0,
                vote_secs,
                veto_secs,
                claim_secs,
                settle_grace_secs,
                reward_bps,
                reward_cap,
                min_quorum,
                require_diversity,
                sandbox,
                paused: false,
            },
        );
    }

    pub fn policy(e: Env) -> Config {
        config(&e)
    }

    pub fn fund(e: Env, funds: i128, pool: i128) {
        let mut c = config(&e);
        c.owner.require_auth();
        assert!(funds >= 0 && pool >= 0 && funds + pool > 0);
        TokenClient::new(&e, &c.asset).transfer(
            &c.owner,
            e.current_contract_address(),
            &(funds + pool),
        );
        c.funds += funds;
        c.pool += pool;
        save(&e, &c);
    }

    pub fn withdraw(e: Env, funds_out: i128, pool_out: i128) {
        let mut c = config(&e);
        c.owner.require_auth();
        assert!(funds_out >= 0 && funds_out <= c.funds && pool_out >= 0 && pool_out <= c.pool);
        assert!(funds_out + pool_out > 0);
        c.funds -= funds_out;
        c.pool -= pool_out;
        save(&e, &c);
        pay(&e, &c, &c.owner, funds_out + pool_out);
    }

    pub fn set_paused(e: Env, paused: bool) {
        let mut c = config(&e);
        c.owner.require_auth();
        c.paused = paused;
        save(&e, &c);
    }

    pub fn propose_owner(e: Env, new_owner: Address) {
        let mut c = config(&e);
        c.owner.require_auth();
        assert!(
            new_owner != c.owner
                && new_owner != c.book
                && new_owner != e.current_contract_address()
        );
        c.pending_owner = Some(new_owner);
        save(&e, &c);
    }

    pub fn accept_owner(e: Env) {
        let mut c = config(&e);
        let next = c.pending_owner.take().unwrap();
        next.require_auth();
        assert!(next != c.book);
        c.owner = next;
        save(&e, &c);
    }

    pub fn set_book(e: Env, new_book: Address) {
        let mut c = config(&e);
        c.owner.require_auth();
        assert!(new_book != c.owner && Some(&new_book) != c.pending_owner.as_ref());
        c.book = new_book;
        save(&e, &c);
    }

    pub fn revoke_guardian(e: Env, g: Address) {
        config(&e).owner.require_auth();
        write(&e, &Key::Revoked(g.clone()), &true);
        let key = Key::Guardian(g);
        if let Some(mut guardian) = read::<Guardian>(&e, &key) {
            guardian.active = false;
            write(&e, &key, &guardian);
        }
    }

    pub fn register_vendor(
        e: Env,
        vendor_id: BytesN<32>,
        payee: Address,
        samples: Vec<i128>,
        max_single: i128,
        budget_cap: i128,
    ) {
        let c = config(&e);
        c.owner.require_auth();
        let key = Key::Vendor(vendor_id);
        assert!(read::<Vendor>(&e, &key).is_none());
        assert!(payee != c.owner && payee != c.book && payee != e.current_contract_address());
        assert!(
            samples.len() == 9 && samples.iter().all(|x| x > 0) && max_single > 0 && budget_cap > 0
        );
        write(
            &e,
            &key,
            &Vendor {
                payee,
                base_samples: samples.clone(),
                window: samples,
                spent: 0,
                budget_cap,
                max_single,
                active: true,
            },
        );
    }

    pub fn set_vendor_active(e: Env, vendor_id: BytesN<32>, active: bool) {
        config(&e).owner.require_auth();
        let key = Key::Vendor(vendor_id);
        let mut vendor: Vendor = read(&e, &key).unwrap();
        vendor.active = active;
        write(&e, &key, &vendor);
    }

    pub fn vendor(e: Env, vendor_id: BytesN<32>) -> Option<Vendor> {
        read(&e, &Key::Vendor(vendor_id))
    }

    pub fn check_risk(e: Env, vendor_id: BytesN<32>, payee: Address, amount: i128) -> RiskReport {
        let vendor = read(&e, &Key::Vendor(vendor_id)).unwrap();
        risk::evaluate(&e, &vendor, &payee, amount)
    }

    pub fn open_epoch(
        e: Env,
        cases_root: BytesN<32>,
        answer_commit: BytesN<32>,
        count: u32,
        min_pos: u32,
        min_neg: u32,
        duration_secs: u32,
    ) -> u32 {
        let mut c = config(&e);
        c.owner.require_auth();
        assert!((4..=100).contains(&count) && min_pos <= count && min_neg <= count - min_pos);
        assert!((10..=604800).contains(&duration_secs));
        let id = c.next_epoch;
        c.next_epoch += 1;
        write(
            &e,
            &Key::Epoch(id),
            &Epoch {
                cases_root,
                answer_commit,
                count,
                min_pos,
                min_neg,
                until: now(&e) + u64::from(duration_secs),
                revealed: false,
                answers: Bytes::new(&e),
            },
        );
        save(&e, &c);
        id
    }

    pub fn epoch(e: Env, id: u32) -> Option<Epoch> {
        read(&e, &Key::Epoch(id))
    }

    pub fn commit_exam(
        e: Env,
        g: Address,
        pubkey: BytesN<32>,
        epoch: u32,
        model: BytesN<32>,
        family: BytesN<32>,
        commit: BytesN<32>,
    ) {
        g.require_auth();
        let c = config(&e);
        let exam: Epoch = read(&e, &Key::Epoch(epoch)).unwrap();
        assert!(g != c.owner && g != c.book && g != e.current_contract_address());
        assert!(read::<bool>(&e, &Key::Revoked(g.clone())).is_none());
        assert!(nonzero(&e, &model) && nonzero(&e, &family));
        assert!(!exam.revealed && now(&e) <= exam.until);
        let key = Key::Commit(epoch, g);
        assert!(read::<ExamCommit>(&e, &key).is_none());
        write(
            &e,
            &key,
            &ExamCommit {
                pubkey,
                model,
                family,
                commit,
                at_ledger: e.ledger().sequence(),
                graded: false,
            },
        );
    }

    pub fn reveal_epoch(e: Env, caller: Address, epoch: u32, answers: Bytes, salt: BytesN<32>) {
        let c = config(&e);
        assert!(caller == c.owner || caller == c.book);
        caller.require_auth();
        let key = Key::Epoch(epoch);
        let mut exam: Epoch = read(&e, &key).unwrap();
        assert!(!exam.revealed && answers.len() == exam.count && answers.iter().all(|a| a <= 1));
        let payload = (e.current_contract_address(), epoch, answers.clone(), salt).to_xdr(&e);
        assert!(e.crypto().sha256(&payload).to_bytes() == exam.answer_commit);
        exam.revealed = true;
        exam.answers = answers;
        write(&e, &key, &exam);
    }

    pub fn grade_exam(
        e: Env,
        g: Address,
        epoch: u32,
        answers: Bytes,
        salt: BytesN<32>,
    ) -> Guardian {
        assert!(read::<bool>(&e, &Key::Revoked(g.clone())).is_none());
        let exam: Epoch = read(&e, &Key::Epoch(epoch)).unwrap();
        let key = Key::Commit(epoch, g.clone());
        let mut attempt: ExamCommit = read(&e, &key).unwrap();
        assert!(exam.revealed && !attempt.graded && attempt.at_ledger < e.ledger().sequence());
        assert!(answers.len() == exam.count);
        let payload = (
            e.current_contract_address(),
            g.clone(),
            epoch,
            attempt.model.clone(),
            attempt.family.clone(),
            answers.clone(),
            salt,
        )
            .to_xdr(&e);
        assert!(e.crypto().sha256(&payload).to_bytes() == attempt.commit);
        let (mut tp, mut tn) = (0, 0);
        for (truth, answer) in exam.answers.iter().zip(answers.iter()) {
            assert!(answer <= 1);
            if truth == answer {
                if truth == 1 {
                    tp += 1;
                } else {
                    tn += 1;
                }
            }
        }
        attempt.graded = true;
        write(&e, &key, &attempt);

        let passed = tp >= exam.min_pos && tn >= exam.min_neg;
        let guardian_key = Key::Guardian(g);
        let prior: Option<Guardian> = read(&e, &guardian_key);
        let result = Guardian {
            pubkey: attempt.pubkey,
            model: attempt.model,
            family: attempt.family,
            active: passed,
            valid_until: if passed { now(&e) + 14 * 86400 } else { 0 },
            tp: prior.as_ref().map_or(0, |p| p.tp),
            fp: prior.as_ref().map_or(0, |p| p.fp),
            tn: prior.as_ref().map_or(0, |p| p.tn),
            fn_count: prior.as_ref().map_or(0, |p| p.fn_count),
            last_exam_tp: tp,
            last_exam_tn: tn,
        };
        // A failed attempt is consumed, but cannot replace an existing credential.
        if passed {
            write(&e, &guardian_key, &result);
        }
        result
    }

    pub fn guardian(e: Env, g: Address) -> Option<Guardian> {
        read(&e, &Key::Guardian(g))
    }

    pub fn quality_bps(e: Env, g: Address) -> u32 {
        if read::<bool>(&e, &Key::Revoked(g.clone())).is_some() {
            return 0;
        }
        Self::guardian(e.clone(), g)
            .filter(|p| p.is_eligible(now(&e)))
            .map_or(0, |p| p.quality())
    }

    pub fn order(e: Env, id: u32) -> Bill {
        bill(&e, id)
    }

    pub fn ballot(e: Env, id: u32, g: Address) -> Option<Vote> {
        read(&e, &Key::Vote(id, g))
    }

    pub fn queue(
        e: Env,
        vendor_id: BytesN<32>,
        reference: BytesN<32>,
        payee: Address,
        amount: i128,
        context_hash: BytesN<32>,
    ) -> u32 {
        let mut c = config(&e);
        c.owner.require_auth();
        assert!(!c.paused && amount > 0 && amount <= c.funds);
        assert!(nonzero(&e, &reference) && nonzero(&e, &context_hash));
        assert!(read::<Vendor>(&e, &Key::Vendor(vendor_id.clone())).is_some());
        let seen = Key::Seen(reference.clone());
        assert!(read::<bool>(&e, &seen).is_none());
        write(&e, &seen, &true);
        let id = c.next_order;
        c.next_order += 1;
        c.funds -= amount;
        c.escrow += amount;
        let started = now(&e);
        write(
            &e,
            &Key::Bill(id),
            &Bill {
                vendor_id,
                reference,
                payee,
                amount,
                context_hash,
                started,
                end: started + u64::from(c.vote_secs),
                settled: 0,
                yes: 0,
                no: 0,
                yes_fam: None,
                yes_diverse: false,
                no_fam: None,
                no_diverse: false,
                stop_weight: 0,
                state: OPEN,
                policy_blocked: false,
                prior: None,
                review: 0,
                claim_until: 0,
                loss: 0,
                reward_pool: 0,
                paid: 0,
                reclaimed: 0,
                evidence: None,
                vetoed: false,
            },
        );
        save(&e, &c);
        id
    }

    pub fn cancel(e: Env, id: u32) {
        let mut c = config(&e);
        c.owner.require_auth();
        let mut b = bill(&e, id);
        assert!(b.state == OPEN);
        b.state = CANCELLED;
        c.escrow -= b.amount;
        c.funds += b.amount;
        write(&e, &Key::Bill(id), &b);
        save(&e, &c);
    }

    pub fn vote(e: Env, id: u32, g: Address, model: BytesN<32>, reference: BytesN<32>, stop: bool) {
        g.require_auth();
        let mut b = bill(&e, id);
        assert!(b.reference == reference);
        let guardian = read(&e, &Key::Guardian(g.clone())).unwrap();
        record_vote(&e, &config(&e), id, &mut b, g, guardian, model, stop);
        write(&e, &Key::Bill(id), &b);
    }

    pub fn submit_bundle(e: Env, id: u32, ballots: Vec<SignedBallot>) -> u32 {
        assert!(!ballots.is_empty() && ballots.len() <= 16);
        let c = config(&e);
        let mut b = bill(&e, id);
        let domain = String::from_str(&e, "IMMUNE12_VOTE");
        for ballot in ballots.iter() {
            let guardian: Guardian = read(&e, &Key::Guardian(ballot.guardian.clone())).unwrap();
            let payload = (
                domain.clone(),
                e.current_contract_address(),
                id,
                b.reference.clone(),
                b.context_hash.clone(),
                ballot.guardian.clone(),
                ballot.model.clone(),
                ballot.stop,
                ballot.nonce,
            )
                .to_xdr(&e);
            e.crypto()
                .ed25519_verify(&guardian.pubkey, &payload, &ballot.sig);
            record_vote(
                &e,
                &c,
                id,
                &mut b,
                ballot.guardian,
                guardian,
                ballot.model,
                ballot.stop,
            );
        }
        write(&e, &Key::Bill(id), &b);
        ballots.len()
    }

    pub fn settle(e: Env, id: u32) -> u32 {
        let mut c = config(&e);
        let mut b = bill(&e, id);
        let time = now(&e);
        assert!(b.state == OPEN && time >= b.end);
        let vendor_key = Key::Vendor(b.vendor_id.clone());
        let mut vendor: Vendor = read(&e, &vendor_key).unwrap();
        let risk = risk::evaluate(&e, &vendor, &b.payee, b.amount);
        let paid = Key::Paid(b.reference.clone());
        b.settled = time;
        c.escrow -= b.amount;
        b.state = if !risk.allows || c.paused || read::<u32>(&e, &paid).is_some() {
            b.policy_blocked = true;
            POLICY_HELD
        } else if time - b.end >= u64::from(c.settle_grace_secs) {
            INCONCLUSIVE
        } else if b.no >= c.min_quorum && b.no > b.yes && (!c.require_diversity || b.no_diverse) {
            b.review = time + 3600;
            AI_STOPPED
        } else if b.yes >= c.min_quorum && b.yes > b.no && (!c.require_diversity || b.yes_diverse) {
            vendor.window.remove(0);
            vendor.window.push_back(b.amount);
            vendor.spent += b.amount;
            write(&e, &vendor_key, &vendor);
            write(&e, &paid, &id);
            PAID
        } else {
            INCONCLUSIVE
        };
        if b.state != PAID {
            c.funds += b.amount;
        }
        write(&e, &Key::Bill(id), &b);
        save(&e, &c);
        if b.state == PAID {
            pay(&e, &c, &b.payee, b.amount);
        }
        b.state
    }

    pub fn assess(
        e: Env,
        id: u32,
        prior_id: Option<u32>,
        deductions: i128,
        evidence: BytesN<32>,
    ) -> i128 {
        let mut c = config(&e);
        c.book.require_auth();
        let mut b = bill(&e, id);
        assert!(b.state == AI_STOPPED && now(&e) < b.review);
        assert!(deductions >= 0 && deductions < b.amount && nonzero(&e, &evidence));
        if let Some(orig) = prior_id {
            assert!(orig < id);
            let p = bill(&e, orig);
            assert!(p.state == PAID && p.reference != b.reference && p.settled <= b.started);
            let key = Key::Award(p.reference);
            assert!(read::<AwardState>(&e, &key).is_none());
            write(&e, &key, &AwardState::Reserved(id));
        }
        b.loss = b.amount - deductions;
        let budget = fraction(&e, b.loss, c.reward_bps, 10_000)
            .min(c.reward_cap)
            .min(c.pool);
        assert!(budget > 0 && b.stop_weight > 0);
        c.pool -= budget;
        c.locked += budget;
        b.state = REWARD_RESERVED;
        b.prior = prior_id;
        b.evidence = Some(evidence);
        b.reward_pool = budget;
        b.review = now(&e) + u64::from(c.veto_secs);
        b.claim_until = b.review + u64::from(c.claim_secs);
        write(&e, &Key::Bill(id), &b);
        save(&e, &c);
        budget
    }

    pub fn veto(e: Env, id: u32) {
        let mut c = config(&e);
        c.owner.require_auth();
        let mut b = bill(&e, id);
        assert!(b.state == REWARD_RESERVED && now(&e) < b.review);
        release_reserved_award(&e, id, b.prior);
        b.state = REWARD_VETOED;
        b.vetoed = true;
        c.pool += b.reward_pool;
        c.locked -= b.reward_pool;
        b.reward_pool = 0;
        write(&e, &Key::Bill(id), &b);
        save(&e, &c);
    }

    pub fn claim(e: Env, id: u32, g: Address) -> i128 {
        let mut c = config(&e);
        let mut b = bill(&e, id);
        assert!(b.state == REWARD_RESERVED && now(&e) >= b.review && now(&e) <= b.claim_until);
        let key = Key::Vote(id, g.clone());
        let mut vote: Vote = read(&e, &key).unwrap();
        assert!(vote.stop && !vote.claimed && b.reclaimed == 0);
        let share = fraction(&e, b.reward_pool, vote.quality_bps, b.stop_weight)
            .min(b.reward_pool - b.paid - b.reclaimed);
        assert!(share > 0);
        if let Some(orig) = b.prior {
            write(
                &e,
                &Key::Award(bill(&e, orig).reference),
                &AwardState::Finalized(id),
            );
        }
        vote.claimed = true;
        if !vote.graded {
            grade_vote(&e, &g, &mut vote, true);
        }
        b.paid += share;
        c.locked -= share;
        write(&e, &key, &vote);
        write(&e, &Key::Bill(id), &b);
        save(&e, &c);
        pay(&e, &c, &g, share);
        share
    }

    pub fn reclaim_expired(e: Env, id: u32) -> i128 {
        let mut c = config(&e);
        c.owner.require_auth();
        let mut b = bill(&e, id);
        assert!(b.state == REWARD_RESERVED && now(&e) > b.claim_until);
        let remaining = b.reward_pool - b.paid - b.reclaimed;
        assert!(remaining > 0);
        if b.paid == 0 {
            release_reserved_award(&e, id, b.prior);
        }
        c.locked -= remaining;
        c.pool += remaining;
        b.reclaimed += remaining;
        write(&e, &Key::Bill(id), &b);
        save(&e, &c);
        remaining
    }

    pub fn record_outcome(e: Env, id: u32, g: Address, was_fraud: bool) {
        config(&e).book.require_auth();
        let b = bill(&e, id);
        assert!(b.state != OPEN && b.state != CANCELLED);
        let key = Key::Vote(id, g.clone());
        let mut vote: Vote = read(&e, &key).unwrap();
        grade_vote(&e, &g, &mut vote, was_fraud);
        write(&e, &key, &vote);
    }
}

#[cfg(test)]
mod tests;
