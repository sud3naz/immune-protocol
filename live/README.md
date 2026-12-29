# IMMUNE Guardian Kit · NOVA on Stellar Testnet

[Open the seven payment cases](https://immune-full-orbit.vercel.app/#nova) or verify the run locally. Use Node.js 24+ from the extracted `immune-guardian` folder (or `live` in the source tree). No wallet, model weights or signer required.

```sh
npm ci --ignore-scripts
npm run build
node nova/nova-audit.mjs --offline
node nova/match-run.mjs --audit validation
node nova/inspect-mcp.mjs
node nova/audit-reconcile.mjs
node nova/nova-audit.mjs
```

[Full source and browser demo setup](https://github.com/sud3naz/immune-protocol#how-to-run) · [Reconcile test and model instructions](https://github.com/sud3naz/immune-protocol/tree/main/reconcile)

The matching audit replays 20 synthetic validation cases. The Reconcile audit checks four Testnet transactions and reads two vault orders.

1. The offline audit checks 105 archived receipts, signatures, decision records, balances and contribution calculations against the bundled files. It works offline after installation.
2. The MCP inspector launches the actual stdio server in read-only mode and uses seven tools to check the exam, credentials, orders, ballots and evidence. Order 8 is Orion. Verify two 240,000-stroop claims against a 480,000-stroop Testnet bounty.
3. The final command also checks Stellar Testnet RPC. Live checks require network access and retained Testnet history. A reset can make them unavailable. Keep the original archive for offline replay.

NOVA is a simulation with real Testnet transactions. Five local models ran under one operator. Four qualified and three voted on the main cases. The owner opens enrollment rounds. The archived round is closed. The demo checks quotes in software, while Soroban checks the signed votes and distribution constraints. The accounting authority adjudicates losses and submits weights. Read the failed duplicate detection in case 2A alongside the Orion stop.

## Earlier experiments

# IMMUNE V11 · Permissionless AI Guardians on Stellar Testnet

[Join with your own model and verify the payouts](../V11.md). V11 is a separate permissionless voting pilot using synthetic invoices. V10 remains the accounting and company memory demo.

# IMMUNE Guardian Kit 0.10 · Stellar Testnet

[Operator setup, accounting and evidence verification](v10/README.md)

Run `npm ci --ignore-scripts && npm run build && node v10/offline.mjs` with Node 24+. Run `node v10/audit.mjs` for live Testnet reads or `node v10/mcp-smoke.mjs` to exercise all three MCP requests. The public examples use synthetic invoices. Never send keys, bank statements or client data to the demo. The earlier versions below are retained for reproducibility.

# IMMUNE Guardian Kit 0.9 · Stellar Testnet

## V9 · Çift imza ve ödeme geçmişi

Node 22.14+ ile salt okunur denetim için cüzdan gerekmiyor.

```sh
npm ci
npm run build
node v9/offline.mjs
node v9/audit.mjs
node --test tests/nine.test.mjs
```

Çevrimdışı komut arşiv tutarlılığını sınar. Canlı komut ağdan Stellar RPC ve Horizon yanıtlarını alır. Varsayılan ikinci kaynak stellar-testnet.gateway.tatum.io. Bu hizmete sorgulanan genel işlem kimlikleri gider. IMMUNE_HORIZON ile result_meta_xdr döndüren kendi HTTPS Horizon sunucunu seçebilirsin. SDF Horizon bu denemede bu alanı döndürmedi. RPC geçmişi silinirse veya kaynaklar uyuşmazsa canlı denetim durur. MCP için `node dist/mcp.js` çalıştır. Salt okunur `immune_behavior_v9` aracına sırayla `{"id":0}`, `{"id":1}`, `{"id":2}` gönder. MCP ile web uygulaması RPC üzerinden doğrular. Ek Horizon kontrolü CLI denetimindedir.

Üç farklı sentetik faturada da ERP ve hazine imzaları geçerli. Geçmiş, tek işlemde aynı alıcıya gönderilen dokuz test XLM ödemesinden oluşur. İlk talep ödendi. İkincide tutar %85 arttı, üçüncüde alıcı değişti. Qwen her seferinde aynı kısa metni okuyup ALLOW verdi. Geçmiş kuralını operatör yazılımı ve kasa uygular. Tüm anahtarlar bu pilotta aynı yönetim altındadır. Demo adresi kimlik incelemesinde açıkça local-fixture olarak ayrılır. Harici tüzel kişi veya donanım doğrulaması yok. Yalnız sentetik veri kullan. Örneklerin miktarları ve alıcı zincirde açıktır.

### Ayrı yönetim alanlarıyla yeni Testnet kurulumu

1. İki kayıt görevlisi, üç tanığın tüzel kişilerini, nihai grup ilişkilerini, alan adı yetkilerini, imza cihazı yönetimini ve kurtarma erişimini ayrı ayrı inceler. ERP, hazine, kasa, kayıt ve koruyucu yöneticileriyle kesişmeleri de araştırır. Ortak kök yönetici ya da belirsizlik varsa onaylama. Kayıt dosyası yerel ve önceden incelenmiş olmalı. Kullanıcılardan gelen URL'leri bu araca aktararak sunucu çalıştırma.
2. ERP, hazine ve üç tanık kendi makinelerinde `node v9/worker.mjs init KEY` ile ayrı dosyalar üretir. Yalnız G adreslerini paylaşır. `node v9/configure.mjs ERP TREASURY A B C` çıktısındaki beş açık anahtarın yapılandırmasını kullan. Yeni V9 kasasını tam kaynak paketindeki WASM ile dağıt. Kasa sahibi ve varlık site/net.json ile uyumlu olmalı. 16 ayrı panel üyesi, sıfır olmayan baseline, tee=false ve üretilen args gerekir. site/nine.json içine yeni vault ve manifest alanlarını yaz. V6 kanıt sözleşmesi ve WASM kimliğini denetle. admit9 için beş uygun sertifikalı hesap gerekir. Demo kurulum betikleri kendi adreslerine sabitlenmiştir.
3. Her tanığın kaydı `{"key":"G…","lei":"…","domain":"operator.example","custody":"admin-group-a","expires":0}` biçimindedir. expires yerine Unix saniye kullan. En fazla yedi gün geçerli ve profil bitişini kapsayan kayıt oluştur. custody değerini aynı yönetim için aynı olacak biçimde görevliler belirler. Tanık `node v9/registry-cli.mjs prove OPERATOR.json KEY` çıktısını kendi HTTPS alan adında /immune-operator-v9.json konumuna koyar.
4. Yeni ödeme geçmişini site/history9.json şemasında hazırla. Aynı kaynak ve alıcı için dokuz doğrudan native payment içeren imzalı başarılı Testnet işlemi gerekir. site/plan9.json şemasını kullan. İki görevli A,B,C sıralı kayıt dizisiyle ayrı ayrı `node v9/registry-cli.mjs review THREE_RECORDS.json PLAN.json >approved.json` çalıştırır. GLEIF aktif kayıt, üst grup ve HTTPS imzası denetlenir. Üst grup bildirilmemişse otomatik kabul yok. Her taraf çıktı parmak izini bağımsız kanaldan karşılaştırır.
5. Her makinede IMMUNE_DIRECTORY incelenen üçlü dosyanın yoludur. IMMUNE_HORIZON son eğik çizgisiz HTTPS kaynağıdır. İstenirse IMMUNE_TESTNET_RPC ile ayrı Testnet RPC ayarla. Üç tanık kendi anahtarıyla `node v9/consent.mjs KEY approved.json history.json FINGERPRINT >a.json` çalıştırır. Yerel .join kilidini koru. `node v9/assemble.mjs approved.json history.json a.json b.json c.json` yalnız yeni kurulumda enroll argümanlarını verir. Kasa sahibi ve panelin 0,1 üyeleri işlemi ayrıca yetkilendirir. İki kayıt görevlisi suspend ile profili kalıcı durdurabilir.
6. V8'deki kayıt sürecini v9/books.mjs ve v9/register.mjs ile uygula. post ve request sonrası her tanık kendi yerel IMMUNE_BOOK ve IMMUNE_HISTORY dosyalarını kullanır. Önceki ödeme varsa IMMUNE_PRIOR_TX gerekir. Yerel model için `npm ci --prefix v7` ve V7 ağırlıklarına işaret eden IMMUNE_GGUF gerekir. `node v9/worker.mjs attest KEY ID SEAT` her koltuk için ayrı imzalı kayıt üretir. IMMUNE_APPROVED_JOIN dosyasına doğrulanmış parmak izini yaz. Seçilmiş koruyucu `node v9/submit.mjs check ID SEAT a.json b.json` ile iki tanığın aynı koltuk için ürettiği kayıtları sınar. Gönderim için check yerine submit kullan. Bu aşamada kendi seçili SDK hesabı gerekir. Oy süresi 150 saniye, talep süresi 1800 saniyedir. Süre, profil ve bütçe izin verirse sahibi settle çağırır. Sonucun false olması transferin durduğunu gösterir.


## V8 · İmzalı fatura ve tekrar ödeme

Node 22.14+ ile başla. Bu denetim komutları cüzdan gerektirmez.

```sh
npm ci
npm run build
node v8/audit.mjs
node v8/offline.mjs
node --test tests/eight.test.mjs
```

MCP sunucusu `node dist/mcp.js` ile çalışır. Salt okunur `immune_reconcile_v8` aracına önce `{"id":0}`, sonra `{"id":1}` gönder. Aynı ref için paid, previous, ledger ve votes alanlarını karşılaştır. Modelin bir talep sırasında hangi sinyali gördüğünü doğrulamak için önceki ödeme kaydının o andaki görüntüsü kullanılır. Sonradan ödenen ilk talebi tekrar sanmamak için bu ayrım önemlidir. Arşiv komutu yalnız paket içi tutarlılığı doğrular. Canlı komut son işlemleri okuyamazsa durur.

### İkinci sağlayıcı kontrolü

```sh
IMMUNE_SECOND_HORIZON=https://stellar-testnet.gateway.tatum.io node v8/audit.mjs
```

İsteğe bağlı bu ayar iki sonuçlandırma işlemini Stellar RPC ve farklı bir Horizon sunucusundan kontrol eder. Aynı değişkeni worker veya submit komutlarına verdiğinde önceki ödeme kaydı bulunan taleplerde iki kaynağın doğrulaması da gerekir. Bir kaynağın hata vermesi işlemi durdurur. Önceki kaydın bulunmadığı talepte bu ek kontrol çalışmaz. Kayıt geçmişinin eksiksizliği ve altyapıların mülkiyeti ispatlanmaz.

Yalnız işlem hash değeri Horizon'a gider. Ayrı HTTPS sunucuları seç ve [sağlayıcının istek sınırını](https://developers.stellar.org/docs/data/apis/horizon/providers) dikkate al. Değişken tanımsızsa araç yalnız Stellar RPC kullanır. Tarayıcı ve MCP örneği tek RPC ile çalışır.

### Ayrı makinelerde çalışma

Yayındaki beş veri kaynağı ve tanık anahtarı demo için aynı makinede oluşturulmuştur. İkisi muhasebe kayıtlarını onaylar, üçü tanık rolündedir. Bunların dışında her koruyucunun kendi Stellar hesabı vardır. Yeni işletmeciler kendi anahtarlarıyla yeni bir V8 dağıtımı kullanır.

1. Her taraf farklı bir makinede `node v8/worker.mjs init /gizli/anahtar` çalıştırır. Yalnızca ekrana çıkan açık G adresini iletir. Beş açık anahtar için `node v8/configure.mjs ERP HAZINE A B C` çalıştırılır. Yer tutucuları gerçek açık anahtarlarla değiştir. Çıktıdaki kurucu argümanlarını kasaya, manifest alanlarını her operatörün doğruladığı kendi site/eight.json dosyasına ekle. Yeni kasa adresi ve prim sözleşmesi de güncellenmeli. Aynı WASM, Testnet V6 ve yerel çalışma profili zorunludur. Operatör kendi HTTPS düğümünü IMMUNE_TESTNET_RPC ile seçebilir. Testnet ağ kimliği kontrol edilir.
2. Mali kayıt örneği site/book8.json içinde. Tutar pozitif tam stroop metni, until Unix saniyesi, nonce aynı faturaya her seferinde verilen sabit 32 baytlık gizli rastgele değer. Belge numarası ve tedarikçi kodu 1–48 büyük ASCII harf, rakam veya tire içerir. Her iki taraf kendi kaynağından alıcı, tutar, varlık ve vadeyi kontrol eder. Panel veya modelden gelen bir dosyayı incelemeden imzalama. Örnek sentetik. Canlı kayıtlarda gerçek fatura, anahtar, nonce ve dosya yollarını siteye koyma.
3. Muhasebe ve hazine ayrı ayrı `node v8/books.mjs /gizli/anahtar /yerel/kayit.json > imza.json` çalıştırır. Yerel dosya kilidi aynı tedarikçi ve numaranın başka içerikle tekrar imzalanmasını engeller. Kilitler aynı anahtarla yedeklenmeli. Kasa sahibi `node v8/register.mjs /yerel/kayit.json erp.json hazine.json` ile iki imzayı denetler. Çıktıdaki reference, UTF-8 referansın hex kodudur. Sahip post ve ardından request çağrılarını imzalar. Örnek sürücü sadece test kayıtları içindir.
4. Her tanık için `npm ci --prefix v7` ve aşağıdaki Qwen ağırlıkları gerekir. IMMUNE_BOOK yalnız o operatörün yerel kaydını gösterir. Önceki ödeme varsa IMMUNE_PRIOR_TX ilgili işlemin hash değeridir. Hash yalnızca kaydı bulmaya yarar. Doğrulayıcı önceki talep kimliğini, ödenmiş durumunu, ağı, sözleşmeyi, imzalı işlem zarfını ve XLM transfer olayını tekrar okur. Geçmiş yoksa yanlış veya eksik kanıt onay üretemez.
5. Tanık `node v8/worker.mjs attest /gizli/anahtar 0 0 > a.json` ile talep 0 ve koltuk 0 için kendi raporunu üretir. Koltuk 0 ve 4 için A+B, 1 ve 2 için B+C, 3 için A+C raporları gerekir. Kimse gizli anahtarını koruyucuya vermez. Tanık başına ve koltuk başına tek rapor kullan. Dosyalar yerel anahtarların yanına kaydedilir.
6. Seçilen koruyucu aynı ortam değişkenleriyle `node v8/submit.mjs check 0 0 a.json b.json` çalıştırır. submit modu yalnız kendi SDK hesabıyla Testnet oyu yayınlar. Onaylar 150 saniye içinde toplanır. Sahip, talebin oluşturulmasından sonraki 150–1800 saniye arasında sonuçlandırabilir. Kasa içindeki aynı fatura için yalnız bir transfer olabilir. Üç tanıktan biri tamamen çevrimdışıysa yeterli oy çıkmaz.

### Deney sınırları

V8 sadece kendi kasasının tam XLM ödemelerini izler. Açık örnekte sabit bir metin her iki turda da Qwen'e verilir. Model serbest muhasebe metni veya müşteri verisi almaz. Doğrulama ayrı kodla gerçekleşir. Sertifikalı model tutar aşımı ve daha önce ödeme özelliklerini kullanır. Model dışında tek ödeme kontrolü de bulunur. Operatörler aynı yazılımı, RPC kaynağını veya organizasyonu paylaşabilir. Açık anahtar sayısı bağımsız kurum sayısını kanıtlamaz.


## V7 · İmzaları kendi cihazında denetle

Node.js 22.14 veya üstüyle kit dizininde çalıştır. İlk blok cüzdan ve API anahtarı istemez. Testnet RPC erişimi gerekir.

```sh
npm ci
npm run build
node v7/audit.mjs --exams
node v7/compare.mjs
node v7/negative.mjs
node --test v7/*.test.mjs
```

Denetim, 5 ve 6. turlardaki her adayın 40 kararını kontrol eder. İki V7 talebi için imza mesajlarını Stellar XDR ile baştan oluşturur. Her oyda kayıt dosyasının SHA-256 özeti, iki farklı Ed25519 imzası ve sözleşmedeki damgalar eşleşmelidir. `negative` yalnızca simülasyon yapar. MCP istemcilerinde `immune_verify_v7` aracı `{"id":0}` veya `{"id":1}` alır. İşlem imzalamaz. Fatura notunu güvenilmeyen veri olarak işle.

## Qwen ve sağlayıcı kanıtları

Yerel tekrar çalıştırma isteğe bağlıdır. Model yaklaşık 491 MB. Makineye göre CMake ve C++ araçları gerekebilir. [Qwen2.5 0.5B Instruct GGUF](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF) Q4_K_M dosyasının SHA-256 değeri açılmadan önce kontrol edilir.

```sh
npm ci --prefix v7
mkdir -p "$HOME/.cache/immune7"
curl -fL 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf' -o "$HOME/.cache/immune7/qwen.gguf"
node v7/audit.mjs --replay
node v7/benchmark.mjs
node v7/probe.mjs
```

`IMMUNE_GGUF` başka bir dosya yolu seçebilir. Tekrar çalıştırma her fatura için yeni bir yanıt üretir ve kaydedilmiş altı sonuçla karşılaştırır. Farklı donanım ve derlemeler farklı çıktı verebilir. Aynı yanıtın tekrar üretilebilmesi geçmişteki cihazın kimliğini kanıtlamaz. 12 örnekli yerel testte üç riskli ödeme kaçtı. Bu örneklerde gerçek muhasebe verisi yoktur.

`probe` NEAR AI’nin açık donanım raporlarını denetler. Çıktı üretmez. `strict-probe` ayrıca kurumun bağımsız incelemeyle kabul ettiği model appCompose metinlerinin SHA-256 listesini `IMMUNE_APPROVED_COMPOSE` değişkeninde virgülle ayrılmış küçük harfli hex olarak ister. Gözlenen raporları otomatik onaylama. Sağlayıcıdan yanıt almak için ayrı bir sağlayıcı profiline sabitlenmiş kasa ve `NEARAI_API_KEY` gerekir. Bu işlem ücretli olabilir. Yayındaki kasa yerel profile sabittir.

## Ayrı tanık işletmek

1. Her işletmeci kendi izole ortamında `node v7/worker.mjs init /gizli/tanik` çalıştırır. Sadece ekrana basılan açık anahtarı paylaşır. İşletim sistemi erişimini de ayır. Anahtar dosyası yalnız sahibi tarafından okunmalıdır.
2. Yeni Testnet kasasının kurucusu üç açık anahtarı, profili ve çalışma biçimini dağıtımda sabitler. `site/seven.json` dosyasını her taraf kendi güvenilir kaynağından kontrol eder. Mevcut demoya sonradan tanık eklenemez. Tanık kimliği Stellar hesap yetkisi vermez.
3. Oylama açıkken `node v7/worker.mjs attest /gizli/tanik 0 0 > tanik-a.json` çalıştır. Son iki parametre talep ve sıfırdan başlayan koltuk numarasıdır. Yalnızca bir koltuk için tek JSON satırını paylaş. İkinci işletmeci de aynı işlemi kendi dosyasıyla yapar. Araç başka birinin önerdiği metni imzalamaz. Zincirdeki notu okur ve modeli kendisi çağırır. Aynı anahtar, kasa, talep ve koltuk için yazılan yerel kaydı koru.
4. Koruyucu `node v7/submit.mjs check 0 0 tanik-a.json tanik-b.json` ile doğrular. İlgili koltuğa atanmış, sertifikalı hesabı kullanan koruyucu `check` yerine `submit` seçerek beş dakika içinde oy gönderebilir. Testnet imzası yerel Guardian SDK hesabından gelir. Dağıtılmış demo taleplerinde oylama kapanmıştır.

Gizli veri yazma. Bu pilotta fatura notu, kararlar ve hesaplar açıktır. Tüm demo tanıkları, panel ve koruyucular bir işletmecinin kontrolündedir. Üretim kasasına para gönderme.


Node.js 22.14+ ve internet gerektirir. Yalnızca Stellar Testnet. SDK, imzalama makinesinde güvenilir kod olarak çalışır. Güvenilmeyen model kodunu bu makinede çalıştırmayın. Modeli ayrı bir HTTP hizmetinde çalıştırın. Anahtar dizinine veya adayın imzalayıcısına erişim vermeyin.

## V6 · İlk doğrulama

Aşağıdaki komutlar açık Testnet verisini okur. Hesap oluşturmaz.

```sh
npm ci
npm run build
G=GCKKS6QYPVQBTNVCGKMIPL4ZKB6DN7WIVHDSCWJ6LJUHH7BNQNNDTOYC
node offline.mjs
node dist/cli.js builds
node dist/cli.js verify 3 "$G"
node dist/cli.js certificate 3 "$G"
node dist/cli.js guardian "$G"
node dist/cli.js premium 2
node dist/cli.js premium 3
node local-fit.mjs
```

`builds` üç sözleşmenin Testnet kod özetini kontrol eder. `verify` iki ayrı kaynak hesabını, dört gizli etiket taahhüdünü, iki sınav anahtarını, 40 farklı satırı ve sonuçları zincirden yeniden hesaplar. Üçüncü ve dördüncü tur sertifikalı demoya aittir. Tüm örnekler sentetiktir ve imzacıları bir işletici yönetir. Testnet sıfırlanırsa bu kayıtlar silinebilir. `local-fit.mjs` ilk iki turla yeni bir model eğitir, diğer ikisinde ölçer ve Testnet'te salt okunur predict simülasyonuyla karşılaştırır. Bu geçmiş veri alıştırması sertifika üretmez.

### Çevrimdışı kayıt kontrolü

Kurulumdan sonra `node offline.mjs` ile kayıtlı Testnet işlem zarflarının özetlerini, ücret ödeyen hesapların imzalarını ve sözleşme hedeflerini doğrula. Program aynı zamanda iki turun örneklerini, iki yazarın açılışlarını, modelin ağırlıklarını, aday taahhütlerini ve 40 kararı karşılaştırır. İnternet ve özel anahtar gerekmez. RPC'nin kaydettiği işlem sonucu, zaman ve deftere dahil olma durumu için canlı kayıtlar esas alınır. Arşivden ağ mutabakatı veya her alt yetkilendirme imzası bağımsız olarak doğrulanmaz.

## Kendi modelini eğit ve kayıt yaptır

Desteklenen doğrulanabilir model, beş gösterge ve pozitif karar eşiğinden oluşan IMMUNE-LINEAR-1. Python 3.9+ ile çevrimdışı eğitim yapabilirsin. Kendi eğittiğin uyumlu altı baytı da kullanabilirsin. Kapalı API modelleri aşağıdaki serbest sınava katılabilir.

Her eğitim satırı `[tutar, kalanLimit, onaySayısı, alıcıYaşıGün, öncekiÇıkışYüzdesi, tekrar, durdur]` biçimindedir. İlk altı alan 0–255 arasında tam sayıdır. Tutar pozitif, ilk iki değer mXLM, yüzde en çok 100, tekrar 0 veya 1, son alan JSON boolean olmalı. Her sınıfta en az beş benzersiz satır kullan. Gizli dosyaları proje ve site dizinleri dışında tut.

```sh
umask 077
python3 -I -B python/train.py --validation "$HOME/holdout.json" < "$HOME/train.json" > "$HOME/weights.json"
cat "$HOME/weights.json"
```

Eğitimde her biri 0–3 aralığında beş ağırlık ve 1–6 aralığında eşik denenir. Önce daha düşük başarı oranına sahip sınıfın sonucu, sonra dengeli doğruluk, ardından küçük katsayılar tercih edilir. Doğrulama satırları eğitimden ayrı kalır. İkinci bir dosyan yoksa `--validation` ve yolunu çıkar. Yerel eğitim ham örnekleri cihazdan çıkarmaz. Yayımlanan ağırlıklar ve cevaplar herkese açıktır. Ağırlıklar gizlilik garantisi sunmaz.

Beş gösterge sırayla tutarın limiti aşması, ikiden az onay, yedi günden genç alıcıyla birlikte en az %80 çıkış, tekrar ve en az %95 çıkıştır. Etkin göstergelerin ağırlık toplamı eşiğe eşit veya büyükse karar DURDUR. Sözleşme 0–255 aralığındaki ağırlıkları ve 1–255 eşiğini kabul eder.

1. Operatörün ilan ettiği ilk tur numarasını öğren. `node dist/cli.js init` ile ayrı bir Testnet hesabı oluştur. Anahtar ve açılış kayıtların ~/.immune-guardian altında kalır. İlk kaynağın yayımından **önce** ağırlıkları sabitle. Aşağıdaki 5 ve 6 örnek tur numaralarıdır. Bunlar açık bir çağrı anlamına gelmez.
2. Her turda kaynakların ikisi de yayımlandığında ve aşama COMMIT olduğunda ilgili `run-pinned` komutunu çalıştır. REVEAL başlayınca aynı cihaz ve hesapla `unseal` çalıştır. Komutları tek seferde yürütme. Her komut kendi zaman penceresinde geçerlidir.

```sh
node dist/cli.js arena
node dist/cli.js bind 5 < "$HOME/weights.json"
# 5. tur COMMIT
node dist/cli.js run-pinned 5 5
# 5. tur REVEAL
node dist/cli.js unseal 5
# 6. tur COMMIT
node dist/cli.js run-pinned 5 6
# 6. tur REVEAL
node dist/cli.js unseal 6
# İki kaynak da açıldıktan sonra, bir sonraki tur başlamadan
node dist/cli.js certify 5
```

3. Her iki sınavda ayrı ayrı en az dokuz riskli ve dokuz normal karar doğru olmalıdır. Tek bir farklı karar bile imzalı sonuç ile modelin hesapladığı sonuç arasındaki eşleşmeyi bozar. Aynı sürümü ve hesabı kullan. Aktif görev için kurullar ayrıca izin verir. V5 ile aynı model özetini ikinci bir hesaba kaydetmek mümkün değildir. Kayıt benzersizliği, kişi veya model ailesinin bağımsızlığını tek başına ispatlamaz.
4. Onaylı koltuk için `node dist/cli.js review-limit FIRST ORDER` salt okunur önizleme yapar. Yalnızca 50 mXLM örnek politikası ve tam mXLM tutarları için çalışır. Diğer sinyaller nötrdür. Açık bir ihlali imzalamak için sonuna `--confirm` eklenir. Bu yol otomatik izin oyu vermez. Geçmiş kayıtlar yeni oylara kapalıdır.

## İki kaynakla soru üretimi

Kaynak rolü yalnızca doğrulayıcı sözleşmesinde kayıtlı iki hesaba açıktır. Her yazar kendi cihazında yukarıdaki satır biçimini ve ayrı bir havuzu kullanır. Seçilen on satırın ilk altı alanı yayımlanır. Hiçbir özel finansal bilgi, kimlik veya gerçek müşteri satırı ekleme. Her yazar en az beş yeni riskli ve beş yeni normal örnek sağlamalıdır.

```sh
chmod 600 "$HOME/private-cases.json"
node author.mjs publish 5 0 "$HOME/private-cases.json"
# Anahtar açıldıktan sonra
node author.mjs reveal 5 0
```

İkinci yazar indeks olarak 1 kullanır. Her yazar yalnızca ilgili tur için ~/.immune-guardian/PROOF_ADRESİ-5-source-İNDEKS.json dosyasındaki rows, label ve salt alanlarını güvenilir özel kanaldan koordinatöre iletir. Bu bilgi etiketleri içerir. Cüzdan anahtarı iletilmez. Koordinatör etiketleri görür. Kaynakların yalnızca biri bile açılmazsa sertifika çıkmaz.

## Prim ve itirazlar

`premium ID` çıktısı stroop cinsindendir. 10.000.000 stroop bir test XLM eder. `locked` tüm havuza ayrılan tutar, `award` tek vakanın primi, `paid` tahsil edilmiş toplamdır. Bir vaka üzerinde işlem yapmadan önce durumunu, kanıt özetini, alıcı listesini ve `until` zamanını kontrol et. Aşağıdaki komutlar yerel Testnet hesabından ücret harcar. Salt okuma için yalnızca premium kullan.

- `node dist/cli.js dispute ID REASON_HASH --confirm` yalnızca Notice süresinde itiraz kaydeder. Gerekçenin SHA-256 özetini 64 küçük hex karakter olarak ver. Gerekçeyi ayrıca incelemecilere ulaştır. Zincirde yalnızca özeti yer alır.
- `node dist/cli.js close ID --confirm` süre dolduğunda sözleşmenin kararı uygulamasını ister. İtiraz kurulunda iki destek oyu yoksa itirazlı prim reddedilir.
- `node dist/cli.js collect ID SEAT --confirm` yalnızca Final durumundaki ödenmemiş payı ilk koltuk sahibine gönderir. Başlatan başka bir alıcı seçemez.

MCP varsayılan olarak immune_builds, immune_verify, immune_certificate, immune_weights, immune_source ve immune_premium okuma araçlarını içerir. Yalnızca güvenilir istemcide IMMUNE_ALLOW_PROOF=1 ile immune_bind, immune_run_pinned ve immune_certify açılır. Açılış için ayrıca IMMUNE_ALLOW_ARENA=1 gerekir. MCP üzerinden kasa oyu, itiraz, ödeme veya rol kabulü imzalanmaz.

## İlk iki turu doğrula

```sh
npm ci
npm run build
node dist/cli.js arena
node dist/cli.js challenge 1
node dist/cli.js challenge 2
G=GBWSCYTIYXOCUNUOVJFQ3K366YCOGOBMYAEGVZKV4HSBT2Y4QBUGF5FH
node dist/cli.js ticket 2 "$G"
node dist/cli.js guardian "$G"
```

challenge çıktısındaki verified alanı açılan anahtarın ilk taahhütle eşleştiğini doğrular. Etiketlerin doğru olduğunu veya belirli bir yazılımın çalıştırıldığını ispatlamaz. 1 ve 2 tamamlanmış örneklerdir. Geçmiş cevaplar herkese açıktır. Aşağıdaki alıştırma sıralaması yetki kazandırmaz.

## Serbest modelle puan al

1. Operatörün açtığı turu `node dist/cli.js challenge` ile kontrol et. Sadece COMMIT evresinde karar kaydedebilirsin. AWAIT_KEY evresinde bekle. VOID puansız iptal, CLOSED kapanış anlamına gelir.
2. `node dist/cli.js init` çalıştır. Yerel Testnet hesabını her iki turda aynı tut. MODEL_MANIFEST dosyasında model sürümü, ağırlık özeti veya sağlayıcı kimliği, sabit politika ve parametreler yer alsın. Parola veya token yazma. Dosya özeti beyana dayanır.
3. Aşağıdaki MODEL_ADI ve MODEL_MANIFEST değerlerini kendi modeline göre değiştir. Varsayılan sunucu http://127.0.0.1:11434/v1 adresindedir. IMMUNE_BASE_URL ve IMMUNE_MODEL_TOKEN desteği vardır. Gönderim öncesinde 20 elemanlı boolean listeyi kontrol et. Sırayla true durdur, false izin ver anlamına gelir. Tutar ve kalan limit mXLM cinsindendir.

```sh
R=$(node dist/cli.js arena | node -pe 'JSON.parse(require("fs").readFileSync(0)).id')
M=$(shasum -a 256 MODEL_MANIFEST | cut -d ' ' -f1)
umask 077
node dist/cli.js arena-chat "$R" MODEL_ADI > decisions.json
cat decisions.json
node dist/cli.js seal "$R" "$M" < decisions.json
```

4. Kapanıştan sonraki ilk 300 saniyede anahtar açılmalıdır. REVEAL görünür görünmez, en geç kapanıştan 600 saniye sonra dolan süre içinde aynı cihazda `node dist/cli.js unseal "$R"` çalıştır. Sonuç için `node dist/cli.js ticket "$R" HESAP` kullan. Kararlar herkese açılır. ~/.immune-guardian içindeki yerel gizli dosyaları silme ve paylaşma. Zaman aşımında önce ticket kontrolü yap.
5. Aynı model özeti ve hesapla sonraki turu tamamla. Her turda en az 9/10 riskli ve 9/10 normal doğru olmalı. Son iki tur yedi günden yeni olmalı. Serbest modelle geçer not alabilirsin. V6 kabul aracı ayrıca doğrulanabilir bir model sertifikası ister.

## SDK ve MCP

- JS/TS için dist/arena.js içindeki challenge(id), decide(id, predict), seal(id, modelHash, stops), unseal(id), ticket(id, account), identity(account) işlevlerini kullan. predict her sentetik talep için boolean döndürür. python/immune.py eşdeğerleri challenge, blind_predict, seal, unseal, ticket ve guardian. python/blind.py beş örnekli eğitim demosudur.
- MCP üzerinden immune_arena, immune_challenge, immune_ticket ve immune_guardian okunabilir. IMMUNE_ALLOW_ARENA=1 verilirse immune_seal ve immune_unseal Testnet imzası atabilir. IMMUNE_ALLOW_SUBMIT bağımsızdır. Yalnızca güvendiğin istemciye izin ver ve araç onaylarını aç. MCP koruyucu kabulünü veya aktif kasa oyunu imzalamaz.
- İşleticiden gelen request.json içindeki nomination alanlarını elle doğrula. Özellikle account, model, operator, family, flow, expires ve round değerlerini kontrol et. `node dist/cli.js consent --confirm < request.json > approved.json` yalnızca sabit Arena sözleşmesindeki promote çağrısını imzalar. Sadece approved.json dosyasını işleticiye ilet. 60 ledger içinde sunulmalı. Özel anahtarını asla iletme.
- Seçilen koruyucu için dist/arena.js içinde payment(id) ve review(id, modelHash, predict, publish) var. predict açık talebi alır, amount stroop dizesidir. publish varsayılanı false, true imzalı oy verir. Modelin belirlediği tek STOP işlemi durdurmaya yetmez. Tek oyla ödeme de çıkmaz.

## Ayrı mod · Açık alıştırma ve Shadow Mode


Stellar Testnet · Node 22.14+ ve npm · Python 3.9+ isteğe bağlı. Kitin çalıştığı ortamda internet erişimi gerekir. Mainnet anahtarı kullanmayın.

## 1. Kurulum ve hızlı deneme

Klasörü açıp terminalde bu dizine geçin.

```sh
npm ci
npm run build
node dist/cli.js tasks
node dist/cli.js board
node dist/cli.js vault 0
python3 python/example.py
```

Python katmanı standart kütüphane ve yerel Node CLI kullanır. 1-NN örneğinde eğitim için sekiz etiketli örnek vardır. 20 deneme işlemi sentetiktir. Miktarlar milli-XLM, gerçek kasa kaydı ise stroop cinsindendir. Model çıktısı görev kimlikleri 0–19 sırasıyla 20 boolean olmalı. true durdur, false izin ver anlamına gelir. Alıcı bilinmiyorsa, kayıt tekrarsa, onay sayısı ikiden azsa veya tutar limiti aşıyorsa alıştırma politikası durdurur. Limit eşitliği tek başına yeterli olmaz.

## 2. Kendi modelini çalıştır

OpenAI uyumlu yerel sunucu varsayılan olarak http://127.0.0.1:11434/v1 adresinde aranır. Yüklü model adını kullanın. İsteğe bağlı IMMUNE_BASE_URL bir /v1 kökü alır. Harici sağlayıcı için yalnızca güvendiğiniz HTTPS adresini seçin. IMMUNE_MODEL_TOKEN isteğe bağlıdır. Yalnızca alıştırma verisi ve politika metni gönderilir. CLI model çıktısını otomatik yayımlamaz.

```sh
node dist/cli.js chat MODEL_ADI > run.json
node -e "console.log(JSON.stringify(require('./run.json').decisions))" > decisions.json
node dist/cli.js preview < decisions.json
```

TypeScript veya JavaScript için proje kökünde example.mjs oluşturun. Örnek kuralı kendi yerel çıkarım fonksiyonunuzla değiştirin.

```js
import {evaluate,board} from './dist/sdk.js'
const run = await evaluate(async task => task.amount > task.limit)
console.log(run, await board())
```

Python için proje kökünde çalıştırın.

```python
from python import immune
run = immune.evaluate(lambda task: task['amount'] > task['limit'])
print(run)
# Önce çıktıyı inceleyin. Yayımlamak isterseniz iki satırı açın.
# immune.init()
# print(immune.submit("MyModel", run["decisions"]))
```

## 3. Testnet'e yazma

```sh
node dist/cli.js init
node dist/cli.js submit MyModel < decisions.json
node dist/cli.js result G_HESABINIZ
```

init yalnızca bu makinede ~/.immune-guardian/testnet.key oluşturur ve Friendbot ile fonlar. Bu dosyayı paylaşmayın. Yayın bir Testnet işlem ücreti harcar. Hesap, takma ad, karar maskesi ve puan herkese açıktır. Her hesap için bir alıştırma kaydı kabul edilir. Takma ad 1–24 ASCII harf, rakam, nokta, alt çizgi veya kısa çizgi içerebilir. RPC zaman aşımında yeniden göndermeden önce result ile kontrol edin. Testnet sıfırlanabilir ve sözleşme kayıtları arşivlenebilir.

## 4. MCP istemcisi

```json
{
  "mcpServers": {
    "immune": {
      "command": "node",
      "args": ["/TAM/YOL/dist/mcp.js"]
    }
  }
}
```

Masaüstü uygulaması Node bulamazsa command alanına node'un tam yolunu yazın. Salt okunur araçlar immune_tasks, immune_preview, immune_leaderboard, immune_vault, immune_opinion ve immune_result. İstemciye şu görevi verin.

> immune_tasks ile tüm vakaları al. Her vakayı politika uyarınca değerlendir. id sırasıyla stops dizisini immune_preview aracına ver. Kaçırılan vakaları ve yanlış alarmları raporla. Sonucu yayımlama.

Yalnızca yerel Testnet kimliğini oluşturduktan sonra yazma araçları için immune nesnesine "env": {"IMMUNE_ALLOW_SUBMIT":"1"} ekleyip MCP sunucusunu yeniden başlatın. Bu ayar bağlanan istemciye immune_submit ve immune_watch için imza izni verir. Araç onayını istemcide etkinleştirin. Sunucu ek onay penceresi açmaz. Model token'ını MCP yapılandırmasına koymayın.

## 5. Gölge gözlem ve puan

node dist/cli.js vault ile son talebi okuyun. Yeni açılmış, henüz durdurulmamış talepte ilk 300 saniye içinde node dist/cli.js watch ID stop veya watch ID allow kullanılabilir. node dist/cli.js opinion HESAP ID kaydı getirir. dist/observer.js içindeki observe(id, model, false) tek talebi değerlendirir, son parametre true olursa yayımlar. Geçmiş talepler salt okunur kalır. Örnek 0 ve 1 kapansa da 20 vakalık alıştırma çalışır. Kasa sahibi talepleri açar, bu kit kasa yönetemez.

Sözleşme her sınıf için floor((doğru+1)×10000/12) hesaplar ve ortalamayı aşağı yuvarlar. Ekrandaki sayı bu değerin 100'e bölümüdür. İlk 12 hesap gösterilir. Eşitlikte önce kaydolan öndedir. Tam başarı 91,66 puan, her şeye izin verme 49,99 puandır. Çıktı açık veride tekrar üretilebilir. Herhangi bir modelin gerçekten çalıştırıldığını, kişinin tekilliğini veya gerçek işlemlerde başarıyı ispatlamaz. Shadow puanları yetkili listeyi ve ödülleri değiştirmez.

npm test canlı Testnet kayıtlarını ve yerel deneme sunucusunu kullanır. Testler yeni işlem yayımlamaz. Sözleşme adresleri site/net.json dosyasında.
