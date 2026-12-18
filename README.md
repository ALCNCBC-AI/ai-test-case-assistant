# AI Test Case Assistant

Yazılım test ve kalite güvence ekiplerinin Türkçe yazılım gereksinimlerini analiz etmesini, eksik veya belirsiz kabul kriterlerini ortaya çıkarmasını ve kullanıcı onayıyla Excel (`.xlsx`) formatında dışa aktarılabilir test senaryoları üretmesini sağlayan, yerel tarayıcı depolaması (`IndexedDB`) ve isteğe bağlı sunucu taraflı Google Gemini entegrasyonu ile çalışan bir test analizi uygulamasıdır.

> **Veri Gizliliği Notu:** Bu uygulama gerçek şirket, müşteri veya gizli proje verileriyle kullanılmak üzere tasarlanmamıştır ve proje içerisinde hiçbir gerçek kurum ya da müşteri verisi yer almaz. Yalnızca anonim veya temsili gereksinim metinleri kullanılmalıdır.

---

## 1. Projenin Amacı ve Çözmeye Çalıştığı Problem

Yazılım geliştirme süreçlerinde gereksinim dokümanları çoğu zaman eksik sınır değerleri, belirsiz hata yönetimi veya netleştirilmemiş iş kuralları içerir. Bu durum test ekiplerinde şu sorunlara yol açar:

- Gereksinimlerdeki boşlukların ancak geliştirme veya test aşamasının sonunda fark edilmesi,
- Eksik kuralların test senaryoları yazılırken fark edilmeden varsayımlara dönüştürülmesi ve kesin bilgiymiş gibi belgelenmesi,
- Pozitif, Negatif ve Sınır Değer senaryolarının tutarsız sınıflandırılması,
- Tekrarlı veya muğlak beklenen sonuç içeren (`"düzgün çalışır"` vb.) senaryolar nedeniyle test kalitesinin düşmesi.

**AI Test Case Assistant**, gereksinimi yalnızca senaryo üretmek için değil; gereksinimdeki eksikleri ve netleştirilmesi gereken soruları görünür kılmak, kaynağa sadakati korumak ve üretilen senaryoları ölçülebilir kriterlerle puanlamak amacıyla geliştirilmiştir.

---

## 2. Uygulamanın Temel Özellikleri

- **Başarı Paneli (Dashboard):** Gerçek Gemini AI analizleri ile Ücretsiz Demo Modu kayıtlarını birbirinden ayrı izler; ortalama senaryo kalitesi, kullanıcı onay oranı, gerçek AI eksik yakalama oranı ve test türü dağılımını sunar.
- **Yeni Analiz Oluşturma:** Doğrudan Türkçe metin girişi veya `.pdf`, `.docx`, `.xlsx` dosyası yükleyerek metin çıkarma, test türü seçimi ve esnek Gemini model doğrulama imkânı sunar.
- **Senaryo Çalışma Alanı:** Kalite puanı kartı, alt kriter bazlı kesinti gerekçeleri, kaynağa sadakat uyarıları, gereksinim eksikleri, netleştirme noktaları ve filtrelenebilir/düzenlenebilir test senaryosu tablosu içerir.
- **Kullanıcı Onayı ve Excel Dışa Aktarma:** Senaryolar varsayılan olarak `Taslak` (`draft`) durumunda oluşur; düzenlenebilir, silinebilir, yeni senaryo eklenebilir ve yalnızca kullanıcı tarafından onaylanan senaryolar `.xlsx` dosyasına aktarılır.
- **Ölçülebilir Değerlendirme Seti (Benchmark):** 4 temsili/sentetik gereksinim seti ile yalnızca gerçek AI çıktılarının kalite, kategori kapsamı ve eksik yakalama performansı ölçülür; tekrarlanan ölçümler arasında eksik yakalama değişiminin nedenleri raporlanır.
- **Analiz Geçmişi ve Yedekleme:** Geçmiş analizler tarayıcıdaki `IndexedDB` alanında saklanır; arama, çalışma moduna göre filtreleme, tekil/toplu silme ve JSON formatında yedek alma/geri yükleme desteklenir.

