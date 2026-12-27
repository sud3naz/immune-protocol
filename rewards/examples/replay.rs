// Local Soroban SDK only. No network and no real credentials.
use immune_pilot::{ImmuneClient, Member, Record};
use immune_rewards::{Finding, Replay, Report, RewardsClient, Status};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use soroban_sdk::{
    testutils::{Address as _, EnvTestConfig, Ledger},
    token::{StellarAssetClient, TokenClient},
    Address, BytesN, Env,
};
use std::{env, fs, path::Path};
#[path = "../../lab/fixtures.rs"]
mod fx;
const LIMIT: i128 = 500000;
const POLICY: &[u8] =
    b"IMMUNE-demo/v3;single SAC;owner authorized;limit=500000;order=0;hold=0,1,3;time=1300";
fn digest(data: &[u8]) -> [u8; 32] {
    Sha256::digest(data).into()
}
fn read(p: &Path) -> Value {
    serde_json::from_slice(&fs::read(p).unwrap()).unwrap()
}
fn write(p: &Path, j: &Value) {
    fs::write(p, serde_json::to_vec_pretty(j).unwrap()).unwrap()
}
fn addr(e: &Env, j: &Value, k: &str) -> Address {
    Address::from_str(e, j[k].as_str().unwrap())
}
fn make(dir: &Path, amount: i128) {
    fs::create_dir_all(dir).unwrap();
    let e = Env::new_with_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    e.mock_all_auths();
    e.ledger().set_timestamp(1000);
    e.ledger().set_sequence_number(100);
    let a = || Address::generate(&e);
    let asset = e.register_stellar_asset_contract_v2(a()).address();
    let vault = e.register(
        &include_bytes!("../../immune_pilot.wasm")[..],
        (
            &a(),
            &asset,
            &fx::panel(&e),
            &BytesN::from_array(&e, &digest(POLICY)),
        ),
    );
    let pool = e.register(
        &include_bytes!("../../immune_rewards.wasm")[..],
        (&vault, &7500i128),
    );
    let v = ImmuneClient::new(&e, &vault);
    for i in 0..8 {
        let mut m = fx::member(&e, i, a());
        if i == 1 {
            let b = read(Path::new("lab/benchmark.json"));
            let h = &b["history"];
            let count = |name: &str| u32::try_from(h[name].as_u64().unwrap()).unwrap();
            m.history = Record {
                caught: count("caught"),
                allowed: count("allowed"),
                missed: count("missed"),
                false_alarm: count("false_alarm"),
                offline_bad: count("offline_bad"),
                offline_good: count("offline_good"),
            };
            assert_eq!(b["model"], "model-1");
            assert_eq!(b["points"], m.history.score());
            let code = b["benchmark"].as_str().unwrap();
            assert_eq!(code.len(), 64);
            let bytes =
                std::array::from_fn(|n| u8::from_str_radix(&code[n * 2..n * 2 + 2], 16).unwrap());
            m.benchmark = BytesN::from_array(&e, &bytes);
        }
        if i == 5 {
            m.flow = false;
            m.family = 1;
            m.history.caught = 19;
            m.history.missed = 1;
        }
        if i == 6 {
            m.family = 1;
            m.history.allowed = 20;
            m.history.false_alarm = 0;
        }
        if i == 7 {
            m.history.caught = 0;
            m.history.missed = 20;
        }
        v.enroll(&m, &(0, 1), &(0, 1));
    }
    let mint = StellarAssetClient::new(&e, &asset);
    mint.mint(&vault, &1000000);
    mint.mint(&pool, &10000);
    let applicants:Vec<_>=v.candidates().iter().enumerate().map(|(i,m)|json!({"index":i,"flow":m.flow,"family":m.family,"points":m.history.score(),"eligible":m.history.eligible()})).collect();
    v.queue(&a(), &amount);
    let o = v.read(&0);
    let selected: Vec<_> = o.models.iter().map(|x| x.to_array()[0] - 20).collect();
    let points: Vec<_> = o.scores.iter().collect();
    e.to_ledger_snapshot_file(dir.join("snapshot.json"));
    write(
        &dir.join("context.json"),
        &json!({"vault":vault.to_string().to_string(),"pool":pool.to_string().to_string(),"applicants":applicants,"selected":selected,"scores":points,"fixture":true}),
    );
}
fn load(dir: &Path, reference: bool, audit: bool) -> (Env, Address, Address, Value) {
    let j = read(&dir.join("context.json"));
    let mut e = Env::from_ledger_snapshot_file(dir.join("snapshot.json"));
    e.set_config(EnvTestConfig {
        capture_snapshot_at_drop: false,
    });
    e.mock_all_auths();
    let vault = addr(&e, &j, "vault");
    let pool = addr(&e, &j, "pool");
    let v = ImmuneClient::new(&e, &vault);
    let cfg = v.policy();
    assert_eq!(cfg.baseline.to_array(), digest(POLICY));
    let o = v.read(&0);
    assert_eq!((o.stop, o.clear, o.attempted_at, o.done), (0, 0, 0, false));
    for i in [0, 1, 3] {
        if reference {
            v.review(&0, &i, &false)
        } else {
            v.flag(&0, &i, &fx::h(&e, 70 + i as u8))
        }
    }
    e.ledger().set_sequence_number(160);
    e.ledger().set_timestamp(1300);
    let t = TokenClient::new(&e, &cfg.asset);
    let a = t.balance(&vault);
    let b = t.balance(&o.to);
    let checks = o.amount <= LIMIT && a >= o.amount;
    // Observer B cross-checks the authorized execute path against settle.
    let paid = if reference && audit && checks {
        v.execute(&0);
        true
    } else if reference && !checks {
        false
    } else {
        v.settle(&0)
    };
    let result = json!({"out":a-t.balance(&vault),"in":t.balance(&o.to)-b,"paid":paid,"prior_checks":checks,
        "before":a,"dest_before":b,"ledger":e.ledger().sequence(),"at":e.ledger().timestamp(),
        "asset":cfg.asset.to_string().to_string(),"recipient":o.to.to_string().to_string(),"amount":o.amount});
    (e, vault, pool, result)
}
fn worker(dir: &Path, source: &str) -> Value {
    let input = digest(&fs::read(dir.join("snapshot.json")).unwrap());
    let held = load(dir, false, source == "B").3;
    let reference = load(dir, true, source == "B").3;
    assert_eq!(input, digest(&fs::read(dir.join("snapshot.json")).unwrap()));
    json!({"fixture":true,"source":source,"snapshot":input,"baseline":digest(POLICY),"held":held,"reference":reference})
}
fn combine(dir: &Path) {
    let (e, vault, pool, actual) = load(dir, false, false);
    let v = ImmuneClient::new(&e, &vault);
    let r = RewardsClient::new(&e, &pool);
    let t = TokenClient::new(&e, &v.policy().asset);
    let n = |v: &Value| i128::from(v.as_i64().unwrap());
    let mut reports = Vec::new();
    for (index, source) in ["A", "B"].iter().enumerate() {
        let j = read(&dir.join(format!("{source}.json")));
        assert_eq!(j["source"], *source);
        assert_eq!(j["held"], actual);
        let a = &j["held"];
        let b = &j["reference"];
        for k in [
            "before",
            "dest_before",
            "ledger",
            "at",
            "asset",
            "recipient",
            "amount",
            "prior_checks",
        ] {
            assert_eq!(a[k], b[k]);
        }
        let bytes = |name: &str| {
            BytesN::from_array(
                &e,
                &serde_json::from_value::<[u8; 32]>(j[name].clone()).unwrap(),
            )
        };
        assert_eq!(
            bytes("snapshot").to_array(),
            digest(&fs::read(dir.join("snapshot.json")).unwrap())
        );
        let body = Replay {
            snapshot: bytes("snapshot"),
            baseline: bytes("baseline"),
            ledger: u32::try_from(n(&a["ledger"])).unwrap(),
            at: u64::try_from(n(&a["at"])).unwrap(),
            to: addr(&e, a, "recipient"),
            asset: addr(&e, a, "asset"),
            vault_before: n(&a["before"]),
            recipient_before: n(&a["dest_before"]),
            held_out: n(&a["out"]),
            held_in: n(&a["in"]),
            reference_out: n(&b["out"]),
            reference_in: n(&b["in"]),
            prior_checks: b["prior_checks"] == true && b["paid"] == true && a["paid"] == false,
        };
        let report = Report {
            replay: body,
            trace: BytesN::from_array(&e, &digest(&serde_json::to_vec(&j).unwrap())),
            source: BytesN::from_array(&e, &digest(source.as_bytes())),
        };
        let i = index as u32;
        let salt = fx::h(&e, 150 + i as u8);
        r.commit(&0, &i, &r.commitment(&0, &i, &report, &salt));
        reports.push((i, report, salt));
    }
    for (i, report, salt) in reports {
        r.attest(&0, &i, &report, &salt);
    }
    e.ledger().set_timestamp(2800);
    let matches = r.matched(&0);
    v.grade(&0, &true, &fx::h(&e, 91), &(0, 1));
    let o = v.read(&0);
    let finding = Finding {
        incident: fx::h(&e, 92),
        evidence: fx::h(&e, 93),
        replay: o.amount,
        legitimate: 50000,
        offset: 30000,
        residual: 20000,
        credited: o.stop,
    };
    let mut paid = 0;
    if matches {
        r.submit(&0, &0, &1, &finding);
        for i in 0..3 {
            r.judge(&0, &i, &finding, &true, &fx::h(&e, 100 + i as u8));
        }
        e.ledger().set_timestamp(2800 + 3 * 86400);
        r.close(&0);
        assert_eq!(r.get(&0).status, Status::Final);
        for i in [0, 1, 3] {
            paid += r.collect(&0, &i);
        }
    } else {
        assert!(r.try_submit(&0, &0, &1, &finding).is_err());
    }
    let scores: Vec<_> = v.candidates().iter().map(|m| m.history.score()).collect();
    let result = json!({"synthetic":true,"matched":matches,"paid":paid,"order":read(&dir.join("context.json")),"new_scores":scores,"vault":t.balance(&vault),"reserve":t.balance(&pool)});
    write(&dir.join("result.json"), &result);
    println!("{result}");
}
fn main() {
    let args: Vec<_> = env::args().collect();
    let dir = Path::new(&args[2]);
    match args[1].as_str() {
        "init" => make(dir, 300000),
        "limit" => make(dir, 600000),
        s @ ("A" | "B") => write(&dir.join(format!("{s}.json")), &worker(dir, s)),
        "combine" => combine(dir),
        _ => panic!("init | limit | A | B | combine"),
    }
}
