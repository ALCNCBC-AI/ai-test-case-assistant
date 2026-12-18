import type {
  AnalysisRecord,
  BenchmarkSample,
  ClarificationPoint,
  RequirementGap,
  TestCaseItem,
  TestType,
} from '../types/testAssistant.ts';
import {
  classifyScenarioCategories,
  evaluateTestSuiteQuality,
  extractDefinedBoundaries,
} from '../services/qualityEngine.ts';

export const BENCHMARK_SAMPLES: BenchmarkSample[] = [
  {
    id: 'bm-auth-password',
    title: 'Üyelik Girişi ve Parola Sıfırlama Akışı',
    domain: 'Kimlik Doğrulama (Temsili Senaryo)',
    selectedTestTypes: ['Manuel', 'API'],
    requirementText: `Kullanıcılar e-posta adresi ve parola ile sisteme giriş yapabilmelidir.
Parola en az 8 karakter olmalı ve en az 1 büyük harf ile 1 rakam içermelidir.
Kullanıcı "Parolamı Unuttum" bağlantısına tıkladığında kayıtlı e-posta adresine 6 haneli doğrulama kodu gönderilir.
Doğrulama kodu 3 kez yanlış girilirse işlem engellenir.`,
    expectations: {
      expectedCategories: ['Pozitif', 'Negatif', 'Sınır Değer'],
      minTotalCases: 6,
      expectedGapKeywords: [
        {
          label: 'Parola maksimum karakter uzunluğu sınırı belirsiz',
          keywords: [
            'maksimum',
            'azami',
            'üst sınır',
            'üst limit',
            'karakter sınırı',
            'maksimum uzunluk',
            'en fazla',
          ],
          sourcePresentPattern: /(?:maksimum|azami|en fazla|üst sınır)\s*\d+\s*karakter/i,
        },
        {
          label: 'Doğrulama kodu geçerlilik süresi (TTL) tanımlanmamış',
          keywords: [
            'geçerlilik süresi',
            'süresi',
            'süre',
            'dakika',
            'saniye',
            'zaman aşımı',
            'ttl',
            'sona er',
          ],
          sourcePresentPattern: /(?:doğrulama kodu|kod)[^.\n]*\d+\s*(?:dakika|saniye|saat)/i,
        },
        {
          label: '3 hatalı deneme sonrası kilitleme / engel süresi belirsiz',
          keywords: [
            'engel süresi',
            'kilitleme süresi',
            'kilit süresi',
            'kilitleme',
            'engel',
            'bloke',
            'bekleme süresi',
            'ne kadar süre',
            'açılma',
          ],
          sourcePresentPattern: /(?:engellen|kilitlen)[^.\n]*\d+\s*(?:dakika|saniye|saat)/i,
        },
        {
          label: 'API hata durum kodları ve hata mesajları belirsiz',
          keywords: [
            'hata kodu',
            'durum kodu',
            'http',
            '429',
            '403',
            '423',
            '401',
            '400',
            'hata mesajı',
            'api yanıt',
            'yanıt kodu',
          ],
          sourcePresentPattern: /\b(?:http|durum kodu|status code|400|401|403|404|422|423|429)\b/i,
        },
      ],
    },
  },
  {
    id: 'bm-cart-coupon',
    title: 'Sepet, İndirim Kuponu ve Stok Sınırları',
    domain: 'E-Ticaret Sepet Modülü (Temsili Senaryo)',
    selectedTestTypes: ['Manuel', 'API', 'Entegrasyon'],
    requirementText: `Kullanıcı sepetine ürün ekleyebilir ve ürün adedini güncelleyebilir.
Sepet tutarı 500 TL ve üzeri olduğunda %10 indirim kuponu uygulanabilir.
Stokta olmayan ürünler sepete eklenemez.
Sipariş onaylandığında stok servisi üzerinden stok düşümü yapılır.`,
    expectations: {
      expectedCategories: ['Pozitif', 'Negatif', 'Sınır Değer'],
      minTotalCases: 6,
      expectedGapKeywords: [
        {
          label: 'Tek kalemde maksimum sepet adedi ve 0/negatif adet davranışı eksik',
          keywords: ['maksimum', 'adet', 'sıfır', 'negatif', 'üst sınır'],
        },
        {
          label: 'Kuponun birden fazla kullanım / aynı anda başka kampanya ile birleşme kuralı belirsiz',
          keywords: ['birleş', 'birden fazla', 'tek kullanımlık', 'kampanya', 'çakışma'],
        },
        {
          label: 'Stok servisi entegrasyonunda hata/zaman aşımı durumunda geri alma (rollback) tanımlanmamış',
          keywords: ['zaman aşımı', 'timeout', 'geri al', 'rollback', 'stok servisi', 'hata durumu'],
        },
      ],
    },
  },
  {
    id: 'bm-order-webhook',
    title: 'Sipariş Durumu API ve Kargo Webhook Entegrasyonu',
    domain: 'Lojistik Entegrasyonu (Temsili Senaryo)',
    selectedTestTypes: ['API', 'Entegrasyon'],
    requirementText: `Sipariş "Hazırlanıyor" durumuna geçtiğinde dış kargo API'sine gönderi oluşturma isteği atılır.
Kargo firmasından gelen webhook bildirimine göre sipariş durumu "Kargoda" veya "Teslim Edildi" olarak güncellenir.
Sipariş API'si geçersiz sipariş numarası ile çağrıldığında uygun hata mesajı döndürülür.`,
    expectations: {
      expectedCategories: ['Pozitif', 'Negatif'],
      minTotalCases: 4,
      expectedGapKeywords: [
        {
          label: 'Webhook imza/kimlik doğrulama (güvenlik) yöntemi belirtilmemiş',
          keywords: ['imza', 'signature', 'yetki', 'doğrulama', 'token', 'hmac'],
        },
        {
          label: 'Aynı webhook bildiriminin tekrar gelmesi (idempotency) kuralı eksik',
          keywords: ['tekrar', 'idempotent', 'aynı bildirim', 'mükerrer', 'çift'],
        },
        {
          label: 'API hata durum kodları ve tekrar deneme (retry) politikası tanımsız',
          keywords: ['retry', 'tekrar deneme', 'durum kodu', 'http', 'hata kodu'],
        },
      ],
    },
  },
  {
    id: 'bm-otp-rate-limit',
    title: 'İki Aşamalı Doğrulama (OTP) ve Hız Sınırı',
    domain: 'Güvenlik Modülü (Temsili Senaryo)',
    selectedTestTypes: ['Manuel', 'API'],
    requirementText: `Kullanıcı hassas işlem öncesinde telefonuna gönderilen 6 haneli tek kullanımlık şifre (OTP) ile doğrulama yapmalıdır.
Kullanıcı yeni kod talep edebilir.
Doğru kod girildiğinde işleme devam edilir, yanlış kodda hata gösterilir.`,
    expectations: {
      expectedCategories: ['Pozitif', 'Negatif', 'Sınır Değer'],
      minTotalCases: 5,
      expectedGapKeywords: [
        {
          label: 'Yeni kod talep etme bekleme süresi (cooldown) ve günlük sınır belirtilmemiş',
          keywords: ['bekleme', 'hız sınırı', 'rate limit', 'saniye', 'günlük', 'tekrar gönder'],
        },
        {
          label: 'OTP geçerlilik süresi ve maksimum hatalı deneme sayısı tanımsız',
          keywords: ['süre', 'dakika', 'deneme', 'maksimum', 'süresi dol'],
        },
        {
          label: 'Karakter formatı ve uzunluk sınırları belirsiz',
          keywords: ['karakter', 'rakam', 'format', 'hane', 'sınır'],
        },
      ],
    },
  },
];

