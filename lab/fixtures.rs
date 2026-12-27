use soroban_sdk::{testutils::Address as _, Address, BytesN, Env, Vec};
pub fn panel(e: &Env) -> Vec<Address> {
    let mut v = Vec::new(e);
    for _ in 0..16 {
        v.push_back(Address::generate(e));
    }
    v
}
pub fn h(e: &Env, k: u8) -> BytesN<32> {
    BytesN::from_array(e, &[k; 32])
}
pub fn member(e: &Env, k: u8, key: Address) -> super::Member {
    super::Member {
        key,
        operator: h(e, 1 + k),
        model: h(e, 20 + k),
        family: k as u32 + 1,
        flow: k >= 3,
        expires: e.ledger().timestamp() + 80 * 86400,
        benchmark: h(e, 40 + k),
        revoked: false,
        history: super::Record {
            caught: 18,
            allowed: 18,
            missed: 2,
            false_alarm: 2,
            offline_good: 0,
            offline_bad: 0,
        },
    }
}
