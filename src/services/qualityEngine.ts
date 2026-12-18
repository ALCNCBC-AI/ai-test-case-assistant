import type {
  BenchmarkComparisonResult,
  BenchmarkGapMatchDetail,
  BenchmarkSample,
  ClarificationPoint,
  ExecutionMode,
  QualityAssessment,
  QualityCriterionResult,
  RequirementGap,
  TestCaseItem,
  TestCategory,
  TestType,
} from '../types/testAssistant.ts';

const VAGUE_EXPECTED_PHRASES = [
  'düzgün çalışır',
  'sorunsuz çalışır',
  'başarılı olur',
  'sistem çalışır',
  'kontrol edilir',
  'doğru çalışır',
  'beklendiği gibi çalışır',
  'gereken yapılır',
  'işlem yapılır',
];

const OBSERVABLE_RESULT_PATTERN =
  /(kabul\s*edilir|reddedilir|engellenir|kilitlenir|gösterilir|uyarısı|uyarı\s*ver|mesajı|oluşturulur|güncellenir|döner|döndürülür|yönlendirilir|eklenir|eklenmez|eklenemez|azalır|düşülür|kaydedilir|açılır|kapanır|görünür|tamamlanır|başlatılır|iptal\s*edilir|geri\s*alınır|giriş\s*yapılır|giriş\s*yapılmaz|hesaplanır|uygulanır|uygulanmaz)/i;

const LUMPED_MULTI_ACTION_PATTERN =
  /(;\s*\S|\n|\b(?:ve\s+ardından|daha\s+sonra|ve\s+sonrasında)\b|(?:girip|yazıp|tıklayıp|seçip|ekleyip|açıp)\b[^.?!]{8,}\b(?:girin|tıklayın|seçin|gönderin|kontrol\s+edin|doğrulayın|onaylayın))/i;

interface GroundingRuleCheck {
  label: string;
  claimRegex: RegExp;
  sourceRegex: RegExp;
}

const UNGROUNDED_RULE_CHECKS: GroundingRuleCheck[] = [
  {
    label: 'Kaynakta geçmeyen HTTP durum kodu (200/400/401/403/404/422/423/429/500 vb.)',
    claimRegex: /\b(?:http\s*)?(200|201|400|401|403|404|409|422|423|429|500|502|503)\b/i,
    sourceRegex: /\b(?:http|durum kodu|status code|200|201|400|401|403|404|409|422|423|429|500|502|503)\b/i,
  },
  {
    label: 'Kaynakta geçmeyen parola minimum uzunluk veya karmaşıklık kuralı',
    claimRegex: /(en az\s*\d+\s*karakter|büyük harf|küçük harf)/i,
    sourceRegex: /(en az\s*\d+\s*karakter|büyük harf|küçük harf)/i,
  },
  {
    label: 'Kaynakta geçmeyen maksimum parola sınırı veya özel karakter kuralı',
    claimRegex: /(maksimum\s*\d+\s*karakter|en\s*fazla\s*\d+\s*karakter|özel\s*karakter)/i,
    sourceRegex: /(maksimum|en\s*fazla|üst\s*sınır|özel\s*karakter|sembol)/i,
  },
  {
    label: 'Kaynakta geçmeyen doğrulama kodu / OTP kuralı',
    claimRegex: /(\d+\s*haneli\s*(doğrulama|otp|kod)|doğrulama kodu|tek kullanımlık şifre|\botp\b)/i,
    sourceRegex: /(doğrulama kodu|tek kullanımlık|\botp\b|haneli|sms|parolamı unuttum)/i,
  },
  {
    label: 'Kaynakta geçmeyen hatalı deneme sayısı veya kilitleme/geçerlilik süresi',
    claimRegex: /(\d+\s*(ardışık\s*)?(hatalı|yanlış)\s*deneme|\d+\s*(dakika|saniye|saat)\s*(?:boyunca|içinde|sonra|geçerli|engel|kilit|bekle))/i,
    sourceRegex: /(\d+\s*(?:kez|defa|ardışık)?\s*(?:hatalı|yanlış)|\d+\s*(?:dakika|saniye|saat))/i,
  },
];

const NEGATIVE_INPUT_PATTERN =
  /(boş\s*(alan|bırak|e-?posta|şifre|parola|kullanıcı|değer|parametre|karakter|girdi)|boşluk\s*karakter|zorunlu\s*alan|eksik\s*(alan|bilgi|parametre|veri)|geçersiz\s*(format|e-?posta|mail|veri|girdi|numara|sipariş|kod|token)|@.*içermeyen|(?:büyük\s*harf|küçük\s*harf|rakam|özel\s*karakter)\s*(?:içermeyen|olmayan|eksik|zorunluluğu)|yanlış\s*(şifre|parola|kod|giriş)|hatalı\s*(şifre|parola|kod|giriş|veri|kimlik)|yetkisiz|imzasız|stokta\s*olmayan|mükerrer\s*bildirim)/i;

const CONCRETE_BOUNDARY_PATTERN =
  /(\d+\s*(?:ve|vs|ile|-|\/)\s*\d+\s*(?:karakter(?:li|lik)?|hane(?:li|lik)?|adet|tl|gün|saat|dakika|saniye|kez|deneme|mb|kb|gb)\b|\b(?:minimum|maksimum|alt\s*limit|üst\s*limit|eşik)\s*(?:değer(?:i|leri)?\s*(?:olan\s*)?)?\d+\s*(?:karakter(?:li|lik)?|hane(?:li|lik)?|adet|tl|gün|saat|dakika|saniye|kez)?|\b(?:sınır|limit|eşik)\s*(?:değer(?:i|leri)?\s*)?(?:\d+|sınırında)|\btam\s*\d+\s*(?:karakter(?:li|lik)?|hane(?:li|lik)?|adet|tl|gün|saat|dakika|saniye|kez)|(?<!en\s*az\s*)(?<!en\s*fazla\s*)\b\d+\s*(?:karakter(?:li|lik)?|hane(?:li|lik)?|adet|tl|mb|kb|gb)\b[^.?!]{0,40}\b(?:altında|üzerinde|sınırında|reddedil|kabul\s*edil))/i;

