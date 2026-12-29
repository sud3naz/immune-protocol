use soroban_sdk::{contracttype, Address, BytesN, Env, Vec, I256};

#[contracttype]
#[derive(Clone)]
pub struct Vendor {
    pub payee: Address,
    pub currency_hash: BytesN<32>,
    pub base_samples: Vec<i128>,
    pub window: Vec<i128>,
    pub spent: i128,
    pub budget_cap: i128,
    pub max_single: i128,
    pub active: bool,
}

#[contracttype]
#[derive(Clone)]
pub struct RiskReport {
    pub median: i128,
    pub mad: i128,
    pub base_median: i128,
    pub base_mad: i128,
    pub high: bool,
    pub over_single: bool,
    pub changed_payee: bool,
    pub currency_mismatch: bool,
    pub over_budget: bool,
    pub vendor_inactive: bool,
    pub allows: bool,
}

fn median(values: &mut [i128; 9]) -> i128 {
    values.sort_unstable();
    values[4]
}

fn score(e: &Env, samples: &Vec<i128>, amount: i128) -> (i128, i128, bool) {
    let mut values = [0; 9];
    for (i, x) in samples.iter().enumerate() {
        values[i] = x;
    }
    let m = median(&mut values);
    // Positive samples make every absolute deviation representable in i128.
    let mad = median(&mut values.map(|x| (x - m).abs()));
    let high = amount > m && {
        let delta = amount - m;
        // For positive integers 4 * delta > m iff delta > floor(m / 4).
        delta > m / 4
            && I256::from_i128(e, delta).mul(&I256::from_i32(e, 6745))
                > I256::from_i128(e, mad).mul(&I256::from_i32(e, 35000))
    };
    (m, mad, high)
}

pub fn evaluate(
    e: &Env,
    v: &Vendor,
    payee: &Address,
    amount: i128,
    currency_hash: &BytesN<32>,
) -> RiskReport {
    let (median, mad, rolling_high) = score(e, &v.window, amount);
    let (base_median, base_mad, base_high) = score(e, &v.base_samples, amount);
    let high = rolling_high || base_high;
    let over_single = amount > v.max_single;
    let changed_payee = payee != &v.payee;
    let currency_mismatch = currency_hash != &v.currency_hash;
    let over_budget = amount > v.budget_cap - v.spent;
    RiskReport {
        median,
        mad,
        base_median,
        base_mad,
        high,
        over_single,
        changed_payee,
        currency_mismatch,
        over_budget,
        vendor_inactive: !v.active,
        allows: amount > 0
            && v.active
            && !high
            && !over_single
            && !changed_payee
            && !over_budget
            && !currency_mismatch,
    }
}
