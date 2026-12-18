# INTENT — AI Test Case Assistant

## 1. Projenin Amacı

**AI Test Case Assistant**, yazılım test ekiplerinin Türkçe gereksinim metinlerini ve dokümanlarını analiz ederek eksik veya belirsiz kabul kriterlerini erkenden tespit etmesini, yapılandırılmış test senaryoları üretmesini ve **kullanıcı onayıyla** Excel (`.xlsx`) formatında dışa aktarmasını sağlayan yapay zekâ destekli test analizi uygulamasıdır.

Proje yalnızca test senaryosu üretmeyi değil; gereksinimdeki boşlukları görünür kılmayı, kaynak gereksinimde yer almayan kuralların kesin bilgiymiş gibi uydurulmasını engellemeyi ve üretilen senaryoları deterministik kalite kriterleriyle ölçmeyi hedefler.

---

## 2. Hedef Kullanıcılar

- **Yazılım Test Uzmanları / QA Mühendisleri:** Gereksinim dokümanlarından hızlı ama izlenebilir Manuel, API ve Entegrasyon test senaryoları hazırlamak isteyen test uzmanları.
- **QA Liderleri ve Test Yöneticileri:** Gereksinim eksiklerini, sınır değer kapsamını, senaryo kalite puanını ve model performansını ölçülebilir biçimde takip etmek isteyen ekip liderleri.
- **İş Analistleri ve Ürün Ekipleri:** Geliştirme öncesi gereksinim metnindeki belirsizlikleri ve netleştirilmesi gereken iş kurallarını erken aşamada görmek isteyen ekipler.

---

## 3. İlk Sürüm Kapsamı

### Desteklenen Girdi ve Test Türleri
- **Doküman Dili:** İlk sürümde yalnızca **Türkçe** gereksinim analizi aktiftir.
- **Girdi Yöntemleri:** Doğrudan Türkçe metin girişi veya `.pdf`, `.docx`, `.xlsx` dosyalarından sunucu belleğinde metin çıkarma (`maksimum 10 MB`, `ilk 35.000 karakter`).
- **Test Türleri:** `Manuel`, `API` ve `Entegrasyon` (kullanıcı seçimine göre filtrelenir).

### Çıktı Yapısı ve Kaynağa Sadakat
- **Üç Ayrık Çıktı Bölümü:**
  1. **Gereksinim Eksikleri (`requirementGaps`):** Eksik kabul kriterleri, eksik sınır değerler ve riskler (`Kritik`, `Orta`, `Bilgi`).
  2. **Gereksinimden Netleştirilmesi Gereken Noktalar (`clarificationPoints`):** İş birimine veya analiste yöneltilecek açık sorular.
  3. **Test Senaryoları (`testCases`):** `ID`, `Başlık`, `Test Türü`, `Kategori` (+ ikincil kategoriler), `Ön Koşullar`, sıralı `Test Adımları`, ölçülebilir `Beklenen Sonuç`, `Öncelik` ve `source_based` / `assumption_based` dayanak bilgisi.
- **Sınıflandırma Kuralları:**
  - `Pozitif` / `Negatif` beklenen iş sonucunu, `Sınır Değer` ise yalnızca kaynakta açıkça tanımlanmış minimum, maksimum veya eşik değer testlerini ifade eder.
  - Kaynakta açıkça yazmayan parola uzunluğu, karmaşıklık kuralları, OTP/doğrulama kodu, kilitleme süresi veya HTTP durum kodları kesin bilgi gibi üretilmez; eksik kural için test önerilirse varsayım olduğu (`assumption_based`) açıkça işaretlenir.

### Kalite Puanlama, Onay ve Benchmark
- **Deterministik Kalite Puanı (`0–100`):** 4 eşit ağırlıklı kriter üzerinden hesaplanır ve gereksinim eksikliği yakalama oranından ayrı tutulur:
  1. Yapısal Tamlık (`25 puan`)
  2. Kapsam ve Tür Dengesi (`25 puan`)
  3. Test Adımı Kalitesi ve Netlik (`25 puan`)
  4. Kaynağa Sadakat ve Sınıflandırma Doğruluğu (`25 puan`)
