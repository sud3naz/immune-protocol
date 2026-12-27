use super::*;
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Record {
    pub caught: u32,
    pub missed: u32,
    pub allowed: u32,
    pub false_alarm: u32,
    pub offline_bad: u32,
    pub offline_good: u32,
}
impl Record {
    fn pos(&self) -> u64 {
        self.caught as u64 + self.missed as u64 + self.offline_bad as u64
    }
    fn neg(&self) -> u64 {
        self.allowed as u64 + self.false_alarm as u64 + self.offline_good as u64
    }
    fn rates(&self) -> (u64, u64) {
        (
            10000 * (self.caught as u64 + 1) / (self.pos() + 2),
            10000 * (self.allowed as u64 + 1) / (self.neg() + 2),
        )
    }
    pub fn score(&self) -> u32 {
        let (a, b) = self.rates();
        ((a + b) / 2) as u32
    }
    pub fn eligible(&self) -> bool {
        let (a, b) = self.rates();
        self.pos() >= 10 && self.neg() >= 10 && a >= 6000 && b >= 6000 && self.score() >= 7000
    }
}
#[contracttype]
#[derive(Clone)]
pub struct Member {
    pub key: Address,
    pub operator: BytesN<32>,
    pub model: BytesN<32>,
    pub family: u32,
    pub flow: bool,
    pub expires: u64,
    pub history: Record,
    pub benchmark: BytesN<32>,
    pub revoked: bool,
}
pub fn roster(e: &Env) -> Vec<Member> {
    e.storage()
        .persistent()
        .get(&Key::Roster)
        .unwrap_or(Vec::new(e))
}
pub fn save(e: &Env, g: &Vec<Member>) {
    e.storage().persistent().set(&Key::Roster, g);
}
pub fn dual(c: &Config, base: u32, a: u32, b: u32) {
    assert!(a < 3 && b < 3 && a != b);
    c.panel.get(base + a).unwrap().require_auth();
    c.panel.get(base + b).unwrap().require_auth();
}
pub fn nonzero(e: &Env, h: &BytesN<32>) -> bool {
    *h != BytesN::from_array(e, &[0; 32])
}
// Maximize total score over at most C(8,5)=56 subsets. Ties: lowest registration mask.
pub fn pick(e: &Env, to: &Address, until: u64) -> (Vec<Address>, Vec<BytesN<32>>, Vec<u32>) {
    let members = roster(e);
    let mut active = 0u32;
    let mut flow = 0u32;
    let mut families = [0u32; 8];
    let mut scores = [0u32; 8];
    for (i, m) in members.iter().enumerate() {
        if m.key != *to && !m.revoked && m.expires >= until && m.history.eligible() {
            active |= 1 << i;
            if m.flow {
                flow |= 1 << i;
            }
            families[i] = m.family;
            scores[i] = m.history.score();
        }
    }
    let mut best = 0;
    let mut chosen = 0;
    'sets: for mask in 0u32..(1u32 << members.len()) {
        if mask.count_ones() != 5 || mask & !active != 0 || (mask & flow).count_ones() != 2 {
            continue;
        }
        let mut sum = 0;
        for i in 0..8 {
            if mask & (1 << i) == 0 {
                continue;
            }
            if (0..i)
                .filter(|j| mask & (1 << j) != 0 && families[*j] == families[i])
                .count()
                >= 2
            {
                continue 'sets;
            }
            sum += scores[i];
        }
        if sum > best {
            best = sum;
            chosen = mask;
        }
    }
    assert!(chosen != 0, "no eligible quorum");
    let mut seats = Vec::new(e);
    let mut models = Vec::new(e);
    let mut points = Vec::new(e);
    for group in [chosen & !flow, chosen & flow] {
        for i in 0..members.len() {
            if group & (1 << i) != 0 {
                let m = members.get(i).unwrap();
                seats.push_back(m.key);
                models.push_back(m.model);
                points.push_back(scores[i as usize]);
            }
        }
    }
    (seats, models, points)
}