const REQUIREMENT_BOUNDARY_PATTERN =
  /(\b(?:minimum|maksimum|min\.?|max\.?|alt\s*limit|üst\s*limit|eşik|sınır)\b.*\d+|\b(?:en\s*az|en\s*fazla)\s*\d+\s*(?:karakter(?:li|lik)?|hane(?:li|lik)?|adet|tl|gün|saat|dakika|saniye|kez|deneme|mb|kb|gb|yaş)|\d+\s*(?:karakter(?:li|lik)?|adet|tl|gün|saat|dakika|saniye|kez|deneme|mb|kb|gb|%|yaş)\b|\d+\s*[-–]\s*\d+)/i;

const EXACT_BOUNDARY_COMPARISON_PATTERN =
  /(\d+\s*(?:ve|vs|ile|-|\/)\s*\d+\s*hane(?:li|lik)?|eksik\s*(?:veya\s*fazla\s*)?hane|fazla\s*hane|\d+\s*haneden\s*(?:az|fazla)|sınır\s*(?:testi|değer|kontrol))/i;

const CHAR_CLASS_AFTER_NUMBER_PATTERN =
  /^\s*(?:adet\s*)?(?:büyük\s*harf|küçük\s*harf|rakam|sayı|özel\s*karakter|sembol)/i;

const SUCCESS_OUTCOME_PATTERN =
  /(\bbaşarılı\b|\bbaşarıyla\b|eklenir\b|kabul\s*edilir\b|onaylanır\b|tamamlanır\b|devam\s*edilir\b|güncellenir\b|uygulanır\b|giriş\s*yapılır\b|oluşturulur\b|gönderilir\b|doğrulanır\b)/i;

const REJECTION_OUTCOME_PATTERN =
  /(reddedil|kabul\s*edilmez|eklenemez|eklenmez|giriş\s*yapılmaz|engellen|kilitlen|bloke|uyarı\s*(veril|gösteril|mesajı)|hata\s*(mesajı|uyarısı|döner|gösteril|veril)|başarısız|işlem\s*yapılmaz|izin\s*verilmez)/i;

const TURKISH_ORDINALS: Array<[RegExp, string]> = [
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])birinci(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '1'],
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])ikinci(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '2'],
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])üçüncü(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '3'],
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])dördüncü(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '4'],
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])beşinci(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '5'],
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])altıncı(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '6'],
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])yedinci(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '7'],
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])sekizinci(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '8'],
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])dokuzuncu(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '9'],
  [/(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])onuncu(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/gi, '10'],
];

export interface DefinedBoundary {
  value: number;
  kind: 'min' | 'max' | 'exact' | 'threshold';
}

function isMeaningfulText(value: string | undefined, minLen = 6): boolean {
  return typeof value === 'string' && value.trim().length >= minLen;
}

function getScenarioText(
  tc: Pick<TestCaseItem, 'title' | 'preconditions' | 'steps' | 'expectedResult'>,
): string {
  return `${tc.title || ''} ${tc.preconditions || ''} ${(tc.steps || []).join(' ')} ${tc.expectedResult || ''}`;
}

function getScenarioInputText(
  tc: Pick<TestCaseItem, 'title' | 'steps'>,
): string {
  return `${tc.title || ''} ${(tc.steps || []).join(' ')}`;
}

function isPureRejectionOutcome(
  tc: Pick<TestCaseItem, 'title' | 'expectedResult'>,
): boolean {
  const outcomeText = `${tc.title || ''} ${tc.expectedResult || ''}`;
  const hasRejection = REJECTION_OUTCOME_PATTERN.test(outcomeText);
  const hasSuccess = SUCCESS_OUTCOME_PATTERN.test(tc.expectedResult || '');
  return hasRejection && !hasSuccess;
}

function expectsSuccessOutcome(
  tc: Pick<TestCaseItem, 'title' | 'expectedResult'>,
): boolean {
  const outcomeText = `${tc.title || ''} ${tc.expectedResult || ''}`;
  return (
    SUCCESS_OUTCOME_PATTERN.test(outcomeText) &&
    !REJECTION_OUTCOME_PATTERN.test(tc.expectedResult || '')
  );
}

/**
 * Extracts explicit numeric boundary definitions (min, max, range, threshold, exact length)
 * from the requirement text. Excludes character-class presence counts (e.g., "1 büyük harf").
 */
export function extractDefinedBoundaries(requirementText?: string): DefinedBoundary[] {
  if (typeof requirementText !== 'string' || !requirementText.trim()) {
    return [];
  }

  const found: DefinedBoundary[] = [];
  const pushBoundary = (value: number, kind: DefinedBoundary['kind']) => {
    if (!Number.isFinite(value)) return;
    if (
      kind === 'threshold' &&
      found.some((b) => b.value === value && (b.kind === 'min' || b.kind === 'max'))
    ) {
      return;
    }
    if (!found.some((b) => b.value === value && b.kind === kind)) {
      found.push({ value, kind });
    }
  };

  const minRegex =
    /(?:minimum|min\.?|en\s*az|alt\s*limit(?:i)?)\s*[:=]?\s*(-?\d+)\b/gi;
  for (const m of requirementText.matchAll(minRegex)) {
    const afterMatch = requirementText.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 40);
    if (CHAR_CLASS_AFTER_NUMBER_PATTERN.test(afterMatch)) continue;
    pushBoundary(Number(m[1]), 'min');
  }

  const maxRegex =
    /(?:maksimum|max\.?|en\s*fazla|üst\s*limit(?:i)?)\s*[:=]?\s*(-?\d+)\b/gi;
  for (const m of requirementText.matchAll(maxRegex)) {
    const afterMatch = requirementText.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 40);
    if (CHAR_CLASS_AFTER_NUMBER_PATTERN.test(afterMatch)) continue;
    pushBoundary(Number(m[1]), 'max');
  }

  const rangeRegex =
    /(-?\d+)\s*(?:ile|-|–)\s*(-?\d+)\s*(?:arasında|arası|adet|karakter(?:li|lik)?|hane(?:li|lik)?|tl|gün|saat|dakika|saniye)/gi;
  for (const m of requirementText.matchAll(rangeRegex)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a <= b) {
      pushBoundary(a, 'min');
      pushBoundary(b, 'max');
    }
  }

  const thresholdRegex =
    /(-?\d+)\s*(?:karakter(?:li|lik)?|hane(?:li|lik)?|adet|tl|gün|saat|dakika|saniye|kez|defa|deneme|mb|kb|gb)?\s*(?:ve\s*üzeri|üzeri|üzerinde|ve\s*altı|altı|altında)/gi;
  for (const m of requirementText.matchAll(thresholdRegex)) {
    pushBoundary(Number(m[1]), 'threshold');
  }

  const exactRegex = /(\d+)\s*(?:haneli|karakterli)\b/gi;
  for (const m of requirementText.matchAll(exactRegex)) {
    pushBoundary(Number(m[1]), 'exact');
  }

  const attemptsRegex =
    /(\d+)\s*(?:kez|defa|ardışık)?\s*(?:hatalı|yanlış)\s*(?:gir|deneme)/gi;
  for (const m of requirementText.matchAll(attemptsRegex)) {
    pushBoundary(Number(m[1]), 'threshold');
  }

  return found;
}

