# AGENTS.md — Geliştirici ve Kodlama Rehberi

Bu belge **AI Test Case Assistant** projesinin teknik mimarisini, geliştirme kurallarını, güvenlik sınırlarını ve derleme/doğrulama komutlarını tanımlar. Kod tabanında değişiklik yapacak geliştiriciler ve kodlama ajanları aşağıdaki ilkelere uymak zorundadır.

---

## 1. Proje Mimarisi ve Dizin Yapısı

Uygulama; **React 19 + TypeScript + Vite + Tailwind CSS v4** tabanlı tek sayfa arayüzü (SPA) ile aynı port (`3000`) üzerinden sunulan **Node.js + Express (`server.ts`)** ara katmanından oluşur.

```text
/
├── server.ts                         # Express sunucusu, Vite middleware, Gemini API & dosya/Excel uçları
├── index.html                        # Uygulama giriş HTML'i ve Türkçe metadata
├── metadata.json                     # Uygulama adı, tanımı ve server-side Gemini yeteneği
├── vite.config.ts                    # Vite + React + Tailwind v4 yapılandırması
├── tsconfig.json                     # TypeScript yapılandırması
├── package.json                      # Betikler ve bağımlılıklar
├── .env.example                      # Örnek ortam değişkenleri şablonu (gizli bilgi içermez)
├── README.md / INTENT.md / PROGRESS.md
└── src/
    ├── App.tsx                       # Ana kabuk, navigasyon, veri gizliliği/yerel saklama uyarıları
    ├── index.css                     # Tailwind CSS v4 (@import "tailwindcss";)
    ├── types/
    │   └── testAssistant.ts          # Tüm analiz, senaryo, kalite raporu ve benchmark tipleri
    ├── services/
    │   ├── qualityEngine.ts          # Deterministik kalite puanlama, sınıflandırma ve benchmark değerlendirme
    │   └── storageAdapter.ts         # IAnalysisStorage arayüzü ve IndexedDBStorageAdapter
    ├── data/
    │   └── benchmarkSet.ts           # 4 sentetik benchmark seti ve Demo Modu simülatörü
    └── components/
        ├── DashboardView.tsx         # Başarı Paneli (Gerçek AI ve Demo Modu ayrık KPI'lar)
        ├── NewAnalysisView.tsx       # Metin/dosya girişi, model doğrulama, analiz başlatma
        ├── AnalysisWorkspaceView.tsx # Kalite raporu, eksikler, netleştirme noktaları, onay ve Excel aktarımı
        ├── HistoryView.tsx           # IndexedDB geçmişi, filtreleme, JSON yedek/geri yükleme
        └── BenchmarkView.tsx         # Ölçülebilir benchmark koşuları ve tekrarlanan ölçüm fark analizi
```

---

## 2. Güvenlik Gereksinimleri (Zorunlu)

1. **API Anahtarı Kesinlikle İstemci Koduna Gömülmez:**
   - `GOOGLE_GENAI_API_KEY`, `GEMINI_API_KEY` veya benzeri hiçbir gizli anahtar `src/`, `index.html`, `vite.config.ts` veya tarayıcı `IndexedDB`/`localStorage` alanlarına **kesinlikle** eklenmemelidir.
   - `VITE_` ön ekiyle gizli anahtar tanımlanmamalıdır.
   - API anahtarı yalnızca `server.ts` içinde `process.env` üzerinden okunur. `/api/health` yalnızca `apiKeyConfigured` boolean bilgisini döner; anahtar değerini veya parçasını asla sızdırmaz.
2. **Dosya İşleme ve Veri Gizliliği:**
   - Yüklenen `.pdf`, `.docx`, `.xlsx` dosyaları yalnızca `multer.memoryStorage()` ile sunucu belleğinde işlenmeli; diske veya tarayıcı veritabanına kalıcı dosya olarak yazılmamalıdır.
   - Dosya boyutu sınırı (`10 MB`) ve çıkarılan metin karakter sınırı (`35.000`) korunmalıdır.
3. **Ücretli Servis ve Gerçek Veri Yasağı:**
   - Kullanıcının API anahtarı yoksa veya kota/yetki hatası alınırsa ücretli servis/billing etkinleştirme akışı kurulmamalı; Türkçe hata mesajı gösterilmelidir.
   - Repoya gerçek şirket, müşteri veya kişisel veri içeren test metinleri eklenmemelidir.
4. **Git Güvenliği:**
   - `.env`, `*.pem`, `*.key`, servis hesabı JSON dosyaları ve `.aistudio/` klasörü `.gitignore` kapsamında tutulmalı ve kesinlikle commit edilmemelidir.

---

## 3. Geliştirme Kuralları ve Tasarım Sözleşmeleri

