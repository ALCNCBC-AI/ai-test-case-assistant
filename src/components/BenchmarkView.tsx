import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  AnalysisRecord,
  BenchmarkComparisonResult,
  BenchmarkSample,
  ServerHealthInfo,
} from '../types/testAssistant.ts';
import {
  BENCHMARK_SAMPLES,
  buildSimulatedDemoAnalysis,
} from '../data/benchmarkSet.ts';
import { evaluateAgainstBenchmark } from '../services/qualityEngine.ts';

interface BenchmarkViewProps {
  healthInfo: ServerHealthInfo | null;
  benchmarkResults: BenchmarkComparisonResult[];
  analyses?: AnalysisRecord[];
  onSaveBenchmarkAnalysis: (
    record: AnalysisRecord,
    comparison: BenchmarkComparisonResult,
  ) => Promise<void>;
  onOpenAnalysis: (id: string) => void;
}

interface VarianceEntry {
  key: string;
  benchmarkTitle: string;
  prevRunLabel: string;
  currRunLabel: string;
  prevRecall: number;
  currRecall: number;
  delta: number;
  reasons: string[];
}

function findLinkedAnalysis(
  run: BenchmarkComparisonResult,
  analyses: AnalysisRecord[],
): AnalysisRecord | undefined {
  if (run.analysisRecordId) {
    const exact = analyses.find((a) => a.id === run.analysisRecordId);
    if (exact) return exact;
  }
  const runTime = new Date(run.analyzedAt).getTime();
  return analyses.find(
    (a) =>
      a.benchmarkId === run.benchmarkId &&
      a.executionMode === run.executionMode &&
      Math.abs(new Date(a.createdAt).getTime() - runTime) <= 15000,
  );
}

function buildVarianceEntries(
  realResults: BenchmarkComparisonResult[],
  analyses: AnalysisRecord[],
): VarianceEntry[] {
  const byBenchmark = new Map<string, BenchmarkComparisonResult[]>();
  for (const res of realResults) {
    const list = byBenchmark.get(res.benchmarkId) ?? [];
    list.push(res);
    byBenchmark.set(res.benchmarkId, list);
  }

  const entries: VarianceEntry[] = [];
  for (const [, runs] of byBenchmark) {
    if (runs.length < 2) continue;
    const chronological = [...runs].sort(
      (a, b) => new Date(a.analyzedAt).getTime() - new Date(b.analyzedAt).getTime(),
    );
    const sample = BENCHMARK_SAMPLES.find((s) => s.id === chronological[0].benchmarkId);

    for (let i = 1; i < chronological.length; i += 1) {
      const prev = chronological[i - 1];
      const curr = chronological[i];
      const prevMatched = new Set(prev.matchedGaps);

      const newlyCaptured = curr.matchedGaps.filter((g) => !prevMatched.has(g));
      const newlyMissed = curr.missedGaps.filter((g) => prevMatched.has(g));
      const reasons: string[] = [];

      if (newlyCaptured.length > 0) {
        reasons.push(`Yeni yakalanan eksikler: ${newlyCaptured.join('; ')}`);
      }
      if (newlyMissed.length > 0) {
        reasons.push(`Bu ölçümde kaçırılan eksikler: ${newlyMissed.join('; ')}`);
      }
      if (prev.modelUsed !== curr.modelUsed) {
        reasons.push(`Farklı model kullanıldı (${prev.modelUsed} → ${curr.modelUsed}).`);
      }

      const prevRecord = findLinkedAnalysis(prev, analyses);
      const currRecord = findLinkedAnalysis(curr, analyses);
      if (prevRecord && currRecord) {
        if (prevRecord.requirementGaps.length !== currRecord.requirementGaps.length) {
          reasons.push(
            `Üretilen Gereksinim Eksiği bulgu sayısı değişti (${prevRecord.requirementGaps.length} → ${currRecord.requirementGaps.length}).`,
          );
        }
        // Detect if missed items were placed in clarificationPoints instead of requirementGaps
        if (sample && curr.missedGaps.length > 0 && (currRecord.clarificationPoints?.length ?? 0) > 0) {
          const clarCorpus = (currRecord.clarificationPoints ?? [])
            .map((c) => `${c.topic} ${c.question} ${c.reason}`)
            .join(' ')
            .toLocaleLowerCase('tr-TR');
          const movedToClarification = sample.expectations.expectedGapKeywords
            .filter(
              (exp) =>
                curr.missedGaps.includes(exp.label) &&
                exp.keywords.some((kw) => clarCorpus.includes(kw.toLocaleLowerCase('tr-TR'))),
            )
            .map((exp) => exp.label);
          if (movedToClarification.length > 0) {
            reasons.push(
              `Kaçırılan bazı başlıklar "Gereksinim Eksikleri" yerine "Netleştirme Noktaları" bölümünde ifade edildi: ${movedToClarification.join('; ')}`,
            );
          }
        }
      }

      if (reasons.length === 0) {
        reasons.push(
          curr.gapRecallPct === prev.gapRecallPct
            ? 'Aynı eksikler tutarlı şekilde yakalandı; oran değişmedi.'
            : 'Modelin ürettiği eksik gereksinim ifadeleri ve kapsam detayı iki ölçüm arasında farklılaştı.',
        );
      }

      entries.push({
        key: `${curr.benchmarkId}-${i}-${curr.analyzedAt}`,
        benchmarkTitle: curr.benchmarkTitle,
        prevRunLabel: `${i}. ölçüm (${new Date(prev.analyzedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })})`,
        currRunLabel: `${i + 1}. ölçüm (${new Date(curr.analyzedAt).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })})`,
        prevRecall: prev.gapRecallPct,
        currRecall: curr.gapRecallPct,
        delta: curr.gapRecallPct - prev.gapRecallPct,
        reasons,
      });
    }
  }

  return entries.reverse();
}