/**
 * Extracts actual numeric test values from scenario title/steps (ignoring IDs,
 * general rule quotes like "en az 8 karakter", and character-class counts like "1 büyük harf").
 */
export function extractScenarioNumericValues(
  tc: Pick<TestCaseItem, 'title' | 'steps'>,
): number[] {
  let raw = getScenarioInputText(tc)
    .toLocaleLowerCase('tr-TR')
    .replace(/\b(?:ts|gap|net)-\d+\b/gi, ' ')
    // Strip rule-definition references (e.g., "en az 8 karakter", "minimum 8 karakter sınırı altında")
    .replace(
      /\b(?:minimum|min\.?|maksimum|max\.?|en\s*az|en\s*fazla|alt\s*limit(?:i)?|üst\s*limit(?:i)?)\s+\d+\s*(?:karakter(?:li|lik|den|dan)?|hane(?:li|lik|den|dan)?|adet(?:ten|dan)?|tl)?(?:\s*(?:kuralı(?:na|nı|nın)?|koşulu(?:na|nu)?|sınırı(?:na|nı|nın)?|altında|üzerinde|yerine|dışında|aşan))?/gi,
      ' ',
    )
    .replace(
      /(\d+)\s*(?:karakter(?:li|lik|den|dan)?|hane(?:li|lik|den|dan)?|adet(?:ten|dan)?|tl)?\s*(?:üzeri|üzerinde|üzerindeki|altı|altında|altındaki|sınırının|sınırı\s*(?:altında|üzerinde)|sınırını\s*aş\w*|kuralının\s*altında)/gi,
      ' ',
    )
    .replace(
      /\b\d+\s*(?:adet\s*)?(?:büyük\s*harf|küçük\s*harf|rakam|özel\s*karakter|sembol)\b/gi,
      ' ',
    );

  for (const [ordRegex, numVal] of TURKISH_ORDINALS) {
    raw = raw.replace(ordRegex, numVal);
  }

  const values: number[] = [];
  const matches = raw.matchAll(
    /(?<![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])(-?\d+)(?![a-zA-ZçğıöşüÇĞİÖŞÜ0-9])/g,
  );
  for (const m of matches) {
    const num = Number(m[1]);
    if (Number.isFinite(num)) {
      values.push(num);
    }
  }
  return values;
}

function isTestingOutOfBoundsInvalidValue(
  values: number[],
  boundaries: DefinedBoundary[],
): boolean {
  if (values.length === 0 || boundaries.length === 0) return false;
  const mins = boundaries.filter((b) => b.kind === 'min').map((b) => b.value);
  const maxes = boundaries.filter((b) => b.kind === 'max').map((b) => b.value);
  const exacts = boundaries.filter((b) => b.kind === 'exact').map((b) => b.value);
  const thresholds = boundaries.filter((b) => b.kind === 'threshold').map((b) => b.value);

  const hasMinMatch = mins.some((m) => values.includes(m));
  const hasMaxMatch = maxes.some((m) => values.includes(m));
  const hasThresholdMatch = thresholds.some((t) => values.includes(t));

  // If the scenario directly tests a valid defined boundary or blocking threshold (not a comparison with out-of-bounds), it is NOT purely out-of-bounds
  if (hasMinMatch || hasMaxMatch || hasThresholdMatch) return false;

  const belowMin = mins.some((m) => values.some((v) => v < m));
  const aboveMax = maxes.some((m) => values.some((v) => v > m));
  const offExact = exacts.some((e) => !values.includes(e) && values.some((v) => v === e - 1 || v === e + 1));
  const belowThreshold = thresholds.some((t) => t > 10 && values.some((v) => v < t));
  return belowMin || aboveMax || offExact || belowThreshold;
}

function getMatchedBoundaryKinds(
  tc: Pick<TestCaseItem, 'title' | 'preconditions' | 'steps' | 'expectedResult'>,
  boundaries: DefinedBoundary[],
): DefinedBoundary[] {
  if (boundaries.length === 0) return [];
  const inputValues = extractScenarioNumericValues(tc);
  if (inputValues.length === 0) return [];

  const scenarioText = getScenarioText(tc);
  const matched: DefinedBoundary[] = [];

  for (const b of boundaries) {
    if (b.kind === 'exact') {
      // Exact digit/format length (e.g., "6 haneli") is ONLY a boundary test if a real comparison or edge check is performed
      if (
        EXACT_BOUNDARY_COMPARISON_PATTERN.test(scenarioText) &&
        (inputValues.includes(b.value) ||
          inputValues.includes(b.value - 1) ||
          inputValues.includes(b.value + 1))
      ) {
        matched.push(b);
      }
      continue;
    }

    if (inputValues.includes(b.value)) {
      matched.push(b);
      continue;
    }

    if (
      (b.kind === 'min' || b.kind === 'max') &&
      (inputValues.includes(b.value - 1) || inputValues.includes(b.value + 1))
    ) {
      matched.push(b);
      continue;
    }

    if (
      CONCRETE_BOUNDARY_PATTERN.test(scenarioText) &&
      (inputValues.includes(b.value - 1) || inputValues.includes(b.value + 1))
    ) {
      matched.push(b);
    }
  }

  return matched;
}

function scenarioExercisesDefinedBoundary(
  tc: Pick<TestCaseItem, 'title' | 'preconditions' | 'steps' | 'expectedResult'>,
  boundaries: DefinedBoundary[],
): boolean {
  return getMatchedBoundaryKinds(tc, boundaries).length > 0;
}

export function requirementHasDefinedBoundary(requirementText?: string): boolean {
  if (typeof requirementText !== 'string' || !requirementText.trim()) {
    return false;
  }
  return (
    extractDefinedBoundaries(requirementText).length > 0 ||
    REQUIREMENT_BOUNDARY_PATTERN.test(requirementText)
  );
}

