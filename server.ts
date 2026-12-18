import 'dotenv/config';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import multer from 'multer';
import mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import { extractText } from 'unpdf';
import { GoogleGenAI } from '@google/genai';
import {
  classifyScenarioCategories,
  evaluateTestSuiteQuality,
} from './src/services/qualityEngine.ts';
import type {
  ClarificationPoint,
  GroundingType,
  RequirementGap,
  TestCaseItem,
  TestCategory,
  TestPriority,
  TestType,
} from './src/types/testAssistant.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '4mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max
  },
});

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx', '.xlsx']);

function getServerApiKey(): string {
  return (
    process.env.GOOGLE_GENAI_API_KEY?.trim() ||
    process.env.GEMINI_API_KEY?.trim() ||
    ''
  );
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getServerApiKey();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeModelId(candidate?: unknown): string {
  if (typeof candidate !== 'string') return '';
  const trimmed = candidate.trim();
  if (!trimmed || !/^[a-zA-Z0-9._-]+$/.test(trimmed)) return '';
  return trimmed;
}

function resolveRequestedModel(bodyModel?: unknown): string {
  return (
    sanitizeModelId(bodyModel) ||
    sanitizeModelId(process.env.GEMINI_MODEL) ||
    ''
  );
}

function normalizeTestType(value: unknown, fallback: TestType): TestType {
  if (value === 'Manuel' || value === 'API' || value === 'Entegrasyon') {
    return value;
  }
  return fallback;
}

function normalizeCategory(value: unknown): TestCategory {
  if (value === 'Pozitif' || value === 'Negatif' || value === 'Sınır Değer') {
    return value;
  }
  return 'Pozitif';
}

function normalizePriority(value: unknown): TestPriority {
  if (value === 'Yüksek' || value === 'Orta' || value === 'Düşük') {
    return value;
  }
  return 'Orta';
}

function normalizeSeverity(value: unknown): 'Kritik' | 'Orta' | 'Bilgi' {
  if (value === 'Kritik' || value === 'Orta' || value === 'Bilgi') {
    return value;
  }
  return 'Orta';
}

function redactSensitiveInfo(input: string): string {
  let sanitized = input;
  const activeKey = getServerApiKey();
  if (activeKey) {
    sanitized = sanitized.split(activeKey).join('[REDACTED]');
  }
  return sanitized
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .replace(/(Bearer\s+)[A-Za-z0-9._-]+/gi, '$1[REDACTED]')
    .replace(/((?:api[_-]?key|x-goog-api-key|key|token|secret)\s*[:=]\s*)([^\s,;'"&]+)/gi, '$1[REDACTED]');
}

function classifyGeminiError(err: unknown): {
  status: number;
  code: string;
  message: string;
} {
  const rawMessage =
    err instanceof Error ? err.message : typeof err === 'string' ? err : 'Bilinmeyen API hatası';
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      status: 429,
      code: 'QUOTA_OR_RATE_LIMIT',
      message:
        'Seçilen model için API projenizdeki ücretsiz kota veya hız sınırı aşılmış ya da bu model ücretsiz katmanınızda erişilebilir değil. Ücretli servis otomatik etkinleştirilmez; isterseniz Ücretsiz Demo Modu ile devam edebilir veya API projenizden başka bir model deneyebilirsiniz.',
    };
  }

  if (
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key')
  ) {
    return {
      status: 403,
      code: 'AUTH_OR_PERMISSION_DENIED',
      message:
        'API anahtarı geçersiz veya seçilen model bu projede yetkilendirilmemiş. Lütfen Settings > Secrets veya .env üzerinden API anahtarınızı kontrol edin; isterseniz Ücretsiz Demo Modu ile devam edebilirsiniz.',
    };
  }

  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message:
        'Belirtilen Gemini model kimliği API projenizde bulunamadı veya desteklenmiyor. Farklı bir erişilebilir model kimliği girin ya da Ücretsiz Demo Modu kullanın.',
    };
  }

  if (
    lower.includes('fetch failed') ||
    lower.includes('network') ||
    lower.includes('econnrefused') ||
    lower.includes('enotfound') ||
    lower.includes('timeout')
  ) {
    return {
      status: 503,
      code: 'GEMINI_CONNECTION_FAILED',
      message:
        'Gemini API servisine bağlanılamadı. Ağ bağlantınızı ve sunucudaki GOOGLE_GENAI_API_KEY yapılandırmasını kontrol edin; isterseniz Ücretsiz Demo Modu ile devam edebilirsiniz.',
    };
  }

  const errorName = err instanceof Error ? err.name : 'UnknownError';
  console.error(
    `[Gemini API Hatası] ${errorName}: ${redactSensitiveInfo(rawMessage)}`,
  );

  return {
    status: 502,
    code: 'UPSTREAM_GEMINI_ERROR',
    message:
      'Gemini API çağrısı beklenmeyen bir hata nedeniyle tamamlanamadı. Lütfen daha sonra tekrar deneyin veya Ücretsiz Demo Modu ile devam edin.',
  };
}

