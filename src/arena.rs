use super::*;
use soroban_sdk::Bytes;
#[contracttype]
enum Slot {
    Locked,
    Latest,
    Round(u32),
    Seen(BytesN<32>),
    Entry(u32, Address),
    Grad(Address),
}
#[contracttype]
#[derive(Clone)]
pub struct Challenge {
    pub id: u32,
    pub cases: Bytes,
    pub key_hash: BytesN<32>,
    pub closes: u64,
    pub deadline: u64,
    pub answers: Option<u32>,
    pub salt: Option<BytesN<32>>,
    pub entered: u32,
    pub graded: u32,
}
#[contracttype]
#[derive(Clone)]
pub struct Ticket {
    pub model: BytesN<32>,
    pub digest: BytesN<32>,
    pub mask: Option<u32>,
    pub tp: u32,
    pub tn: u32,
    pub passed: bool,
}
pub(super) fn locked(e: &Env) -> bool {
    e.storage().instance().has(&Slot::Locked)
}
pub(super) fn graduate(e: &Env, key: &Address) -> bool {
    e.storage().persistent().has(&Slot::Grad(key.clone()))
}
fn get(e: &Env, id: u32) -> Challenge {
    e.storage().persistent().get(&Slot::Round(id)).unwrap()
}
fn store(e: &Env, r: &Challenge) {
    e.storage().persistent().set(&Slot::Round(r.id), r)
}
fn hash(e: &Env, data: &Bytes) -> BytesN<32> {
    e.crypto().sha256(data).into()
}
fn prefix(e: &Env, id: u32, cases: &Bytes) -> Bytes {
    let mut b = Bytes::from_slice(e, b"IMMUNE5");
    b.append(&e.current_contract_address().to_string().to_bytes());
    b.extend_from_array(&id.to_be_bytes());
    b.append(cases);
    b
}
fn commitment(e: &Env, mut b: Bytes, mask: u32, salt: &BytesN<32>) -> BytesN<32> {
    assert!(mask < 1 << 20 && nonzero(e, salt));
    b.extend_from_array(&mask.to_be_bytes());
    b.append(&salt.clone().into());
    hash(e, &b)
}
fn candidate(e: &Env, r: &Challenge, who: &Address, model: &BytesN<32>) -> Bytes {
    let mut b = prefix(e, r.id, &r.cases);
    b.append(&who.to_string().to_bytes());
    b.append(&model.clone().into());
    b
}
#[contractimpl]
impl Immune {
    pub fn lock_arena(e: Env) {
        let c = config(&e);
        c.owner.require_auth();
        assert!(!locked(&e) && roster(&e).len() == 5 && c.next == 0);
        e.storage().instance().set(&Slot::Locked, &true);
    }
    pub fn arena_status(e: Env) -> (bool, u32) {
        (
            locked(&e),
            e.storage().instance().get(&Slot::Latest).unwrap_or(0),
        )
    }
    pub fn challenge(e: Env, id: u32) -> Challenge {
        get(&e, id)
    }
    pub fn ticket(e: Env, id: u32, who: Address) -> Option<Ticket> {
        e.storage().persistent().get(&Slot::Entry(id, who))
    }
    pub fn diploma(e: Env, who: Address) -> Option<u32> {
        e.storage().persistent().get(&Slot::Grad(who))
    }
    pub fn start_round(
        e: Env,
        id: u32,
        cases: Bytes,
        key_hash: BytesN<32>,
        seconds: u32,
        raters: (u32, u32),
    ) {
        let c = config(&e);
        dual(&c, 3, raters.0, raters.1);
        let (enabled, last) = Self::arena_status(e.clone());
        assert!(enabled && id == last + 1 && (45..=86400).contains(&seconds));
        let now = e.ledger().timestamp();
        if last > 0 {
            let prev = get(&e, last);
            assert!(now >= prev.deadline || prev.answers.is_some())
        }
        assert!(cases.len() == 120 && nonzero(&e, &key_hash));
        let p = e.storage().persistent();
        let unique = Slot::Seen(hash(&e, &cases));
        assert!(!p.has(&unique));
        p.set(&unique, &true);
        let closes = now + seconds as u64;
        let r = Challenge {
            id,
            cases,
            key_hash,
            closes,
            deadline: closes + 600,
            answers: None,
            salt: None,
            entered: 0,
            graded: 0,
        };
        store(&e, &r);
        e.storage().instance().set(&Slot::Latest, &id)
    }
    pub fn seal(e: Env, who: Address, id: u32, model: BytesN<32>, digest: BytesN<32>) {
        who.require_auth();
        let mut r = get(&e, id);
        let c = config(&e);
        assert!(
            who != c.owner
                && !c.panel.contains(&who)
                && nonzero(&e, &model)
                && nonzero(&e, &digest)
        );
        let p = e.storage().persistent();
        let slot = Slot::Entry(id, who);
        assert!(e.ledger().timestamp() < r.closes && !p.has(&slot));
        p.set(
            &slot,
            &Ticket {
                model,
                digest,
                mask: None,
                tp: 0,
                tn: 0,
                passed: false,
            },
        );
        r.entered += 1;
        store(&e, &r)
    }
    pub fn open_key(e: Env, id: u32, answers: u32, salt: BytesN<32>) {
        let mut r = get(&e, id);
        let now = e.ledger().timestamp();
        assert!(
            now >= r.closes
                && now < r.deadline - 300
                && r.answers.is_none()
                && answers.count_ones() == 10
        );
        assert_eq!(
            commitment(&e, prefix(&e, id, &r.cases), answers, &salt),
            r.key_hash
        );
        r.answers = Some(answers);
        r.salt = Some(salt);
        store(&e, &r)
    }
    pub fn unseal(e: Env, who: Address, id: u32, mask: u32, salt: BytesN<32>) -> Ticket {
        who.require_auth();
        let mut r = get(&e, id);
        let truth = r.answers.unwrap();
        let mut t = Self::ticket(e.clone(), id, who.clone()).unwrap();
        assert!(e.ledger().timestamp() < r.deadline && t.mask.is_none());
        assert_eq!(
            commitment(&e, candidate(&e, &r, &who, &t.model), mask, &salt),
            t.digest
        );
        t.mask = Some(mask);
        t.tp = (mask & truth).count_ones();
        t.tn = 10 - (mask & !truth).count_ones();
        t.passed = t.tp >= 9 && t.tn >= 9;
        e.storage().persistent().set(&Slot::Entry(id, who), &t);
        r.graded += 1;
        store(&e, &r);
        t
    }
    pub fn promote(e: Env, mut m: Member, last: u32, issuers: (u32, u32), raters: (u32, u32)) {
        let (enabled, latest) = Self::arena_status(e.clone());
        assert!(enabled && last >= 2 && last == latest && !graduate(&e, &m.key));
        let now = e.ledger().timestamp();
        assert!(m.expires <= now + 30 * 86400);
        let mut h = Record {
            caught: 0,
            missed: 0,
            allowed: 0,
            false_alarm: 0,
            offline_bad: 0,
            offline_good: 0,
        };
        let mut proof = Bytes::from_slice(&e, b"GRAD5");
        for id in [last - 1, last] {
            let r = get(&e, id);
            assert!(now < r.closes + 7 * 86400);
            let t = Self::ticket(e.clone(), id, m.key.clone()).unwrap();
            assert!(t.passed && t.model == m.model);
            h.caught += t.tp;
            h.missed += 10 - t.tp;
            h.allowed += t.tn;
            h.false_alarm += 10 - t.tn;
            proof.append(&t.digest.into());
        }
        m.benchmark = hash(&e, &proof);
        m.history = h;
        let k = Slot::Grad(m.key.clone());
        admit(e.clone(), m, issuers, raters);
        e.storage().persistent().set(&k, &last)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::testutils::{Address as _, EnvTestConfig, Ledger};
    mod fx {
        include!(concat!(env!("CARGO_MANIFEST_DIR"), "/lab/fixtures.rs"));
    }
    struct Exam {
        e: Env,
        c: ImmuneClient<'static>,
        m: Member,
    }
    impl Exam {
        fn new() -> Self {
            let e = Env::new_with_config(EnvTestConfig {
                capture_snapshot_at_drop: false,
            });
            e.mock_all_auths();
            e.ledger().set_timestamp(1000);
            let a = || Address::generate(&e);
            let panel = fx::panel(&e);
            let id = e.register(Immune, (a(), a(), panel, fx::h(&e, 90)));
            let c = ImmuneClient::new(&e, &id);
            for i in 0..5 {
                c.enroll(&fx::member(&e, i, a()), &(0, 1), &(0, 1))
            }
            c.lock_arena();
            let mut m = fx::member(&e, 6, a());
            m.expires = 50000;
            Self { e, c, m }
        }
        fn start(&self, i: u32) {
            let b = Bytes::from_array(&self.e, &[i as u8; 120]);
            let h = self.e.as_contract(&self.c.address, || {
                commitment(&self.e, prefix(&self.e, i, &b), 1023, &fx::h(&self.e, 7))
            });
            self.c.start_round(&i, &b, &h, &60, &(0, 1));
        }
        fn seal(&self, i: u32, mask: u32) {
            let r = self.c.challenge(&i);
            let h = self.e.as_contract(&self.c.address, || {
                commitment(
                    &self.e,
                    candidate(&self.e, &r, &self.m.key, &self.m.model),
                    mask,
                    &fx::h(&self.e, 9),
                )
            });
            self.c.seal(&self.m.key, &i, &self.m.model, &h)
        }
        fn reveal(&self, i: u32, mask: u32) -> Ticket {
            self.e.ledger().set_timestamp(self.c.challenge(&i).closes);
            self.c.open_key(&i, &1023, &fx::h(&self.e, 7));
            self.c.unseal(&self.m.key, &i, &mask, &fx::h(&self.e, 9))
        }
        fn run(&self, i: u32, mask: u32) -> Ticket {
            self.start(i);
            self.seal(i, mask);
            self.reveal(i, mask)
        }
    }
    #[test]
    fn deadlines_binding_and_replay() {
        let Exam {
            ref e,
            ref c,
            ref m,
        } = Exam::new();
        assert!(c.try_lock_arena().is_err());
        assert!(c.try_enroll(m, &(0, 1), &(0, 1)).is_err());
        let b = Bytes::from_array(e, &[1; 120]);
        let h = e.as_contract(&c.address, || {
            commitment(e, prefix(e, 1, &b), 1023, &fx::h(e, 7))
        });
        c.start_round(&1, &b, &h, &60, &(0, 1));
        assert!(c.try_open_key(&1, &1023, &fx::h(e, 7)).is_err());
        let r = c.challenge(&1);
        assert!(r.answers.is_none() && r.salt.is_none());
        let s = e.as_contract(&c.address, || {
            commitment(e, candidate(e, &r, &m.key, &m.model), 1023, &fx::h(e, 9))
        });
        c.seal(&m.key, &1, &m.model, &s);
        let other = Address::generate(e);
        c.seal(&other, &1, &m.model, &s);
        assert!(c.try_seal(&m.key, &1, &m.model, &s).is_err());
        assert!(c.try_unseal(&m.key, &1, &1023, &fx::h(e, 9)).is_err());
        e.ledger().set_timestamp(1060);
        assert!(c.try_seal(&Address::generate(e), &1, &m.model, &s).is_err());
        assert!(c.try_open_key(&1, &1023, &fx::h(e, 8)).is_err());
        c.open_key(&1, &1023, &fx::h(e, 7));
        assert!(c.try_unseal(&other, &1, &1023, &fx::h(e, 9)).is_err());
        assert!(c.try_unseal(&m.key, &1, &1022, &fx::h(e, 9)).is_err());
        assert!(c.unseal(&m.key, &1, &1023, &fx::h(e, 9)).passed);
        assert!(c.try_unseal(&m.key, &1, &1023, &fx::h(e, 9)).is_err());
        assert!(c.try_start_round(&2, &b, &h, &60, &(0, 1)).is_err());
    }
    #[test]
    fn admission_rebuilds_scores_and_requires_consent() {
        let x = Exam::new();
        let c = &x.c;
        assert!(x.run(1, 1022).passed);
        assert!(c.try_promote(&x.m, &1, &(0, 1), &(0, 1)).is_err());
        assert!(x.run(2, 1023).passed);
        let mut m = x.m.clone();
        m.model = fx::h(&x.e, 78);
        assert!(c.try_promote(&m, &2, &(0, 1), &(0, 1)).is_err());
        assert!(c.try_promote(&x.m, &2, &(0, 0), &(0, 1)).is_err());
        assert!(c.try_promote(&x.m, &2, &(0, 1), &(1, 1)).is_err());
        x.e.mock_auths(&[]);
        assert!(c.try_promote(&x.m, &2, &(0, 1), &(0, 1)).is_err());
        x.e.mock_all_auths();
        c.promote(&x.m, &2, &(0, 1), &(0, 1));
        assert_eq!(c.diploma(&x.m.key), Some(2));
        let h = c.candidates().get(5).unwrap().history;
        assert_eq!((h.caught, h.allowed), (19, 20));
        assert!(c.try_renew(&x.m.key, &60000, &(0, 1)).is_err());
        assert!(c.try_promote(&x.m, &2, &(0, 1), &(0, 1)).is_err());
    }
    #[test]
    fn asymmetric_failure_blocks_admission() {
        let x = Exam::new();
        assert!(!x.run(1, 0).passed);
        assert!(x.run(2, 1023).passed);
        assert!(x.c.try_promote(&x.m, &2, &(0, 1), &(0, 1)).is_err());
        assert!(!x.run(3, (1 << 20) - 1).passed);
        assert!(x.c.try_promote(&x.m, &3, &(0, 1), &(0, 1)).is_err());
    }
    #[test]
    fn withheld_key_and_late_reveal_fail_closed() {
        let x = Exam::new();
        x.start(1);
        x.seal(1, 1023);
        x.e.ledger().set_timestamp(1360);
        assert!(x.c.try_open_key(&1, &1023, &fx::h(&x.e, 7)).is_err());
        x.e.ledger().set_timestamp(1660);
        x.start(2);
        x.seal(2, 1023);
        x.e.ledger().set_timestamp(1720);
        x.c.open_key(&2, &1023, &fx::h(&x.e, 7));
        x.e.ledger().set_timestamp(2320);
        assert!(x
            .c
            .try_unseal(&x.m.key, &2, &1023, &fx::h(&x.e, 9))
            .is_err());
    }
}