export function isNegativePatternWithoutBoundary(
  tc: Pick<TestCaseItem, 'title' | 'preconditions' | 'steps' | 'expectedResult'>,
  requirementText?: string,
): boolean {
  const scenarioText = getScenarioText(tc);
  if (typeof requirementText === 'string' && requirementText.trim().length > 0) {
    const boundaries = extractDefinedBoundaries(requirementText);
    const matched = getMatchedBoundaryKinds(tc, boundaries);
    if (matched.some((b) => b.kind === 'threshold')) {
      return false;
    }
    const inputValues = extractScenarioNumericValues(tc);
    if (isTestingOutOfBoundsInvalidValue(inputValues, boundaries)) {
      return false;
    }
  }
  return (
    NEGATIVE_INPUT_PATTERN.test(scenarioText) &&
    !CONCRETE_BOUNDARY_PATTERN.test(scenarioText)
  );
}

export function isGenuineBoundaryTestCase(
  tc: TestCaseItem,
  requirementText?: string,
): boolean {
  const hasBoundaryTag =
    tc.category === 'Sınır Değer' ||
    Boolean(tc.secondaryCategories?.includes('Sınır Değer'));
  if (!hasBoundaryTag) {
    return false;
  }

  if (isNegativePatternWithoutBoundary(tc, requirementText)) {
    return false;
  }

  const scenarioText = getScenarioText(tc);
  const boundaries = extractDefinedBoundaries(requirementText);
  const exercisesBound = scenarioExercisesDefinedBoundary(tc, boundaries);
  const outOfBounds = isTestingOutOfBoundsInvalidValue(
    extractScenarioNumericValues(tc),
    boundaries,
  );
  const matchesConcretePattern = CONCRETE_BOUNDARY_PATTERN.test(scenarioText);

  if (!exercisesBound && !outOfBounds && !matchesConcretePattern) {
    return false;
  }

  if (
    typeof requirementText === 'string' &&
    requirementText.trim().length > 0 &&
    !requirementHasDefinedBoundary(requirementText)
  ) {
    return false;
  }

  return true;
}

/**
 * Classifies newly generated test cases with primary + optional secondary categories:
 * - Out-of-bounds invalid values against a defined min/max/exact boundary (7 karakter when min=8, 0/-1/11 adet when min=1 max=10)
 *   expecting rejection -> primary Negatif, secondary ['Sınır Değer']
 * - Exact valid boundary values expecting success (tam 8 karakter, 1 adet, 10 adet) -> primary Sınır Değer, secondary ['Pozitif']
 * - Defined blocking threshold tests (3. hatalı denemede engelleme) -> primary Sınır Değer, secondary ['Negatif']
 * - Empty fields, invalid formats, complexity violations (missing uppercase/digit), wrong credentials -> Negatif
 * - Normal happy-path flows without boundary comparison (incl. 6-digit OTP send) -> Pozitif
 * Never called automatically on historical IndexedDB records.
 */
export function classifyScenarioCategories(
  tc: Pick<
    TestCaseItem,
    'category' | 'secondaryCategories' | 'title' | 'preconditions' | 'steps' | 'expectedResult'
  >,
  requirementText?: string,
): { category: TestCategory; secondaryCategories?: TestCategory[] } {
  const boundaries = extractDefinedBoundaries(requirementText);
  const inputValues = extractScenarioNumericValues(tc);
  const matchedBoundaries = getMatchedBoundaryKinds(tc, boundaries);
  const exercisesBound = matchedBoundaries.length > 0;
  const outOfBoundsInvalid = isTestingOutOfBoundsInvalidValue(inputValues, boundaries);
  const pureRejection = isPureRejectionOutcome(tc);
  const pureSuccess = expectsSuccessOutcome(tc);

  // 1. Defined threshold blocking test (e.g. "3. hatalı denemede işlem engellenir") -> Sınır Değer + Negatif
  const hasMatchedThreshold = matchedBoundaries.some((b) => b.kind === 'threshold');
  if (hasMatchedThreshold && pureRejection && !outOfBoundsInvalid) {
    return {
      category: 'Sınır Değer',
      secondaryCategories: ['Negatif'],
    };
  }

  // 2. Out-of-bounds invalid values against a defined min/max/exact boundary expecting rejection
  //    (e.g., 7 karakter when min=8; 0, -1, 11 adet when min=1, max=10) -> Negatif + Sınır Değer
  if (outOfBoundsInvalid && pureRejection) {
    return {
      category: 'Negatif',
      secondaryCategories: ['Sınır Değer'],
    };
  }

  // 3. Empty fields / invalid format / complexity missing / wrong credentials without a defined boundary -> Negatif
  if (isNegativePatternWithoutBoundary(tc, requirementText)) {
    return { category: 'Negatif' };
  }

  // 4. Defined valid boundary value tested with expected success (e.g. tam 8 karakter, 1 adet, 10 adet) -> Sınır Değer + Pozitif
  if (exercisesBound && pureSuccess && !pureRejection) {
    return {
      category: 'Sınır Değer',
      secondaryCategories: ['Pozitif'],
    };
  }

  // 5. Combined boundary comparison test (e.g. 7 vs 8 karakter, 499 TL vs 500 TL, 5 ve 7 haneli)
  if (
    exercisesBound ||
    (tc.category === 'Sınır Değer' && CONCRETE_BOUNDARY_PATTERN.test(getScenarioText(tc)))
  ) {
    if (
      typeof requirementText === 'string' &&
      requirementText.trim().length > 0 &&
      !requirementHasDefinedBoundary(requirementText)
    ) {
      return pureRejection ? { category: 'Negatif' } : { category: 'Pozitif' };
    }
    if (pureRejection && !pureSuccess) {
      return {
        category: 'Negatif',
        secondaryCategories: ['Sınır Değer'],
      };
    }
    return {
      category: 'Sınır Değer',
      secondaryCategories: tc.secondaryCategories?.filter((c) => c !== 'Sınır Değer'),
    };
  }

  // 6. Non-boundary scenario (even if LLM over-tagged it as Sınır Değer) -> Pozitif or Negatif by outcome
  if (tc.category === 'Sınır Değer') {
    return pureRejection && !pureSuccess ? { category: 'Negatif' } : { category: 'Pozitif' };
  }

  const cleanSecondary = (tc.secondaryCategories ?? []).filter(
    (c) =>
      c !== tc.category &&
      (c !== 'Sınır Değer' || requirementHasDefinedBoundary(requirementText)),
  );
  return {
    category: tc.category,
    secondaryCategories: cleanSecondary.length > 0 ? Array.from(new Set(cleanSecondary)) : undefined,
  };
}

