> Bu belge v2 prim politikasını açıklar. Çalışan v3 simülasyon, etiket ve kimlik koşulları için [güncel raporu](V3.md) kullanın.

# IMMUNE · Önlenen kayıp ve prim politikası

**Karar** — Pilot, tek varlıklı korumalı bir DAO kasasında gerçekleşmeyen bir ödemenin önlenebilir net zararına en fazla %3 prim verir. Bir kurulun inceleyip imzaladığı tahmindir. Finansal tablolarda gerçekleşen kazanç veya kesin kurtarılmış para olarak gösterilmemelidir.

## 1. Mekanizmanın dayanağı

| Kaynak | Oradaki uygulama | IMMUNE için çıkarım |
|---|---|---|
| [SEAL Safe Harbor](https://securityalliance.org/our-work/safe-harbor) | Önceden kapsam belirleniyor. Kurtarılan para protokole dönüyor ve tipik prim geri alınan varlıkların %10’u. | Yetki ile bütçeyi olaydan önce belirle. Burada transfer çıkmadığı için geri dönüş makbuzu yok. |
| [Immunefi · 0x](https://immunefi.com/bug-bounty/0x/information/) | Kritik sözleşme hatalarında doğrudan etkilenen fonlar, tavan ve tekrarlanabilirlik için özel kurallar var. | Kasadaki bütün varlıkları olaya yazma. Tek transferle ve kanıtlanabilir etkiyle sınırla. |
| [Kleros Court](https://docs.kleros.io/court/how-it-works) | Delil değerlendirmesi ve daha geniş bir kurulla itiraz turu var. | İlk inceleme ve itirazı ayır. Pilot sabit ve daha küçük ikinci kurul kullanır. Kleros entegrasyonu, rastgele seçim, gizli oy ve stake yok. |
| [Stellar RPC](https://developers.stellar.org/docs/data/apis/rpc/api-reference/methods/simulateTransaction) | simulateTransaction deneme çağrısı yapar, yetki ve kaynak gereksinimlerini hesaplar. | Sonradan alınmış güncel simülasyon, geçmişte aynı işlemin geçeceğini kanıtlamaz. Olay anı durumunun saklanması gerekir. |
| [Soroban yetkilendirmesi](https://developers.stellar.org/docs/learn/fundamentals/contract-development/authorization) | Belirli çağrıların yetkilendirilmesini ve tekrar korumasını sağlar. | Dosyayı, tutarı ve oyu imzaya bağla. Aynı işletmeciye ait farklı anahtarlar hâlâ mümkün. |

%3 kullanıcı tarafından önerilen pilot parametresi. Bu kaynaklarda %3’ün optimum olduğuna ilişkin bir sonuç yok.

## 2. Ne ölçülüyor?

**Gözlem** — Yetkili, ödemeyi gerçekten gerçekleştirebilen settle işlemini yetkilendirir. Aynı giriş, izin halinde para yollar ve true döndürür. Durdurulmuş, fonlu emirde false döndürür ve attempted_at kaydeder. İstemci, başarılı zincir işlemini otomatik olarak ödeme başarısı saymamalı. Eski execute yolu durdurulunca hata verir ve prim için gerekli kaydı bırakmaz. Bu ihtiyatlı tercih bazı gerçek olayları kapsam dışı bırakır.

**Nedensellik** — Koruyucu denetimi bulunmayan önceden belirlenmiş referans politikada aynı emir tam tutarıyla ödenebilir miydi? Zorunlu imza, zaman, alıcı yetkisi, limit, bakiye, dondurma veya başka bağımsız kontrol zaten çıkışı durduruyorsa prim sıfır. Mevcut kasa sessizlikte de ödemez. Bu nedenle üç veto yalnız başına fayda kanıtı olamaz. Referans, olaydan önce belgelenmiş DAO ödeme sürecidir. Böyle bir kayıt yoksa kurul reddeder. Testteki izinli karşılaştırma yalnızca teknik farkı gösterir.

**Ekonomik hesap** — Bütün büyüklükler aynı varlığın en küçük biriminde. Tek transfer tamamen yürütülebilmeli. Değişken fiyatlı sepet, swap, kredi veya açık pozisyon için bu formülü kullanma.

    A = aynı emrin tam tutarı
    M = belgeli meşru kısım
    G = müdahale olmasa alınacak karşı değer ve geri kazanılabilir kısım
    Z = aynı olaydan müdahale sonrasında kalan net doğrudan zarar
    L = max(0, A − M − G − Z)
    P = min(floor(3 × L / 100), olay tavanı, serbest rezerv)

G, M içinde sayılmış bir değeri içermez. Z prim öncesidir. Belirsiz kayıp aralığında alt sınır kullanılır, dolayısıyla indirilecek tutarların desteklenebilen üst sınırları düşülür. Bağımsız kanıtla sınır konamıyorsa dosya reddedilir. Aynı tutarın hem geri kazanım hem kalan zarar sayılmasını kontrol et. Darbe çarpanı, gelecekteki muhtemel saldırılar, TVL, itibar ve tahmini token fiyatı dahil edilmez.

**Temsili hesap** — 300.000 birimlik fazla ödeme girişiminde 50.000 hak edilmiş bedel, ayrı bir 30.000 geri alınabilecek teminat ve olayın başka bir ayağında 20.000 kalan zarar olsun. Aday fark 200.000. Tavan 7.500, rezerv 10.000 ise 6.000 ayrılır. Üç kişiye 2.000’er. Primden sonra DAO’nun tahmini avantajı 194.000 birimdir, inceleme maliyetleri ayrıca düşülür. Serbest rezerv 2.500 ise 834, 833 ve 833 dağıtılır. Kalan 3.500 borç olmaz. Test verileri hayalidir.

## 3. Bağımsız kurulun uygulayacağı inceleme

Aşağıdaki kontrollerin içerik kısmı operasyonel politikadır. Pilot yalnızca kayıt, imza, eşik, süre, referans ve aritmetiği uygular.

1. **Olaydan önce** DAO tek kasa ve tek resmî rezerv adresini, onay süreçlerini, bağımsız ödeme kurallarını, kurul üyelerinin işletmecilerini ve ilişkili taraf listesini yayımlar. Üyeleri farklı kuruluşlardan seçer. Yönetim, ödeme, anahtar saklayıcı ve ortak faydalanıcı bağlarını kontrol eder. Tek tarafın çok sayıda oy kullanmasını sözleşmenin adres denetimine bırakmaz.
2. **Kayıt** Her koruyucu kendi gerekçesini, dayandığı DAO kararını, zamanını ve model sürümünü ayrı kaydeder. Özel belgeler kısıtlı erişimli arşivde kalır. Onchain referans, içeriğin doğruluğunu ya da erişilebilirliğini garanti etmez. Farklı model adları bağımsız veri kaynakları anlamına gelmez.
3. **İki kaynak** İki inceleyici ayrı kayıt sağlayıcılardan aynı ledger, işlem sonucu, sözleşme sürümü, alıcı, miktar ve önceki bakiyeleri alır. Kasa, varlık, yetki ve ilgili limit durumlarını settle öncesindeki işlem sırasına göre eşleştirir. Tarihsel durum yoksa güncel RPC ile boşluk doldurmaz. Birlikte imzalanan başvuru için iki ayrı adres zorunludur.
4. **İki yürütme** İzole ortamda gerçek kayıtla ödeme çıkmadığını doğrular. İkinci çalıştırmada önceden kayıtlı referans politika uygulanır. Diğer kontroller, sıralama ve durum sabit kalır. İkinci çalıştırma tam tutarın alıcıya geçişini göstermelidir. Bu bir canlı ağa işlem gönderme yetkisi vermez. Pilot gerçek geçmişi çekmez. Yerel çift senaryo testi örnektir.
5. **Mutabakat** Kurul muhasebe kayıtlarıyla M, G, Z tutarlarını ayrı ayrı eşleştirir. Aynı olayda bekleyen emirleri, ilişkili alıcılara sonraki ödemeleri ve farklı kayıtlarda tekrar sayılan fonları arar. Sonradan meşru çıkış anlaşılırsa itiraz eder. Nihai karar öncesinde deliller güncellenemiyorsa ödeme reddedilir. Pilot ödenmiş primi geri çekemez.
6. **Ayrı raporlar** İlk beş kişinin her biri diğerlerinin kararını görmeden gerekçesini hazırlamalı. Pilot oyları açıktır, bu hazırlık sırasını teknik olarak dayatmaz. Kurul ilk dosyayı onaylar veya reddeder. Çelişki halinde yeni tutar uydurmaz. İtiraz halinde diğer üç üye yeniden değerlendirir. Yüzdeden pay almazlar. İşletme gideri için ileride karar yönünden bağımsız sabit hizmet bedeli düşünülebilir.
7. **Kapanış** Aynı olayın yalnızca ilk uygun emrini değerlendir. Toplam maruziyet, bağlantılı ödemelere tahsis edilebilen benzersiz bakiyeyi geçmemeli. Aynı tutar iki dosyaya dayanak oluyorsa ikinci dosyayı reddet. Prim rezervi, kasa bakiyesinden fiziksel olarak ayrıdır.

### Kanıt dosyası şablonu

| Kayıt | Asgari içerik |
|---|---|
| Olay | Ağ, kasa, varlık, ilk ortak yetki veya DAO karar kimliği, olay kümesi, emirler, resmî rezerv |
| Yürütme | Ledger ve sıra, işlem referansı, yetkilendirme sonucu, settle dönüşü, kasa ve alıcı önce/sonra, sürüm, bağlı kontroller |
| Karşılaştırma | Önceden kayıtlı referans politikası, iki kaynağın durum dökümü, iki yürütmenin sonucu ve tekrarlama talimatı |
| Finans | A, M, G, Z belgeleri, gözlem kesim tarihi, çakışan emirler ve tekrar sayım kontrolü |
| Taraflar | İlişkili adreslerin kontrolü, gerçek faydalanıcı incelemesi, çekilmeler, koruyucu raporları, itiraz kanıtı |
| Karar | Her inceleyicinin ayrı gerekçesi, veri uyuşmazlıkları, en düşük desteklenen kayıp ve ret gerekçesi |

**Olay kimliği** aynı temel yetki veya aynı kaynak olayı için sabit kalmalı. Karşılaştırma, yalnızca işlem numarası, dosya adı veya rapor baytlarına dayandırılmamalı. Kurul ortak kayıt defterindeki olay kimliğini kullanır. Pilot 32 baytlık referansların birebir tekrarını denetler. Kimlik üreticisi ve içerik denetimi otomatik değildir.

## 4. Sahte olaylara karşı koruma

| Durum | Sözleşme | Kalan risk ve karar |
|---|---|---|
| Fon yok, bildirim var | Sıraya alma, durdurma ve ödeme denemesinde yeterli bakiye gerekir. | Bu üç görüntü tek başına fonun kaynağını göstermez. Geçici veya kendi finanse ettiği tutarı reddet. |
| Onay yok, rutin süre aşımı | Belgeli veto eşiği ve kayıtlı settle yoksa prim yok. | Sahte niyet kaydı mümkün. Önceki yetki zinciri ve ekonomik amaç aranır. |
| Kendi kendine ödeme | Alıcı owner, koruyucu, inceleyici, itiraz üyesi, rezerv veya varlık adresiyse prim engellenir. | Başka bir adrese dair ortak kontrol incelemesini insan yapar. Çözülemeyen ilişkiyi reddet. |
| Aynı olay birden fazla talep | Aynı emir, olay, kanıt paketi, koruyucu raporu ve kurul görüşü kendi kategorisinde tekrar kullanılamaz. | Referans değiştirme, farklı rezerv veya ortak bakiyeyi tekrar sayma için harici kayıt gerekir. Retten sonra aynı kimliğe ikinci şans yok. |
| Taraflar birlikte hareket eder | Farklı adresler, iki başvuru imzası, üç onay, itiraz hakkı ve ödeme tavanı. | Anlaşmalı çoğunluğu dışlamaz. Kurulların gerçek bağımsızlığı ayrıca denetlenmeli. |
| İtiraz kötüye kullanılır | Tek imzalı ilk itiraz, yeni yedi günlük süre ve ayrı 2/3 karar. Başvurucu kendi itirazına oy veremez. | Ücretsiz itiraz ödeme geciktirebilir. İlk itirazın sonraki delilleri dışlama riski var. İnsan kurulu ortak dosyada diğer delilleri de almalı. |
| Rezerv açığı | Onayda serbest bakiye kadar ayırır. Tam karşılık kaybolursa yeni tahsilat durur. | Dondurma veya geri alma özellikli varlıkta ödeme garantisi yok. [Stellar clawback](https://developers.stellar.org/docs/build/guides/transactions/clawbacks) |

### Ekonomik sınır

Sahte dosya için beklenen brüt ödeme, kabul olasılığı × primdir. Örneğin %1 olasılık ve 6.000 primde 60 test birimi eder. Bu olasılık ölçülmüş değildir. Düşük başvuru maliyetiyle %3 tek başına caydırıcı olamaz. DAO kendi sınırlı bütçesini kullanmalı. Pilot başka DAO’ların birikimlerinden sübvansiyon sağlamaz. Kasa sahibi ve kurulun birlikte hareket ettiği durumda rezerv hâlâ risk altındadır.

Bir yanlış veto meşru ödemeyi de durdurabilir. Ödül reddi işlemi tekrar açmaz. Gölge çalışmada gereksiz blokların vergi, ücret, süre ve gecikme maliyetini ayrıca ölç. Dönemsel net fayda tahmini toplam kabul edilen L eksi ödenen primler, inceleme giderleri ve yanlış bloklama maliyetidir. Başarılı örnekler tek başına modelin faydasını kanıtlamaz. Üretime geçmeden karşılaştırmalı geçmiş işlem denemeleri, bağımsız operatör denetimi, harcama hızı sınırı, üye yenileme, çekişmeli dosyalar için kurtarma ve harici sözleşme denetimi gerekir.
