# PROGRESS — AI Test Case Assistant

Bu dosya projenin mevcut geliştirme durumunu, doğrulanmış kontrollerini, bilinen sınırlamalarını ve GitHub yayınlama öncesi kalan adımlarını şeffaf biçimde belgeler.

---

## 1. Tamamlanan Özellikler

### Arayüz ve Kullanıcı Akışları (`src/components/`)
- **Başarı Paneli (`DashboardView.tsx`):** Gerçek Gemini AI kayıtları ile Demo Modu kayıtlarını ayrı metrikler altında gösterir; ortalama senaryo kalite puanı, kullanıcı onay oranı, gerçek AI eksik yakalama oranı ve test türü dağılımını hesaplar.
- **Yeni Analiz Ekranı (`NewAnalysisView.tsx`):** Türkçe metin girişi, `.pdf`/`.docx`/`.xlsx` dosya yükleme, test türü (`Manuel`, `API`, `Entegrasyon`) seçimi, model doğrulama (`Esnek Model Seçimi`) ve zorunlu veri gizliliği/yerel saklama uyarılarını içerir. Pasif `İngilizce (Sonraki Sürüm)` seçeneği kilitli olarak gösterilir.
- **Analiz Çalışma Alanı (`AnalysisWorkspaceView.tsx`):** 4 alt kritere ayrılmış kalite puanı raporu, senaryo bazlı kesinti gerekçeleri, kaynağa sadakat uyarıları, `Gereksinim Eksikleri`, `Gereksinimden Netleştirilmesi Gereken Noktalar` ve filtrelenebilir/düzenlenebilir test senaryosu tablosunu sunar.
- **Onay ve Excel Dışa Aktarma:** Senaryolar `Taslak` (`draft`) olarak başlar; kullanıcı düzenleme, ekleme, silme ve tekil/toplu `Onayla` (`approved`) işlemlerini yapar. Yalnızca onaylı senaryolar sunucudaki `/api/export-excel` ucu üzerinden 2 sekmeli `.xlsx` olarak indirilir.
- **Analiz Geçmişi ve Yedekleme (`HistoryView.tsx`):** Arama, mod filtresi (`Tümü` / `Gerçek AI` / `Demo`), tekil/toplu silme ve JSON yedek alma/geri yükleme desteklenir.
- **Değerlendirme Seti (`BenchmarkView.tsx`):** 4 sentetik gereksinim seti üzerinde ölçüm çalıştırır; gerçek AI sonuçları ile Demo önizleme sonuçlarını ayrı tablolarda gösterir ve tekrarlanan koşular arasındaki eksik yakalama değişim gerekçelerini raporlar.

### Sunucu, Kalite Motoru ve Veri Katmanı
- **Sunucu Ara Katmanı (`server.ts`):**
  - Port `3000` üzerinde Express + Vite middleware kurulumu (`npm run dev` / `npm start`),
  - Sunucu tarafında `GOOGLE_GENAI_API_KEY` (öncelikli) veya `GEMINI_API_KEY` okuma (`getServerApiKey`),
  - `/api/health`, `/api/check-model`, `/api/parse-file` (bellek içi `.pdf`/`.docx`/`.xlsx` ayrıştırma, max 10 MB / 35.000 karakter), `/api/analyze` (`@google/genai`, `store: false`), `/api/export-excel` (`exceljs`) uç noktaları,
  - Türkçe hata ve kota (`403`, `404`, `429`) mesajları; otomatik ücretlendirme/faturalandırma yapılmaz.
- **Deterministik Kalite Motoru (`src/services/qualityEngine.ts`):**
  - 4x25 = 100 puanlık deterministik rubrik (`Yapısal Tamlık`, `Kapsam ve Tür Dengesi`, `Test Adımı Kalitesi ve Netlik`, `Kaynağa Sadakat ve Sınıflandırma Doğruluğu`),
  - `classifyScenarioCategories` ve `normalizeAndScoreAnalysis` ile hem Gerçek Gemini AI hem Demo Modu için ortak sınıflandırma ve kaynağa sadakat denetimi,
  - `evaluateAgainstBenchmark` ile hem `requirementGaps` hem `clarificationPoints` bölümlerini tarayan eksik yakalama ölçümü.
