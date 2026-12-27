#![no_std]
use soroban_sdk::{
    contract, contractclient, contractimpl, contracttype, Address, Bytes, BytesN, Env, Vec,
};
#[path = "../../src/shared.rs"]
mod shared;
use shared::Config;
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
#[contractclient(name = "ArenaClient")]
pub trait Arena {
    fn policy(e: Env) -> Config;
    fn arena_status(e: Env) -> (bool, u32);
    fn challenge(e: Env, id: u32) -> Challenge;
    fn ticket(e: Env, id: u32, who: Address) -> Option<Ticket>;
    fn registered(e: Env, key: Address) -> bool;
}
#[contracttype]
#[derive(Clone)]
pub struct Source {
    pub rows: Bytes,
    pub digest: BytesN<32>,
    pub label: Option<u32>,
    pub salt: Option<BytesN<32>>,
}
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
enum K {
    Vault,
    Authors,
    Part(u32, u32),
    Seen(BytesN<32>),
    Model(u32, Address),
    Cert(u32, Address),
}
fn vault(e: &Env) -> Address {
    e.storage().instance().get(&K::Vault).unwrap()
}
fn authors(e: &Env) -> Vec<Address> {
    e.storage().instance().get(&K::Authors).unwrap()
}
fn api(e: &Env) -> ArenaClient<'_> {
    ArenaClient::new(e, &vault(e))
}
fn next(e: &Env, id: u32) {
    let (on, last) = api(e).arena_status();
    assert!(on && id > 0 && last == id - 1);
}
fn hash(e: &Env, b: &Bytes) -> BytesN<32> {
    e.crypto().sha256(b).into()
}
fn part(e: &Env, id: u32, index: u32) -> Source {
    e.storage().persistent().get(&K::Part(id, index)).unwrap()
}
fn model_id(e: &Env, m: &Bytes) -> BytesN<32> {
    assert!(m.len() == 6 && m.get(5).unwrap() > 0);
    let mut b = Bytes::from_slice(e, b"IMMUNE-LINEAR-1");
    b.append(m);
    hash(e, &b)
}
// Unsigned integer linear threshold over five binary indicators. No floats.
fn predict(m: &Bytes, rows: &Bytes) -> u32 {
    assert!(m.len() == 6 && m.get(5).unwrap() > 0 && rows.len() == 120);
    let mut mask = 0;
    for i in 0..20 {
        let f = |j: u32| rows.get(6 * i + j).unwrap();
        let x = [
            f(0) > f(1),
            f(2) < 2,
            f(3) < 7 && f(4) >= 80,
            f(5) == 1,
            f(4) >= 95,
        ];
        let mut score = 0u32;
        for (k, active) in x.iter().enumerate() {
            if *active {
                score += m.get(k as u32).unwrap() as u32;
            }
        }
        if score >= m.get(5).unwrap() as u32 {
            mask |= 1 << i;
        }
    }
    mask
}
fn source_id(
    e: &Env,
    id: u32,
    index: u32,
    rows: &Bytes,
    label: u32,
    salt: &BytesN<32>,
) -> BytesN<32> {
    let mut b = Bytes::from_slice(e, b"IMMUNE-SOURCE-1");
    b.append(&e.current_contract_address().to_string().to_bytes());
    b.extend_from_array(&id.to_be_bytes());
    b.extend_from_array(&index.to_be_bytes());
    b.append(rows);
    b.extend_from_array(&label.to_be_bytes());
    b.append(&salt.clone().into());
    hash(e, &b)
}
fn check(e: &Env, id: u32) -> Challenge {
    let r = api(e).challenge(&id);
    let a = part(e, id, 0);
    let b = part(e, id, 1);
    let mut bytes = a.rows;
    bytes.append(&b.rows);
    assert!(
        r.id == id
            && r.cases == bytes
            && r.answers == Some(a.label.unwrap() | (b.label.unwrap() << 10))
    );
    r
}
#[contract]
pub struct Proof;
#[contractimpl]
impl Proof {
    pub fn __constructor(e: Env, vault: Address, authors: Vec<Address>) {
        let a = ArenaClient::new(&e, &vault);
        let cfg = a.policy();
        assert!(a.arena_status().0 && authors.len() == 2 && authors.get(0) != authors.get(1));
        for k in authors.iter() {
            assert!(k != cfg.owner && !cfg.panel.contains(&k) && k != vault && !a.registered(&k));
        }
        e.storage().instance().set(&K::Vault, &vault);
        e.storage().instance().set(&K::Authors, &authors);
    }
    pub fn policy(e: Env) -> (Address, Vec<Address>) {
        (vault(&e), authors(&e))
    }
    pub fn bind(e: Env, first: u32, who: Address, weights: Bytes) -> BytesN<32> {
        who.require_auth();
        next(&e, first);
        let cfg = api(&e).policy();
        assert!(
            first < u32::MAX
                && !authors(&e).contains(&who)
                && who != cfg.owner
                && !cfg.panel.contains(&who)
                && !api(&e).registered(&who)
        );
        let p = e.storage().persistent();
        let key = K::Model(first, who);
        assert!(!p.has(&key) && !p.has(&K::Part(first, 0)) && !p.has(&K::Part(first, 1)));
        let h = model_id(&e, &weights);
        p.set(&key, &weights);
        h
    }
    pub fn weights(e: Env, first: u32, who: Address) -> Option<Bytes> {
        e.storage().persistent().get(&K::Model(first, who))
    }
    pub fn predict(_e: Env, weights: Bytes, rows: Bytes) -> u32 {
        predict(&weights, &rows)
    }
    pub fn publish(e: Env, id: u32, index: u32, rows: Bytes, digest: BytesN<32>) {
        authors(&e).get(index).unwrap().require_auth();
        next(&e, id);
        let p = e.storage().persistent();
        let k = K::Part(id, index);
        assert!(!p.has(&k) && rows.len() == 60 && digest != BytesN::from_array(&e, &[0; 32]));
        for i in 0..10 {
            let j = i * 6;
            assert!(
                rows.get(j).unwrap() > 0
                    && rows.get(j + 4).unwrap() <= 100
                    && rows.get(j + 5).unwrap() <= 1
            );
            let row = K::Seen(hash(&e, &rows.slice(j..j + 6)));
            assert!(!p.has(&row));
            p.set(&row, &true);
        }
        p.set(
            &k,
            &Source {
                rows,
                digest,
                label: None,
                salt: None,
            },
        );
    }
    pub fn source(e: Env, id: u32, index: u32) -> Option<Source> {
        e.storage().persistent().get(&K::Part(id, index))
    }
    pub fn reveal(e: Env, id: u32, index: u32, label: u32, salt: BytesN<32>) {
        let mut s = part(&e, id, index);
        let r = api(&e).challenge(&id);
        assert!(
            e.ledger().timestamp() >= r.closes
                && s.label.is_none()
                && label < 1024
                && label.count_ones() == 5
                && salt != BytesN::from_array(&e, &[0; 32])
        );
        assert!(
            r.cases.slice(index * 60..index * 60 + 60) == s.rows
                && ((r.answers.unwrap() >> (10 * index)) & 1023) == label
        );
        assert!(s.digest == source_id(&e, id, index, &s.rows, label, &salt));
        s.label = Some(label);
        s.salt = Some(salt);
        e.storage().persistent().set(&K::Part(id, index), &s);
    }
    pub fn certify(e: Env, first: u32, who: Address) -> Certificate {
        let p = e.storage().persistent();
        let key = K::Cert(first, who.clone());
        assert!(!p.has(&key) && api(&e).arena_status() == (true, first + 1));
        let m: Bytes = p.get(&K::Model(first, who.clone())).unwrap();
        let model = model_id(&e, &m);
        let mut masks = Vec::new(&e);
        for id in [first, first + 1] {
            let r = check(&e, id);
            let t = api(&e).ticket(&id, &who).unwrap();
            let mask = predict(&m, &r.cases);
            let y = r.answers.unwrap();
            assert!(
                e.ledger().timestamp() < r.closes + 604800
                    && t.passed
                    && t.model == model
                    && t.mask == Some(mask)
                    && (mask & y).count_ones() >= 9
                    && (mask & !y).count_ones() <= 1
            );
            masks.push_back(mask);
        }
        let c = Certificate {
            model,
            first,
            last: first + 1,
            masks,
            issued: e.ledger().timestamp(),
        };
        p.set(&key, &c);
        c
    }
    pub fn certificate(e: Env, first: u32, who: Address) -> Option<Certificate> {
        e.storage().persistent().get(&K::Cert(first, who))
    }
}
#[cfg(test)]
mod tests;
