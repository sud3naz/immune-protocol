use soroban_sdk::{contracttype, Address, BytesN, Vec};
#[contracttype]
#[derive(Clone)]
pub struct Config {
    pub owner: Address,
    pub asset: Address,
    pub panel: Vec<Address>,
    pub baseline: BytesN<32>,
    pub next: u64,
}
#[contracttype]
#[derive(Clone)]
pub struct Order {
    pub to: Address,
    pub amount: i128,
    pub ready: u64,
    pub expires: u64,
    pub stop: u32,
    pub clear: u32,
    pub done: bool,
    pub funded: bool,
    pub held_at: u64,
    pub balance_at_hold: i128,
    pub attempted_at: u64,
    pub notes: Vec<BytesN<32>>,
    pub seats: Vec<Address>,
    pub models: Vec<BytesN<32>>,
    pub scores: Vec<u32>,
    pub ledger: u32,
    pub before: i128,
    pub dest_before: i128,
}
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Replay {
    pub snapshot: BytesN<32>,
    pub baseline: BytesN<32>,
    pub ledger: u32,
    pub at: u64,
    pub to: Address,
    pub asset: Address,
    pub vault_before: i128,
    pub recipient_before: i128,
    pub held_out: i128,
    pub held_in: i128,
    pub reference_out: i128,
    pub reference_in: i128,
    pub prior_checks: bool,
}
#[contracttype]
#[derive(Clone)]
pub struct Report {
    pub replay: Replay,
    pub trace: BytesN<32>,
    pub source: BytesN<32>,
}