// 1. Health & configuration status (never leaks key)
app.get('/api/health', (_req, res) => {
  const apiKeyConfigured = Boolean(getServerApiKey());
  const configuredModel = sanitizeModelId(process.env.GEMINI_MODEL);

  res.json({
    apiKeyConfigured,
    configuredModel,
    suggestedModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'],
    note: apiKeyConfigured
      ? 'Sunucuda API anahtarı (GOOGLE_GENAI_API_KEY) tanımlı. Seçilen modelin ücretsiz erişimi ve kotası kendi API projenizde kontrol edilmelidir.'
      : 'Sunucuda GOOGLE_GENAI_API_KEY tanımlı değil. Ücretli servis etkinleştirilmez; Ücretsiz Demo Modu ile tüm akışı test edebilirsiniz.',
  });
});

// 2. Check model accessibility in user's API project without enabling paid services
app.post('/api/check-model', async (req, res) => {
  const client = getGeminiClient();
  if (!client) {
    res.status(400).json({
      accessible: false,
      code: 'MISSING_API_KEY',
      message:
        'Sunucuda GOOGLE_GENAI_API_KEY tanımlı değil. Settings > Secrets bölümünden anahtarınızı ekleyin veya Ücretsiz Demo Modu ile devam edin.',
    });
    return;
  }

  const model = resolveRequestedModel(req.body?.model);
  if (!model) {
    res.status(400).json({
      accessible: false,
      code: 'MISSING_MODEL',
      message: 'Lütfen kontrol edilecek bir Gemini model kimliği belirtin.',
    });
    return;
  }

  try {
    const interaction = await client.interactions.create({
      model,
      input: 'Erişim kontrolü: Lütfen yalnızca "OK" yaz.',
      store: false,
    });
    res.json({
      accessible: true,
      model,
      replyPreview: (interaction.output_text || 'OK').slice(0, 40),
      message: `Model (${model}) mevcut API projenizde yanıt verdi. Ücretsiz kota ve kullanım koşulları projenizin AI Studio limitlerine bağlıdır.`,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    res.status(classified.status).json({
      accessible: false,
      model,
      code: classified.code,
      message: classified.message,
    });
  }
});

// 3. Transient in-memory file parsing (PDF, DOCX, XLSX) — never persisted on disk
app.post('/api/parse-file', upload.single('file'), async (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Lütfen bir PDF, DOCX veya XLSX dosyası seçin.' });
      return;
    }

    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      res.status(400).json({
        error: 'Desteklenmeyen dosya türü. Yalnızca .pdf, .docx ve .xlsx dosyaları kabul edilir.',
      });
      return;
    }

    let extractedText = '';

    if (ext === '.pdf') {
      const pdfData = await extractText(new Uint8Array(file.buffer), {
        mergePages: true,
      });
      extractedText = Array.isArray(pdfData.text)
        ? pdfData.text.join('\n')
        : String(pdfData.text ?? '');
    } else if (ext === '.docx') {
      const docResult = await mammoth.extractRawText({ buffer: file.buffer });
      extractedText = docResult.value ?? '';
    } else if (ext === '.xlsx') {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(file.buffer as unknown as ArrayBuffer);
      const sheetTexts: string[] = [];
      workbook.eachSheet((worksheet) => {
        const rows: string[] = [];
        worksheet.eachRow((row) => {
          const cells = (row.values as unknown[])
            .slice(1)
            .map((cell) => {
              if (cell == null) return '';
              if (typeof cell === 'object' && 'text' in (cell as Record<string, unknown>)) {
                return String((cell as { text: unknown }).text ?? '');
              }
              return String(cell);
            })
            .map((v) => v.trim())
            .filter(Boolean);
          if (cells.length > 0) {
            rows.push(cells.join(' | '));
          }
        });
        if (rows.length > 0) {
          sheetTexts.push(`[Sayfa: ${worksheet.name}]\n${rows.join('\n')}`);
        }
      });
      extractedText = sheetTexts.join('\n\n');
    }

    const cleaned = extractedText
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    if (!cleaned) {
      res.status(422).json({
        error:
          'Dosya okundu ancak metin içeriği çıkarılamadı (taranmış görsel PDF veya boş dosya olabilir). Lütfen gereksinimi doğrudan metin olarak yapıştırın.',
      });
      return;
    }

    res.json({
      fileName: file.originalname,
      sourceType: ext.slice(1) as 'pdf' | 'docx' | 'xlsx',
      text: cleaned.slice(0, 35000),
      truncated: cleaned.length > 35000,
      charCount: cleaned.length,
      wordCount: cleaned.split(/\s+/).filter(Boolean).length,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Dosya işlenirken beklenmeyen hata oluştu.';
    res.status(500).json({ error: `Dosya okunamadı: ${msg}` });
  }
});

// 4. Live Gemini AI requirement analysis (Context + deterministic Control scoring)
app.post('/api/analyze', async (req, res) => {
  const client = getGeminiClient();
  if (!client) {
    res.status(400).json({
      code: 'MISSING_API_KEY',
      error:
        'Sunucuda GOOGLE_GENAI_API_KEY bulunamadı. Ücretli servis otomatik etkinleştirilmez; Settings > Secrets bölümünden anahtarı ekleyin veya Ücretsiz Demo Modu ile devam edin.',
    });
    return;
  }

  const model = resolveRequestedModel(req.body?.model);
  if (!model) {
    res.status(400).json({
      code: 'MISSING_MODEL',
      error:
        'Lütfen API projenizde erişilebilir bir Gemini model kimliği belirtin (ör. ayarlarınızdan model adı seçin).',
    });
    return;
  }

  const requirementText =
    typeof req.body?.requirementText === 'string' ? req.body.requirementText.trim() : '';
  if (requirementText.length < 20) {
    res.status(400).json({
      code: 'INVALID_INPUT',
      error: 'Lütfen analiz için en az 20 karakterlik gereksinim metni girin.',
    });
    return;
  }

  const rawTypes = Array.isArray(req.body?.testTypes) ? req.body.testTypes : [];
  const selectedTestTypes: TestType[] = rawTypes.filter(
    (t: unknown): t is TestType => t === 'Manuel' || t === 'API' || t === 'Entegrasyon',
  );
  if (selectedTestTypes.length === 0) {
    selectedTestTypes.push('Manuel');
  }

  const systemInstruction = `Sen deneyimli bir Kıdemli Yazılım Test Uzmanı (QA Lead) olarak görev yapıyorsun.
En önemli kuralın **KAYNAK GEREKSİNİME SADAKAT**, **EKSİK KURAL TUTARLILIĞI** ve **YÜKSEK TEST ADIMI KALİTESİ**dir:
- Kaynak gereksinimde açıkça bulunmayan hiçbir iş kuralını veya sayısal sınırı (parola maksimum uzunluğu, özel karakter zorunluluğu, doğrulama kodu/OTP geçerlilik süresi, kilitleme/engel süresi, maksimum karakter limiti, spesifik HTTP durum kodları vb.) kesin gerçekmiş gibi uydurma veya varsayılan bilgi olarak yazma.
- Eksik bir nokta için faydalı bir test senaryosu önermek istersen, bunu kesinlikle "assumption_based" olarak işaretle ve "assumptionNote" alanında neden varsayım olduğunu ("Varsayım: ...") açıkça yaz; bu senaryolarda bile kaynakta olmayan kesin sayısal sınırları veya HTTP kodlarını kesin kuralmış gibi sunma.
- Kaynakta tanımlanmamış tüm eksik kuralları ve belirsizlikleri (ör. parola maksimum uzunluk sınırı, doğrulama kodu geçerlilik süresi / TTL, hatalı deneme sonrası kilitleme veya engel süresi, API hata durum kodları vb.) **MUTLAKA "requirementGaps" dizisinde her biri açıkça adlandırılmış bulgular olarak raporla**; aynı belirsizlikler için iş birimine/analiste sorulacak netleştirme sorularını da ayrıca "clarificationPoints" dizisine ekle.

KATEGORİ SINIFLANDIRMA KURALLARI (ZORUNLU):
- **Pozitif / Negatif (Beklenen İş Sonucu)**: İşlemin başarıyla tamamlandığı ve sınır karşılaştırması içermeyen normal akışlar (ör. geçerli e-posta/parola ile giriş, yalnızca 6 haneli doğrulama kodu gönderimi) yalnızca **"Pozitif"** olmalıdır. Reddedilen veya hata/uyarı beklenen akışlar (boş zorunlu alan, geçersiz format, büyük harf/rakam eksikliği gibi karakter kuralı ihlali, yanlış şifre, yetkisiz erişim) **"Negatif"** olmalıdır.
- **Sınır Değer (Gerçek Sınır Testi)**: Yalnızca gereksinimde açıkça tanımlanmış bir minimum, maksimum, eşik veya uzunluk sınırı test ediliyorsa kullanılmalıdır.
  - **Tanımlı minimum veya maksimum sınırın dışındaki geçersiz değerler** (ör. en az 8 karakter tanımlıyken 7 karakterli parola; minimum 1 maksimum 10 iken 0, -1 veya 11 adet; 6 haneli kuralında 5 veya 7 haneli kod): birincil "category" alanını **"Negatif"**, "secondaryCategories" dizisini **["Sınır Değer"]** yap! (Asla tek başına veya birincil "Sınır Değer" olarak bırakma.)
  - **Tanımlı sınırın tam kendisindeki geçerli değerler** (ör. tam 8 karakterli geçerli parola, tam 1 adet veya 10 adet ürün): birincil "category" alanını **"Sınır Değer"**, "secondaryCategories" dizisini **["Pozitif"]** yap.
  - **Tanımlı eşik değerinde tetiklenen engelleme testleri** (ör. 3. hatalı denemede işlemin engellenmesi): birincil "category" alanını **"Sınır Değer"**, "secondaryCategories" dizisini **["Negatif"]** yap.
  - Büyük harf/rakam içermeyen 8 karakterli parola veya geçersiz format testleri -> yalnızca **"Negatif"** olmalıdır (sınır dışı uzunluk testi değildir).
- Kaynakta tanımlanmamış hiçbir sınır değerini varsayma ve Sınır Değer kategorisine zorlama; eksik sınır kurallarını requirementGaps ve clarificationPoints bölümlerine yaz.

TEST ADIMI KALİTESİ KURALLARI (ZORUNLU):
- Her senaryonun "steps" dizisi en az 2-4 **uygulanabilir, sıralı ve atomik** adımdan oluşmalıdır.
- Birden fazla işlem içeren senaryolarda **her kritik eylem ayrı bir adım elemanı** olarak yazılmalıdır ("veriyi girip butona tıklayın ve sonucu doğrulayın" gibi birleşik tek adım yazma; ayrı adımlara böl).
- Aynı senaryo içinde **tekrar eden adım** yazma; tüm senaryo seti içinde birbirini tekrarlayan kopya senaryolar üretme.
- "expectedResult" alanı mutlaka **ölçülebilir, gözlemlenebilir ve doğrulanabilir** olmalıdır ("düzgün çalışır", "sorunsuz çalışır", "kontrol edilir", "hata verir" gibi muğlak ifadeler kullanma; kaynakta HTTP kodu yoksa kesin HTTP kodu uydurmadan hangi sonucun gözlemleneceğini yaz).

Üç ayrı çıktı üretmelisin:
1) GEREKSİNİM EKSİKLERİ (requirementGaps): Eksik kabul kriterleri, eksik sınır değerleri (maksimum uzunluk, geçerlilik süresi / TTL, engel/kilitleme süresi, API hata durum kodları vb.) ve riskler.
2) GEREKSİNİMDEN NETLEŞTİRİLMESİ GEREKEN NOKTALAR (clarificationPoints): İş birimine/analiste sorulması gereken belirsiz konular (topic, question, reason).
3) TEST SENARYOLARI (testCases):
- Yalnızca kullanıcının seçtiği şu test türlerini kapsa: ${selectedTestTypes.join(', ')}.
- Kaynak gereksinime uygun olarak Pozitif, Negatif ve (yalnızca gereksinimde tanımlı sınır varsa) Sınır Değer kategorilerinden senaryolar üret.
- Her senaryoda:
  - id: TS-001, TS-002 şeklinde sıralı kod
  - title: Açık ve özgün Türkçe senaryo başlığı
  - testType: Yalnızca [${selectedTestTypes.join(' | ')}] değerlerinden biri
  - category: Pozitif | Negatif | Sınır Değer (boş alan/geçersiz format/hatalı veri/sınır dışı 0, -1, 11 kesinlikle Negatif; tanımlı min/max sınırında başarılı akış Sınır Değer olmalı)
  - secondaryCategories: İsteğe bağlı dizi; örneğin başarılı sonuç beklenen minimum/maksimum sınır testlerinde ["Pozitif"]
  - preconditions: Somut ön koşul cümlesi
  - steps: Sıralı, her kritik işlem için ayrı yazılmış en az 2-4 atomik adım içeren dizi
  - expectedResult: "düzgün çalışır" gibi muğlak ifadeler kullanmadan ölçülebilir beklenen sonuç (kaynakta HTTP kodu yoksa kesin HTTP kodu uydurma; netleştirilmesi gerektiğini belirt)
  - priority: Yüksek | Orta | Düşük
  - groundingType: Kaynakta açıkça yazan bir kurala dayanıyorsa "source_based", eksik bir bilgiyi kapsamak için öneriliyorsa "assumption_based"
  - assumptionNote: groundingType "assumption_based" ise "Varsayım: ..." şeklinde net açıklama; "source_based" ise boş string

Dil tamamen sade ve profesyonel Türkçe olmalıdır. Senaryo kalitesi puanını sen hesaplama; kalite puanı sunucu tarafından ayrı ve ölçülebilir kriterlerle (yapısal tamlık, kapsam, test adımı kalitesi ve kaynağa sadakat dahil) hesaplanacaktır.`;

  const responseSchema = {
    type: 'object',
    properties: {
      requirementSummary: {
        type: 'string',
        description: 'Gereksinimin 1-2 cümlelik Türkçe özeti.',
      },
      requirementGaps: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            area: { type: 'string' },
            severity: { type: 'string', enum: ['Kritik', 'Orta', 'Bilgi'] },
            description: { type: 'string' },
            suggestion: { type: 'string' },
          },
          required: ['area', 'severity', 'description', 'suggestion'],
        },
      },
      clarificationPoints: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            topic: { type: 'string' },
            question: { type: 'string' },
            reason: { type: 'string' },
          },
          required: ['topic', 'question', 'reason'],
        },
      },
      testCases: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            testType: { type: 'string', enum: ['Manuel', 'API', 'Entegrasyon'] },
            category: { type: 'string', enum: ['Pozitif', 'Negatif', 'Sınır Değer'] },
            secondaryCategories: {
              type: 'array',
              items: { type: 'string', enum: ['Pozitif', 'Negatif', 'Sınır Değer'] },
            },
            preconditions: { type: 'string' },
            steps: { type: 'array', items: { type: 'string' } },
            expectedResult: { type: 'string' },
            priority: { type: 'string', enum: ['Yüksek', 'Orta', 'Düşük'] },
            groundingType: { type: 'string', enum: ['source_based', 'assumption_based'] },
            assumptionNote: { type: 'string' },
          },
          required: [
            'id',
            'title',
            'testType',
            'category',
            'preconditions',
            'steps',
            'expectedResult',
            'priority',
            'groundingType',
          ],
        },
      },
    },
    required: ['requirementSummary', 'requirementGaps', 'clarificationPoints', 'testCases'],
  };

  try {
    const interaction = await client.interactions.create({
      model,
      system_instruction: systemInstruction,
      input: `Analiz edilecek gereksinim metni:\n\n${requirementText.slice(0, 28000)}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: responseSchema,
      },
      store: false,
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        code: 'EMPTY_MODEL_RESPONSE',
        error: 'Gemini modeli boş yanıt döndürdü. Lütfen tekrar deneyin.',
      });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      requirementSummary?: string;
      requirementGaps?: Array<Record<string, unknown>>;
      clarificationPoints?: Array<Record<string, unknown>>;
      testCases?: Array<Record<string, unknown>>;
    };

    const fallbackType = selectedTestTypes[0];
    const testCases: TestCaseItem[] = (parsed.testCases ?? []).map((tc, index) => {
      const groundingType: GroundingType =
        tc.groundingType === 'assumption_based' ? 'assumption_based' : 'source_based';
      const rawNote = typeof tc.assumptionNote === 'string' ? tc.assumptionNote.trim() : '';
      const title =
        typeof tc.title === 'string' ? tc.title.trim() : `Test Senaryosu ${index + 1}`;
      const preconditions =
        typeof tc.preconditions === 'string' && tc.preconditions.trim()
          ? tc.preconditions.trim()
          : 'İlgili sistem modülü test ortamında aktiftir.';
      const rawSteps = Array.isArray(tc.steps)
        ? tc.steps
            .flatMap((s) => String(s).split(/\n+/))
            .map((s) => s.replace(/^\s*(?:\d+[.)]|[-*])\s+/, '').trim())
            .filter(Boolean)
        : ['Gerekli test verilerini hazırlayın.', 'İlgili işlemi başlatıp sonucu doğrulayın.'];
      const seenStepNorms = new Set<string>();
      const steps = rawSteps.filter((step) => {
        const key = step.toLocaleLowerCase('tr-TR').replace(/\s+/g, ' ').trim();
        if (!key || seenStepNorms.has(key)) return false;
        seenStepNorms.add(key);
        return true;
      });
      const expectedResult =
        typeof tc.expectedResult === 'string'
          ? tc.expectedResult.trim()
          : 'Beklenen sistem yanıtı doğrulanır.';
      const rawCategory = normalizeCategory(tc.category);
      const rawSecondary: TestCategory[] = Array.isArray(tc.secondaryCategories)
        ? tc.secondaryCategories
            .filter(
              (c): c is TestCategory =>
                c === 'Pozitif' || c === 'Negatif' || c === 'Sınır Değer',
            )
            .filter((c) => c !== rawCategory)
        : [];
      const classified = classifyScenarioCategories(
        {
          category: rawCategory,
          secondaryCategories: rawSecondary.length > 0 ? rawSecondary : undefined,
          title,
          preconditions,
          steps,
          expectedResult,
        },
        requirementText,
      );

      return {
        id:
          typeof tc.id === 'string' && tc.id.trim()
            ? tc.id.trim()
            : `TS-${String(index + 1).padStart(3, '0')}`,
        title,
        testType: normalizeTestType(tc.testType, fallbackType),
        category: classified.category,
        secondaryCategories: classified.secondaryCategories,
        preconditions,
        steps,
        expectedResult,
        priority: normalizePriority(tc.priority),
        status: 'draft',
        groundingType,
        assumptionNote: groundingType === 'assumption_based' ? rawNote : undefined,
      };
    });

    const requirementGaps: RequirementGap[] = (parsed.requirementGaps ?? []).map((g, index) => ({
      id: `GAP-${String(index + 1).padStart(3, '0')}`,
      area: typeof g.area === 'string' ? g.area.trim() : 'Genel Gereksinim',
      severity: normalizeSeverity(g.severity),
      description: typeof g.description === 'string' ? g.description.trim() : '',
      suggestion: typeof g.suggestion === 'string' ? g.suggestion.trim() : '',
    }));

    const clarificationPoints: ClarificationPoint[] = (parsed.clarificationPoints ?? []).map(
      (c, index) => ({
        id: `NET-${String(index + 1).padStart(3, '0')}`,
        topic: typeof c.topic === 'string' ? c.topic.trim() : 'Belirsiz Kural',
        question: typeof c.question === 'string' ? c.question.trim() : '',
        reason: typeof c.reason === 'string' ? c.reason.trim() : '',
      }),
    );

    const quality = evaluateTestSuiteQuality(testCases, selectedTestTypes, requirementText);

    res.json({
      executionMode: 'real_ai',
      isSimulated: false,
      modeLabel: 'Gerçek Gemini AI Analizi',
      modelUsed: model,
      requirementSummary:
        typeof parsed.requirementSummary === 'string'
          ? parsed.requirementSummary.trim()
          : 'Gereksinim analizi tamamlandı.',
      requirementGaps,
      clarificationPoints,
      testCases,
      quality,
    });
  } catch (err) {
    const classified = classifyGeminiError(err);
    res.status(classified.status).json({
      code: classified.code,
      error: classified.message,
    });
  }
});

// 5. Excel export — strictly exports ONLY user-approved test cases
app.post('/api/export-excel', async (req, res) => {
  try {
    const title =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim()
        : 'Test Analizi';
    const modeLabel =
      typeof req.body?.modeLabel === 'string' ? req.body.modeLabel : 'Analiz';
    const modelUsed =
      typeof req.body?.modelUsed === 'string' ? req.body.modelUsed : '-';
    const qualityScore =
      typeof req.body?.qualityScore === 'number' ? req.body.qualityScore : 0;
    const rawCases = Array.isArray(req.body?.testCases) ? req.body.testCases : [];
    const requirementGaps = Array.isArray(req.body?.requirementGaps)
      ? req.body.requirementGaps
      : [];
    const clarificationPoints = Array.isArray(req.body?.clarificationPoints)
      ? req.body.clarificationPoints
      : [];

    const approvedCases = (rawCases as TestCaseItem[]).filter(
      (tc) => tc && tc.status === 'approved',
    );

    if (approvedCases.length === 0) {
      res.status(400).json({
        error:
          'Excel dışa aktarımı için en az 1 test senaryosu kullanıcı tarafından onaylanmalıdır.',
      });
      return;
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'AI Test Case Assistant';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Onaylı Test Senaryoları');
    sheet.columns = [
      { header: 'Senaryo ID', key: 'id', width: 14 },
      { header: 'Başlık', key: 'title', width: 34 },
      { header: 'Test Türü', key: 'testType', width: 15 },
      { header: 'Kategori', key: 'category', width: 16 },
      { header: 'Dayanak / Varsayım', key: 'grounding', width: 30 },
      { header: 'Ön Koşullar', key: 'preconditions', width: 32 },
      { header: 'Test Adımları', key: 'steps', width: 46 },
      { header: 'Beklenen Sonuç', key: 'expectedResult', width: 38 },
      { header: 'Öncelik', key: 'priority', width: 12 },
      { header: 'Durum', key: 'status', width: 14 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF0F172A' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
    headerRow.height = 28;

    for (const tc of approvedCases) {
      const formattedSteps = (tc.steps || [])
        .map((step, i) => `${i + 1}. ${step}`)
        .join('\n');
      const groundingLabel =
        tc.groundingType === 'assumption_based'
          ? `Varsayıma Dayalı${tc.assumptionNote ? ` — ${tc.assumptionNote}` : ''}`
          : 'Kaynağa Dayalı';
      const categoryLabel =
        tc.secondaryCategories && tc.secondaryCategories.length > 0
          ? `${tc.category} (+ ${tc.secondaryCategories.join(', ')})`
          : tc.category;
      const row = sheet.addRow({
        id: tc.id,
        title: tc.title,
        testType: tc.testType,
        category: categoryLabel,
        grounding: groundingLabel,
        preconditions: tc.preconditions,
        steps: formattedSteps,
        expectedResult: tc.expectedResult,
        priority: tc.priority,
        status: 'Onaylandı',
      });
      row.alignment = { vertical: 'top', wrapText: true };
    }

    const summarySheet = workbook.addWorksheet('Kalite ve Eksik Raporu');
    summarySheet.columns = [
      { header: 'Başlık / Alan', key: 'field', width: 32 },
      { header: 'Değer / Açıklama', key: 'value', width: 72 },
    ];
    summarySheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    summarySheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    };

    summarySheet.addRow({ field: 'Analiz Başlığı', value: title });
    summarySheet.addRow({ field: 'Çalışma Modu', value: modeLabel });
    summarySheet.addRow({ field: 'Kullanılan Model', value: modelUsed });
    summarySheet.addRow({
      field: 'Senaryo Kalite Puanı (100 Üzerinden)',
      value: `${qualityScore} / 100`,
    });
    summarySheet.addRow({
      field: 'Onaylanan Senaryo Sayısı',
      value: String(approvedCases.length),
    });

    if (requirementGaps.length > 0) {
      summarySheet.addRow({ field: '', value: '' });
      summarySheet.addRow({
        field: 'Tespit Edilen Gereksinim Eksikleri',
        value: 'Önem · Açıklama · Öneri',
      });
      for (const gap of requirementGaps as RequirementGap[]) {
        summarySheet.addRow({
          field: `[${gap.severity}] ${gap.area}`,
          value: `${gap.description} — Öneri: ${gap.suggestion}`,
        });
      }
    }

    if (clarificationPoints.length > 0) {
      summarySheet.addRow({ field: '', value: '' });
      summarySheet.addRow({
        field: 'Gereksinimden Netleştirilmesi Gereken Noktalar',
        value: 'Soru ve Gerekçe',
      });
      for (const point of clarificationPoints as ClarificationPoint[]) {
        summarySheet.addRow({
          field: point.topic,
          value: `${point.question} (${point.reason})`,
        });
      }
    }

    summarySheet.eachRow((row) => {
      row.alignment = { vertical: 'top', wrapText: true };
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const safeSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) || 'test-senaryolari';

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="onayli-senaryolar-${safeSlug}.xlsx"`,
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Excel oluşturulamadı.';
    res.status(500).json({ error: `Excel dışa aktarımı başarısız: ${msg}` });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build çıktısı bulunamadı.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Test Case Assistant server listening on http://localhost:${PORT}`);
  });
}

startServer();