---

## 3. Desteklenen Test Türleri ve Dosya Formatları

### Desteklenen Test Türleri
- **Manuel:** Kullanıcı arayüzü ve son kullanıcı iş akışlarına yönelik adım adım doğrulama senaryoları.
- **API:** Uç nokta, istek/yanıt ve hata durumu doğrulamasına yönelik senaryolar.
- **Entegrasyon:** Dış servisler, webhook akışları veya stok/kargo gibi sistemler arası etkileşim senaryoları.

Kullanıcı analiz başlatırken bu test türlerinden birini veya birkaçını seçebilir; üretim yalnızca seçilen türlerle sınırlandırılır.

### Desteklenen Dosya Formatları ve İşleme Sınırı
- **`.pdf`** (`unpdf` ile bellek içi metin çıkarma)
- **`.docx`** (`mammoth` ile ham metin çıkarma)
- **`.xlsx`** (`exceljs` ile sayfa ve satır bazlı metin çıkarma)

Yüklenen dosyalar için maksimum boyut **10 MB**'dır ve çıkarılan metnin en fazla ilk **35.000 karakteri** arayüze aktarılır. Dosyalar yalnızca sunucu belleğinde (`multer.memoryStorage`) işlenir; sunucu diskine veya tarayıcıya orijinal dosya olarak kalıcı şekilde kaydedilmez. Taranmış görsel tabanlı PDF dosyalarında OCR desteği yoktur; bu durumlarda kullanıcıdan metni doğrudan yapıştırması istenir.

### Doküman Dili
- İlk sürümde **yalnızca Türkçe** doküman analizi aktiftir (arayüzdeki İngilizce seçeneği pasif durumdadır ve geliştirilmemiştir).

---

## 4. Gerçek Gemini AI ve Demo Modu Arasındaki Fark

Uygulama iki farklı çalışma modunu teknik ve görsel olarak birbirinden kesin biçimde ayırır:

| Özellik | Gerçek Gemini AI Modu (`real_ai`) | Ücretsiz Demo Modu (`demo_simulated`) |
| --- | --- | --- |
| **Etiket** | `Gerçek Gemini AI Analizi` | `Örnek / Simüle Edilmiş Sonuç` |
| **Çalışma Yöntemi** | Sunucudaki `/api/analyze` ucu üzerinden `@google/genai` SDK'sı ile harici Gemini API çağrısı yapar (`store: false`). | Harici API veya anahtar kullanmadan istemci tarafındaki kural tabanlı simülatörle (`buildSimulatedDemoAnalysis`) çalışır. |
| **Veri İletimi** | Girilen metin harici Google Gemini servisine gönderilir. | Veri tarayıcı dışına gönderilmez. |
| **Model Seçimi** | Kullanıcının belirttiği model (`GEMINI_MODEL` veya arayüz girişi) üzerinden çalışır; ücretli servis otomatik açılmaz. | `demo-simülasyon` olarak etiketlenir. |
| **Performans Ölçümüne Etkisi** | Başarı Paneli ve Benchmark gerçek AI metriklerine **dahil edilir**. | Gerçek AI KPI'larına ve benchmark başarı ortalamalarına **kesinlikle dahil edilmez**. |

Her iki modda da üretilen test senaryoları aynı kaynağa sadakat, kategori sınıflandırma ve kalite puanlama kurallarından geçirilir.

---

## 5. Gereksinim Analizi ve Test Senaryosu Üretim Süreci

