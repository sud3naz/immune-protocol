use super::*;
use immune_pilot::{ImmuneClient, Member, Record};
#[path = "../../lab/fixtures.rs"]
mod fx;
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger},
    vec,
};

#[test]
fn two_rounds_on_deployed_wasm() {
    let e = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    e.ledger().set_timestamp(1000);
    e.mock_all_auths();
    let a = || Address::generate(&e);
    let vault = e.register(
        &include_bytes!("../../immune_pilot.wasm")[..],
        (&a(), &a(), &fx::panel(&e), &fx::h(&e, 99)),
    );
    let v = ImmuneClient::new(&e, &vault);
    for i in 0..5 {
        v.enroll(&fx::member(&e, i, a()), &(0, 1), &(0, 1));
    }
    v.lock_arena();
    let author = a();
    let proof = e.register(
        &include_bytes!("../../immune_proof.wasm")[..],
        (&vault, &vec![&e, author.clone(), a()]),
    );
    let p = ProofClient::new(&e, &proof);
    let who = a();
    let other = a();
    let weights = Bytes::from_slice(&e, &[3, 4, 3, 5, 1, 3]);
    assert!(p.try_bind(&1, &author, &weights).is_err());
    assert!(p
        .try_bind(&1, &who, &Bytes::from_slice(&e, &[1; 5]))
        .is_err());
    let model = p.bind(&1, &who, &weights);
    assert!(p.try_bind(&1, &who, &weights).is_err());
    p.bind(&1, &other, &weights);
    let truth = 31u32 | (31 << 10);
    for id in [1u32, 2] {
        let salt = fx::h(&e, id as u8);
        let mut batch = Bytes::new(&e);
        for idx in [0u32, 1] {
            let mut rows = Bytes::new(&e);
            for i in 0..10 {
                rows.extend_from_array(&[
                    if i < 5 { 60 } else { 40 },
                    50,
                    2,
                    (20 * id + 10 * idx + i) as u8,
                    25,
                    0,
                ]);
            }
            let digest = e.as_contract(&proof, || source_id(&e, id, idx, &rows, 31, &salt));
            p.publish(&id, &idx, &rows, &digest);
            if idx == 0 {
                assert!(p.try_publish(&id, &1, &rows, &digest).is_err());
                assert!(p.try_bind(&id, &a(), &weights).is_err());
            }
            batch.append(&rows);
        }
        assert_eq!(p.predict(&weights, &batch), truth);
        let commit = |key: Option<&Address>, mask: u32| {
            let mut data = Bytes::from_slice(&e, b"IMMUNE5");
            data.append(&vault.to_string().to_bytes());
            data.extend_from_array(&id.to_be_bytes());
            data.append(&batch);
            if let Some(k) = key {
                data.append(&k.to_string().to_bytes());
                data.append(&model.clone().into())
            }
            data.extend_from_array(&mask.to_be_bytes());
            data.append(&salt.clone().into());
            hash(&e, &data)
        };
        v.start_round(&id, &batch, &commit(None, truth), &60, &(0, 1));
        v.seal(&who, &id, &model, &commit(Some(&who), truth));
        v.seal(&other, &id, &model, &commit(Some(&other), truth ^ 1));
        assert!(p.try_reveal(&id, &0, &31, &salt).is_err());
        e.ledger().set_timestamp(1000 + 60 * id as u64);
        v.open_key(&id, &truth, &salt);
        assert!(v.unseal(&who, &id, &truth, &salt).passed);
        assert!(v.unseal(&other, &id, &(truth ^ 1), &salt).passed);
        assert!(p.try_reveal(&id, &0, &31, &fx::h(&e, 88)).is_err());
        assert!(p.try_reveal(&id, &0, &47, &salt).is_err());
        p.reveal(&id, &0, &31, &salt);
        assert!(p.try_certify(&1, &who).is_err());
        p.reveal(&id, &1, &31, &salt);
    }
    assert!(p.try_certify(&1, &other).is_err());
    let c = p.certify(&1, &who);
    assert_eq!(c.model, model);
    assert_eq!(c.masks, vec![&e, truth, truth]);
    assert!(p.try_certify(&1, &who).is_err());
}
#[test]
fn authors_must_be_distinct() {
    let e = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    e.mock_all_auths();
    let a = || Address::generate(&e);
    let vault = e.register(
        immune_pilot::Immune,
        (&a(), &a(), &fx::panel(&e), &fx::h(&e, 99)),
    );
    let v = ImmuneClient::new(&e, &vault);
    for i in 0..5 {
        v.enroll(&fx::member(&e, i, a()), &(0, 1), &(0, 1));
    }
    v.lock_arena();
    let k = a();
    let addr = e.register(Proof, (&vault, &vec![&e, k.clone(), a()]));
    let result = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        e.as_contract(&addr, || {
            Proof::__constructor(e.clone(), vault, vec![&e, k.clone(), k])
        })
    }));
    assert!(result.is_err());
}
extern crate std;