export function normalizeScenarioCategory(
  tc: Pick<TestCaseItem, 'category' | 'title' | 'preconditions' | 'steps' | 'expectedResult'>,
  requirementText?: string,
): TestCategory {
  return classifyScenarioCategories(tc, requirementText).category;
}

function getGenuineCategories(
  testCases: TestCaseItem[],
  requirementText?: string,
): Set<TestCategory> {
  const genuine = new Set<TestCategory>();
  const hasSourceText = typeof requirementText === 'string' && requirementText.trim().length > 0;
  const boundaries = hasSourceText ? extractDefinedBoundaries(requirementText) : [];

  for (const tc of testCases) {
    // Primary + explicit secondary categories
    if (tc.category === 'Pozitif' || tc.category === 'Negatif') {
      genuine.add(tc.category);
    }
    for (const sec of tc.secondaryCategories ?? []) {
      if (sec === 'Pozitif' || sec === 'Negatif') {
        genuine.add(sec);
      }
    }

    // Genuine boundary check via tag OR actual numeric boundary values in steps/title
    if (isGenuineBoundaryTestCase(tc, requirementText)) {
      genuine.add('Sınır Değer');
      if (expectsSuccessOutcome(tc) && !isPureRejectionOutcome(tc)) {
        genuine.add('Pozitif');
      } else if (isPureRejectionOutcome(tc)) {
        genuine.add('Negatif');
      }
    } else if (hasSourceText && scenarioExercisesDefinedBoundary(tc, boundaries)) {
      genuine.add('Sınır Değer');
      if (expectsSuccessOutcome(tc) && !isPureRejectionOutcome(tc)) {
        genuine.add('Pozitif');
      } else if (isPureRejectionOutcome(tc)) {
        genuine.add('Negatif');
      }
    }
  }
  return genuine;
}

function normalizeStepKey(step: string): string {
  return step
    .toLocaleLowerCase('tr-TR')
    .replace(/^\d+[.)]\s*/, '')
    .replace(/[^a-zçğıöşü0-9]+/gi, ' ')
    .trim();
}

function isLumpedStep(step: string): boolean {
  const trimmed = step.trim();
  if (!trimmed) return false;
  if (LUMPED_MULTI_ACTION_PATTERN.test(trimmed)) {
    return true;
  }
  if (trimmed.length > 140) {
    const actionMatches = trimmed.match(
      /\b(girin|yazın|tıklayın|seçin|gönderin|ekleyin|onaylayın|kontrol edin|doğrulayın|inceleyin|açın)\b/gi,
    );
    if (actionMatches && actionMatches.length >= 2) {
      return true;
    }
  }
  return false;
}

/**
 * Computes a deterministic, mathematically consistent 0-100 quality score for
 * GENERATED TEST CASES:
 * - Structural completeness (25): exact filled/total required fields ratio across scenarios
 * - Coverage & balance (25): genuine category (value-aware) and selected test type coverage
 * - Step clarity & test step quality (25): sequential atomic steps, non-duplication, measurable outcomes
 * - Source fidelity & classification accuracy (25): no ungrounded/invented rules or invalid tags
 */