1. **Girdi ve Bağlam Hazırlığı:** Kullanıcı Türkçe gereksinim metnini girer veya `.pdf`/`.docx`/`.xlsx` dosyasından çıkarır; kapsanacak test türlerini seçer.
2. **Üç Ayrı Çıktının Üretilmesi:**
   - **Gereksinim Eksikleri (`requirementGaps`):** Eksik kabul kriterleri, eksik sınır değerler ve riskler (`Kritik`, `Orta`, `Bilgi` önem seviyesiyle).
   - **Gereksinimden Netleştirilmesi Gereken Noktalar (`clarificationPoints`):** İş birimine veya analiste sorulması gereken belirsiz konular (`topic`, `question`, `reason`).
   - **Test Senaryoları (`testCases`):** `id`, `title`, `testType`, `category`, isteğe bağlı `secondaryCategories`, `preconditions`, sıralı atomik `steps`, ölçülebilir `expectedResult`, `priority`, `groundingType` (`source_based` veya `assumption_based`) ve varsayıma dayalı senaryolar için `assumptionNote`.
3. **Kaynağa Sadakat İlkesi:** Kaynak metinde açıkça yazmayan parola uzunluğu, büyük harf/rakam/özel karakter zorunluluğu, doğrulama kodu/OTP, kilitleme süresi veya HTTP durum kodları kesin kuralmış gibi üretilmez. Eksik bir noktayı kapsamak için önerilen senaryolar `assumption_based` olarak işaretlenir ve gerekçesi yazılır.
4. **Sınıflandırma Kuralları (`classifyScenarioCategories`):**
   - **Tanımlı minimum/maksimum sınır dışındaki geçersiz değerler** (ör. min 8 karakter kuralında `7 karakter`; min 1 max 10 kuralında `0`, `-1`, `11` adet; `6 haneli` kuralında `5` veya `7` haneli kod): birincil **Negatif**, ikincil **Sınır Değer**.
   - **Tanımlı sınırın tam kendisindeki geçerli değerler** (ör. tam `8 karakter`, `1 adet`, `10 adet`): birincil **Sınır Değer**, ikincil **Pozitif**.
   - **Tanımlı eşik değerinde engelleme testleri** (ör. `3. hatalı denemede engellenme`): birincil **Sınır Değer**, ikincil **Negatif**.
   - **Sınır karşılaştırması içermeyen normal başarılı akışlar** (ör. geçerli bilgilerle giriş, `6 haneli` kod gönderimi): yalnızca **Pozitif**.
   - **Boş zorunlu alan, geçersiz format, büyük harf/rakam eksikliği, hatalı şifre:** yalnızca **Negatif**.
   - **Kaynakta tanımlanmamış sınırlar** kesinlikle varsayılmaz ve `Sınır Değer` kategorisine zorlanmaz.
5. **Deterministik Puanlama ve Yerel Kayıt:** Üretilen senaryolar sunucuda (ve Demo Modunda istemcide) kalite motorundan geçirilir ve sonuç kullanıcının tarayıcısındaki `IndexedDB`'ye kaydedilir.

---

## 6. Kalite Puanlama Kriterleri

Test senaryosu kalite puanı (`0–100`) yapay zekânın öznel tahminiyle değil, `src/services/qualityEngine.ts` içindeki deterministik rubrik ile hesaplanır. Genel puan 4 eşit ağırlıklı alt kriterin (`her biri 0–25 puan`) **tam toplamıdır** ve **gereksinim eksikliği yakalama oranından ayrı tutulur**:

1. **Yapısal Tamlık — Alan Bütünlüğü (`25 Puan`):**
   - Her senaryodaki 8 zorunlu alan kontrol edilir (`Senaryo ID`, `Başlık`, `Test Türü`, `Kategori`, `Ön Koşul`, `Test Adımları`, `Beklenen Sonuç`, `Öncelik`).
   - Puan, dolu zorunlu alan oranıyla matematiksel olarak orantılı hesaplanır (`Math.round((doluAlan / toplamZorunluAlan) * 25)`). Eksik alanlar senaryo kimliğiyle (`TS-00X: ... eksik`) listelenir.
