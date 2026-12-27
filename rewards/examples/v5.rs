// Reduced state replay of one Testnet SAC transfer using the pilot WASM.
// No credentials. No state outside the supplied public balances and amount.
use immune_pilot::{ImmuneClient, Member, Record};
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, Env,
};
#[path = "../../lab/fixtures.rs"]
mod fx;
fn main() {
    let args: std::vec::Vec<i128> = std::env::args()
        .skip(1)
        .map(|s| s.parse().unwrap())
        .collect();
    let [amount, before, dest, at, ledger]: [i128; 5] = args.try_into().unwrap();
    let checks = amount <= 500000 && amount > 0 && before >= amount;
    let mut result = std::vec![];
    for reference in [false, true] {
        let e = Env::new_with_config(EnvTestConfig {
            capture_snapshot_at_drop: false,
        });
        e.mock_all_auths();
        let now = u64::try_from(at).unwrap();
        e.ledger().set_timestamp(now - 300);
        let account = || Address::generate(&e);
        let asset = e.register_stellar_asset_contract_v2(account()).address();
        let vault = e.register(
            &include_bytes!("../../immune_pilot.wasm")[..],
            (&account(), &asset, &fx::panel(&e), &fx::h(&e, 99)),
        );
        let c = ImmuneClient::new(&e, &vault);
        let target = account();
        let mint = StellarAssetClient::new(&e, &asset);
        mint.mint(&vault, &before);
        mint.mint(&target, &dest);
        for i in 0..5 {
            c.enroll(&fx::member(&e, i, account()), &(0, 1), &(0, 1));
        }
        c.lock_arena();
        c.queue(&target, &amount);
        for seat in [0, 2, 3] {
            if reference {
                c.review(&0, &seat, &false)
            } else {
                c.flag(&0, &seat, &fx::h(&e, 10 + seat as u8))
            }
        }
        e.ledger().set_timestamp(now);
        e.ledger().set_sequence_number(ledger.try_into().unwrap());
        if !reference || checks {
            assert_eq!(c.settle(&0), reference);
        }
        let t = TokenClient::new(&e, &asset);
        result.push(before - t.balance(&vault));
        result.push(t.balance(&target) - dest);
    }
    println!("{}", serde_json::json!({"checks":checks,"flows":result}));
}