- **Benchmark ve Demo Modu (`src/data/benchmarkSet.ts`):**
  - 4 sentetik benchmark seti (`bm-auth-password`, `bm-cart-coupon`, `bm-order-webhook`, `bm-otp-rate-limit`),
  - Kaynağa sadık kural tabanlı Demo simülatörü (`buildSimulatedDemoAnalysis`).
- **Depolama Adaptörü (`src/services/storageAdapter.ts`):**
  - Gelecekteki Firebase Firestore geçişine hazır `IAnalysisStorage` arayüzü ve `IndexedDBStorageAdapter` (`ai_test_case_assistant_db`, v1).
- **Dokümantasyon:** 12 başlıklı Türkçe `README.md`, `.env.example` ve proje kök belgeleri (`INTENT.md`, `PROGRESS.md`, `AGENTS.md`).

---

## 2. Gerçek Gemini AI ve Demo Modu Ayrımı

- **Gerçek Gemini AI (`real_ai`):**
  - Etiket: `Gerçek Gemini AI Analizi`
  - Çalışma yolu: İstemci → Sunucu (`/api/analyze`) → Harici Gemini API (`@google/genai`).
  - Ölçüm etkisi: Başarı Paneli gerçek AI istatistiklerine ve Benchmark performans tablosuna **dahil edilir**.
- **Ücretsiz Demo Modu (`demo_simulated`):**
  - Etiket: `Örnek / Simüle Edilmiş Sonuç`
  - Çalışma yolu: Yalnızca tarayıcı içi kural tabanlı simülatör (`buildSimulatedDemoAnalysis`), harici API çağrısı ve veri gönderimi yapmaz.
  - Ölçüm etkisi: Gerçek AI KPI'larına ve gerçek AI benchmark ortalamalarına **kesinlikle dahil edilmez**.

---

## 3. Doğrulanan İşlevler ve Doğrulama Kapsamı

Gerçekten test edilenler ile ortama/kullanıcı aksiyonuna bağlı akışlar aşağıda açıkça ayrılmıştır:

### Kod Tabanında Doğrulanan Kontroller
- **TypeScript ve Derleme Kontrolleri:** En son uygulama kodu değişikliklerinden sonra `npm run lint` (`tsc --noEmit`) ve `npm run build` (`vite build`) hatasız tamamlanmıştır. *(Not: Yalnızca dokümantasyon ve `.gitignore` güncellemeleri sonrası ayrıca derleme çalıştırılmamıştır.)*
- **Kalite Motoru ve Sınıflandırma Mantığı (Yerel Birim/Senaryo Kontrolleri):**
  - `Yapısal Tamlık` puanının dolu zorunlu alan oranıyla (`Math.round((doluAlan / toplamZorunluAlan) * 25)`) tutarlı çalıştığı ve alt kriter toplamının genel puana eşit olduğu doğrulandı.
  - `Test Adımı Kalitesi` ve `Beklenen Sonuç` netliği kontrollerinin (tek adımda çoklu işlem birleştirme, tekrarlı adım, muğlak sonuç ifadesi, mükerrer senaryo) senaryo bazlı kesinti gerekçesi ürettiği doğrulandı.
  - Sınır değer sınıflandırma kuralları yerel test vakalarıyla doğrulandı: tanımlı sınır dışı değerler (`7 karakter`, `0/-1/11 adet`) → `Negatif + Sınır Değer`; tanımlı sınır değerler (`tam 8 karakter`, `1/10 adet`) → `Sınır Değer + Pozitif`; eşik değer engellemesi (`3. hatalı deneme`) → `Sınır Değer + Negatif`; normal başarılı akış (`6 haneli kod gönderimi`, genel giriş) → `Pozitif`; boş alan ve karmaşıklık eksikliği → `Negatif`.
  - 4 sentetik benchmark seti Demo Modu simülatörüyle çalıştırılarak kaynaksız uydurma kural uyarısı üretmeden `requirementGaps` ve `clarificationPoints` taramasını tamamladığı doğrulandı.