export const BenchmarkView: React.FC<BenchmarkViewProps> = ({
  healthInfo,
  benchmarkResults,
  analyses = [],
  onSaveBenchmarkAnalysis,
  onOpenAnalysis,
}) => {
  const [modelInput, setModelInput] = useState(
    healthInfo?.configuredModel || 'gemini-4-hydrogen',
  );
  const [runningId, setRunningId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastCreatedAnalysisId, setLastCreatedAnalysisId] = useState<string | null>(null);

  const realResults = benchmarkResults.filter(
    (r) => r.includedInRealAiMetrics && !r.isSimulated,
  );
  const demoResults = benchmarkResults.filter(
    (r) => !r.includedInRealAiMetrics || r.isSimulated,
  );

  const varianceEntries = useMemo(
    () => buildVarianceEntries(realResults, analyses),
    [realResults, analyses],
  );

  const runRealAiBenchmark = async (sample: BenchmarkSample) => {
    setErrorMessage(null);
    setRunningId(sample.id);
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requirementText: sample.requirementText,
          testTypes: sample.selectedTestTypes,
          model: modelInput.trim(),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(
          data.error ||
            'Gerçek AI benchmark çalıştırılamadı. Ücretli servis otomatik açılmaz; Demo Önizleme ile akışı deneyebilirsiniz.',
        );
        return;
      }

      const now = new Date().toISOString();
      const record: AnalysisRecord = {
        id: `ai-bm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: `[Değerlendirme] ${sample.title}`,
        createdAt: now,
        updatedAt: now,
        sourceType: 'text',
        sourceName: `Temsili Set (${sample.id})`,
        language: 'tr',
        selectedTestTypes: sample.selectedTestTypes,
        requirementSummary: data.requirementSummary,
        requirementTextPreview: sample.requirementText.slice(0, 420),
        requirementTextFull: sample.requirementText,
        executionMode: 'real_ai',
        isSimulated: false,
        modeLabel: 'Gerçek Gemini AI Analizi',
        modelUsed: data.modelUsed || modelInput.trim(),
        quality: data.quality,
        requirementGaps: data.requirementGaps,
        clarificationPoints: data.clarificationPoints || [],
        testCases: data.testCases,
        benchmarkId: sample.id,
      };

      const comparison = evaluateAgainstBenchmark(
        sample,
        record.testCases,
        record.requirementGaps,
        'real_ai',
        record.modelUsed,
        record.clarificationPoints ?? [],
        record.id,
      );

      await onSaveBenchmarkAnalysis(record, comparison);
      setLastCreatedAnalysisId(record.id);
    } catch {
      setErrorMessage('Gerçek AI değerlendirmesi sırasında ağ hatası oluştu.');
    } finally {
      setRunningId(null);
    }
  };

  const runDemoBenchmark = async (sample: BenchmarkSample) => {
    setErrorMessage(null);
    const record = buildSimulatedDemoAnalysis({
      title: `[Demo Örnek] ${sample.title}`,
      requirementText: sample.requirementText,
      selectedTestTypes: sample.selectedTestTypes,
      sourceType: 'text',
      sourceName: `Temsili Set (${sample.id})`,
      benchmarkId: sample.id,
    });

    const comparison = evaluateAgainstBenchmark(
      sample,
      record.testCases,
      record.requirementGaps,
      'demo_simulated',
      record.modelUsed,
      record.clarificationPoints ?? [],
      record.id,
    );

    await onSaveBenchmarkAnalysis(record, comparison);
    setLastCreatedAnalysisId(record.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Ölçülebilir Değerlendirme Seti (Control)
          </h1>
          <p className="text-sm text-slate-600">
            Gerçek şirket verisi içermeyen temsili gereksinimlerle yapay zekâ çıktıları beklenen
            senaryo ve eksik gereksinim kriterleriyle karşılaştırılır. Senaryo kalite puanı ile
            eksik yakalama oranı birbirinden ayrı ölçülür; Demo Modu sonuçları gerçek AI ölçümüne
            dahil edilmez.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label htmlFor="bm-model" className="text-xs font-medium text-slate-600">
            Model:
          </label>
          <input
            id="bm-model"
            type="text"
            value={modelInput}
            onChange={(e) => setModelInput(e.target.value)}
            className="w-48 px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      {errorMessage && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900">
          {errorMessage}
        </div>
      )}

      {lastCreatedAnalysisId && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-4 text-xs text-emerald-950">
          <span>Değerlendirme koşusu tamamlandı ve yerel geçmişe kaydedildi.</span>
          <button
            type="button"
            onClick={() => onOpenAnalysis(lastCreatedAnalysisId)}
            className="px-3 py-1.5 font-medium bg-white border border-emerald-300 rounded-lg hover:bg-emerald-100 whitespace-nowrap"
          >
            Oluşan Senaryoları Aç
          </button>
        </div>
      )}

      {/* Benchmark Samples Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {BENCHMARK_SAMPLES.map((sample) => {
          const isBusy = runningId === sample.id;
          return (
            <div
              key={sample.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-slate-500">{sample.domain}</div>
                    <h2 className="text-base font-semibold text-slate-900">{sample.title}</h2>
                  </div>
                  <span className="text-xs font-medium text-slate-700 whitespace-nowrap">
                    {sample.selectedTestTypes.join(' · ')}
                  </span>
                </div>

                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 whitespace-pre-line leading-relaxed">
                  {sample.requirementText}
                </p>

                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-slate-800">
                    Yakalanması Beklenen Kasıtlı Eksikler ({sample.expectations.expectedGapKeywords.length})
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 list-disc list-inside">
                    {sample.expectations.expectedGapKeywords.map((g) => (
                      <li key={g.label}>{g.label}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={Boolean(runningId)}
                  onClick={() => void runRealAiBenchmark(sample)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                >
                  {isBusy ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Gerçek AI ile Ölç
                </button>
                <button
                  type="button"
                  disabled={Boolean(runningId)}
                  onClick={() => void runDemoBenchmark(sample)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <FlaskConical className="w-3.5 h-3.5 text-amber-600" />
                  Demo Önizleme (Simüle)
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Real AI Evaluation Results Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Gerçek AI Değerlendirme Sonuçları (Yalnızca Canlı Model Çıktıları)
            </h2>
            <p className="text-xs text-slate-500">
              Senaryo Kalite Puanı (100 üzerinden) ile Eksik Yakalama Oranı (%) ayrı raporlanır; Demo
              Modu çıktıları bu tabloya dahil edilmez.
            </p>
          </div>
          <span className="text-xs text-slate-600 tabular-nums shrink-0">
            {realResults.length} ölçüm
          </span>
        </div>

        {realResults.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Henüz gerçek Gemini modeliyle çalıştırılmış bir benchmark ölçümü bulunmuyor. Geçerli API
            anahtarı ve erişilebilir bir modelle &ldquo;Gerçek AI ile Ölç&rdquo; butonunu
            kullanabilirsiniz.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Senaryo Seti</th>
                  <th className="py-3 px-4">Model</th>
                  <th className="py-3 px-4 text-right">Senaryo Kalitesi</th>
                  <th className="py-3 px-4 text-right">Kategori Kapsamı</th>
                  <th className="py-3 px-4 text-right">Eksik Yakalama (Ayrı)</th>
                  <th className="py-3 px-4">Beklenen Eksik Detayı</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {realResults.map((res) => {
                  const detailMap = new Map(
                    (res.gapMatchDetails ?? []).map((d) => [d.label, d]),
                  );
                  return (
                    <tr key={`${res.benchmarkId}-${res.analyzedAt}`}>
                      <td className="py-3.5 px-4 font-medium text-slate-900">
                        <div>{res.benchmarkTitle}</div>
                        <div className="text-[10px] font-normal text-slate-500 tabular-nums">
                          {new Date(res.analyzedAt).toLocaleString('tr-TR')}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-600">{res.modelUsed}</td>
                      <td className="py-3.5 px-4 text-right font-semibold tabular-nums">
                        {res.qualityScore}/100
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums">
                        %{res.categoryCoveragePct}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold tabular-nums">
                        %{res.gapRecallPct}
                      </td>
                      <td className="py-3.5 px-4 space-y-1">
                        {res.matchedGaps.map((g) => {
                          const meta = detailMap.get(g);
                          const sourceNote =
                            meta?.matchedIn === 'clarificationPoints'
                              ? ' (Netleştirme Noktalarında)'
                              : meta?.matchedIn === 'both'
                                ? ' (Eksik + Netleştirme)'
                                : '';
                          return (
                            <div key={g} className="flex items-start gap-1.5 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                {g}
                                {sourceNote && (
                                  <span className="text-[10px] text-emerald-600">{sourceNote}</span>
                                )}
                              </span>
                            </div>
                          );
                        })}
                        {res.missedGaps.map((g) => (
                          <div key={g} className="flex items-start gap-1.5 text-red-700">
                            <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{g}</span>
                          </div>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Variance Visibility Across Repeated Runs */}
      {varianceEntries.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Tekrarlanan Ölçümlerde Eksik Yakalama Fark Analizi
              </h2>
              <p className="text-xs text-slate-500">
                Aynı gereksinim seti birden fazla kez çalıştırıldığında eksik yakalama sonucunun
                neden değiştiği aşağıda gösterilir.
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            {varianceEntries.map((entry) => (
              <div key={entry.key} className="px-6 py-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{entry.benchmarkTitle}</span>
                  <span className="font-mono text-slate-700 tabular-nums">
                    {entry.prevRunLabel}: %{entry.prevRecall} → {entry.currRunLabel}: %
                    {entry.currRecall} (
                    {entry.delta > 0
                      ? `+${entry.delta} puan`
                      : entry.delta < 0
                        ? `${entry.delta} puan`
                        : 'Değişim yok'}
                    )
                  </span>
                </div>
                <ul className="list-disc list-inside space-y-0.5 text-slate-600">
                  {entry.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Simulated Demo Results Table (Explicitly Separate) */}
      {demoResults.length > 0 && (
        <section className="bg-white border border-amber-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-amber-200 bg-amber-50/50 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-amber-950">
                Örnek / Simüle Edilmiş Demo Önizleme Kayıtları
              </h2>
              <p className="text-xs text-amber-800">
                Bu kayıtlar yalnızca arayüz akışını test etmek içindir; gerçek AI performans
                ölçümüne dahil edilmez.
              </p>
            </div>
            <span className="text-xs text-amber-900 tabular-nums">{demoResults.length} örnek</span>
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            {demoResults.slice(0, 4).map((res) => (
              <div
                key={`${res.benchmarkId}-${res.analyzedAt}`}
                className="px-6 py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <Play className="w-3.5 h-3.5 text-amber-600" />
                  <span className="font-medium text-slate-900">{res.benchmarkTitle}</span>
                  <span className="text-amber-700 font-medium">
                    · Örnek / Simüle Edilmiş Sonuç
                  </span>
                </div>
                <div className="text-slate-600 tabular-nums">
                  Örnek Yapı Puanı: {res.qualityScore}/100 · Eksik Yakalama: %{res.gapRecallPct} ·{' '}
                  {res.totalGeneratedCases} senaryo
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
