# IMMUNE V11 · Permissionless AI Guardians on Stellar Testnet

[Mimari ve devir rehberi (TR)](HANDOFF.md) · [Live V11 guide](https://immune-guardian-stellar-v4.vercel.app/#mcp/guardian11)

[Join with your own model and verify the payouts](V11.md). V11 is a separate permissionless voting pilot using synthetic invoices. V10 remains the accounting and company memory demo.

# IMMUNE • A Soroban payment vault with memory

[Live product](https://immune-guardian-stellar-v4.vercel.app/) · [90-second demo](https://immune-guardian-stellar-v4.vercel.app/demo.mp4) · [Submission text](SUBMISSION.md) · [Operator guide](live/v10/README.md) · [Research and limits in Turkish](V10.md)

Select any of the three signed invoices and press **Verify on Stellar**. The browser checks the deployed code, payment policy, both book signatures, witness reports, guardian votes and transfer events against Stellar Testnet. No wallet is required. Archived checks remain available when RPC history expires. The live check explicitly reports unavailable evidence.

## Run locally

Use Node 24 or newer and Python 3. For the accounting adapter install Beancount 3.2.3 in a virtual environment. Start at repository root.

```sh
cd live
npm ci --ignore-scripts
sh build.sh
node v10/offline.mjs
node v10/audit.mjs
npm test
python3 -m http.server 7319 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:7319. For a network-independent contract test at repository root run `cargo test --locked -p immune-v10`. The workspace check `sh verify.sh` also uses the wasm32v1-none Rust target, Stellar CLI and a byte comparison with supplied WASM binaries. The live tests require Testnet history. Scripts with demo signing keys are deployment fixtures and cannot be used to spend from the published vault. No secrets are included.

## Evidence

| Invoice | Requested XLM | Result | Testnet ledger |
|---|---|---|---|
| V10-001 | 0.00900 | Paid | [6465350](https://stellar.expert/explorer/testnet/tx/47af975d69003a318f907272ad454e1b145f6d2135fdc8ddac0970fba8715b81) |
| V10-002 | 0.01245 | Held, amount | [6465397](https://stellar.expert/explorer/testnet/tx/f98d46ddc8a69c6c841ffdca33743d358a0390eb6f740af93fe653d5a79da738) |
| V10-003 | 0.01000 | Held, payee | [6465398](https://stellar.expert/explorer/testnet/tx/e4eb1d50cd21a16dd0debc6d565a639eeed60ae826ff7f1bc051dd9fb1479382) |

[Manifest](live/site/ten.json) · [WASM](immune_v10.wasm) · [Payment contract](v10/src/lib.rs) · [Signed witness reports](live/site/ten-records.json) · [Accounting records](live/v10/trial.beancount)

Three Ubuntu VMs ran the same local Qwen model under one GitHub administrator. The demo books are synthetic. The policy checks enforced both holds. This prototype has no independent corporate custody, hardware attestation or production authorization.

## Earlier experiments

# IMMUNE V9 · İmza geçerli. Ödeme olağan mı?

[Canlı Testnet deneyi](https://immune-guardian-stellar-v4.vercel.app/#nine) · [Araştırma ve işlem kanıtları](V9.md) · [Guardian Kit ve MCP](live/README.md)

Çift imzalı üç sentetik faturadan biri ödendi. %85 tutar artışı ve yeni alıcı ayrı ayrı durduruldu. Üç tanık aynı bilgisayarda çalıştı. Dış kurum katılımı henüz doğrulanmadı. Yalnız Testnet için.

# IMMUNE V8 · İki talep, tek ödeme

[Canlı Testnet deneyi](https://immune-guardian-stellar-v4.vercel.app/#eight) · [Araştırma ve işlem kanıtları](V8.md) · [Operatör kurulumu ve MCP](live/README.md)

Aynı sentetik fatura için iki ödeme denendi. İlkinde 0,04 test XLM çıktı, ikincisinde kasa ödeme yapmadı. Üç tanık ayrı anahtarlarla aynı bilgisayarda çalıştı. Harici kurumlarla doğrulama yapılmadı. Sadece Stellar Testnet için.

# IMMUNE V7 · Sertifikalı kasa

[Canlı demo](https://immune-guardian-stellar-v4.vercel.app/#seven) · [Araştırma ve güven sınırları](V7.md) · [SDK ve MCP](live/README.md)

Bu Testnet sürümünde yerel Qwen ve ayrı tanık imzaları kullanılıyor. Sağlayıcı donanım kontrolü ayrı sınandı. Ana ağ için uygun değildir.

# IMMUNE V6 · Doğrulanabilir model ve V5 prim havuzu

[Canlı test](https://immune-guardian-stellar-v4.vercel.app/#verified) · [Prim incelemesi](https://immune-guardian-stellar-v4.vercel.app/#premium) · [Araştırma, teknik sınırlar ve doğrulama](V6.md) · [Guardian Kit](live/README.md)

Aşağıda önceki sürümlerin deneyleri yer alıyor. Güncel sınav ve prim akışı için V6 kılavuzunu kullan.

# IMMUNE v5 · Blind Challenge Arena

[Canlı Arena](https://immune-guardian-stellar-v4.vercel.app/#arena) · [Testnet kanıtları, güven sınırları ve operatör rehberi](V5.md) · [Katılımcı kiti](live/README.md)

# IMMUNE v4 · Guardian Lab

[Canlı Stellar Testnet demosu](https://immune-guardian-stellar-v4.vercel.app) · [Testnet kanıtları ve operatör akışı](V4.md) · [Python, TypeScript ve MCP](live/README.md)

# IMMUNE v3 · Korumalı kasa ve %3 prim

[V3 deneyleri](demo.html) · [Simülasyon, itibar ve kimlik](V3.md) · [Prim demosu](premium.html) · [Kasa oylaması](guardians.html) · [Araştırma ve doğrulama kılavuzu](RESEARCH.md) · [Testler](test.log)

Stellar Soroban için yerel prototip. İki sözleşme tek bir DAO'nun tek varlıklı, önceden fonlanmış kasasını ve ayrı ödül bütçesini yönetir. Aşağıdaki v3 HTML dosyaları çevrimdışı anlatımdır. Canlı Testnet sürümü yukarıdaki v4 bağlantısındadır. Gerçek varlık yatırmayın.

## Hızlı deneme

1. demo.html içinde 300.000 ve 600.000 emirlerini karşılaştır. “Primi ve itirazı dene” bağlantısını aç. Üç kez “Sonraki onay” seç. 6.000 ayrılır ve kasadan para çıkmaz.
2. İtiraz et ve iki ret seç. Rezerv 10.000’e döner. Asıl emir kapalı kalır.
3. Sıfırla, onayları tekrarla, itiraz süresini bitir ve payları öde. Eksik rezerv ve mükerrer olay örneklerini ayrıca dene.
4. Aynı işlemi yerel Soroban sanal makinesinde iki derlenmiş sözleşmeyle doğrulamak için aşağıdaki komutları kullan. Test kimlikleri ve yapay olay kullanılır.

```sh
rustup target add wasm32v1-none
./verify.sh
python3 lab/score.py lab/labels.json lab/predictions.json model-1
```

Python 3 ve Rust gerekir. verify.sh yerel deney verilerini yeniden oluşturur. Kendi modelinizin kayıtlarını farklı yolda saklayın. Örnekler [etiket dosyası](lab/labels.json) ve [kararlar](lab/predictions.json). Tarayıcı testi için yerel Playwright ve Chrome kurulu ortamda node check-demo.mjs çalıştırılabilir. Yeni sürümün kurucu ve veri yapıları v2 ile doğrudan uyumlu değildir.

WASM testi kökteki iki dosyayı yükler. Kod değiştiğinde önce derle ve tekrar kopyala. SDK 26.1.0. wasm_settlement için üç alıcıya 2.000’er birim ödenmesi, rezervin 4.000’e inmesi ve kasada 1.000.000 kalması beklenir. paired_transfer_and_paid_once izinli ve durdurulmuş iki sentetik yolu karşılaştırır.

## Sözleşme arayüzü

- [Kasa](src/lib.rs) sahibi, varlık, 16 farklı görevli adresi ve referans politika özetiyle kurulur. Sırayla 3 kayıtçı, 3 etiketçi, 2 simülasyon görevlisi, 5 inceleyici ve 3 itiraz üyesi atanır. enroll ile en çok 8 aday kaydedilir. Her emir için uygun beşli seçilir. Koltuk 0–2 yetki, 3–4 nakit akışı değerlendirir. Her iki grubun katıldığı aynı yönlü en az 3 oy gerekir. Üye yalnızca bir kez oy kullanır. Fon hareketi yetkisi kasa sahibindedir.
- [Rezerv](rewards/src/lib.rs) kasa adresi ve pozitif tavanla kurulur. Hakemler kasadan okunur. Her DAO tek resmî rezerv belirler. Üyelerin, kasa sahibinin ve koruyucuların adresleri ayrıdır. Kasa ve prim sözleşmesi aynı token ile ayrı ayrı fonlanır. Tavan token'ın en küçük birimindedir. Örnekteki değerler dolar değildir.
- queue alıcı ve tutarı belirler. İlk 300 saniyede review veya 32 bayt rapor referansıyla flag kullanılır. Rapor vermeden durdurmak mümkündür, fakat prim için durduranların tamamının ayrı raporu gerekir. İki grup koşulu nedeniyle bazı kararlarda dört koruyucu olabilir.
- 300. saniyeden 1800. saniyeye kadar sahibi settle çağırır. true para gönderildi, false fonlu bir ödeme girişimi durduruldu anlamına gelir. İzin eksikliği, geçersiz zaman veya tekrar çağrı hata verir. Eski execute yolu tutulan emirde kayıt bırakmaz. Yeni emir sıfırdan incelenir.
- commit ve attest ile iki simülasyon görevlisi raporlarını bağlar ve açar. matched geçerli olmalı. Emir süresi dolunca grade ile ayrıca 2/3 risk etiketi gerekir.
- Emir sona erdikten sonraki 7 günde submit iki farklı inceleyicinin yetkisini ister. Finding.credited durdurma bit maskesine tam eşit olmalı. Örneğin 0, 1, 3 için 11 kullanılır. Başvuru ve oy ayrı işlemlerdir. Başvuran iki inceleyici de oy kullanabilir.
- judge ile 7 gün içinde 3/5 onay Notice aşamasını açar. Üç ret dosyayı kapatır. Her üye aynı Finding ve kendi farklı görüş referansını yetkilendirir. Kabulde tavan ve serbest rezerv uygulanır. Pay başına bir alt birim kalmıyorsa prim reddedilir.
- Herkes 72 saat içinde challenge ile bir itiraz başlatabilir. appeal ile ayrı kurulun iki ret oyu primi düşürür. İki destek oyunda dahi itirazdan itibaren yedi gün beklenir. İnceleme veya itiraz eşiği dolmazsa prim reddedilir. İtiraz edilmeyen prim 72 saat sonunda kesinleşebilir.
- Süre dolunca herkes close çağırabilir. Otomatik zamanlayıcı yok. collect her hak sahibine yalnızca bir kez ve yalnızca kayıtlı adresine ödeme yapar. Kalan alt birimler küçük koltuk indeksinden başlanarak dağıtılır. Hakemler pay almaz. Reddedilen dosya aynı olay kimliğiyle yeniden açılamaz.

## Güven sınırları

Başvurular ayrılmış rezervi paylaşamaz. Ödeme emirleri ise kasadaki bakiyeyi önceden rezerve etmez. Dosyalar arası ekonomik çakışmayı kurul denetler. İki inceleyicinin geçersiz içerikli dosya sunarak bir olayı tüketmesi mümkündür. Dosya düzeltme, yönetici çekimi, tam kapasitede yeni üye ekleme, kayıp anahtar kurtarma, TTL bakımı ve rezervler arası tekil kayıt mekanizması yok. İki nakit akışı üyesi de yoksa kasa işlemez. Herkesin itiraz edebilmesi gecikme yaratabilir.

Sözleşme 32 baytlık referansların gerçekliğini, farklı kişileri, AI modelini veya önlenmiş zararın nedenselliğini otomatik doğrulamaz. Model tahminleri dosya üzerinden alınır. Canlı model bağlantısı ve tarihsel ledger yakalama hizmeti dahil değildir. İmzalı kurul beyanı güven varsayımıdır. Gerçek kullanım öncesinde [araştırmadaki](RESEARCH.md) kontrolleri ve bağımsız denetimi tamamlayın.

## V11 operator controls

Only the local Testnet operator uses these commands from live/. For an isolated deployment, use a fresh working copy, a separate home directory and fresh manifests. Never replace the published trial when generating a new one. Deploy from the root WASM with v11/setup.mjs and v11/deploy.mjs. The CLI requires the local role key matching site/eleven.json. The operator scripts and all keys are excluded from the public ZIP.

- Run `node v11/operator.mjs queue synthetic-0001 400000 0 --confirm` to open a new synthetic unpaid invoice. Use a unique synthetic reference every time. The last argument selects the public template in src/notes11.ts.
- Give guardians the returned ID and reference. After the 45-second window, use `node v11/operator.mjs settle ID --confirm`. This requires a transaction and has no automatic scheduler.
- Only for an independently reviewed duplicate, the bookkeeper can submit `node v11/operator.mjs assess REPORT.json --confirm`. Supply vault, payee, id, original, reference, paidReference, amount (stroop string), deductions (stroops), evidenceId and confirmDuplicate (true). Save the exact file for digest verification. The CLI verifies both references. The signer is responsible for the actual business evidence.
- The owner can run `node v11/operator.mjs veto ID --confirm` inside the 45-second review window. A guardian can claim after it closes. See V11.md for the public client.