- **Kullanıcı Onay Kapısı ve Excel Çıktısı:** Üretilen senaryolar varsayılan olarak `Taslak` (`draft`) durumundadır. Kullanıcı inceleme, düzenleme, ekleme veya silme yapabilir; yalnızca `Onaylandı` (`approved`) durumuna alınan senaryolar `.xlsx` dosyasına aktarılır.
- **Yerel Saklama (`IndexedDB`) ve Soyutlama:** Analiz geçmişi ve benchmark sonuçları kullanıcının tarayıcısında `IndexedDB` üzerinde saklanır (`IAnalysisStorage` adaptörü arkasında); isteğe bağlı JSON yedek alma/geri yükleme desteklenir.
- **Ölçülebilir Değerlendirme Seti (Benchmark):** Gerçek kurum/müşteri verisi içermeyen 4 sentetik gereksinim seti ile gerçek AI çıktılarının kalite puanı, kategori kapsamı ve eksik yakalama performansı ölçülür.
- **Gerçek AI ve Demo Modu Ayrımı:** API anahtarı veya ücretsiz model erişimi yoksa uygulama **Ücretsiz Demo Modu**nda çalışabilir; ancak tüm Demo çıktıları `"Örnek / Simüle Edilmiş Sonuç"` etiketiyle işaretlenir ve gerçek AI metriklerine kesinlikle dahil edilmez.

---

## 4. Kapsam Dışı Özellikler (İlk Sürüm Sınırları)

Aşağıdaki özellikler ilk sürümde bilinçli olarak **kapsam dışıdır**:
- Firebase, bulut veri tabanı veya Google ile kullanıcı girişi / hesap yönetimi,
- Otomatik test çalıştırma (test otomasyon koşucusu),
- Jira, Azure DevOps, TestRail, Vodafone veya PİA gibi dış platform entegrasyonları,
- Test yönetimi veya hata (bug/defect) takibi modülü,
- İngilizce doküman analizi ve taranmış görsel PDF'ler için OCR işleme,
- Kullanıcı onayı olmadan senaryo kesinleştirme veya Excel dışa aktarma,
- Gerçek şirket, müşteri veya gizli proje verilerinin işlenmesi ya da repoda tutulması,
- Kullanıcı onayı olmadan ücretli servislerin veya Google Cloud faturalandırmasının otomatik etkinleştirilmesi.

---

## 5. Temel Mimari İlkeler (Context / Action / Control)

- **Context (Bağlam):** Sunucu tarafı sistem talimatları, kıdemli QA uzmanı rolü, Türkçe test terminolojisi, kaynağa sadakat ilkeleri ve sınır değer sınıflandırma kuralları.
- **Action (Eylem):** Geçici bellekte `.pdf`/`.docx`/`.xlsx` metin çıkarma, yapılandırılmış analiz üretme, `IndexedDB` üzerinde saklama ve yalnızca onaylı senaryoları `.xlsx` olarak üretme.
- **Control (Kontrol):** Programatik `qualityEngine` rubriği, 4 sentetik benchmark üzerinden gerçek AI değerlendirmesi, kullanıcı onay kapısı, Demo/Gerçek AI ayrımı ve API hata/kota kontrolü.

---

## 6. Güvenlik ve Veri Gizliliği Yaklaşımı

- **API Anahtarı Koruması:** `GOOGLE_GENAI_API_KEY` ve `GEMINI_API_KEY` yalnızca sunucu tarafında (`server.ts`) ortam değişkenlerinden okunur; frontend koduna, tarayıcı depolamasına veya `/api/health` yanıtına asla gönderilmez.
- **Esnek Model ve Sıfır Otomatik Ücretlendirme:** Model adı sabitlenmez (`GEMINI_MODEL` veya kullanıcı girişi); anahtar eksikliği, yetki (`403`), model bulunamama (`404`) veya kota (`429`) durumlarında faturalandırma açılmaz, Türkçe uyarı verilir.
- **Geçici Dosya İşleme:** Yüklenen `.pdf`, `.docx`, `.xlsx` dosyaları yalnızca sunucu belleğinde (`multer.memoryStorage`) işlenir; diske veya `IndexedDB`'ye orijinal dosya olarak kaydedilmez.
- **Zorunlu Kullanıcı Uyarıları:** Arayüzde; gerçek/gizli şirket verisi girilmemesi gerektiği, gerçek AI modunda metnin harici Google Gemini servisine gönderildiği (`store: false` yapılandırmasıyla) ve tarayıcı verileri temizlenirse yerel `IndexedDB` geçmişinin silineceği açıkça bildirilir.