2. **Kapsam ve Tür Dengesi (`25 Puan`):**
   - **Kategori dengesi (`15 Puan`):** Yalnızca kategori etiketine değil, senaryo adımlarındaki gerçek sayısal test verilerine de bakılarak `Pozitif`, `Negatif` ve `Sınır Değer` kapsamı ölçülür.
   - **Test türü dengesi (`10 Puan`):** Kullanıcının seçtiği `Manuel`, `API`, `Entegrasyon` türlerinin senaryo setindeki kapsanma oranı ölçülür.
3. **Test Adımı Kalitesi ve Netlik (`25 Puan`):**
   - Adımların uygulanabilir, sıralı ve atomik olması (tek adımda birden fazla kritik işlemin birleştirilmemesi, senaryo içinde tekrar eden adım olmaması) kontrol edilir.
   - `Beklenen Sonuç` alanının `"düzgün çalışır"`, `"sorunsuz çalışır"`, `"kontrol edilir"` gibi muğlak ifadeler yerine ölçülebilir ve gözlemlenebilir çıktılar içermesi denetlenir.
   - Senaryolar arasında mükerrer başlık veya birebir aynı adım akışı bulunmaması kontrol edilir.
4. **Kaynağa Sadakat ve Sınıflandırma Doğruluğu (`25 Puan`):**
   - Kaynakta olmayan HTTP durum kodları, parola uzunluk/karmaşıklık kuralları, OTP veya deneme/kilitleme sürelerinin `assumption_based` etiketi olmadan kesin kural gibi yazılıp yazılmadığı denetlenir.
   - Hatalı `Sınır Değer` sınıflandırmaları (boş alanın `Sınır Değer` yapılması, sınır olmayan gereksinime `Sınır Değer` eklenmesi veya sınır dışı geçersiz değerlerin birincil `Negatif` yerine `Sınır Değer` bırakılması) uyarı üretir ve puan düşürür.

Herhangi bir kriter `25` puanın altında kaldığında, arayüzde ilgili kriterin altında senaryo bazlı kesinti gerekçeleri açıkça gösterilir.

---

## 7. Benchmark ve Ölçülebilir Değerlendirme Yaklaşımı

`src/data/benchmarkSet.ts` içinde gerçek kurum veya müşteri verisi içermeyen **4 adet temsili gereksinim seti** tanımlıdır:

1. `bm-auth-password`: Üyelik Girişi ve Parola Sıfırlama Akışı (`Manuel · API`)
2. `bm-cart-coupon`: Sepet, İndirim Kuponu ve Stok Sınırları (`Manuel · API · Entegrasyon`)
3. `bm-order-webhook`: Sipariş Durumu API ve Kargo Webhook Entegrasyonu (`API · Entegrasyon`)
4. `bm-otp-rate-limit`: İki Aşamalı Doğrulama (OTP) ve Hız Sınırı (`Manuel · API`)

Benchmark değerlendirmesi şu prensiplerle çalışır:
- **Ayrık Metrikler:** **Senaryo Kalitesi (`/100`)**, **Kategori Kapsamı (`%`)** ve **Eksik Yakalama (`%`)** birbirinden ayrı raporlanır.
- **Kaynak Doğrulamalı Eksik Yakalama (`evaluateAgainstBenchmark`):** Beklenen kasıtlı eksikler (ör. kimlik doğrulama setinde parola maksimum uzunluğu, doğrulama kodu geçerlilik süresi, kilitleme/engel süresi ve API hata durum kodları) kaynak gereksinime göre kontrol edilir; hem `requirementGaps` hem de `clarificationPoints` taranarak bulgunun hangi bölümde yakalandığı belirtilir.
- **Demo Modu İzolasyonu:** Demo önizleme koşuları ayrı bir tabloda (`Örnek / Simüle Edilmiş Demo Önizleme Kayıtları`) tutulur ve gerçek AI benchmark metriklerine dahil edilmez.
- **Tekrarlanan Ölçümlerde Fark Analizi:** Aynı benchmark seti birden fazla kez çalıştırıldığında, bir önceki ölçüme göre eksik yakalama puanındaki değişim, yeni yakalanan veya kaçırılan eksikler, kullanılan model farkı ve bulgunun `Gereksinim Eksikleri` yerine `Netleştirme Noktaları` bölümüne taşınıp taşınmadığı arayüzde görünür kılınır.

