export type TestType = 'Manuel' | 'API' | 'Entegrasyon';

export type TestCategory = 'Pozitif' | 'Negatif' | 'Sınır Değer';

export type TestPriority = 'Yüksek' | 'Orta' | 'Düşük';

export type ApprovalStatus = 'draft' | 'approved';

export type ExecutionMode = 'real_ai' | 'demo_simulated';

export type DocumentLanguage = 'tr';

export type GroundingType = 'source_based' | 'assumption_based';

export interface TestCaseItem {
  id: string;
  title: string;
  testType: TestType;
  category: TestCategory;
  secondaryCategories?: TestCategory[];
  preconditions: string;
  steps: string[];
  expectedResult: string;
  priority: TestPriority;
  status: ApprovalStatus;
  groundingType: GroundingType;
  assumptionNote?: string;
}

export interface RequirementGap {
  id: string;
  area: string;
  severity: 'Kritik' | 'Orta' | 'Bilgi';
  description: string;
  suggestion: string;
}

export interface ClarificationPoint {
  id: string;
  topic: string;
  question: string;
  reason: string;
}

export interface QualityCriterionResult {
  key: 'structural' | 'coverage' | 'clarity' | 'fidelity';
  label: string;
  maxScore: number;
  score: number;
  details: string;
  deductionReasons?: string[];
}

export interface QualityAssessment {
  totalScore: number;
  criteria: QualityCriterionResult[];
  computedAt: string;
  methodNote: string;
  ungroundedWarnings?: string[];
}

export interface AnalysisRecord {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  sourceType: 'text' | 'pdf' | 'docx' | 'xlsx';
  sourceName: string;
  language: DocumentLanguage;
  selectedTestTypes: TestType[];
  requirementSummary: string;
  requirementTextPreview: string;
  requirementTextFull?: string;
  executionMode: ExecutionMode;
  isSimulated: boolean;
  modeLabel: string;
  modelUsed: string;
  quality: QualityAssessment;
  requirementGaps: RequirementGap[];
  clarificationPoints?: ClarificationPoint[];
  testCases: TestCaseItem[];
  benchmarkId?: string;
}

export interface BenchmarkExpectation {
  expectedCategories: TestCategory[];
  minTotalCases: number;
  expectedGapKeywords: Array<{
    label: string;
    keywords: string[];
    sourcePresentPattern?: RegExp;
  }>;
}

export interface BenchmarkSample {
  id: string;
  title: string;
  domain: string;
  selectedTestTypes: TestType[];
  requirementText: string;
  expectations: BenchmarkExpectation;
}

export interface BenchmarkGapMatchDetail {
  label: string;
  matched: boolean;
  matchedIn?: 'requirementGaps' | 'clarificationPoints' | 'both' | 'source_present';
  matchedTerms?: string[];
}

export interface BenchmarkComparisonResult {
  benchmarkId: string;
  benchmarkTitle: string;
  executionMode: ExecutionMode;
  isSimulated: boolean;
  includedInRealAiMetrics: boolean;
  modelUsed: string;
  analyzedAt: string;
  analysisRecordId?: string;
  qualityScore: number;
  categoryCoveragePct: number;
  testTypeCoveragePct: number;
  gapRecallPct: number;
  matchedGaps: string[];
  missedGaps: string[];
  gapMatchDetails?: BenchmarkGapMatchDetail[];
  minCountMet: boolean;
  totalGeneratedCases: number;
}

export interface ServerHealthInfo {
  apiKeyConfigured: boolean;
  configuredModel: string;
  suggestedModels: string[];
  note: string;
}