export function evaluateTestSuiteQuality(
  testCases: TestCaseItem[],
  selectedTestTypes: TestType[],
  requirementText?: string,
): QualityAssessment {
  const computedAt = new Date().toISOString();

  if (testCases.length === 0) {
    return {
      totalScore: 0,
      computedAt,
      ungroundedWarnings: [],
      methodNote:
        'Puanlama; yapısal tamlık (25), kapsam dengesi (25), adım kalitesi ve netliği (25) ve kaynağa sadakat / doğru sınıflandırma (25) kriterlerinin tam toplamıyla hesaplanır.',
      criteria: [
        {
          key: 'structural',
          label: 'Yapısal Tamlık (Alan Bütünlüğü)',
          maxScore: 25,
          score: 0,
          details: 'Henüz değerlendirilecek test senaryosu bulunmuyor.',
          deductionReasons: ['Değerlendirilecek senaryo bulunmadığı için puan 0 hesaplandı.'],
        },
        {
          key: 'coverage',
          label: 'Kapsam ve Tür Dengesi',
          maxScore: 25,
          score: 0,
          details: 'Pozitif, Negatif ve Sınır Değer senaryoları üretilmedi.',
          deductionReasons: ['Test senaryosu üretilmediği için kategori ve tür kapsamı %0.'],
        },
        {
          key: 'clarity',
          label: 'Test Adımı Kalitesi ve Netlik',
          maxScore: 25,
          score: 0,
          details: 'Test adımları ve beklenen sonuçlar değerlendirilemedi.',
          deductionReasons: ['Test adımı bulunmadığı için netlik puanı 0 hesaplandı.'],
        },
        {
          key: 'fidelity',
          label: 'Kaynağa Sadakat ve Sınıflandırma Doğruluğu',
          maxScore: 25,
          score: 0,
          details: 'Değerlendirilecek senaryo bulunmuyor.',
          deductionReasons: ['Değerlendirilecek senaryo bulunmadığı için sadakat puanı 0 hesaplandı.'],
        },
      ],
    };
  }

  const hasSourceText = typeof requirementText === 'string' && requirementText.trim().length > 0;
  const sourceHasBoundary = hasSourceText ? requirementHasDefinedBoundary(requirementText) : true;
  const definedBoundaries = hasSourceText ? extractDefinedBoundaries(requirementText) : [];

  // 1. Structural completeness (25 pts) — strictly proportional to exact required fields filled
  const REQUIRED_FIELDS_PER_SCENARIO = 8;
  const totalRequiredFields = testCases.length * REQUIRED_FIELDS_PER_SCENARIO;
  let filledRequiredFields = 0;
  const missingByScenario: string[] = [];

  for (const tc of testCases) {
    const scenarioMissing: string[] = [];

    if (isMeaningfulText(tc.id, 2)) {
      filledRequiredFields += 1;
    } else {
      scenarioMissing.push('Senaryo ID');
    }

    if (isMeaningfulText(tc.title, 6)) {
      filledRequiredFields += 1;
    } else {
      scenarioMissing.push('Başlık');
    }

    if (tc.testType === 'Manuel' || tc.testType === 'API' || tc.testType === 'Entegrasyon') {
      filledRequiredFields += 1;
    } else {
      scenarioMissing.push('Test Türü');
    }

    if (tc.category === 'Pozitif' || tc.category === 'Negatif' || tc.category === 'Sınır Değer') {
      filledRequiredFields += 1;
    } else {
      scenarioMissing.push('Kategori');
    }

    if (isMeaningfulText(tc.preconditions, 5)) {
      filledRequiredFields += 1;
    } else {
      scenarioMissing.push('Ön Koşul');
    }

    const hasAtLeastOneValidStep =
      Array.isArray(tc.steps) && tc.steps.some((s) => isMeaningfulText(s, 5));
    if (hasAtLeastOneValidStep) {
      filledRequiredFields += 1;
    } else {
      scenarioMissing.push('Test Adımları');
    }

    if (isMeaningfulText(tc.expectedResult, 8)) {
      filledRequiredFields += 1;
    } else {
      scenarioMissing.push('Beklenen Sonuç');
    }

    if (tc.priority === 'Yüksek' || tc.priority === 'Orta' || tc.priority === 'Düşük') {
      filledRequiredFields += 1;
    } else {
      scenarioMissing.push('Öncelik');
    }

    if (scenarioMissing.length > 0) {
      const idLabel = isMeaningfulText(tc.id, 2) ? tc.id.trim() : 'Adsız Senaryo';
      missingByScenario.push(`${idLabel}: ${scenarioMissing.join(', ')} eksik`);
    }
  }

  const structuralRatio = totalRequiredFields > 0 ? filledRequiredFields / totalRequiredFields : 0;
  const structuralPercent = Math.round(structuralRatio * 100);
  const structuralScore = Math.max(0, Math.min(25, Math.round(structuralRatio * 25)));

  // 2. Genuine coverage & balance across categories (label + actual test data values) and selected test types (25 pts)
  const genuineCategoriesPresent = getGenuineCategories(
    testCases,
    hasSourceText ? requirementText : undefined,
  );
  const requiredCategories: TestCategory[] = ['Pozitif', 'Negatif', 'Sınır Değer'];
  const matchedCategoryCount = requiredCategories.filter((c) =>
    genuineCategoriesPresent.has(c),
  ).length;
  const categoryScore = (matchedCategoryCount / requiredCategories.length) * 15;

  const targetTypes: TestType[] =
    selectedTestTypes.length > 0 ? selectedTestTypes : ['Manuel'];
  const typesPresent = new Set<TestType>(testCases.map((tc) => tc.testType));
  const matchedTypeCount = targetTypes.filter((t) => typesPresent.has(t)).length;
  const typeScore = (matchedTypeCount / targetTypes.length) * 10;

  const coverageScore = Math.max(0, Math.min(25, Math.round(categoryScore + typeScore)));

  // 3. Test step quality, atomic sequencing, measurable assertions, and non-duplication (25 pts)
  const normalizedTitles = new Set<string>();
  const seenStepSignatures = new Set<string>();
  const clarityDeductions: string[] = [];
  let clarityAccumulator = 0;

  for (const tc of testCases) {
    const idLabel = isMeaningfulText(tc.id, 2) ? tc.id.trim() : 'Senaryo';
    const rawSteps = Array.isArray(tc.steps) ? tc.steps.map((s) => String(s).trim()).filter(Boolean) : [];
    const validSteps = rawSteps.filter((s) => isMeaningfulText(s, 8));

    // 3a. Actionable, sequential, non-lumped, non-repeating steps (0.40 max)
    let stepPoints = 0;
    if (validSteps.length >= 3) {
      stepPoints = 0.4;
    } else if (validSteps.length === 2) {
      stepPoints = 0.36;
    } else if (validSteps.length === 1) {
      stepPoints = 0.16;
      clarityDeductions.push(
        `${idLabel}: Çok adımlı/sıralı ayrım eksik; yalnızca 1 geçerli adım bulunuyor.`,
      );
    } else {
      stepPoints = 0;
      clarityDeductions.push(`${idLabel}: Uygulanabilir test adımı bulunmuyor.`);
    }

    const hasLumped = validSteps.some((s) => isLumpedStep(s));
    if (hasLumped && validSteps.length > 0) {
      stepPoints = Math.max(0, stepPoints - 0.12);
      clarityDeductions.push(
        `${idLabel}: Tek adımda birden fazla işlem birleştirilmiş; her kritik adım ayrı yazılmalıdır.`,
      );
    }

    const normalizedStepKeys = validSteps.map(normalizeStepKey).filter(Boolean);
    const uniqueStepKeys = new Set(normalizedStepKeys);
    if (normalizedStepKeys.length > 1 && uniqueStepKeys.size < normalizedStepKeys.length) {
      stepPoints = Math.max(0, stepPoints - 0.14);
      clarityDeductions.push(`${idLabel}: Senaryo içinde gereksiz tekrar eden test adımı var.`);
    }

    // 3b. Measurable & verifiable expectedResult (0.40 max)
    const expectedTrimmed = (tc.expectedResult || '').trim();
    const expectedLower = expectedTrimmed.toLocaleLowerCase('tr-TR');
    const isTooShort = expectedLower.length < 18;
    const hasVaguePhrase = VAGUE_EXPECTED_PHRASES.some((phrase) => expectedLower.includes(phrase));
    const hasObservableOutcome = OBSERVABLE_RESULT_PATTERN.test(expectedTrimmed);

    let expectedPoints = 0;
    if (!expectedTrimmed || expectedLower.length < 10) {
      expectedPoints = 0.05;
      clarityDeductions.push(`${idLabel}: Beklenen sonuç boş veya doğrulanamayacak kadar kısa.`);
    } else if (hasVaguePhrase && expectedLower.length < 45) {
      expectedPoints = 0.16;
      clarityDeductions.push(
        `${idLabel}: Beklenen sonuç muğlak ifade içeriyor; ölçülebilir ve doğrulanabilir yazılmalıdır.`,
      );
    } else if (isTooShort || !hasObservableOutcome) {
      expectedPoints = 0.24;
      clarityDeductions.push(
        `${idLabel}: Beklenen sonuç yeterince somut ve gözlemlenebilir doğrulama kriteri içermiyor.`,
      );
    } else {
      expectedPoints = 0.4;
    }

    // 3c. Non-duplication across scenarios (0.20 max)
    const titleKey = (tc.title || '').trim().toLocaleLowerCase('tr-TR');
    const stepSig = normalizedStepKeys.join('|');
    const isDuplicateTitle = titleKey.length > 0 && normalizedTitles.has(titleKey);
    const isDuplicateFlow = stepSig.length >= 20 && seenStepSignatures.has(stepSig);

    if (titleKey) normalizedTitles.add(titleKey);
    if (stepSig.length >= 20) seenStepSignatures.add(stepSig);

    let uniquePoints = 0.2;
    if (!titleKey || isDuplicateTitle || isDuplicateFlow) {
      uniquePoints = 0;
      clarityDeductions.push(
        `${idLabel}: Başlık veya test adımı akışı başka bir senaryoyla tekrar ediyor.`,
      );
    }

    clarityAccumulator += stepPoints + expectedPoints + uniquePoints;
  }

  const clarityScore = Math.max(
    0,
    Math.min(25, Math.round((clarityAccumulator / testCases.length) * 25)),
  );

  // 4. Source Grounding, Boundary Accuracy & Assumption Transparency (25 pts)
  const ungroundedWarnings: string[] = [];
  let fidelityPenalties = 0;
  let hasMisclassifiedBoundary = false;

  for (const tc of testCases) {
    const isMarkedAssumption = tc.groundingType === 'assumption_based';
    const hasAssumptionNote = isMeaningfulText(tc.assumptionNote, 8);

    // Check 1: Boundary classification validity
    if (tc.category === 'Sınır Değer') {
      const inputValues = extractScenarioNumericValues(tc);
      const isOutOfBoundsOnlyRejection =
        hasSourceText &&
        isTestingOutOfBoundsInvalidValue(inputValues, definedBoundaries) &&
        isPureRejectionOutcome(tc);
      const hasValidBoundaryContent =
        CONCRETE_BOUNDARY_PATTERN.test(getScenarioText(tc)) ||
        (hasSourceText && scenarioExercisesDefinedBoundary(tc, definedBoundaries));

      if (isOutOfBoundsOnlyRejection) {
        fidelityPenalties += 0.6;
        ungroundedWarnings.push(
          `${tc.id}: Tanımlı minimum/maksimum sınır dışındaki geçersiz değer testi birincil "Negatif" (ikincil "Sınır Değer") kategorisinde sınıflandırılmalıdır.`,
        );
      } else if (isNegativePatternWithoutBoundary(tc, requirementText) || !hasValidBoundaryContent) {
        hasMisclassifiedBoundary = true;
        fidelityPenalties += 0.9;
        ungroundedWarnings.push(
          `${tc.id}: Boş alan, geçersiz format veya hatalı giriş senaryosu "Sınır Değer" yerine "Negatif" kategorisinde sınıflandırılmalıdır.`,
        );
      } else if (hasSourceText && !sourceHasBoundary) {
        hasMisclassifiedBoundary = true;
        fidelityPenalties += 1;
        ungroundedWarnings.push(
          `${tc.id}: Gereksinimde tanımlı minimum, maksimum veya sayısal sınır bulunmadığı hâlde "Sınır Değer" senaryosu üretilmiş.`,
        );
      }
    }

    // Check 2: Assumption labeling completeness
    if (isMarkedAssumption && !hasAssumptionNote) {
      fidelityPenalties += 0.4;
      ungroundedWarnings.push(
        `${tc.id}: Varsayıma dayalı işaretlenmiş ancak varsayım açıklaması belirtilmemiş.`,
      );
      continue;
    }

    // Check 3: Unstated rules presented as confirmed facts
    if (!isMarkedAssumption && hasSourceText) {
      const scenarioText = getScenarioText(tc);
      for (const rule of UNGROUNDED_RULE_CHECKS) {
        if (rule.claimRegex.test(scenarioText) && !rule.sourceRegex.test(requirementText)) {
          fidelityPenalties += 1;
          ungroundedWarnings.push(
            `${tc.id}: ${rule.label} varsayım olarak işaretlenmeden kesin ifade gibi yazılmış.`,
          );
        }
      }
    }
  }

  const maxAllowedPenalty = Math.max(1, testCases.length);
  const fidelityRatio = Math.max(0, 1 - fidelityPenalties / maxAllowedPenalty);
  const fidelityScore = Math.max(0, Math.min(25, Math.round(fidelityRatio * 25)));

  // Exact mathematical sum of the 4 bounded (0..25) sub-scores
  const totalScore = structuralScore + coverageScore + clarityScore + fidelityScore;

  const missingCats = requiredCategories.filter((c) => !genuineCategoriesPresent.has(c));
  const missingTypes = targetTypes.filter((t) => !typesPresent.has(t));

  const missingCategoryDetail = (() => {
    if (missingCats.length === 0) return '';
    if (missingCats.length === 1 && missingCats[0] === 'Sınır Değer') {
      if (hasMisclassifiedBoundary) {
        return 'Kapsanmayan kategori: Sınır Değer (tanımlı sınır içermeyen veya yanlış sınıflandırılmış senaryolar kapsam dışı bırakıldı)';
      }
      if (hasSourceText && !sourceHasBoundary) {
        return 'Kapsanmayan kategori: Sınır Değer (gereksinimde tanımlı sayısal/uzunluk sınırı yok)';
      }
    }
    return `Kapsanmayan kategori: ${missingCats.join(', ')}`;
  })();

  const coverageDeductions: string[] = [];
  if (missingCategoryDetail) coverageDeductions.push(missingCategoryDetail);
  if (missingTypes.length > 0) {
    coverageDeductions.push(`Kapsanmayan seçili test türü: ${missingTypes.join(', ')}`);
  }

  const structuralDetails =
    missingByScenario.length === 0
      ? `${testCases.length} senaryoda ${filledRequiredFields}/${totalRequiredFields} zorunlu alan dolu (%${structuralPercent} → ${structuralScore}/25 puan). Tüm zorunlu alanlar eksiksiz.`
      : `${testCases.length} senaryoda ${filledRequiredFields}/${totalRequiredFields} zorunlu alan dolu (%${structuralPercent} → ${structuralScore}/25 puan). Eksik alanlar: ${missingByScenario.slice(0, 3).join(' · ')}${missingByScenario.length > 3 ? ` (+${missingByScenario.length - 3} senaryo daha)` : ''}.`;

  const clarityDetails =
    clarityDeductions.length === 0 && clarityScore === 25
      ? 'Tüm senaryolarda adımlar uygulanabilir, sıralı ve atomik; beklenen sonuçlar ölçülebilir ve tekrarsız.'
      : clarityDeductions.length > 0
        ? `Adım kalitesi kesinti gerekçeleri: ${clarityDeductions.slice(0, 3).join(' · ')}${clarityDeductions.length > 3 ? ` (+${clarityDeductions.length - 3} bulgu daha)` : ''}`
        : `Adım netliği ve doğrulanabilir sonuç puanı ${clarityScore}/25 olarak hesaplandı (2 adımlı veya kısa sonuçlu senaryolar nedeniyle).`;

  const criteria: QualityCriterionResult[] = [
    {
      key: 'structural',
      label: 'Yapısal Tamlık (Alan Bütünlüğü)',
      maxScore: 25,
      score: structuralScore,
      details: structuralDetails,
      deductionReasons: missingByScenario.length > 0 ? missingByScenario : undefined,
    },
    {
      key: 'coverage',
      label: 'Kapsam ve Tür Dengesi',
      maxScore: 25,
      score: coverageScore,
      details:
        coverageDeductions.length === 0
          ? 'Seçilen test türleri ve Pozitif/Negatif/Sınır Değer kategorileri gerçek test verileri ve sınır değerleriyle kapsandı.'
          : coverageDeductions.join(' · '),
      deductionReasons: coverageDeductions.length > 0 ? coverageDeductions : undefined,
    },
    {
      key: 'clarity',
      label: 'Test Adımı Kalitesi ve Netlik',
      maxScore: 25,
      score: clarityScore,
      details: clarityDetails,
      deductionReasons: clarityDeductions.length > 0 ? clarityDeductions : undefined,
    },
    {
      key: 'fidelity',
      label: 'Kaynağa Sadakat ve Sınıflandırma Doğruluğu',
      maxScore: 25,
      score: fidelityScore,
      details:
        ungroundedWarnings.length === 0
          ? 'Kaynakta olmayan iş/sınır kuralları uydurulmadı; kategoriler ve varsayımlar doğru etiketlendi.'
          : `${ungroundedWarnings.length} adet kaynak dışı veya hatalı kategori sınıflandırma uyarısı nedeniyle puan düşüldü.`,
      deductionReasons: ungroundedWarnings.length > 0 ? ungroundedWarnings : undefined,
    },
  ];

  return {
    totalScore,
    criteria,
    computedAt,
    ungroundedWarnings,
    methodNote:
      'Genel kalite puanı (0-100); yapısal tamlık (25), kapsam dengesi (25), test adımı kalitesi (25) ve kaynağa sadakat (25) alt kriterlerinin tam toplamıdır. Eksik yakalama oranından ayrı hesaplanır.',
  };
}