---

## 8. Kullanıcı Onayı ve Excel Dışa Aktarma Süreci

- Üretilen tüm test senaryoları başlangıçta **Taslak (`draft`)** durumundadır.
- Kullanıcı çalışma alanında her senaryoyu düzenleyebilir, yeni senaryo ekleyebilir, senaryo silebilir ve tek tek veya toplu olarak **Onayla** (`approved`) durumuna geçirebilir.
- Kullanıcı onayı olmayan senaryolar kesinleşmez ve Excel'e aktarılmaz (`approvedCount === 0` iken dışa aktarma devre dışıdır).
- `/api/export-excel` ucu yalnızca `status === 'approved'` olan senaryoları alıp 2 çalışma sayfasından oluşan `.xlsx` dosyasını oluşturur:
  1. **`Onaylı Test Senaryoları`:** Senaryo ID, Başlık, Test Türü, Kategori (+ ikincil kategori), Dayanak / Varsayım, Ön Koşullar, Numaralı Test Adımları, Beklenen Sonuç, Öncelik, Durum (`Onaylandı`).
  2. **`Kalite ve Eksik Raporu`:** Analiz başlığı, çalışma modu, kullanılan model, senaryo kalite puanı (`/100`), onaylanan senaryo sayısı, tespit edilen gereksinim eksikleri ve netleştirilmesi gereken noktalar.

---

## 9. IndexedDB ile Yerel Veri Saklama ve Sınırlamalar

İlk sürümde bulut veri tabanı (Firebase/SQL) veya kullanıcı hesabı bulunmaz; tüm veriler kullanıcının kendi tarayıcısındaki `IndexedDB` (`ai_test_case_assistant_db`, şema sürümü `1`) içinde iki nesne deposunda tutulur:
- `analyses`: Analiz kayıtları, kalite raporları, gereksinim eksikleri, netleştirme noktaları, test senaryoları ve onay durumları.
- `benchmarks`: Değerlendirme seti karşılaştırma sonuçları.

### Önemli Sınırlamalar
- **Tarayıcı ve Cihaz Bağımlılığı:** Kayıtlara yalnızca aynı tarayıcı ve cihaz üzerinden erişilebilir; cihazlar arası otomatik eşitleme yoktur.
- **Veri Silinme Riski:** Tarayıcı verileri, site depolaması veya önbellek/veri tabanı temizlendiğinde kayıtlar kalıcı olarak silinir.
- **JSON Yedekleme:** Veri kaybını önlemek için Analiz Geçmişi ekranında **JSON Yedek Al** ve **Yedekten Yükle** özellikleri bulunur.
- **Geleceğe Uyumlu Soyutlama:** Depolama katmanı `src/services/storageAdapter.ts` içinde `IAnalysisStorage` arayüzü ile soyutlanmıştır; böylece sonraki sürümlerde arayüz bileşenlerini değiştirmeden Firebase Firestore + Auth yapısına geçiş kolaylaştırılmıştır.

---

## 10. API Anahtarının Güvenli Yapılandırılması