- **TypeScript ve Bileşen Yapısı:**
  - Tüm yeni kod TypeScript ile yazılır; import ifadeleri dosya başında yer alır.
  - Stil kuralları Tailwind CSS v4 (`@import "tailwindcss";` in `src/index.css`) üzerinden tanımlanır; ayrı CSS dosyaları veya gereksiz satır içi stil yığınlarından kaçınılır.
  - `server.ts` Express sunucusu olarak kalır; Express kesinlikle `vite.config.ts` içine gömülmez.
- **Depolama Soyutlaması (`IAnalysisStorage`):**
  - UI bileşenleri doğrudan `indexedDB` API'sini çağırmamalı; yalnızca `src/services/storageAdapter.ts` üzerinden sunulan `storageAdapter` (`IAnalysisStorage`) aracılığıyla okuma/yazma yapmalıdır.
  - Mevcut `ai_test_case_assistant_db` (`v1`) şeması ve kullanıcıların mevcut tarayıcı kayıtları ile geriye dönük uyumluluk korunmalıdır; yeni alanlar varsayılan değerlerle veya opsiyonel olarak ele alınmalıdır.
- **Gerçek AI ve Demo Modu İzolasyonu:**
  - `mode: 'real_ai'` ile `mode: 'demo_simulated'` kayıtları veri katmanında, Dashboard KPI'larında ve Benchmark tablolarında **her zaman ayrı tutulmalıdır**. Demo sonuçları gerçek AI metriklerine karıştırılmamalıdır.
- **Kalite Motoru ve Sınıflandırma Tutarlılığı (`qualityEngine.ts`):**
  - `normalizeAndScoreAnalysis`, hem `server.ts` içinde Gerçek Gemini AI çıktıları için hem de istemci tarafında Demo Modu çıktıları için ortak doğrulama kapısıdır.
  - **Kaynağa Sadakat:** Kaynak gereksinimde bulunmayan kurallar (parola uzunluğu/karmaşıklığı, OTP, kilitleme süresi, HTTP durum kodları) kesin kuralmış gibi kabul edilmemeli; varsayımlar `groundingType: 'assumption_based'` + `assumptionNote` ile işaretlenmelidir.
  - **Sınır Değer Sınıflandırması:**
    - Tanımlı min/max sınır dışındaki geçersiz değerler → birincil `Negatif`, ikincil `['Sınır Değer']`.
    - Tanımlı sınırın tam kendisindeki geçerli değerler → birincil `Sınır Değer`, ikincil `['Pozitif']`.
    - Tanımlı eşik değerinde engelleme → birincil `Sınır Değer`, ikincil `['Negatif']`.
    - Sınır karşılaştırması içermeyen normal akışlar → yalnızca `Pozitif`.
    - Boş alan, geçersiz format veya karmaşıklık eksikliği → yalnızca `Negatif`.
  - **Puan Matematiği:** `qualityReport.totalScore` daima 4 alt kriter puanının (`structuralCompleteness`, `coverageBalance`, `stepClarity`, `sourceFidelity`) tam toplamı olmalıdır.
- **Kullanıcı Onayı ve Excel Dışa Aktarma:**
  - Yeni üretilen senaryolar varsayılan olarak `status: 'draft'` başlatılmalıdır.
  - `/api/export-excel` yalnızca `status === 'approved'` olan senaryoları kabul edip dışa aktarmalıdır.

---

## 4. Kurulum, Test, Lint ve Derleme Komutları

`package.json` içindeki tanımlı komutlar:

| Komut | Açıklama |
| :--- | :--- |
| `npm install` | Tüm bağımlılıkları yükler. |
| `npm run dev` | `tsx server.ts` ile geliştirme sunucusunu port `3000` üzerinde başlatır (Express + Vite middleware). |
| `npm run lint` | `tsc --noEmit` ile TypeScript tür ve sözdizimi denetimi yapar. |
| `npm run build` | `vite build` ile üretim istemci paketini `dist/` içine derler. |
| `npm start` | `node server.ts` ile üretim sunucusunu başlatır (Node 22.6+ TypeScript çalıştırma desteği veya öncesinde `tsx server.ts` kullanımı gerekir; `NODE_ENV=production` için önce `npm run build` çalıştırılmalıdır). |
| `npm run clean` | `dist` ve `server.js` çıktılarını temizler. |

### Değişiklik Sonrası Doğrulama Kontrol Listesi
1. `npm run lint` hatasız geçmelidir.
2. `npm run build` hatasız tamamlanmalıdır.
3. `qualityEngine.ts`, `benchmarkSet.ts` veya `server.ts` istemleri değiştirildiyse sınıflandırma, puan toplamı tutarlılığı ve kaynağa sadakat kuralları tekrar kontrol edilmelidir.
4. Mevcut `IndexedDB` kayıtları ve `.xlsx` dışa aktarma akışının bozulmadığı doğrulanmalıdır.
