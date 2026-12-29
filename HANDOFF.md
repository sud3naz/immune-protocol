> **Arşiv** · Bu devir notu önceki V13 deneyine aittir. Güncel NOVA ve Reconcile sürümü için [ana sayfaya](README.md) ve [başvuru kılavuzuna](SUBMISSION.md) bakın.

# IMMUNE V13 · Proje devri

**Stellar Testnet** · `feat/v13-financial-intelligence` · [Durum kaydı](docs/v13/state.json) · [Çalıştırma kılavuzu](V13.md) · [Bağımsız değerlendirmeler](docs/v13/AGENT-REVIEWS.md)

**Kasa** · [`CCSPWUS35DMAP36M2ILQDPYDYCEGX6CW7KLKDSO755WEOUIFDBQZYU3R`](https://stellar.expert/explorer/testnet/contract/CCSPWUS35DMAP36M2ILQDPYDYCEGX6CW7KLKDSO755WEOUIFDBQZYU3R)

[Dağıtım kaydı](live/site/thirteen.json) ile [optimize edilmiş WASM](immune_v13.wasm) eşleşmeli. Boyut 61.287 bayt, SHA-256 `0a87725b7bf9aef2ab3df519eaedda6907c90964da52bd6010006d750009b5a5`. İlk kayıt sırasında HEAD, V12 tabanına işaret ediyordu. V13 dosyaları henüz commit edilmemişti. Yayımlanan revizyonu teslim sırasında ayrıca kaydet.

## İlk doğrulama

Depo kökünden Node 24+ ve npm ile başla. İlk denetim arşivin iç tutarlılığını, ikinci denetim ayrıca canlı RPC kayıtlarını ve kurulu kodu sınar. Ağ geçmişi silinirse iki sonucu ayrı raporla.

```sh
cd live
npm ci --ignore-scripts
npm run build
node v13/audit.mjs --offline
node v13/audit.mjs
node v13/participant.mjs order 2
npm test
cd ..
cargo test --locked -p immune-v13
```

[36 işlem](docs/v13/TESTNET-EVIDENCE.md) için toplam ücret 74.811.536 stroop. Beş emrin sonuç kodları sırasıyla 1, 7, 2, 1 ve 2. İkinci numaralı emrin ilk sonucu 2, veto sonrası durumu 5. Alıcı +180.000, koruyucu A +3.120, koruyucu B +2.580, kasa −185.700. Sınav ücretleri ilk bakiye ölçümünden önce ödendi.

## Dosya haritası ve açık işler

- [Sözleşme](v13/src/lib.rs) ve [risk hesabı](v13/src/risk.rs) için [durum geçişlerini](docs/v13/ARCHITECTURE.md) izle. Kasa sahibinin yetkileri, muhasebecinin kararları ve oyların sınırları [güven modelinde](docs/v13/PRIVACY-AND-TRUST.md).
- [SDK ve MCP](live/src/thirteen.ts) varsayılan olarak V13 okuma araçlarını açar. Yazma için `IMMUNE_ALLOW_V13=1` ve açık onay gerekir. [Katılımcı CLI](live/v13/participant.mjs) ile imza atmak için yeni bir sınav, uygun kimlik ve açık emir gerekir. Yayımlanan sınav kapalı.
- [Deneme ortamında](live/v13/playground.mjs) gerçek model için `--mode local-llm` seç. `--save-evidence` yayımlanmış kanıtların üzerine yazar. Model dosyalarını, anahtarları veya gerçek faturaları depoya ekleme.
- [Laboratuvar](live/v13/lab.mjs) sonuçları yeniden yazar. Ayrı kopyada çalış. [Deney kaydı](docs/v13/AI-BENCHMARK.md) ve [mali hesap](docs/v13/FINANCIAL-VALUE.md) sentetik veriye dayanır. [Katkı analizi](docs/v13/GUARDIAN-CONTRIBUTION.md) zincir dışındadır. Canlı prim ağırlıklarını muhasebeci belirledi.
- Önce avans kontrolünü temel muhasebe kurallarına ekleyip yeni tedarikçilerle karşılaştır. Ardından SDK ve deney doğrulayıcılarını uyumlu hale getir. Bağımsız işletmecilerle gölge deneme yap. Gerçek tahsilat, gecikme ve yanlış alarm maliyetlerini ölçmeden ana ağa geçme.

Aşağıdaki tarihsel kayıtlar kendi sürümlerine aittir. [V12](V12.md), [V11](V11.md) ve [V10](live/v10/README.md) için önceki bağlantılar korunmuştur.

---

# IMMUNE · V12 proje devri

**28 Aralık 2026 · Stellar Testnet · `feat/v12-unified-protocol`**

## İlk kontrol

[V12 kullanım kılavuzu](V12.md) · [29 işlem ve mutabakat](docs/TESTNET-EVIDENCE.md) · [90 saniyelik gösterim](docs/DEMO.md) · [Açık konular](docs/REMAINING-ISSUES.md)

[Canlı kasa](https://stellar.expert/explorer/testnet/contract/CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR) · `CBVLJWCIP275OUEXEJJIURRWJWAOR4YSJL77KNCT3WSEOVRH5JNYL3SR`

[Optimize edilmiş WASM](immune_v12.wasm) 54.231 bayt (yaklaşık 53 KiB). SHA-256 `f10798b25758c152519ebdf2e3df2443cb735f421ead7621e94397d9a68ba855`. [Manifest](live/site/twelve.json) ağ, roller, varlık, satıcı, kod özeti, [yükleme](https://stellar.expert/explorer/testnet/tx/8f92c7c4ba2fcb320c7bdee1eeaa5a7d00c73438aa6031518e887989fe9df3d1) ve [kurulum](https://stellar.expert/explorer/testnet/tx/f692f392f12193957f729878aea3502ed761406a4cbb0bc41dbc0edb501ad2f0) işlemlerini içerir. V12 ayrı bir dağıtımdır. V10 ve V11 kayıtları, yetkileri ve bakiyeleri eski adreslerde kalır.

V12 şirketin satıcı geçmişini ve açık sınavdan geçen koruyucuların oylarını aynı kasada değerlendirir. Yalnızca bu kasaya yönlendirilen ödemeleri kapsar. V10’un çift muhasebe imzası ve tanık altyapısı V12’ye kendiliğinden taşınmadı. V12’de referansı ve belge özetini kasa sahibi gönderir. Gösterimde tek süreç yedi rolü kontrol etti. İki model ailesi beyanı bağımsız iki işletmeci anlamına gelmez.

### Dosya haritası

| Kaynak | Devralırken bakılacak nokta |
|---|---|
| [Sözleşme](v12/src/lib.rs) ve [risk hesabı](v12/src/risk.rs) | Soroban SDK 26.1.0. `Config`, `Vendor`, `Epoch`, `ExamCommit`, `Guardian`, `Bill`, `Vote`, `Seen`, `Paid` ve `Award` kayıtları. Emir ve sınav numarası u32, tutar i128, zaman ve nonce u64. |
| [Rust testleri](v12/src/tests.rs) | Eşzamanlı bütçe, sınır değerler, iki oy yolu, başarısız transferde geri alma, veto, hak düşümü, yetki ve kayıt ömrü. |
| [TypeScript SDK](live/src/twelve.ts) ve [MCP kaydı](live/src/mcp.ts) | `register12`, XDR kodlama, imza, sınav taahhütleri, model istemcisi, RPC okuma, simülasyon, ücret sınırı ve gönderim. [Node testleri](live/tests/twelve.test.mjs). |
| [Katılımcı](live/v12/participant.mjs) | Durum, satıcı, risk, emir, koruyucu, doğrudan oy, imzalı pusula, sonuçlandırma ve tahsilat. Sınava katılım MCP üzerinden. |
| [Deneme ortamı](live/v12/playground.mjs) | Yeni anahtarlar, Friendbot, WASM yükleme, kurulum, fonlama, sınav, dört emir, veto ve iki tahsilat. Sahip ve muhasebe çağrılarının çalışan örnekleri burada. |
| [Denetim](live/v12/audit.mjs), [deney](live/site/trial12.json), [XDR](live/site/archive12.json) | Beklentiler dört emirlik senaryoya özgü. Yeni bir kasanın keyfî işlemlerini bu betikle doğrulamaya çalışma. |
| [Veri](live/v12/dataset.json), [çalıştırıcı](live/v12/benchmark.mjs), [rapor](live/site/benchmark12.json) | 96 sentetik vaka. Yayımlanan sonuçlar elle yazılmış kurallara dayanır. [Hata analizi](docs/AI-EVALUATION.md). |
| [Web görünümü](live/site/v12.js) ve [paketleme](live/kit.sh) | `#v12` arşivden sonuç gösterir. İstek üzerine Horizon ile dört sonuç, bir veto ve iki tahsilatın dahil olma durumunu kontrol eder. 29 işlem için CLI denetimini kullan. ZIP kökü depodaki `live/` dizinine karşılık gelir. |

### Çalıştırma

Depo kökünde Node 24+, npm ve Rust ile başla. İlk grup yayımlanan veriyi okur. Çevrimiçi komutlar RPC geçmişine bağlıdır. `npm test` ağ kullanan testler içerir. Arşiv denetiminde `Skipped` başarı sayılmaz.

```sh
cd live
npm ci --ignore-scripts
npm run build
node v12/audit.mjs --offline
node v12/benchmark.mjs --offline
node v12/audit.mjs
node v12/participant.mjs status
node v12/participant.mjs order 1
node v11/audit.mjs --offline
node v11/audit.mjs
node v10/offline.mjs
node v10/audit.mjs
npm test
cd ..
cargo test --locked -p immune-v12
cargo test --locked -p immune-v11
cargo test --locked -p immune-v10
```

V12 doğrulama kaydı · Rust V12 25/25, Rust çalışma alanı 120/120, V11 4/4, V10 16/16, Node 62/62. Üç sürümün çevrimdışı ve canlı denetimleri geçti. V12 için yerel Rust testleri ile Testnet’te çalışan WASM’ın doğrulamasını ayrı kaydet. `cargo build --locked -p immune-v12 --target wasm32v1-none --release` hedefi kuruluysa ham modülü üretir. Optimize edilmiş dağıtım dosyasını değiştirmeden önce baytları ve özeti karşılaştır. Yeni kod için yeni dağıtım ve ayrı kanıt seti gerekir.

Yeni bir Testnet denemesi için depo kökünden aşağıdaki komutları kullan. Her çalıştırma yeni hesaplar ve yeni sözleşme oluşturur. Anahtarlar süreç bitince saklanmaz.

```sh
cd live
unset IMMUNE_MODEL
node v12/playground.mjs --confirm
node v12/audit.mjs --offline --sandbox-dir "$HOME/.immune-v12/playground"
node v12/audit.mjs --sandbox-dir "$HOME/.immune-v12/playground"
```

Aynı dizin tekrar kullanılırsa JSON dosyaları yenilenir. Farklı denemelerde `--sandbox-dir PATH` seç. `--save-evidence` yayımlanan üç JSON dosyasını, karşılaştırma betiğinde `--save` yayımlanan raporu değiştirir. Gönderim belirsizse hash ile sorgulamadan tekrar gönderme.

### Sözleşme ve muhasebe

1. Sahip ödeme ve prim bakiyesini ayrı fonlar. `register_vendor` dokuz pozitif örneği, alıcıyı, tek ödeme ve toplam harcama sınırını sabitler. Sahip satıcıyı devre dışı bırakabilir, kasayı duraklatabilir, muhasebeciyi değiştirebilir, koruyucuyu iptal edebilir. Sahip değişimi iki aşamalıdır. Yalnızca serbest fonlar çekilebilir.
2. `open_epoch → commit_exam → reveal_epoch → grade_exam`. Cevap anahtarını sahip veya muhasebe açar. Adayın taahhüdünden sonraki defterde notlandırma yapılır. Pilot sekiz vakada dört doğru STOP ve dört doğru ALLOW ister. Başarılı adayın yetkisi 14 gün sürer. Başarısız deneme önceki yetkiyi silmez.
3. `queue` referansı tüketir ve ödeme tutarını bloke eder. `cancel` açık emrin parasını çözer, referans tüketilmiş kalır. `vote` ve `submit_bundle` aynı `Vote(id, guardian)` kaydını kullanır. Paket 1–16 ayrı Ed25519 imzası içerir. Bir geçersiz oy tüm paketi geri alır. `IMMUNE12_VOTE` alanından sonra kasa, emir, referans, bağlam özeti, koruyucu, model, yön ve nonce XDR olarak imzalanır.
4. `settle` 25 saniye sonra herkes tarafından çağrılabilir. Güncel satıcı, alıcı, iki dokuzlu pencere, tek ödeme sınırı 500.000, toplam sınır 300.000, duraklama ve ödenmiş referans kontrolü önceliklidir. İhlal 7 döndürür. Politika uygunsa 600 saniyelik ek sürenin dolması, eşitlik veya eksik çoğunluk 3 döndürür. Kazanan tarafta iki oy ve iki beyan edilmiş aile gerekir. Yalnızca 1 hem satıcı geçmişini hem transferi kesinleştirir.
5. STOP çoğunluğu 2 döndürür. Muhasebenin `assess` için bir saati vardır. Önceki ödeme isteğe bağlıdır. Belge özeti ve kesintilerle hesaplanan net zararın %3’ü, 100.000 ve serbest havuzun en küçüğü ayrılır. Durum 4 olur. 25 saniyelik veto içinde sahip rezervi geri alırsa durum 5 olur. Aksi halde 3.600 saniyelik tahsilat süresi başlar. Pay, oy anındaki kaliteye göre aşağı yuvarlanır. `claim` yalnızca kayıtlı STOP adresine öder. Durum 4 kalabildiğinden `paid`, `claimed` ve transfer olayını oku. Süreden sonra sahip `reclaim_expired` ile kalanı havuza alabilir.
6. `record_outcome` ile muhasebe oyları birer kez sınıflandırır. Notlandırılmamış başarılı tahsilat doğru STOP sayılır. Başlangıç kalitesi 5.000 baz puan. En az dört meşru karar sonrasında düzeltilmiş özgüllük 7.000 baz puanın altına düşerse hesap oy kullanamaz. Kalite prim payını etkiler, çoğunluk kişi sayısına göre belirlenir. [Formül](docs/ECONOMICS.md) ve [durumlar](docs/ARCHITECTURE.md).

### SDK, model ve MCP

`live/` içinde `node dist/mcp.js` stdio sunucusunu başlatır. [15 aracın alanları](V12.md#mcp) SDK ile eşleşir. `immune_v12_` ön ekiyle `status, vendor, check_risk, orders, order, guardian, epoch` varsayılan olarak açıktır. `init, commit_exam, grade_exam, vote, sign_ballot, submit_bundle, settle, claim` için süreçte `IMMUNE_ALLOW_V12=1` ve çağrıda `confirm=true` gerekir. Bu değer insan onayını kanıtlamaz.

- `IMMUNE_V12_VAULT` veya `--vault` hedefi değiştirir. SDK özel kasada yerel WASM özetini kullanır. `IMMUNE_TESTNET_RPC` bağlantısını ve ağ parolasını doğrula. Normal gönderim sınırı 500.000 stroop. Deneme yükleme ve kurulum çağrıları ayrı sınırlar kullanır.
- `IMMUNE_V12_KEY` ve ayrı ücret hesabı için `IMMUNE_V12_FEE_KEY` mutlak yol olmalı. Varsayılan anahtar `~/.immune-v12/participant.key`, yerel sınav verileri `~/.immune-v12/openings/` altında. İzin 0600. Bunları statik siteye veya Git’e ekleme.
- `IMMUNE_MODEL` tam model adı, `IMMUNE_BASE` OpenAI uyumlu temel adres, `IMMUNE_MODEL_TOKEN` isteğe bağlı gizli belirteçtir. CLI için model özeti adın SHA-256 değeridir. `IMMUNE_V12_CONTEXT` JSON dosyasının ham baytlarını doğrular. Belge verilmezse model yalnızca açık emir alanlarını görür. Canlı deney için `live/` içinde `IMMUNE_MODEL=my-model IMMUNE_BASE=http://127.0.0.1:11434/v1 node v12/benchmark.mjs --live` çalıştır. 96 çağrı ücret doğurabilir.

### Testnet kontrol noktası

| Emir | Sonuç | Kontrol |
|---|---|---|
| 0 | [PAID](https://stellar.expert/explorer/testnet/tx/65cd968ba9b52d1122860d63335f36c8f408065e454d65bfb03cb20688f4fe10) | 90.000 ödendi. Medyan 100.000 → 99.000, harcanan 90.000. |
| 1 | [POLICY_HELD](https://stellar.expert/explorer/testnet/tx/3799d5cf8ed6be5c05594e6528f325cd36882b15e958a5dbed9271a7cd0a0d08) | 124.500 için 2/2 ALLOW. Hareketli medyan kontrolü engelledi. |
| 2 | [AI_STOPPED](https://stellar.expert/explorer/testnet/tx/5f9bc1c4725d15c0baab4f822b3d8f938c2a6e05dfc0744df1d5ed6a507c11b9) | 90.000 tutarında yeni referansla aynı kasım hizmeti. [2.700 ayrıldı](https://stellar.expert/explorer/testnet/tx/43e3eaf507495b367d92ee18156c7ac257fbb7c80d9678b2f760fa9fa06f757b). [Veto](https://stellar.expert/explorer/testnet/tx/cf05060655f53229f3edde17dfa05f8100b0a74d9baf70be152c1e3279126885) havuzu 1.000.000’e döndürdü ve `Key::Award` silindi. |
| 3 | [AI_STOPPED](https://stellar.expert/explorer/testnet/tx/8b218e1022b8ee44df040c88c8362b081050d20a6081cfac038fecb93779fd31) | 90.000 tutarında diğer tekrar. [prior=0 yeniden kabul edildi](https://stellar.expert/explorer/testnet/tx/feec57ef40672014b22c4d836d5682692d979c5be60ca937179b0eccf80b2e7c). 25 saniye sonra [A](https://stellar.expert/explorer/testnet/tx/cd511274167274b64d0c3a75320c981705215130126ee21f473e43b84bb86c75) ve [B](https://stellar.expert/explorer/testnet/tx/2ca011675ced6871d3fcb37af6688f25ce9cf790c94aaad24f29962e8758ab8a) 1.350’şer aldı. |

6485650–6485690 arası 29 işlem. Ücret toplamı 57.891.482 stroop, bunun 55.808.282’si yükleme ve 2.083.200’ü kalan 28 işlem. Zincir dışı oy imzası ücreti 0. Paketleri aktarıcı ödedi. Sınav sonrası farklar kasa −92.700, alıcı +90.000, her koruyucu +1.350. Son durumda `funds=4910000`, `pool=997300`, `locked=0`, `escrow=0`. Toplam 5.907.300.

### Sonraki mühendislik işleri

[Öncelikler](docs/ROADMAP.md) ve [açık konular](docs/REMAINING-ISSUES.md) bağımsız operatör ve kimlik doğrulaması, TEE, şifreli ERP akışı ve geri yazma, bağımsız aktarıcı ve sonuçlandırıcı, kayıt ömrü, dış güvenlik denetimi, görülmemiş vakalarda canlı model deneyi ve tarama aboneliğini kapsıyor. Eski README V3 bölümündeki `test.log` bu kopyada yok. V3 test kaynakları [burada](src/tests.rs).

---

## Tarihsel devir · V11 açık katılım pilotu ve V10 kurumsal ödeme demosu

Aşağıdaki sürüm, paket, site ve test sayıları önceki devir anına aittir. V12 için üstteki komutları ve kanıtları kullanın.

Mete’nin IMMUNE projesini devralıyorsun. Hedef, bir şirketin onaylı ama hatalı ödemesini para çıkmadan durdurmak ve insanların kendi modelleriyle bu karara katılmasını sağlamak. Ürün yalnızca kendisine yönlendirilen kasa taleplerinde karar verir. Başka bir cüzdandan doğrudan gönderilen transferleri engelleyemez. Bir işlemin zincirde başarılı olması da tek başına ödeme yapıldığı anlamına gelmez. Sözleşmenin dönüş değerini ve gerçek token transferini birlikte kontrol et.

Depo kökünden başla. Önce [V11 kılavuzunu](V11.md), [kasa sözleşmesini](v11/src/lib.rs), [istemciyi](live/src/eleven.ts) ve [denetleyiciyi](live/v11/audit.mjs) oku. Sonra [V10](V10.md) ve [kurumsal kasa](v10/src/) ile karşılaştır. Bölüm 9’daki kontroller salt okunurdur. Özel anahtarları paylaşma. Yazma işlemleri için yalnızca ayrı Testnet hesapları kullan.

**En önemli ayrım** V10 şirket hafızasını ve muhasebe imzalarını, V11 ise açık katılımı, bağlayıcı oyu ve ödül ödemesini gösteriyor. İki ayrı sözleşme ve iki ayrı adres var. V11 sınavını geçen bir hesap V10 şirket kasasında otomatik yetki kazanmaz. V10’daki iki durdurmayı Qwen’in tespit ettiği söylenemez. V11 kamuya açık sentetik vaka kalıplarına dayanıyor. Gerçek saldırı, kurtarılan müşteri parası veya mainnet geliri iddiası yok.

## 1. Kaynaklar, sürüm farkı ve teslim kapsamı

| Kaynak | Konum ve doğrulanan durum |
|---|---|
| GitHub | [Foreveranka/immune-protocol](https://github.com/Foreveranka/immune-protocol) · özel depo · varsayılan dal `main` |
| V11 öncesi taban | [1ba7e65](https://github.com/Foreveranka/immune-protocol/commit/1ba7e65a46d6715b05cd2fd8b2ad318212630a16) · V10 |
| Vercel | [Ana site](https://immune-guardian-stellar-v4.vercel.app/) · [Fatura tekrarı](https://immune-guardian-stellar-v4.vercel.app/#demo/2) · [Simülatör](https://immune-guardian-stellar-v4.vercel.app/#lab) · [MCP rehberi](https://immune-guardian-stellar-v4.vercel.app/#mcp) |
| V11 | [Katılım rehberi](https://immune-guardian-stellar-v4.vercel.app/#mcp/guardian11) · [Guardian Kit](https://immune-guardian-stellar-v4.vercel.app/guardian-kit.zip) · [Testnet manifesti](live/site/eleven.json) |
| Kit içeriği | `live/site/guardian-kit.zip` · `0.11.0` · MCP, istemci, derlenmiş program, WASM, örnekler, işlem arşivi ve V11 kılavuzu. |
| Sunum | `SUBMISSION.md`, [site videosu](https://immune-guardian-stellar-v4.vercel.app/demo.mp4), [V10 denetim çıktısı](https://immune-guardian-stellar-v4.vercel.app/audit10.json) V10 bağlamındadır. Başvuru gönderildiğine dair burada kanıt bulunmuyor. |

V11 kaynak kodu ve doğrulama kayıtları bu depoda. `git clone https://github.com/Foreveranka/immune-protocol.git` ile erişim yetkisi olan bir hesap üzerinden klonla. Ayrı bir yama gerekmez. Vercel projesi `immune-guardian-stellar-v4` için yalnızca `live/site/` dizinini yayımla.

Bağımlılıklar, özel anahtarlar, model ağırlıkları, oturum bilgileri ve film stüdyosu depo dışında tutulur. Site videosu `live/site/demo.mp4` içinde.

## 2. Bileşenler ve veri akışı

```text
V10 · şirket ödemesi
Beancount / isteğe bağlı Odoo kontrolü      Stellar ödeme geçmişi
             ↓                                        ↓
Muhasebe ve hazine onayı              Tanık A, B, C → imzalı raporlar
             ↓                                        ↓
       post → request   →  5 koltuklu seçim  →  vote10 → settle / execute
                                                          ↓
                   Soroban ödeme kuralı + geçmiş + bütçe + XLM transferi
                                                          ↓
                       İşlem zarfı + olay kontrolü → muhasebe mutabakatı

V11 · açık katılım
Yerel model / OpenAI uyumlu uç → participant.mjs → MCP istemcisi
                                                       ↕ stdio
                                          dist/mcp.js → eleven.ts → tx11.ts
                                                       ↓
                                        Stellar Testnet RPC → Soroban V11
         Hesap → begin → paper → seal → grade → 14 günlük yetki
    Kasa sahibi → fund → queue → vote → settle → ödeme veya durdurma
              Muhasebe → assess → veto süresi → claim → STOP oyu sahibi
```

- **Zincir** Rust, Soroban SDK `26.1.0`, `wasm32v1-none`. XLM tutarları tam sayı stroop cinsinden, 1 XLM = 10.000.000 stroop. Soroban miktarları i128, bazı zamanlar u64. V10 talep numarası u64, V11 u32. JS tarafında büyük tutarları BigInt ile işle. JSON’da çok sayıda alan metindir.
- **İstemci** Node.js 24+, TypeScript/ESM, Stellar JS SDK, MCP SDK ve Zod. `live/src` kaynak, `live/dist` derleme çıktısıdır. Sözleşme durumunu RPC üzerinden oku. Manifestler ve arşivler geçmişe ait dosyalardır.
- **Web** `live/site` statik dağıtım kökü. Vanilla JS, CSS, esbuild ve Pip için Three.js kullanılır. Tarayıcıdaki simülasyon, arşiv ve canlı okuma ayrı işlevlerdir. Web’den etkinleşen merkezi bir imzalama servisi yok.
- **Operasyon** MCP yerel stdio süreci. Sözleşme çağrısı gereken her aşama bir işlem bekler. Devamlı çalışan kamuya açık model ağı, sponsor API’si, otomatik kuyruk yöneticisi veya periyodik sonuçlandırıcı kurulmadı. Demo betikleri belirli senaryoları çalıştırıyor.
- **Kanıt sınırı** Sözleşme kodu, çağrı, imza, süre, bakiye ve transfer gözlemlenebilir. Bir modelin bağımsız bir kişi tarafından çalıştırıldığı veya fatura iddiasının gerçek ticari kayba karşılık geldiği bu verilerden çıkmaz.

## 3. V11 sözleşmesi ve katılımcı deneyimi

[Stellar Testnet V11 kasası](https://stellar.expert/explorer/testnet/contract/CD53GL7U5UGEXGNYM6K4NVD7FTJBW4GZCCF3DKR6GUYKFK4675QRZUNB) · [Dağıtım işlemi](https://stellar.expert/explorer/testnet/tx/7bbbb48e5900d53b64db687275b16532d38d1481a09301307f2b341a234b682a)

**Kaynak** `v11/src/lib.rs` ve `v11/src/tests.rs`. `live/site/eleven.json` ağ, kod özeti, adresler, yükleme, dağıtım ve fonlama işlemlerinin kaynağıdır. `immune_v11.wasm` SHA-256 değeri `57a82648a0a1972bc481928956d1a75deacbc26ced424e51f773d038240ef741`.

### Roller ve kayıtlar

| Rol | Yetki |
|---|---|
| Kasa sahibi | Ödeme ve prim bakiyesi sağlar. Sabit alıcıya talep açar. İnceleme süresinde primi veto edebilir. |
| Muhasebe imzacısı | Durdurulan yeni talebi önceden ödenmiş yükümlülükle eşleştirir, kesintileri ve kanıt özetini bildirir. |
| Alıcı | Sözleşme kurulurken belirlenen tek ödeme adresidir. |
| Aday / koruyucu | Kendi Testnet anahtarıyla sınava girer. Başarırsa her açık talepte bir bağlayıcı oy verebilir. Yukarıdaki üç rolün adresleri sınava alınmaz. |
| Ücret ödeyen | İsteğe bağlı yerel ücret hesabı fee-bump dış işlemini imzalar. Ücret ödeme yetkisi oy hakkı sağlamaz. |
| Herhangi bir hesap | Süresi gelmiş talebi sonuçlandırabilir veya kayıtlı hak sahibi adına primi tahsil ettirebilir. Alıcıyı değiştiremez. |

`Config` kayıtları owner, book, payee, asset, funds, pool, locked, next, seconds içerir. `Exam` adayın model beyanını, 40 satırı, denemeyi, kapanışı, taahhüdü, skorları ve geçerliliği tutar. `Bill` ödeme referansı, tutar, not, süreler, oy toplamları, durum, önceki ödeme, zarar beyanı ve ödül muhasebesini tutar. `Vote` STOP kararı, model ve tahsilat bayrağıdır. `Seen` aynı referansı tekrar kuyruğa almayı, `Paid` ödenmiş referansı ve `Award` aynı ilk ödemeye tekrar prim bağlanmasını denetler.

### Sınav

1. `begin(g, model)` adayın imzasını ve sıfır olmayan 32 baytlık model özetini ister. İki turda 20’şer vaka üretilir. Her turda 10 ödenmiş ve 10 henüz ödenmemiş fatura var. Sıra karışır, vaka numaraları değişir. Deneme bir saat geçerli.
2. `paper(g)` açık soruları döndürür. `live/src/notes11.ts` sekiz metin kalıbını taşır. Satırın düşük baytı kalıp indeksidir. İlk dört ALLOW, son dört STOP olarak puanlanır. Bu basitlik nedeniyle sonuçlar gerçek bir kör sınav veya model performans kanıtı olarak sunulmamalı.
3. `seal` 40 cevabı sırasıyla 0/1 baytlarına dönüştürüp kasa, hesap, deneme, model, cevaplar ve 32 bayt rastgele tuzu XDR biçiminde bağlayan SHA-256 özetini kaydeder. İstemci açılış bilgisini yerel olarak tutar. `grade` daha sonraki bir defterde cevapları açar. Açılmış cevaplar herkese görünür.
4. Her turda iki sınıftan da en az 9/10 doğru gerekir. Örnek skor dizisi `[10,10,10,10]`. Başarıda 14 gün geçerli yetki otomatik tanımlanır. Başarısız notlandırma sonrası defter sırası `at + 10` değerini geçince veya deneme süresi dolunca yeniden başvuru mümkündür. Geçerli yetkinin de sona ermesi gerekir.

### Talep ve oy

- `fund` ayrı ödeme ve prim bakiyelerini aynı XLM kasasında muhasebeleştirir. `queue` tekil referansı ve en fazla 1.000.000 stroop tutarı kabul eder. Tutar kullanılabilir ödeme bütçesinden düşülerek ayrılır. Kasa sahibi sekiz nottan birini seçer. Modelle paylaşılan ödeme bağlamı bu kısa nottur.
- `vote` imzacı, sınav modeli, referans, önceki oy ve süreyi denetler. Yetki oylama sonundan sonra da geçerli olmalı. **yes = ALLOW, no = STOP**. Oylar açık, her uygun adres bir oy. V10’daki sabit heyet V11’de yok.
- Oylama 45 saniye sürer. `settle` çağrısında kazanan yön en az iki oy ve kullanılan oylarda salt çoğunluk ister. Süre kapandıktan sonraki 600 saniye içinde sonuçlandırılmazsa gecikmiş çağrı 3 döndürür. Tek oy veya eşitlikte de ödeme yoktur. Ödenmeyen miktar kullanılabilir bakiyeye döner. Çağrı gelene kadar kendiliğinden kapanmaz.

| Durum | Anlamı |
|---|---|
| 0 | Kuyrukta. Oy için ayrıca `end` zamanını kontrol et. |
| 1 | Ödendi, XLM alıcıya geçti. |
| 2 | STOP çoğunluğu ile durduruldu. Henüz prim ayrılmadı. |
| 3 | Yeterli karar veya geçerli sonuçlandırma yok. Ödeme ve prim çıkmaz. |
| 4 | Prim ayrıldı. Veto zamanı ve `paid` ile ilgili oyda `claimed` alanını ayrıca kontrol et. |
| 5 | Kasa sahibi primi veto etti. Ayrılan tutar havuza döndü. |

### Prim

Ödenmiş referansın aynısı zaten reddedilir. Denemede aynı borç farklı bir referansla ikinci kez sunuldu. STOP sonrası muhasebe hesabı bir saat içinde `assess` ile önceki başarılı ödemeyi, kesintiyi ve kanıt özetini belirtir. Kasa aynı tutarı, farklı referansı, önceki ödemenin zamanını ve o ilk ödeme için önceden prim ayrılmadığını kontrol eder. Muhasebe hesabı iki referansın aynı yükümlülük olduğunu beyan eder. Özetin arkasındaki ticari belgeleri sözleşme okuyamaz.

```text
net = amount - deductions
pay = min(floor(net × 3 / 100), 30_000, pool)
share = floor(pay / STOP_sayısı)
locked artışı = share × STOP_sayısı
```

%3 **toplam bütçenin** oranıdır. Yuvarlama, tavan ve havuz bakiyesi nedeniyle daha az ödenebilir. Kasa sahibi değerlendirmeden itibaren 45 saniye içinde `veto` kullanabilir. Sonrasında `claim(id, g)` kayıtlı STOP sahibine bir defa ödeme yapar. Kural bir doğru tespit puanı veya tekil marjinal katkı hesabı yapmaz. Bildirilen olaya STOP verenler eşit paylaşır. Veto sonrası ilk ödeme için ayrılan `Award` kaydı korunur.

## 4. V11 yazılım haritası ve MCP

Yollar depo köküne göredir. `live/src/mcp.ts` eski araçları ve `register11` kaydını aynı stdio sunucusunda birleştirir. `live/src/eleven.ts` manifest, imzacı, girdi doğrulama, taahhüt, yerel kayıt ve araç tanımlarını yönetir. `live/src/tx11.ts` Testnet ağ parolasını kontrol eder, işlem kurar, simülasyon yapar, beklenmeyen yetki isteklerini reddeder, ücreti sınırlar ve imzalı işlemi gönderip sonucu bekler. `live/src/core.ts` RPC katmanı, `seven.ts` dağıtılmış WASM özeti kontrolü, `sdk.ts` ağ bilgileri için kullanılır.

| MCP aracı | İşlev |
|---|---|
| `immune_v11_status` | Kasa politikası, havuz, sayaç ve etkin yerel imzacı |
| `immune_v11_paper` | `account` için deneme, vakalar, sonuçlar ve bitiş zamanı |
| `immune_v11_order` | `id` ve isteğe bağlı `account` ile talep, not ve oy |
| `immune_v11_begin` | Model beyanıyla denemeyi açma |
| `immune_v11_seal` | `attempt` ve 40 boolean `stops` ile cevapları kilitleme |
| `immune_v11_grade` | `attempt` ile yerel açılış kaydını kullanarak notlandırma |
| `immune_v11_vote` | `id, model, reference, stop` ile bağlayıcı oy |
| `immune_v11_claim` | `id` ve isteğe bağlı `account` ile sabit hak sahibine prim |

İlk üç araç varsayılan olarak açıktır. Son beş araç için MCP sürecinde `IMMUNE_ALLOW_V11=1`, özel Testnet anahtarı ve çağrıda `confirm=true` gerekir. Bu bayrak ayrı bir insanın onay verdiğini kanıtlamaz. İstemciye işlem başına onay koy. Eski `immune_submit`, `immune_watch`, `immune_seal` ve `immune_guardian` isimleri başka sözleşmelere aittir. V11 için `immune_v11_` ön ekini kullan.

| Dosya | Görev |
|---|---|
| `live/v11/client.mjs` | Stdio alt süreci başlatır. Model API anahtarı MCP parametresi değildir. |
| `live/v11/participant.mjs` | Kullanıcı CLI’ı. Yeni Testnet kimliği, sınav, durum, fatura okuma, model oyu, tahsilat. |
| `live/v11/qwen.mjs`, `live/v7/engine.mjs` | Yerel GGUF, sabit ağırlık özeti, istem ve katı STOP/ALLOW ayrıştırıcısı. |
| `live/v11/setup.mjs`, `deploy.mjs` | Örnek hesaplar, Friendbot, WASM yükleme, kasa oluşturma ve ilk fonlama. Yalnız yeni ve ayrılmış test ortamında. |
| `live/v11/operator.mjs` | Sahibin queue/settle/veto ve muhasebenin assess işlemleri. Rol anahtarını manifestle karşılaştırır. |
| `live/v11/demo.mjs`, `sponsored.mjs` | İlk 26 işlemlik demo ve 14 işlemlik sponsorlu takip. Sabit ID ve yerel deneme hesaplarına bağlı. |
| `live/v11/probe.mjs` | Dört ek notla Qwen davranışı. Çıktı `live/site/probe11.json`. |
| `live/v11/audit.mjs` | İki denemenin makbuzlarını çözümler. Kod özeti, iç ve varsa dış imza, çağrı, cevap, transfer, beyan özeti ve ücret kontrolü. Sabit örnek beklentileri içerir. |

### Yerel ayarlar

- `IMMUNE_MODEL`, `IMMUNE_BASE` ve isteğe bağlı `IMMUNE_MODEL_TOKEN` ile OpenAI uyumlu istemci kullanılır. Varsayılan `http://127.0.0.1:11434/v1`. HTTP yalnız loopback, uzak bağlantı HTTPS. Modelle paylaşılanlar sistem talimatı ve nottur. Çıktı tam `ALLOW` veya `STOP` olmalı. HTTP yolunda model özeti ad ve isteme dayanır.
- `IMMUNE_QWEN_GGUF` yerel Qwen2.5 0.5B Instruct Q4_K_M yolunu seçer ve HTTP’ye göre önceliklidir. Sabit SHA-256 `74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db`. Ek bağımlılıklar `live` içinden `npm ci --prefix v7 --ignore-scripts` ile kurulur. GGUF dosyası pakette yok.
- `IMMUNE_V11_KEY` ve `IMMUNE_V11_FEE_KEY` dosya yollarıdır. Varsayılan katılımcı yolu `~/.immune-v11/participant.key`, deneme açılışları `~/.immune-v11/openings/`. Dosyalar yerel, özel ve 0600 izinli tutulur. Ücret anahtarı opsiyoneldir. Her iki anahtara aynı makineden erişilen sponsorlu deneme, uzaktaki bağımsız bir sponsor hizmetini göstermiyor.
- `IMMUNE_TESTNET_RPC` destekleyen Node süreçlerinde RPC adresi değişebilir. `client.mjs` alt sürece sınırlı ortam aktarır. Özel RPC kullanacaksan gerçek alt sürecin bağlantısını da doğrula. Varsayılan `https://soroban-testnet.stellar.org`. İstemci yazma çağrılarında ücret sınırı 500.000 stroop. Zaman aşımında aynı işlemi tekrarlamadan önce hash ile kontrol et.

## 5. Deney kanıtları ve ekonomi

`live/site/trial11.json` ilk 26 işlemi, `sponsored11.json` sonraki 14 işlemi, `archive11.json` iki deneydeki 40 işlem için zarf, işlem sonucu ve meta verinin XDR kayıtlarını içerir. Dağıtım, fonlama ve ayrı katılım denemesi bu 40’a dahil değildir. Tüm değerler **test stroop** cinsindendir.

| Ölçüm | İlk deneme | Sponsorlu deneme |
|---|---:|---:|
| Ödenen talep | ID 0 · 400.000 | ID 2 · 800.000 |
| Farklı referansla durdurulan talep | ID 1 · 400.000 | ID 3 · 800.000 |
| STOP sayısı | 3 | 2 |
| Toplam prim | 12.000 | 24.000 |
| Kişi başına prim | 4.000 | 12.000 |

- İlk denemede Qwen, 1-NN ve basit karar ağacı 40/40 aldı. Her şeye ALLOW veren kontrol modeli `0/10/0/10` aldı ve oy yetkisi kazanamadı. Uygunsuz ve tekrarlı oy girişimleri simülasyonda reddedildi. Qwen hesabının sınav ve iki oy gideri 205.461, aldığı prim 4.000, net değişimi −201.461 stroop oldu. Tahsilat ücretini başka hesap ödedi.
- İkinci denemede yeni Qwen hesabı sınava girdi, karar ağacı mevcut yetkisini kullandı. Her iki koruyucunun bakiyesi 12.000’er stroop arttı. Yerel ücret hesabı 313.718 stroop harcadı. Bu yalnızca sponsorun karşıladığı işlemler içindir. Şirketin kuyruk ve muhasebe çağrıları buna dahil değildir. Sponsor ücreti toplam primin yaklaşık 13 katıdır. Bu deneme ürünün kârlı olduğunu göstermiyor.
- Devirde yeniden okunan defter `6484047`. Kullanılabilir fon 8.800.000, ödül havuzu 964.000, kilitli prim 0, sonraki ID 4. Bu bir anlık görüntüdür. İki senaryonun tüm talepleri kapalıdır. Dışarıdan yeni katılımcı sınava girebilir. Oy vermesi için sahibin yeni talep açması gerekir.
- Ayrı temiz kurulumda yerel Qwen’e OpenAI uyumlu arayüzden 40 çağrı ile [katılımcı sınavı](https://stellar.expert/explorer/testnet/tx/3ba30efc119806d0cd0d19c43857f7e81a15b7c67945f2e1a755127cb4226b91) tamamlandı. Bu makbuz puanı gösterir. Modelin kimliği yerel deneme kaydına dayanır.
- `probe11.json` içindeki eğitim dışı dört cümlede Qwen tümüne ALLOW verdi. İki ödenmiş faturayı kaçırdı. Sınav skorunu gerçek dünya güvenilirlik oranı olarak kullanma.

**Sponsorlu senaryonun zincir bağlantıları** · [Sınav](https://stellar.expert/explorer/testnet/tx/46c51bff0ca88c9224f586f3b89aa0c1c0db2a584d8e98a3085c696d336756db) · [İlk ödeme](https://stellar.expert/explorer/testnet/tx/c49ee763efa8e1ae6e5ac8ce016d7fb608669938441111effab6e3f23f2cc76e) · [STOP](https://stellar.expert/explorer/testnet/tx/0467801cda3cc9171feb829e5ae671abb8f16b7a7bce241ed96c719eefda46e3) · [Durdurma](https://stellar.expert/explorer/testnet/tx/59c6a36f5922d0662f02a4b10f3abd13016ab3f25a700280af641cb1b122adea) · [Muhasebe](https://stellar.expert/explorer/testnet/tx/d9bbc4134187268b45ef0aeefeb523a366c28a5099cce274b5a0f7a682511011) · [Prim A](https://stellar.expert/explorer/testnet/tx/3c81408970aaafa5bcd322064af9ddc5919ab8ccabc60cb19f158b8b1532654c) · [Prim B](https://stellar.expert/explorer/testnet/tx/c9813bc3fa0a922235311ce0bf84cd6695c38e4578303c4abfb7a6dee95fdebe)

## 6. V10 şirket kasası

[V10 Testnet adresi](https://stellar.expert/explorer/testnet/contract/CC6V7EXQMJTB5LIS74WM2AGRXQAJBXCPXLZAD3VWD6A5XKIBCVU34JHC) · `live/site/ten.json` · `V10.md` · `live/v10/README.md`.

1. **Veri girişi.** `live/v10/ledger.py`, `trial.beancount` ve `settlements.beancount` ile çift taraflı kayıt ve mutabakat yapar. Beancount 3.2.3 kullanılır. `odoo.mjs` isteğe bağlı salt okunur Odoo 19 JSON-2 karşılaştırması yapar. Odoo yalnızca taklit yanıtlarla sınandı. Müşteri hesabı veya canlı ERP yazımı yok.
2. **Yetki.** `v10/src/gate.rs` ve `book.rs`, `live/v10/registry*.mjs`, `join.mjs` ve `consent.mjs` üzerinden operatör, tanık ve profil kurallarını incele. Muhasebe ve hazine ayrı imza atar. Başlangıçta dokuz ödeme operasyonu içeren [tek geçmiş işlemi](https://stellar.expert/explorer/testnet/tx/c53db2ef2a7152890e6e262fb4f2d392ceeacd2276872d93ba7c4ac39d3f4770) kullanılmıştır.
3. **Tanıklık.** `.github/workflows/witness.yml` ile V10’da üç Ubuntu çalışma ortamı kullanıldı. Aynı yönetici, aynı Qwen ağırlıkları ve ortak örnek veriler. `worker.mjs` tanıklığı, `submit.mjs` koruyucu oyunu üretir. A+B, B+C, A+C rapor çiftleri kullanıldı. Donanım ispatı veya üç bağımsız kurum yok. GitHub Actions geçmişi özel depo erişimi ister.
4. **Oy kuralı.** Beş koltuktan en az üç geçerli oy gerekir. 0–2 ve 3–4 gruplarından en az birer koltuk, ayrıca üç tanığın toplam kapsamı gerekir. Yetki ve geçerlilik tekrar kontrol edilir. Pilotun bekleme süresi 210 saniye, talep ömrü 1.800 saniye. `settle` veya `execute` sahibi tarafından çağrılır.
5. **İstatistik.** `v10/src/risk.rs` ve `live/src/mandate.ts` sabit ve hareketli dokuzlu pencereyi karşılaştırır. m medyan, d tutar eksi medyan, MAD mutlak sapmaların medyanıdır. Herhangi bir profilde hem `4d > m` hem `6745d > 35000 × MAD` sağlanırsa yüksek tutar kontrolü tetiklenir. Sabit alıcı değişikliği, 500.000 stroop tek ödeme sınırı ve başlangıç medyanının üç katı harcama sınırı ayrıca denetlenir.
6. **Ödeme.** `v10/src/lib.rs` geçmişi, toplam harcamayı ve ödenmiş referansı aynı transfer çağrısında günceller. Yalnız başarılı ödemeler pencereye girer. `live/src/books.ts` işlem zarfı, fonksiyon, tutar ve token olaylarını inceler. `live/src/nine.ts` içindeki `audit9` V10 tarafından da kullanılır. `live/v10/audit.mjs` canlı denetim, `offline.mjs` arşiv kontrolü ve `reconcile.sh` yerel mutabakat içindir.

| V10 talebi | Tutar | Sonuç ve nedeni |
|---|---:|---|
| [001](https://stellar.expert/explorer/testnet/tx/47af975d69003a318f907272ad454e1b145f6d2135fdc8ddac0970fba8715b81) | 90.000 | Ödendi. Hareketli medyan 100.000’den 99.000’e düştü. |
| [002](https://stellar.expert/explorer/testnet/tx/f98d46ddc8a69c6c841ffdca33743d358a0390eb6f740af93fe653d5a79da738) | 124.500 | Başlangıç medyanına göre %24,5, yeni medyana göre yaklaşık %25,76 artış. Yeni sınırı aştı. |
| [003](https://stellar.expert/explorer/testnet/tx/e4eb1d50cd21a16dd0debc6d565a639eeed60ae826ff7f1bc051dd9fb1479382) | 100.000 | Alıcı değiştiği için tutuldu. |

V10’da kaydedilen 18 model yanıtı sabit onay metnine ALLOW verdi. İki durdurmayı belirleyen unsur ödeme kurallarıydı. Ödenmemiş ticari borç 224.500 stroop. Bu rakam doğrulanmış zarar veya V11 prim matrahı değildir.

## 7. Önceki sürümler ve ortak modüller

Her sürümün sözleşme adresi, oylama kuralı ve rol dağılımı ayrı incelenmeli. Yeni sürüm numarası eski her özelliğin taşındığını göstermez.

| Bölüm | Uygulama ve okunacak kaynak |
|---|---|
| İlk pilot / V3 | `src/lib.rs`, `src/selection.rs`, `src/shared.rs`, `lab/`, `V3.md`. Aday seçimi, itibar, yeniden oynatma, işlem simülasyonu ve katkı deneyleri. |
| V4 | `shadow/`, `live/src/sdk.ts`, `live/python/`, `V4.md`. 20 örnek ödeme, model puanı, sıralama, bağlayıcı olmayan Shadow görüşü ve ilk MCP araçları. |
| V5 | `src/arena.rs`, `live/src/arena.ts`, `V5.md`. İki tur, cevapları önceden özetle kilitleme, sonradan açma ve önceki kabul akışı. |
| V6 | `proof/`, `rewards/`, `live/src/proof.ts`, `V6.md`. Çift kaynak, küçük bir doğrusal modelin zincirde tekrar hesaplanması, sertifika, inceleme ve itiraz. Bu mekanizma genel bir LLM ispatı sağlamaz. |
| V7 | `v7/`, `live/v7/`, `live/src/seven.ts`. Sertifika, sabit model sürümü, tanık imzaları, harici sağlayıcı denemeleri. |
| V8 | `v8/`, `live/v8/`, `live/src/eight.ts`, `books.ts`. Mükerrer faturalar, muhasebe imzaları ve işlem kanıtı. |
| V9 | `v9/`, `live/v9/`, `live/src/nine.ts` ve `mandate.ts`. Şirket davranışı, kurumsal kimlik ve operatör kayıt düzeni. |
| V10 | `v10/`, `live/v10/`, `live/ten-*.mjs`, `live/ten-ui.js`. Hareketli ödeme geçmişi, şirket kontrolleri, muhasebe ve tanık makineleri. |
| V11 | `v11/`, `live/v11/`, `live/src/eleven.ts`. Ayrı katılım ve prim kasası. V11’in ödül muhasebesi kendi sözleşmesindedir. |

Adresleri kopyalamak yerine `live/site/net.json` ile `seven.json`, `eight.json`, `nine.json`, `ten.json`, `eleven.json` dosyalarını kullan. `net.json` içindeki vault eski pilotun adresidir. V11’de kasa adresi `eleven.json` üzerinden seçilir.

## 8. Web, Pip ve film

- `live/site/index.html` ve `desk.js` giriş ve hash yönlendirme. `replay.js` fatura ekranı, `simulator.js` ve ilişkili modüller hesap deneyi, `guide.js` geliştirici rehberi. `#demo/1` ilk fatura, `#demo/2` ikinci fatura, `#lab` simülatör. Ekrandaki bir tabanlı sıralama ile sıfır tabanlı sözleşme ID’sini karıştırma.
- `live/site/flight.js`, `pilot.js`, `roaming.js`, `puppet.js` ve `three-pip.js` Pip’in hareketi, sayfadaki boş alanlar ve 3D çizimiyle ilgilidir. Etkileşimli, sakin ve gizli modlar korunmalı. Mete Pip’in imleci takip etmesini, metinleri örtmemesini, eğik kâğıt fiş ve barkod görselinin geri gelmemesini istedi.
- `live/build.sh` TypeScript ile `ten-ui.js`, `lab-ui.js` ve `archive-ui.js` girişlerini derler. `live/kit.sh` derleyip dağıtılan ZIP’i üretir. Tek başına `npm run build` site paketlerini ve ZIP’i yenilemez. `live/site/vercel.json` güvenlik başlıklarını içerir. Gerçek anahtar veya muhasebe belgesini statik köke koyma.
- V11 için `#mcp/guardian11` rehberi eklendi. Etkileşimli V11 imzası yerel MCP/CLI üzerinden gerçekleşir. Ana web deneyimi V10 tekrarlarına odaklıdır.
- Mac’te ayrı film klasörü `film-pip/`. `IMMUNE-Pip.mp4`, `IMMUNE-Guardians.mp4` ve `IMMUNE-Guardians-59s.mp4` burada. `GUARDIANS.md`, `guardians.mjs`, `gmix.py` ve `gfinish.sh` üretim notlarıdır. Guardians filmi V10 faturası, eski MCP önizlemesi, V6 sınavı ve eski prim rezervini bir arada kullanır. Bu film V11’in tahsilat kanıtı olarak sunulmamalı. Film klasörü depoya dahil değil.

## 9. Sıfırdan okuma ve doğrulama

Klonladığın `immune-protocol` dizininde başla. Aşağıdaki denetimler özel anahtar gerektirmez. Node 24 veya üstü, npm ve normal Rust toolchain gerekir.

```sh
cd live
npm ci --ignore-scripts
npm run build
node v10/offline.mjs
node v11/audit.mjs --offline
node v11/participant.mjs status
node v11/participant.mjs order 3
node v11/audit.mjs
node v10/audit.mjs
npm test
cd ..
cargo test --locked -p immune-v11
```

`npm test` bazı ağ kontrolleri içerir. Canlı sorgular Testnet geçmişi ve RPC erişimine bağlıdır. Arşiv kontrolü kendi içindeki tutarlılığı gösterir. Arşivdeki işlem meta verileri tek başına zincire dahil olmayı kanıtlamaz. RPC’den veri gelmediğinde çevrimdışı sonucu güncel ağ doğrulaması diye sunma.

```sh
# İsteğe bağlı, depo kökünden yerel web
cd live
sh build.sh
python3 -m http.server 7319 --bind 127.0.0.1 --directory site
```

Yerel adres `http://127.0.0.1:7319/`. Tam Rust çalışma alanı için kökte `sh verify.sh` kullanılır. Bu betik Stellar CLI, Rust `wasm32v1-none` hedefi ve Python da kullanır. V11 derleme komutu `cargo build --locked -p immune-v11 --target wasm32v1-none --release`. WASM değişirse eski adresin kodunu temsil ettiği varsayılmamalı. Devir kontrolünde tüm eski sürümler için tam verify.sh koşturulmadı.

**V11 devrinde kontrol edildi** · temiz kopyada Node 25.6.0 ile kurulum, TypeScript derlemesi ve 52/52 test. Dört V11 Rust testi geçti. V10 üç fatura ve V11 iki deneme hem çevrimdışı hem canlı olarak tekrar okundu. Yeni bir zincir işlemi başlatılmadı. İlk kullanım talimatları ve yazma komutları `V11.md` içinde. Yeni bir kasa kurmak için yayımlanmış manifestleri ve arşivleri koru, yeni çalışma kopyası ve test kimlikleri kullan. `demo.mjs` ile `sponsored.mjs` sabit ID’lere göre geçmiş kayıttan devam eder. Bunları tekrar çalıştırmak yeni bir gösterim üretmeyebilir. `audit.mjs --save` yerel arşivi yazar.

## 10. V11 devrindeki açık konular

1. **Katılım ve güven.** Sekiz şablonlu sınav öğrenilebilir. Bir adres bir insanı temsil etmek zorunda değil. Zincir beyan edilen modelin çalıştığını doğrulamıyor. İki oy koşulu iki bağımsız kuruluş anlamına gelmez.
2. **Kurumla entegrasyon.** V10’un imzalı kayıtları, tanık rolleri ve harcama kuralları açık V11 kasasında uygulanmıyor. V12 satıcı kurallarıyla açık oylamayı birleştirdi. Dış modellere gerçek şirket verisi aktarımı halen açık bir konu.
3. **Ödül kanıtı.** Aynı tutar, alıcı ve imzalı beyan tek başına aynı ticari borcu ispatlamaz. Gerçek müşteri verisi, karşı olgu ve geri alınabilir miktar bağımsız şekilde doğrulanmadı. Ödül tavanı, veto süresi ve şirket maliyeti gözden geçirilmeli.
4. **İşletim.** Sabit alıcı, XLM, kısa süreler, deneme anahtarları, Testnet geçmişi ve manuel sonuçlandırma pilotun sınırlarıdır. Yetki yenileme, rol değişimi, sözleşme ve veri ömrü, kesinti yönetimi, sponsor bütçesi ve bağımsız denetim üretim öncesi açık konular.
5. **Yayın.** Site, V11 Guardian Kit, video ve başvuru metni farklı kapsamlar içeriyor. V10 örneklerini V11 işlem kanıtlarından ayrı tut.