- **Güvenlik ve Depo Denetimi:** İstemci tarafı kaynak dosyalarında (`src/`, `index.html`, `vite.config.ts`) API anahtarı bulunmadığı ve `.env.example` içinde gizli değer yer almadığı doğrulandı.

### Kullanıcı Ortamına Bağlı / Otomatik E2E İle Doğrulanmamış Noktalar
- **Canlı Gemini API Testleri (`/api/check-model`, `/api/analyze`):** Gerçek Gemini çağrıları kullanıcının kendi `GOOGLE_GENAI_API_KEY` / `GEMINI_API_KEY` gizli anahtarına, seçtiği `GEMINI_MODEL` erişimine ve API projesindeki ücretsiz kota durumuna bağlıdır. Uygulama dışı canlı model davranışları bu ortamda kalıcı otomatik test suite'i ile sürekli koşturulmamaktadır; geliştirme sürecinde kullanıcı tarafından yapılan canlı test geri bildirimlerine göre kalite motoru ve istemler iyileştirilmiştir.
- **Tarayıcı Etkileşimleri (Otomatik E2E Yok):** `.pdf`/`.docx`/`.xlsx` dosya yükleme, tarayıcı yenilemesi sonrası `IndexedDB` kalıcılığı, JSON yedek geri yükleme ve `.xlsx` dosya indirme akışları kod düzeyinde geliştirilmiş ve API/derleme kontrollerinden geçmiştir; ancak projede otomatikleştirilmiş tarayıcı E2E test paketi (Playwright/Cypress vb.) bulunmamaktadır.

---

## 4. Mevcut Sınırlamalar

- Tüm kayıtlar yalnızca kullanıcının mevcut tarayıcısındaki `IndexedDB` üzerinde saklanır; tarayıcı verileri silinirse geçmiş kaybolur (JSON yedekleme önerilir).
- Yalnızca Türkçe gereksinim metinleri analiz edilir; İngilizce seçenek arayüzde pasiftir.
- Taranmış görsel PDF'lerde OCR yoktur; dosya boyutu `10 MB` ve metin uzunluğu `35.000 karakter` ile sınırlıdır.
- Jira, Azure DevOps, TestRail gibi harici araçlara aktarım ve otomatik test koşturma özelliği yoktur.
- `package.json` içindeki `start` betiği `node server.ts` şeklindedir; doğrudan `node` ile TypeScript çalıştırmayan eski Node.js sürümlerinde üretim başlatma öncesi Node 22.6+ TypeScript desteği gerekir veya `tsx server.ts` kullanılmalıdır.

---

## 5. Kalan Teslim ve GitHub Hazırlık Adımları

1. Kök dizindeki tüm dokümanların (`README.md`, `INTENT.md`, `PROGRESS.md`, `AGENTS.md`) ve `.gitignore` kurallarının son kontrolü.
2. GitHub deposuna push öncesi `git status` ve `git diff` ile hiçbir `.env`, `*.pem`, `*.key`, servis hesabı JSON dosyası veya `.aistudio/` içeriğinin stage edilmediğinin doğrulanması.
3. Kullanıcının kendi ortamında isteğe bağlı olarak `npm run lint`, `npm run build` ve canlı Gemini anahtarı ile son bir manuel doğrulama yapması.
4. *(Sonraki sürümler için açık fikirler)*: `IAnalysisStorage` üzerinden Firebase Firestore + Google ile giriş, İngilizce doküman desteği, OCR ve Jira/TestRail entegrasyonu.