/**
 * Evaluates a generated analysis against a synthetic benchmark sample's
 * ground-truth expectations. Inspects both `requirementGaps` and optional
 * `clarificationPoints` with source verification so missing rules are never
 * fabricated as present in the source requirement, while reporting exact match
 * provenance. Kept strictly separate from Test Case Quality Score.
 */
export function evaluateAgainstBenchmark(
  sample: BenchmarkSample,
  testCases: TestCaseItem[],
  requirementGaps: RequirementGap[],
  executionMode: ExecutionMode,
  modelUsed: string,
  clarificationPoints: ClarificationPoint[] = [],
  analysisRecordId?: string,
): BenchmarkComparisonResult {
  const quality = evaluateTestSuiteQuality(
    testCases,
    sample.selectedTestTypes,
    sample.requirementText,
  );
  const categoriesPresent = getGenuineCategories(testCases, sample.requirementText);
  const typesPresent = new Set(testCases.map((tc) => tc.testType));

  const categoryCoveragePct = Math.round(
    (sample.expectations.expectedCategories.filter((c) => categoriesPresent.has(c)).length /
      sample.expectations.expectedCategories.length) *
      100,
  );

  const testTypeCoveragePct = Math.round(
    (sample.selectedTestTypes.filter((t) => typesPresent.has(t)).length /
      sample.selectedTestTypes.length) *
      100,
  );

  const gapsCorpus = requirementGaps
    .map((g) => `${g.area} ${g.description} ${g.suggestion}`)
    .join(' ')
    .toLocaleLowerCase('tr-TR');

  const clarificationsCorpus = clarificationPoints
    .map((c) => `${c.topic} ${c.question} ${c.reason}`)
    .join(' ')
    .toLocaleLowerCase('tr-TR');

  const matchedGaps: string[] = [];
  const missedGaps: string[] = [];
  const gapMatchDetails: BenchmarkGapMatchDetail[] = [];

  for (const expectedGap of sample.expectations.expectedGapKeywords) {
    // Verify against source requirement: only treat a gap as already resolved in source if explicitly specified there
    if (expectedGap.sourcePresentPattern?.test(sample.requirementText)) {
      matchedGaps.push(expectedGap.label);
      gapMatchDetails.push({
        label: expectedGap.label,
        matched: true,
        matchedIn: 'source_present',
      });
      continue;
    }

    const gapTerms = expectedGap.keywords.filter((kw) =>
      gapsCorpus.includes(kw.toLocaleLowerCase('tr-TR')),
    );
    const clarTerms = expectedGap.keywords.filter((kw) =>
      clarificationsCorpus.includes(kw.toLocaleLowerCase('tr-TR')),
    );

    const inGaps = gapTerms.length > 0;
    const inClar = clarTerms.length > 0;
    const matched = inGaps || inClar;

    if (matched) {
      matchedGaps.push(expectedGap.label);
      gapMatchDetails.push({
        label: expectedGap.label,
        matched: true,
        matchedIn: inGaps && inClar ? 'both' : inGaps ? 'requirementGaps' : 'clarificationPoints',
        matchedTerms: Array.from(new Set([...gapTerms, ...clarTerms])),
      });
    } else {
      missedGaps.push(expectedGap.label);
      gapMatchDetails.push({
        label: expectedGap.label,
        matched: false,
      });
    }
  }

  const gapRecallPct =
    sample.expectations.expectedGapKeywords.length > 0
      ? Math.round((matchedGaps.length / sample.expectations.expectedGapKeywords.length) * 100)
      : 100;

  return {
    benchmarkId: sample.id,
    benchmarkTitle: sample.title,
    executionMode,
    isSimulated: executionMode === 'demo_simulated',
    includedInRealAiMetrics: executionMode === 'real_ai',
    modelUsed,
    analyzedAt: new Date().toISOString(),
    analysisRecordId,
    qualityScore: quality.totalScore,
    categoryCoveragePct,
    testTypeCoveragePct,
    gapRecallPct,
    matchedGaps,
    missedGaps,
    gapMatchDetails,
    minCountMet: testCases.length >= sample.expectations.minTotalCases,
    totalGeneratedCases: testCases.length,
  };
}
