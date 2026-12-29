#![no_std]
// Read-only. A match is a search hint, never an authorization to transfer.
// One NOVA order per purchase order. No assumption about external payments.
use soroban_sdk::{
    contract, contractclient, contractimpl, contracttype, Address, BytesN, Env, Map, Symbol, Val,
};

#[contractclient(name = "NovaClient")]
pub trait Nova {
    fn order(env: Env, id: u32) -> Map<Symbol, Val>;
}

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Check {
    pub order_id: u32,
    pub state: u32,
    pub ceiling: i128,
    pub paid: i128,
    pub remaining: i128,
    pub requested: i128,
    pub excess: i128,
    pub duplicate: bool,
    pub over_cap: bool,
    pub review: bool,
    pub context: BytesN<32>,
}

#[contract]
pub struct Reconcile;

#[contractimpl]
impl Reconcile {
    pub fn __constructor(e: Env, nova: Address) {
        e.storage().instance().set(&0u32, &nova);
    }
    pub fn check(
        e: Env,
        id: u32,
        context: BytesN<32>,
        vendor: BytesN<32>,
        payee: Address,
        requested: i128,
    ) -> Check {
        assert!(requested > 0);
        let source: Address = e.storage().instance().get(&0u32).unwrap();
        let bill = NovaClient::new(&e, &source).order(&id);
        let get = |name: &str| bill.get(Symbol::new(&e, name)).unwrap();
        use soroban_sdk::TryFromVal;
        assert_eq!(
            BytesN::<32>::try_from_val(&e, &get("context_hash")).unwrap(),
            context
        );
        assert_eq!(
            BytesN::<32>::try_from_val(&e, &get("vendor_id")).unwrap(),
            vendor
        );
        assert_eq!(Address::try_from_val(&e, &get("payee")).unwrap(), payee);
        let ceiling = i128::try_from_val(&e, &get("amount")).unwrap();
        let state = u32::try_from_val(&e, &get("state")).unwrap();
        let settled = u64::try_from_val(&e, &get("settled")).unwrap();
        assert!(ceiling > 0 && settled > 0);
        // State 1 is fully settled. 'paid' in NOVA's Bill tracks guardian rewards.
        // Unresolved/held bills never become payment approvals here.
        let paid = if state == 1 { ceiling } else { 0 };
        let remaining = ceiling - paid;
        let excess = (requested - remaining).max(0);
        Check {
            order_id: id,
            state,
            ceiling,
            paid,
            remaining,
            requested,
            excess,
            duplicate: state == 1,
            over_cap: requested > ceiling,
            review: state != 1,
            context,
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::{testutils::Address as _, IntoVal};
    #[contract]
    struct Mock;
    #[contractimpl]
    impl Mock {
        pub fn order(e: Env, id: u32) -> Map<Symbol, Val> {
            let mut m = Map::new(&e);
            let addr: Address = e.storage().instance().get(&1u32).unwrap();
            for (key, v) in [
                ("payee", addr.into_val(&e)),
                ("vendor_id", BytesN::from_array(&e, &[1; 32]).into_val(&e)),
                (
                    "context_hash",
                    BytesN::from_array(&e, &[2; 32]).into_val(&e),
                ),
                ("amount", 4850000i128.into_val(&e)),
                ("settled", if id == 0 { 0u64 } else { 1u64 }.into_val(&e)),
                ("state", id.into_val(&e)),
            ] {
                m.set(Symbol::new(&e, key), v);
            }
            m
        }
    }
    #[test]
    fn exact_amounts_and_binding() {
        let e = Env::default();
        let nova = e.register(Mock, ());
        let payee = Address::generate(&e);
        e.as_contract(&nova, || e.storage().instance().set(&1u32, &payee));
        let c = ReconcileClient::new(&e, &e.register(Reconcile, (&nova,)));
        let v = BytesN::from_array(&e, &[1; 32]);
        let h = BytesN::from_array(&e, &[2; 32]);
        let paid = c.check(&1, &h, &v, &payee, &1);
        assert!(paid.duplicate && paid.excess == 1 && paid.remaining == 0);
        for s in 2..=8 {
            let held = c.check(&s, &h, &v, &payee, &4850000);
            assert!(held.review && !held.duplicate && !held.over_cap && held.excess == 0);
            let above = c.check(&s, &h, &v, &payee, &4850001);
            assert!(above.over_cap && above.excess == 1);
        }
        for n in [-1, 0] {
            assert!(c.try_check(&1, &h, &v, &payee, &n).is_err())
        }
        assert!(c.try_check(&0, &h, &v, &payee, &1).is_err());
        assert!(c.try_check(&1, &v, &v, &payee, &1).is_err());
        assert!(c.try_check(&1, &h, &h, &payee, &1).is_err());
        assert!(c.try_check(&1, &h, &v, &Address::generate(&e), &1).is_err());
    }
}