- API anahtarı yalnızca sunucu tarafında (`server.ts` içinde `getServerApiKey`) `GOOGLE_GENAI_API_KEY` veya alternatif olarak `GEMINI_API_KEY` ortam değişkeninden okunur.
- Anahtar hiçbir zaman frontend koduna, tarayıcı `IndexedDB`/`localStorage` alanına, `/api/health` yanıtına veya kaynak kod deposuna yazılmaz.
- `/api/health` yalnızca sunucuda anahtar tanımlı olup olmadığını (`apiKeyConfigured: boolean`) bildirir.
- Kullanılacak model kimliği esnek bırakılmıştır (`GEMINI_MODEL` ortam değişkeni veya arayüzdeki model alanı). `/api/check-model` ucu seçilen modelin kullanıcının kendi API projesinde erişilebilir olup olmadığını test eder; anahtar yoksa, kota aşılırsa (`429`), yetki hatası alınırsa (`403`) veya model bulunamazsa (`404`) ücretli servis otomatik etkinleştirilmez ve Türkçe hata mesajı gösterilir.

---

## 11. Kurulum ve Çalıştırma Adımları

### Gereksinimler
- Node.js (LTS önerilir) ve npm

### Kurulum
1. Bağımlılıkları yükleyin:
   ```bash
   npm install
   ```
2. İsteğe bağlı olarak `.env.example` dosyasını `.env` olarak kopyalayın (Demo Modu kullanacaksanız API anahtarı olmadan da uygulama çalışır):
   ```bash
   cp .env.example .env
   ```
3. Gerçek Gemini AI modunu kullanacaksanız `.env` dosyasında veya Google AI Studio **Settings > Secrets** bölümünde aşağıdaki değişkenleri tanımlayın:
   - `GOOGLE_GENAI_API_KEY` (veya `GEMINI_API_KEY`): Sunucu tarafı Google Gemini API anahtarınız.
   - `GEMINI_MODEL` (isteğe bağlı): Kendi API projenizde ücretsiz erişimi ve kotası doğrulanan model kimliği.
   - `APP_URL`: Varsayılan `http://localhost:3000`.
4. Geliştirme sunucusunu başlatın (`tsx server.ts`, port `3000`):
   ```bash
   npm run dev
   ```
5. Tarayıcıda `http://localhost:3000` adresini açın.

### Diğer Komutlar
- Tür kontrolü: `npm run lint` (`tsc --noEmit`)
- Üretim derlemesi: `npm run build` (`vite build`)
- Üretim modunda başlatma: `NODE_ENV=production npm start` (`node server.ts`, önce `npm run build` çalıştırılmış olmalıdır)

---

## 12. Bilinen Sınırlamalar ve Sonraki Geliştirme Fikirleri

### Bilinen Sınırlamalar (İlk Sürüm)
- Kullanıcı hesabı, kimlik doğrulama ve bulut veri tabanı yoktur; veriler yalnızca yerel tarayıcıda tutulur.
- Orijinal `.pdf`, `.docx`, `.xlsx` dosyaları ve taranmış görsel PDF'ler için OCR işleme yoktur.
- Yalnızca Türkçe gereksinim analizi aktiftir.
- Harici test yönetim veya iş takip araçlarına (Jira, Azure DevOps vb.) doğrudan aktarım ve otomatik test koşum entegrasyonu yoktur.
- Gerçek Gemini analizinde kota ve model erişimi tamamen kullanıcının kendi API projesine bağlıdır; LLM çıktıları gereksinim belirsizliklerine göre farklı ifadeler üretebilir.

### Sonraki Geliştirme Fikirleri
- **Firebase Firestore ve Google ile Giriş:** Mevcut `IAnalysisStorage` soyutlaması üzerine çoklu cihaz senkronizasyonu ve kullanıcı hesapları eklenmesi.
- **Çoklu Dil Desteği:** İngilizce gereksinim dokümanlarının analizi ve senaryo üretimi.
- **Gelişmiş Doküman İşleme:** Taranmış PDF'ler için OCR veya görsel akış şemalarının analiz edilmesi.
- **Dış Araç Entegrasyonları:** Onaylı senaryoların Excel dışında Jira, TestRail veya Azure DevOps gibi sistemlere aktarılabilmesi.