function extractSentences(text: string): string[] {
  return text
    .split(/[\n.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 6);
}

/**
 * Source-grounded Demo Mode analyzer:
 * Strictly parses ONLY rules explicitly present in `requirementText`.
 * Never invents unstated business rules (such as password lengths, uppercase/digit rules,
 * verification codes, lockout counts, or HTTP status codes) as confirmed facts.
 * Any helpful edge/boundary scenarios for unstated rules are explicitly tagged `assumption_based`.
 */
export function buildSimulatedDemoAnalysis(params: {
  title: string;
  requirementText: string;
  selectedTestTypes: TestType[];
  sourceType: 'text' | 'pdf' | 'docx' | 'xlsx';
  sourceName: string;
  benchmarkId?: string;
}): AnalysisRecord {
  const now = new Date().toISOString();
  const rawText = params.requirementText.trim();
  const lower = rawText.toLowerCase();
  const sentences = extractSentences(rawText);

  const types: TestType[] =
    params.selectedTestTypes.length > 0 ? params.selectedTestTypes : ['Manuel'];
  const primaryType = types[0];
  const secondaryType = types[1] ?? primaryType;
  const thirdType = types[2] ?? secondaryType;

  // Explicit signals extracted strictly from the input text
  const hasEmail = /e-?posta|email|mail/i.test(rawText);
  const hasPassword = /parola|şifre/i.test(rawText);
  const hasLogin = /giriş|oturum|login/i.test(rawText);
  const hasEmptyFieldRule = /boş\s*(alan|bırak|olmamalı|olursa|geçil)/i.test(rawText);
  const hasWrongPasswordRule = /(hatalı|yanlış)\s*(şifre|parola|giriş|kod)/i.test(rawText);

  const minLengthMatch = rawText.match(/en az\s*(\d+)\s*karakter/i);
  const hasUpperCaseRule = /büyük harf/i.test(rawText);
  const hasDigitRule = /rakam|sayı\s*içer/i.test(rawText);

  const otpDigitsMatch = rawText.match(/(\d+)\s*haneli\s*(doğrulama\s*kodu|tek kullanımlık|otp|kod)/i);
  const hasOtpMention = /doğrulama kodu|tek kullanımlık|\botp\b|parolamı unuttum/i.test(rawText);
  const lockoutAttemptsMatch = rawText.match(/(\d+)\s*(?:kez|ardışık)?\s*(?:hatalı|yanlış)/i);
  const hasLockoutMention = /engellenir|kilitlen|bloke/i.test(rawText);

  const hasCartMention = /sepet|ürün|kupon|indirim|stok/i.test(rawText);
  const cartThresholdMatch = rawText.match(/(\d+)\s*tl/i);
  const couponPctMatch = rawText.match(/%\s*(\d+)/);
  const hasOutOfStockRule = /stokta olmayan|stok\s*0|tüken/i.test(rawText);
  const hasStockServiceRule = /stok servisi|stok düşüm/i.test(rawText);

  const hasWebhookMention = /webhook/i.test(rawText);
  const hasCargoMention = /kargo|gönderi|teslim/i.test(rawText);
  const hasInvalidOrderRule = /geçersiz sipariş/i.test(rawText);

  const hasHttpCodesInSource = /\b(?:http\s*)?(200|201|400|401|403|404|409|422|423|429|500|502|503)\b/i.test(
    rawText,
  );

  const testCases: TestCaseItem[] = [];
  const requirementGaps: RequirementGap[] = [];
  const clarificationPoints: ClarificationPoint[] = [];

  const nextCaseId = () => `TS-${String(testCases.length + 1).padStart(3, '0')}`;
  const nextGapId = () => `GAP-${String(requirementGaps.length + 1).padStart(3, '0')}`;
  const nextClarId = () => `NET-${String(clarificationPoints.length + 1).padStart(3, '0')}`;

  // --- DOMAIN 1: Login / Authentication / Password ---
  if (hasLogin || hasPassword || hasEmail || hasOtpMention) {
    // Source-based positive case strictly using what is in the source
    const credentialDesc =
      hasEmail && hasPassword
        ? 'e-posta ve şifre'
        : hasPassword
          ? 'kullanıcı kimliği ve parola'
          : 'geçerli kullanıcı bilgileri';

    testCases.push({
      id: nextCaseId(),
      title: `Geçerli ${credentialDesc} ile başarılı giriş akışı`,
      testType: primaryType,
      category: 'Pozitif',
      preconditions: `Sistemde kayıtlı ve geçerli ${credentialDesc} bilgisine sahip bir test kullanıcısı mevcuttur.`,
      steps: [
        'Giriş ekranını veya ilgili giriş akışını açın.',
        `Gereksinime uygun geçerli ${credentialDesc} bilgilerini girin.`,
        'Giriş işlemini onaylayın.',
        'Sistemin verdiği başarılı giriş sonucunu doğrulayın.',
      ],
      expectedResult: hasHttpCodesInSource
        ? 'Geçerli bilgilerle giriş işlemi başarıyla tamamlanır.'
        : 'Geçerli bilgilerle giriş işlemi başarıyla tamamlanır (başarılı yönlendirme hedefi veya API yanıt formatı gereksinimde netleştirilmelidir).',
      priority: 'Yüksek',
      status: 'draft',
      groundingType: 'source_based',
    });

    if (hasWrongPasswordRule) {
      testCases.push({
        id: nextCaseId(),
        title: 'Hatalı şifre/parola girildiğinde uyarı verilmesi ve girişin reddedilmesi',
        testType: types.includes('Manuel') ? 'Manuel' : primaryType,
        category: 'Negatif',
        preconditions: 'Sistemde kayıtlı bir e-posta/kullanıcı hesabı mevcuttur.',
        steps: [
          'Geçerli e-posta/kullanıcı bilgisini girin.',
          'Şifre alanına kullanıcıya ait olmayan hatalı bir değer yazın.',
          'Giriş işlemini tetikleyin.',
          'Dönen ekran uyarısını ve girişin gerçekleşmediğini kontrol edin.',
        ],
        expectedResult:
          'Giriş işlemi gerçekleşmez ve gereksinimde belirtildiği şekilde kullanıcıya hatalı şifre uyarısı gösterilir.',
        priority: 'Yüksek',
        status: 'draft',
        groundingType: 'source_based',
      });
    }

    if (hasEmptyFieldRule) {
      testCases.push({
        id: nextCaseId(),
        title: 'Zorunlu alanlar (e-posta / şifre) boş bırakıldığında girişin engellenmesi',
        testType: primaryType,
        category: 'Negatif',
        preconditions: 'Giriş formu veya giriş isteği gönderimi hazırdır.',
        steps: [
          `${hasEmail ? 'E-posta' : 'Kullanıcı'} alanını boş bırakıp yalnızca şifre alanı dolu olacak şekilde giriş yapmayı deneyin.`,
          'Şifre alanını boş bırakıp giriş yapmayı ayrı olarak deneyin.',
          'Her iki denemede de giriş yapılmadığını ve uyarı gösterildiğini kontrol edin.',
        ],
        expectedResult:
          'Her iki durumda da giriş yapılmaz ve boş alan bırakıldığına dair doğrulama uyarısı gösterilir.',
        priority: 'Yüksek',
        status: 'draft',
        groundingType: 'source_based',
      });
    }

    // ONLY include password length/complexity rules if explicitly stated in the requirement text!
    if (minLengthMatch) {
      const minLen = Number(minLengthMatch[1]);
      if (minLen > 1) {
        testCases.push({
          id: nextCaseId(),
          title: `Minimum sınır altında (${minLen - 1} karakter) parola ile giriş denemesinin reddedilmesi`,
          testType: secondaryType,
          category: 'Negatif',
          secondaryCategories: ['Sınır Değer'],
          preconditions: `Kaynak gereksinimde parola için minimum ${minLen} karakter kuralı tanımlanmıştır.`,
          steps: [
            `Gereksinimdeki büyük harf ve rakam koşullarını sağlayan ancak ${minLen - 1} karakterli bir parola girin.`,
            'Giriş veya doğrulama işlemini gönderin.',
            'İşlemin reddedildiğini ve uyarı gösterildiğini kontrol edin.',
          ],
          expectedResult: `${minLen - 1} karakterli parola minimum uzunluk sınırının altında olduğu için reddedilir ve işlem gerçekleşmez.`,
          priority: 'Orta',
          status: 'draft',
          groundingType: 'source_based',
        });
      }

      testCases.push({
        id: nextCaseId(),
        title: `Tam minimum sınırda (${minLen} karakter) geçerli parola ile başarılı işlem`,
        testType: secondaryType,
        category: 'Sınır Değer',
        secondaryCategories: ['Pozitif'],
        preconditions: `Kaynak gereksinimde parola için minimum ${minLen} karakter kuralı tanımlanmıştır.`,
        steps: [
          `Gereksinimdeki diğer kurallara uyan tam ${minLen} karakterli geçerli bir parola girin.`,
          'Giriş veya doğrulama işlemini onaylayın.',
          'Parolanın kabul edildiğini ve işlemin başarıyla tamamlandığını doğrulayın.',
        ],
        expectedResult: `Tam ${minLen} karakterli geçerli parola kabul edilir ve işlem başarıyla tamamlanır.`,
        priority: 'Orta',
        status: 'draft',
        groundingType: 'source_based',
      });
    }

    if (hasUpperCaseRule || hasDigitRule) {
      testCases.push({
        id: nextCaseId(),
        title: 'Parola karakter zorunluluğu (büyük harf / rakam) eksikliği kontrolü',
        testType: secondaryType,
        category: 'Negatif',
        preconditions: 'Parola doğrulama kuralı aktiftir.',
        steps: [
          'Kaynak gereksinimde zorunlu tutulan büyük harf veya rakam koşulundan birini içermeyen bir parola girin.',
          'İşlemi gönderin.',
          'Doğrulama yanıtının işlemi reddettiğini kontrol edin.',
        ],
        expectedResult: 'Parola zorunlu karakter kuralını karşılamadığı için işlem reddedilir.',
        priority: 'Orta',
        status: 'draft',
        groundingType: 'source_based',
      });
    }

    // ONLY include OTP / verification code scenarios if explicitly in source!
    if (hasOtpMention) {
      const digitCount = otpDigitsMatch ? Number(otpDigitsMatch[1]) : null;
      testCases.push({
        id: nextCaseId(),
        title: digitCount
          ? `${digitCount} haneli doğrulama kodunun gönderilmesi ve doğrulanması`
          : 'Doğrulama kodu ile pozitif doğrulama akışı',
        testType: secondaryType,
        category: 'Pozitif',
        preconditions: 'Kullanıcı için doğrulama kodu gönderimi tetiklenmiştir.',
        steps: [
          digitCount
            ? `Kayıtlı hedefe gönderilen geçerli ${digitCount} haneli doğrulama kodunu girin.`
            : 'Gönderilen geçerli doğrulama kodunu girin.',
          'Doğrulama işlemini onaylayın.',
          'Kodun kabul edildiğini ve akışın devam ettiğini kontrol edin.',
        ],
        expectedResult:
          'Geçerli doğrulama kodu gönderilir, kabul edilir ve işleme başarıyla devam edilir.',
        priority: 'Yüksek',
        status: 'draft',
        groundingType: 'source_based',
      });

      if (digitCount) {
        testCases.push({
          id: nextCaseId(),
          title: `Doğrulama kodu hane sayısı sınır kontrolü (${digitCount - 1} vs ${digitCount} vs ${digitCount + 1} haneli)`,
          testType: secondaryType,
          category: 'Sınır Değer',
          preconditions: `Kaynak gereksinimde doğrulama kodu ${digitCount} haneli olarak tanımlanmıştır.`,
          steps: [
            `Eksik haneli (${digitCount - 1} haneli) bir kod girerek işlemi deneyin.`,
            `Fazla haneli (${digitCount + 1} haneli) bir kod girerek işlemi deneyin.`,
            `Tam ${digitCount} haneli geçerli değerin kabul edildiğini doğrulayın.`,
          ],
          expectedResult: `${digitCount - 1} ve ${digitCount + 1} haneli değerler reddedilir; tam ${digitCount} haneli değer kabul edilir.`,
          priority: 'Orta',
          status: 'draft',
          groundingType: 'source_based',
        });
      }
    }

    // ONLY include lockout threshold scenarios if explicitly in source!
    if (hasLockoutMention && lockoutAttemptsMatch) {
      const maxAttempts = Number(lockoutAttemptsMatch[1]);
      testCases.push({
        id: nextCaseId(),
        title: `${maxAttempts}. hatalı denemede işlemin engellenmesi`,
        testType: secondaryType,
        category: 'Sınır Değer',
        secondaryCategories: ['Negatif'],
        preconditions: 'Kullanıcı doğrulama adımı aktiftir.',
        steps: [
          `Ardışık ${maxAttempts} kez hatalı kod/giriş verisi gönderin.`,
          `${maxAttempts}. hatalı deneme sonucunda işlemin engellendiğini kontrol edin.`,
        ],
        expectedResult: `${maxAttempts}. hatalı denemeden sonra işlem gereksinimde belirtildiği gibi engellenir (engel süresi dokümanda netleştirilmelidir).`,
        priority: 'Yüksek',
        status: 'draft',
        groundingType: 'source_based',
      });
    }

    // Invalid email format without defined character limits belongs in Negatif (not Sınır Değer)
    if (hasEmail) {
      testCases.push({
        id: nextCaseId(),
        title: '[Varsayım] Geçersiz e-posta formatı (@ işareti olmadan veya boşluklu) ile giriş kontrolü',
        testType: primaryType,
        category: 'Negatif',
        preconditions:
          'Varsayım: Kaynak gereksinimde e-posta format doğrulama detayı açıkça yazılmamıştır.',
        steps: [
          'E-posta alanına "@" işareti içermeyen geçersiz bir format veya yalnızca boşluk karakterlerinden oluşan bir değer girin.',
          'Şifre alanına bir değer girin.',
          'Giriş işlemini tetikleyin.',
        ],
        expectedResult:
          'Varsayım: Geçersiz e-posta formatı nedeniyle giriş yapılmaz ve format doğrulama uyarısı gösterilir (kabul edilen e-posta formatı ve alan sınırları netleştirilmelidir).',
        priority: 'Orta',
        status: 'draft',
        groundingType: 'assumption_based',
        assumptionNote:
          'Varsayım: Kaynak gereksinimde e-posta format kuralı açıkça belirtilmediği için geçersiz format testi Negatif kategori altında varsayım olarak eklendi.',
      });
    }

    // If API / Entegrasyon was requested by user but HTTP codes/endpoints aren't in source -> mark assumption_based!
    if (types.includes('API') && !hasHttpCodesInSource) {
      testCases.push({
        id: nextCaseId(),
        title: '[Varsayım] API giriş isteğinde hatalı veri / eksik alan hata yanıtı kontrolü',
        testType: 'API',
        category: 'Negatif',
        preconditions:
          'Varsayım: Kullanıcı API test türünü seçmiştir ancak kaynak gereksinimde API uç noktası ve HTTP durum kodları tanımlanmamıştır.',
        steps: [
          'Giriş API ucuna eksik alanlı veya hatalı kimlik bilgili bir istek gönderin.',
          'Dönen HTTP hata durum kodunu inceleyin.',
          'JSON hata gövdesinin tanımlı standartla uyumlu olduğunu kontrol edin.',
        ],
        expectedResult:
          'Varsayım: API girişi reddeder ve standart bir istemci hata kodu ile yapılandırılmış hata mesajı döner (kesin HTTP kodu gereksinimden netleştirilmelidir).',
        priority: 'Orta',
        status: 'draft',
        groundingType: 'assumption_based',
        assumptionNote:
          'Varsayım: Kaynak gereksinimde API sözleşmesi veya kesin HTTP durum kodları belirtilmediğinden beklenen hata kodu varsayım olarak bırakılmıştır.',
      });
    }

    // Gaps & Clarification Points tailored ONLY to what's missing in THIS text
    if (!minLengthMatch || !hasUpperCaseRule || !/maksimum|üst sınır|en fazla/i.test(rawText)) {
      requirementGaps.push({
        id: nextGapId(),
        area: 'Şifre / Parola Kuralları ve Sınır Değerler',
        severity: 'Kritik',
        description: minLengthMatch
          ? 'Minimum parola uzunluğu belirtilmiş ancak parola maksimum karakter uzunluğu sınırı ve özel karakter kuralı tanımlanmamış.'
          : 'Kaynak gereksinimde şifre için minimum/maksimum karakter uzunluğu veya karakter karmaşıklık kuralı belirtilmemiş.',
        suggestion:
          'Minimum ve maksimum karakter sınırları ile kabul edilen karakter kuralları açıkça tanımlanmalıdır.',
      });
      clarificationPoints.push({
        id: nextClarId(),
        topic: 'Şifre Uzunluk ve Karakter Politikası',
        question:
          'Şifre alanında maksimum karakter uzunluğu sınırı ve özel karakter zorunluluğu nedir?',
        reason: 'Kaynak metinde parola maksimum uzunluğu ve özel karakter kuralı yer almıyor.',
      });
    }

    if (!hasHttpCodesInSource) {
      requirementGaps.push({
        id: nextGapId(),
        area: 'Uyarı Metinleri ve API Hata Durum Kodları',
        severity: 'Orta',
        description:
          'Hatalı şifre, geçersiz kod ve boş alan durumlarında gösterilecek kesin hata metinleri ile API hata durum kodları tanımlanmamış.',
        suggestion:
          'Hata mesajı içerikleri ve API HTTP durum kodları netleştirilmelidir.',
      });
      clarificationPoints.push({
        id: nextClarId(),
        topic: 'Hata Mesajları ve HTTP Durum Kodları',
        question:
          'Hatalı giriş ve boş alan durumlarında kullanıcıya tam hangi mesaj gösterilecek; API tarafında hangi HTTP hata durum kodları beklenecek?',
        reason: 'Kaynak dokümanda kesin hata mesajı veya HTTP durum kodu belirtilmemiş.',
      });
    }

    if (!hasLockoutMention || !hasOtpMention) {
      clarificationPoints.push({
        id: nextClarId(),
        topic: 'Çoklu Hatalı Deneme ve Ek Güvenlik Adımları',
        question:
          'Ardışık hatalı giriş denemelerinde hesap kilitleme, bekleme süresi veya doğrulama kodu (OTP) uygulanacak mı?',
        reason: hasLockoutMention
          ? 'Engelleme belirtilmiş ancak kilidin kaç dakika süreceği net değil.'
          : 'Kaynak gereksinimde kilitleme, hız sınırı veya ek doğrulama adımı belirtilmemiş.',
      });
    } else if (hasOtpMention) {
      requirementGaps.push(
        {
          id: nextGapId(),
          area: 'Doğrulama Kodu Geçerlilik Süresi (TTL)',
          severity: 'Kritik',
          description:
            'Gönderilen doğrulama kodunun geçerlilik süresi (TTL) tanımlanmamış.',
          suggestion: 'Kodun kaç dakika/saniye geçerli olacağı kabul kriteri olarak eklenmelidir.',
        },
        {
          id: nextGapId(),
          area: 'Hatalı Deneme Sonrası Kilitleme ve Engel Süresi',
          severity: 'Kritik',
          description:
            'Hatalı deneme sonrası uygulanan engellemenin veya kilitlemenin kaç dakika süreceği (engel kaldırma süresi) belirtilmemiş.',
          suggestion: 'Engel/kilitleme süresi ve kilidin açılma koşulu netleştirilmelidir.',
        },
      );
      clarificationPoints.push({
        id: nextClarId(),
        topic: 'Kod Süresi ve Kilitleme Politikası',
        question:
          'Doğrulama kodu kaç dakika geçerli kalacak ve kilitleme/engelleme sonrası kullanıcı tekrar ne zaman deneyebilecek?',
        reason: 'Kaynak metinde geçerlilik süresi ve engel süresi bilgileri eksik bırakılmış.',
      });
    }

    if (!/yönlendir|ana sayfa|panel|oturum/i.test(rawText)) {
      clarificationPoints.push({
        id: nextClarId(),
        topic: 'Başarılı Giriş Sonrası Davranış',
        question:
          'Başarılı giriş sonrası kullanıcı hangi ekrana yönlendirilecek ve oturum süresi ne kadar olacak?',
        reason: 'Kaynakta yalnızca giriş yapılabilmesi istenmiş, giriş sonrası davranış yazılmamış.',
      });
    }
  } else if (hasCartMention || hasWebhookMention || hasCargoMention) {
    // --- DOMAIN 2 & 3: E-Commerce Cart or Logistics Webhook ---
    if (hasCartMention) {
      const threshold = cartThresholdMatch ? Number(cartThresholdMatch[1]) : null;
      const pct = couponPctMatch ? Number(couponPctMatch[1]) : null;
      const definedBounds = extractDefinedBoundaries(rawText);
      const qtyMinBound = definedBounds.find(
        (b) => b.kind === 'min' && (!threshold || b.value !== threshold),
      );
      const qtyMaxBound = definedBounds.find(
        (b) => b.kind === 'max' && (!threshold || b.value !== threshold),
      );
      const hasQtyBounds = Boolean(qtyMinBound || qtyMaxBound);

      if (qtyMinBound && qtyMaxBound && !threshold) {
        const minVal = qtyMinBound.value;
        const maxVal = qtyMaxBound.value;
        const midVal = Math.max(minVal, Math.floor((minVal + maxVal) / 2));

        testCases.push({
          id: nextCaseId(),
          title: `Minimum sınır değeri (${minVal} adet) ile ürünün sepete başarıyla eklenmesi`,
          testType: primaryType,
          category: 'Sınır Değer',
          secondaryCategories: ['Pozitif'],
          preconditions: `Stokta yeterli ürün mevcuttur ve minimum ${minVal} adet kuralı geçerlidir.`,
          steps: [
            `Ürün adedi olarak minimum sınır değeri olan ${minVal} değerini girin.`,
            'Sepete ekleme işlemini onaylayın.',
          ],
          expectedResult: `${minVal} adet ürün sepete başarıyla eklenir.`,
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });

        if (midVal > minVal && midVal < maxVal) {
          testCases.push({
            id: nextCaseId(),
            title: `Geçerli aralıkta (${midVal} adet) ürünün sepete başarıyla eklenmesi`,
            testType: primaryType,
            category: 'Pozitif',
            preconditions: 'Stokta yeterli ürün mevcuttur.',
            steps: [
              `Ürün adedi olarak geçerli aralıktaki ${midVal} değerini girin.`,
              'Sepete ekleme işlemini onaylayın.',
            ],
            expectedResult: `${midVal} adet ürün sepete başarıyla eklenir.`,
            priority: 'Yüksek',
            status: 'draft',
            groundingType: 'source_based',
          });
        }

        testCases.push({
          id: nextCaseId(),
          title: `Maksimum sınır değeri (${maxVal} adet) ile ürünün sepete başarıyla eklenmesi`,
          testType: secondaryType,
          category: 'Sınır Değer',
          secondaryCategories: ['Pozitif'],
          preconditions: `Stokta yeterli ürün mevcuttur ve maksimum ${maxVal} adet kuralı geçerlidir.`,
          steps: [
            `Ürün adedi olarak maksimum sınır değeri olan ${maxVal} değerini girin.`,
            'Sepete ekleme işlemini onaylayın.',
          ],
          expectedResult: `${maxVal} adet ürün sepete başarıyla eklenir.`,
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });

        testCases.push({
          id: nextCaseId(),
          title: `Minimum sınır altında (${minVal - 1} adet) ürün ekleme denemesinin reddedilmesi`,
          testType: primaryType,
          category: 'Negatif',
          preconditions: 'Ürün detay veya sepet ekranı açıktır.',
          steps: [
            `Ürün adedi olarak ${minVal - 1} değerini girin.`,
            'Sepete ekleme işlemini tetikleyin.',
          ],
          expectedResult: `${minVal - 1} adet değeri reddedilir ve ürün sepete eklenmez.`,
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });

        testCases.push({
          id: nextCaseId(),
          title: 'Negatif adet (-1 adet) ile sepete ekleme denemesinin reddedilmesi',
          testType: secondaryType,
          category: 'Negatif',
          preconditions: 'Ürün detay veya sepet ekranı açıktır.',
          steps: [
            'Ürün adedi olarak -1 değerini girin.',
            'Sepete ekleme işlemini tetikleyin.',
          ],
          expectedResult: 'Negatif adet değeri reddedilir ve ürün sepete eklenmez.',
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });

        testCases.push({
          id: nextCaseId(),
          title: `Maksimum sınır üzerinde (${maxVal + 1} adet) ürün eklemede uyarı gösterilmesi`,
          testType: primaryType,
          category: 'Negatif',
          preconditions: `Maksimum ${maxVal} adet sınırı aktiftir.`,
          steps: [
            `Ürün adedi olarak ${maxVal + 1} değerini girin.`,
            'Sepete ekleme işlemini tetikleyin.',
          ],
          expectedResult: `${maxVal} üzerindeki değer kabul edilmez ve kullanıcıya uyarı gösterilir.`,
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });
      } else {
        testCases.push({
          id: nextCaseId(),
          title:
            threshold && pct
              ? `${threshold} TL ve üzeri sepette %${pct} indirim kuponunun uygulanması`
              : 'Geçerli ürünlerin sepete eklenmesi ve tutar hesaplaması',
          testType: primaryType,
          category: 'Pozitif',
          preconditions: 'Stokta bulunan en az bir ürün sistemde mevcuttur.',
          steps: [
            'Stoktaki bir ürünü sepete ekleyin.',
            'Sepetteki ürün adedini güncelleyin.',
            threshold && pct
              ? `Sepet tutarını ${threshold} TL üzerine çıkarıp %${pct} indirim kuponunu uygulayın.`
              : 'Sepet toplam tutarının güncellendiğini doğrulayın.',
          ],
          expectedResult:
            threshold && pct
              ? `Sepet tutarına %${pct} indirim uygulanır ve güncel toplam doğru görüntülenir.`
              : 'Ürün sepete eklenir ve toplam tutar güncellenir.',
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });
      }

      if (hasOutOfStockRule) {
        testCases.push({
          id: nextCaseId(),
          title: 'Stokta olmayan ürünün sepete eklenememesi',
          testType: secondaryType,
          category: 'Negatif',
          preconditions: 'Seçilen ürünün stok miktarı sıfırdır.',
          steps: [
            'Stokta olmayan ürünü sepete eklemeyi deneyin.',
            'Sistemin verdiği tepkiyi ve sepet içeriğini kontrol edin.',
          ],
          expectedResult: 'Ürün sepete eklenmez ve stokta olmadığına dair bilgilendirme yapılır.',
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });
      }

      if (threshold) {
        testCases.push({
          id: nextCaseId(),
          title: `İndirim kuponu alt limit sınır değeri (${threshold - 1} TL vs ${threshold} TL)`,
          testType: primaryType,
          category: 'Sınır Değer',
          preconditions: 'Sepet tutarı düzenlenebilir durumdadır.',
          steps: [
            `Sepet tutarını ${threshold} TL altında olacak şekilde ayarlayın.`,
            'İndirim kuponunu uygulamayı deneyip sonucunu kontrol edin.',
            `Sepet tutarını tam ${threshold} TL seviyesine getirerek kuponu tekrar uygulayın.`,
          ],
          expectedResult: `${threshold} TL altında kupon uygulanmaz; tam ${threshold} TL tutarında indirim uygulanır.`,
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });
      }

      if (hasStockServiceRule) {
        testCases.push({
          id: nextCaseId(),
          title: 'Sipariş onayında stok servisi üzerinden stok düşümü yapılması',
          testType: thirdType,
          category: 'Pozitif',
          preconditions: 'Sepette stokta bulunan ürün vardır ve stok servisi erişilebilirdir.',
          steps: [
            'Siparişi onaylayın.',
            'Stok servisindeki ürün miktarının sipariş edilen adet kadar azaldığını kontrol edin.',
          ],
          expectedResult: 'Sipariş onaylanır ve stok servisi üzerinden ilgili adet düşülür.',
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });

        testCases.push({
          id: nextCaseId(),
          title: '[Varsayım] Stok servisi erişilemediğinde veya zaman aşımında geri alma (rollback)',
          testType: thirdType,
          category: 'Negatif',
          preconditions:
            'Varsayım: Stok servisinin hata/zaman aşımı durumu kaynak dokümanda belirtilmemiştir.',
          steps: [
            'Stok servisi yanıt vermeyecek şekilde sipariş onayını tetikleyin.',
            'Siparişin tamamlanmadığını ve veri tutarsızlığı oluşmadığını kontrol edin.',
          ],
          expectedResult:
            'Varsayım: Sipariş onaylanmaz, işlem geri alınır ve kullanıcıya geçici hata bilgisi verilir.',
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'assumption_based',
          assumptionNote:
            'Varsayım: Kaynak gereksinimde stok servisi hata/zaman aşımı ve rollback davranışı belirtilmediği için varsayım olarak eklenmiştir.',
        });
      }

      if (!hasQtyBounds) {
        requirementGaps.push({
          id: nextGapId(),
          area: 'Sınır Değer / Ürün Adedi',
          severity: 'Orta',
          description:
            'Maksimum sepet ürün adedi ile 0 veya negatif adet gönderildiğindeki sistem davranışı belirtilmemiş.',
          suggestion: 'Minimum ve maksimum adet sınırları tanımlanmalıdır.',
        });
        clarificationPoints.push({
          id: nextClarId(),
          topic: 'Adet Sınırları ve Girdi Doğrulama',
          question: 'Bir üründen minimum ve maksimum kaç adet sepete eklenebilir?',
          reason: 'Kaynak gereksinimde adet sınırları belirtilmemiş.',
        });
      } else {
        requirementGaps.push({
          id: nextGapId(),
          area: 'Uyarı Mesajları ve Veri Tipi Kuralları',
          severity: 'Orta',
          description:
            '0, negatif ve maksimum üzeri değerlerde gösterilecek kesin uyarı metinleri ile ondalıklı sayı / stok aşımı durumu tanımlanmamış.',
          suggestion:
            'Kesin uyarı metinleri, tam sayı doğrulaması ve stok miktarı ilişkisi kabul kriteri olarak eklenmelidir.',
        });
        clarificationPoints.push({
          id: nextClarId(),
          topic: 'Stok Sınırı ve Uyarı Metinleri',
          question:
            'Ürün stoğu maksimum sınırın altındaysa sistem hangi kuralı önceliklendirecek ve kullanıcıya tam hangi uyarı metni gösterilecek?',
          reason: 'Kaynak metinde stok ilişkisi ve tam uyarı metni belirtilmemiş.',
        });
      }

      if (/kupon|kampanya|stok servisi/i.test(rawText)) {
        requirementGaps.push({
          id: nextGapId(),
          area: 'Kupon ve Entegrasyon Hata Kuralları',
          severity: 'Kritik',
          description:
            'Kuponun birden fazla kullanım / başka kampanyalarla birleşme durumu ve stok servisi zaman aşımında geri alma (rollback) kuralı tanımsız.',
          suggestion:
            'Kupon çakışma kuralları ile stok servisi hata/zaman aşımı yönetimi dokümana eklenmelidir.',
        });
        clarificationPoints.push(
          {
            id: nextClarId(),
            topic: 'Kupon Çakışması',
            question: 'İndirim kuponu başka kampanyalarla birlikte kullanılabilir mi?',
            reason: 'Kaynak gereksinimde kupon birleştirme kuralları yok.',
          },
          {
            id: nextClarId(),
            topic: 'Stok Servisi Zaman Aşımı / Rollback',
            question:
              'Sipariş onayında stok servisi hata dönerse veya zaman aşımına uğrarsa sipariş iptal mi edilecek yoksa tekrar mı denenecek?',
            reason: 'Entegrasyon hata senaryosu dokümanda tanımlanmamış.',
          },
        );
      }
    } else {
      // Webhook / Cargo logistics
      testCases.push({
        id: nextCaseId(),
        title: 'Sipariş "Hazırlanıyor" olduğunda dış kargo API gönderisi oluşturulması',
        testType: thirdType,
        category: 'Pozitif',
        preconditions: 'Geçerli bir sipariş kaydı mevcuttur.',
        steps: [
          'Sipariş durumunu "Hazırlanıyor" olarak güncelleyin.',
          'Dış kargo API çağrısının tetiklendiğini ve gönderi oluşturulduğunu doğrulayın.',
        ],
        expectedResult: 'Dış kargo API gönderi oluşturma isteği başarıyla tamamlanır.',
        priority: 'Yüksek',
        status: 'draft',
        groundingType: 'source_based',
      });

      if (hasWebhookMention) {
        testCases.push({
          id: nextCaseId(),
          title: 'Kargo webhook bildirimiyle siparişin "Kargoda" ve "Teslim Edildi" olması',
          testType: thirdType,
          category: 'Pozitif',
          preconditions: 'Kargo gönderi kaydı mevcuttur.',
          steps: [
            'Webhook bildiriminde "Kargoda" durumunu gönderin.',
            'Sipariş durumunun "Kargoda" olarak güncellendiğini kontrol edin.',
            'Ardından webhook ile "Teslim Edildi" bildirimini gönderin.',
            'Siparişin son durumunun "Teslim Edildi" olduğunu doğrulayın.',
          ],
          expectedResult: 'Sipariş durumu gelen webhook bildirimine göre doğru güncellenir.',
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });
      }

      if (hasInvalidOrderRule) {
        testCases.push({
          id: nextCaseId(),
          title: 'Geçersiz sipariş numarası ile çağrıda hata mesajı döndürülmesi',
          testType: primaryType,
          category: 'Negatif',
          preconditions: 'Sipariş API ucu erişilebilir durumdadır.',
          steps: [
            'Sistemde kayıtlı olmayan geçersiz bir sipariş numarası ile API çağrısı yapın.',
            'Dönen hata mesajını inceleyin.',
          ],
          expectedResult:
            'İşlem reddedilir ve geçersiz sipariş numarasını belirten uygun hata mesajı döndürülür (kesin HTTP durum kodu netleştirilmelidir).',
          priority: 'Yüksek',
          status: 'draft',
          groundingType: 'source_based',
        });
      }

      testCases.push({
        id: nextCaseId(),
        title: '[Varsayım] Yetkisiz webhook isteği ve mükerrer bildirimin reddedilmesi',
        testType: secondaryType,
        category: 'Negatif',
        preconditions:
          'Varsayım: Kaynak gereksinimde webhook imza/yetki doğrulaması ve idempotency kuralı belirtilmemiştir.',
        steps: [
          'Doğrulama bilgisi olmayan yetkisiz bir webhook isteği gönderip reddedilip reddedilmediğini kontrol edin.',
          'Aynı webhook bildirimini art arda iki kez göndererek mükerrer işlem oluşmadığını test edin.',
        ],
        expectedResult:
          'Varsayım: Yetkisiz istek reddedilir ve aynı bildirim ikinci kez hatalı durum değişikliğine yol açmaz.',
        priority: 'Orta',
        status: 'draft',
        groundingType: 'assumption_based',
        assumptionNote:
          'Varsayım: Kaynak gereksinimde webhook imza doğrulaması ve idempotency kuralı bulunmadığından olumsuz güvenlik/mükerrerlik testi Negatif olarak önerilmiştir.',
      });

      requirementGaps.push(
        {
          id: nextGapId(),
          area: 'Webhook Güvenliği (İmza / Token)',
          severity: 'Kritik',
          description:
            'Kargo firmasından gelen webhook isteklerinin imza veya token ile nasıl doğrulanacağı belirtilmemiş.',
          suggestion: 'Webhook doğrulama başlığı ve güvenlik mekanizması tanımlanmalıdır.',
        },
        {
          id: nextGapId(),
          area: 'Mükerrer Bildirim ve API Hata Kodları',
          severity: 'Orta',
          description:
            'Aynı webhook bildiriminin tekrar gelmesi (idempotency), kargo API retry politikası ve HTTP durum kodları belirtilmemiş.',
          suggestion:
            'Durum geçiş kuralları, retry sayısı ve standart HTTP hata kodları eklenmelidir.',
        },
      );
      clarificationPoints.push(
        {
          id: nextClarId(),
          topic: 'Webhook Doğrulama ve Tekrar Deneme',
          question:
            'Webhook istekleri hangi güvenlik yöntemiyle (imza/token) doğrulanacak ve kargo API erişilemezse kaç kez tekrar denenecek?',
          reason: 'Kaynak metinde güvenlik ve retry detayları yer almıyor.',
        },
      );
    }
  } else {
    // --- GENERIC SOURCE-GROUNDED PARSING FOR ANY OTHER TURKISH REQUIREMENT ---
    const mainSentences = sentences.slice(0, 4);
    mainSentences.forEach((sentence, idx) => {
      const targetType = types[idx % types.length];
      const isNegativeHint = /olmamalı|yapılmamalı|hata|uyarı|engelle|reddet|geçersiz|boş/i.test(
        sentence,
      );
      testCases.push({
        id: nextCaseId(),
        title: `Gereksinim maddesi ${idx + 1}: "${sentence.slice(0, 58)}${
          sentence.length > 58 ? '...' : ''
        }"`,
        testType: targetType,
        category: isNegativeHint ? 'Negatif' : 'Pozitif',
        preconditions: 'Kaynak gereksinimde tanımlanan temel işlem ortamı hazırdır.',
        steps: [
          `İlgili iş kuralını ("${sentence}") doğrulayacak test verisini hazırlayın.`,
          'İşlemi tetikleyip sistem çıktısını kaynak gereksinimle karşılaştırın.',
        ],
        expectedResult: isNegativeHint
          ? 'İşlem kaynak gereksinimde belirtilen olumsuz koşul doğrultusunda engellenir veya uyarı verilir.'
          : 'İşlem kaynak gereksinimde belirtilen akışa uygun şekilde başarıyla tamamlanır.',
        priority: idx === 0 ? 'Yüksek' : 'Orta',
        status: 'draft',
        groundingType: 'source_based',
      });
    });

    if (!testCases.some((tc) => tc.category === 'Negatif')) {
      testCases.push({
        id: nextCaseId(),
        title: '[Varsayım] Eksik veya geçersiz girdi ile olumsuz akış kontrolü',
        testType: secondaryType,
        category: 'Negatif',
        preconditions:
          'Varsayım: Kaynak gereksinimde olumsuz durumlar için açık bir kural belirtilmemiştir.',
        steps: [
          'Zorunlu alanları boş bırakarak veya geçersiz bir girdi göndererek işlemi başlatın.',
          'Sistemin hata yönetimini kontrol edin.',
        ],
        expectedResult:
          'Varsayım: İşlem tamamlanmaz ve anlaşılır bir hata bildirimi gösterilir (kesin hata davranışı netleştirilmelidir).',
        priority: 'Orta',
        status: 'draft',
        groundingType: 'assumption_based',
        assumptionNote:
          'Varsayım: Kaynak metinde olumsuz hata senaryosu belirtilmediği için varsayım olarak üretilmiştir.',
      });
    }

    const genericBoundaryMatch = rawText.match(
      /(en\s*az|en\s*fazla|minimum|maksimum)?\s*(\d+)\s*(karakter|hane|adet|tl|gün|saat|dakika|saniye|kez|deneme|mb|kb|gb)/i,
    );
    if (genericBoundaryMatch) {
      const boundVal = Number(genericBoundaryMatch[2]);
      const boundUnit = genericBoundaryMatch[3];
      testCases.push({
        id: nextCaseId(),
        title: `Tanımlı sınır değeri kontrolü (${Math.max(0, boundVal - 1)} vs ${boundVal} ${boundUnit})`,
        testType: primaryType,
        category: 'Sınır Değer',
        preconditions: `Kaynak gereksinimde ${boundVal} ${boundUnit} sınır değeri tanımlanmıştır.`,
        steps: [
          `Sınırın hemen dışında (${Math.max(0, boundVal - 1)} ${boundUnit} veya ${boundVal + 1} ${boundUnit}) değer ile işlemi deneyin.`,
          `Tam tanımlı sınır değeri (${boundVal} ${boundUnit}) ile işlemi tekrarlayıp sonucu karşılaştırın.`,
        ],
        expectedResult: `Kaynakta tanımlı ${boundVal} ${boundUnit} sınırına uygun girdi kabul edilir, sınır dışı değer reddedilir.`,
        priority: 'Orta',
        status: 'draft',
        groundingType: 'source_based',
      });
    }

    requirementGaps.push({
      id: nextGapId(),
      area: 'Sınır Değerler ve Hata Durumları',
      severity: 'Orta',
      description:
        'Kaynak metinde sayısal/karakter sınırları ile hata durumunda verilecek kesin sistem yanıtları belirtilmemiş.',
      suggestion:
        'Her alan için sınır değerler ve hata senaryoları kabul kriteri olarak eklenmelidir.',
    });
    clarificationPoints.push({
      id: nextClarId(),
      topic: 'Kabul Kriterleri ve Sınır Değerler',
      question:
        'Bu gereksinimdeki girdi sınırları, hata mesajları ve varsa API durum kodları nelerdir?',
      reason: 'Kaynak metinde açık kabul kriteri ve sınır bilgisi yer almıyor.',
    });
  }

  if (!testCases.some((tc) => tc.category === 'Negatif')) {
    testCases.push({
      id: nextCaseId(),
      title: '[Varsayım] Geçersiz veya eksik veri ile hata yönetimi kontrolü',
      testType: secondaryType,
      category: 'Negatif',
      preconditions: 'Varsayım: Hata mesajı/kodu detayları kaynakta tanımlanmamıştır.',
      steps: [
        'Geçersiz veya eksik parametrelerle işlemi tetikleyin.',
        'Sistemin hata tepkisini inceleyin.',
      ],
      expectedResult:
        'Varsayım: İşlem başarısız olur ve kullanıcıya anlaşılır hata uyarısı sunulur.',
      priority: 'Orta',
      status: 'draft',
      groundingType: 'assumption_based',
      assumptionNote:
        'Varsayım: Kaynak gereksinimde hata senaryosu belirtilmediği için varsayım olarak eklendi.',
    });
  }

  const classifiedCases: TestCaseItem[] = testCases.map((tc) => {
    const classified = classifyScenarioCategories(tc, rawText);
    return {
      ...tc,
      category: classified.category,
      secondaryCategories: classified.secondaryCategories,
    };
  });

  const quality = evaluateTestSuiteQuality(classifiedCases, types, rawText);

  return {
    id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: params.title || 'Örnek Gereksinim Analizi',
    createdAt: now,
    updatedAt: now,
    sourceType: params.sourceType,
    sourceName: params.sourceName,
    language: 'tr',
    selectedTestTypes: types,
    requirementSummary: `Ücretsiz Demo Modu (Kaynağa Sadık Simülasyon): Girilen gereksinimde yalnızca açıkça yer alan kurallar kesin kabul edildi; eksik kalan kurallar varsayım veya netleştirme maddesi olarak ayrıldı. Gerçek AI performans ölçümüne dahil edilmez.`,
    requirementTextPreview: rawText.slice(0, 420),
    requirementTextFull: rawText,
    executionMode: 'demo_simulated',
    isSimulated: true,
    modeLabel: 'Örnek / Simüle Edilmiş Sonuç',
    modelUsed: 'demo-simülasyon',
    quality,
    requirementGaps,
    clarificationPoints,
    testCases: classifiedCases,
    benchmarkId: params.benchmarkId,
  };
}
