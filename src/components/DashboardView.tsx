import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FlaskConical,
  Layers,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { AnalysisRecord, BenchmarkComparisonResult } from '../types/testAssistant.ts';

interface DashboardViewProps {
  analyses: AnalysisRecord[];
  benchmarkResults: BenchmarkComparisonResult[];
  onStartNewAnalysis: () => void;
  onOpenAnalysis: (id: string) => void;
  onOpenBenchmarks: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  analyses,
  benchmarkResults,
  onStartNewAnalysis,
  onOpenAnalysis,
  onOpenBenchmarks,
}) => {
  const realAnalyses = analyses.filter((a) => a.executionMode === 'real_ai' && !a.isSimulated);
  const demoAnalyses = analyses.filter((a) => a.executionMode === 'demo_simulated' || a.isSimulated);
  const realBenchmarks = benchmarkResults.filter((b) => b.includedInRealAiMetrics && !b.isSimulated);

  const avgRealScore =
    realAnalyses.length > 0
      ? Math.round(
          realAnalyses.reduce((sum, item) => sum + item.quality.totalScore, 0) /
            realAnalyses.length,
        )
      : null;

  const totalRealCases = realAnalyses.reduce((sum, item) => sum + item.testCases.length, 0);
  const approvedRealCases = realAnalyses.reduce(
    (sum, item) => sum + item.testCases.filter((tc) => tc.status === 'approved').length,
    0,
  );
  const realApprovalRate =
    totalRealCases > 0 ? Math.round((approvedRealCases / totalRealCases) * 100) : null;

  const allCases = analyses.flatMap((a) => a.testCases);
  const typeCounts = {
    Manuel: allCases.filter((tc) => tc.testType === 'Manuel').length,
    API: allCases.filter((tc) => tc.testType === 'API').length,
    Entegrasyon: allCases.filter((tc) => tc.testType === 'Entegrasyon').length,
  };

  const avgRealGapRecall =
    realBenchmarks.length > 0
      ? Math.round(
          realBenchmarks.reduce((sum, b) => sum + b.gapRecallPct, 0) / realBenchmarks.length,
        )
      : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Genel Başarı Paneli
          </h1>
          <p className="max-w-2xl text-sm text-slate-600">
            Gerçek Gemini AI analizleri ile Ücretsiz Demo Modu kayıtları birbirinden ayrı izlenir.
            Tüm veriler bu tarayıcıdaki IndexedDB alanında saklanır.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenBenchmarks}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            Değerlendirme Seti
          </button>
          <button
            type="button"
            onClick={onStartNewAnalysis}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Yeni Analiz Başlat
          </button>
        </div>
      </div>

      {/* Real AI KPI Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Gerçek Gemini AI Performans Özeti
          </h2>
          <span className="text-xs text-slate-500">
            Simüle edilmiş demo sonuçları hariç tutulur
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Gerçek AI Analiz Sayısı</span>
              <Sparkles className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-semibold text-slate-900 tabular-nums">
              {realAnalyses.length}
            </div>
            <p className="text-xs text-slate-500">
              Toplam {totalRealCases} üretilen senaryo
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Ortalama Senaryo Kalitesi</span>
              <FileCheck2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-semibold text-slate-900 tabular-nums">
              {avgRealScore !== null ? `${avgRealScore} / 100` : '—'}
            </div>
            <p className="text-xs text-slate-500">
              Ölçülebilir 4 kriterli rubrik puanı
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Kullanıcı Onay Oranı</span>
              <CheckCircle2 className="w-4 h-4 text-slate-700" />
            </div>
            <div className="text-2xl font-semibold text-slate-900 tabular-nums">
              {realApprovalRate !== null ? `%${realApprovalRate}` : '—'}
            </div>
            <p className="text-xs text-slate-500">
              {approvedRealCases} onaylı / {totalRealCases} toplam senaryo
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Gerçek AI Eksik Yakalama</span>
              <FlaskConical className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-semibold text-slate-900 tabular-nums">
              {avgRealGapRecall !== null ? `%${avgRealGapRecall}` : '—'}
            </div>
            <p className="text-xs text-slate-500">
              {realBenchmarks.length} benchmark koşusu üzerinden
            </p>
          </div>
        </div>
      </section>

      {/* Distribution & Demo Counter */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Test Türlerine Göre Senaryo Dağılımı (Tüm Kayıtlar)
            </h2>
            <span className="text-xs text-slate-500 tabular-nums">
              Toplam {allCases.length} senaryo
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {(['Manuel', 'API', 'Entegrasyon'] as const).map((type) => {
              const count = typeCounts[type];
              const pct = allCases.length > 0 ? Math.round((count / allCases.length) * 100) : 0;
              return (
                <div
                  key={type}
                  className="border border-slate-200 rounded-lg p-4 space-y-2 bg-slate-50/50"
                >
                  <div className="flex items-center justify-between text-xs text-slate-600">
                    <span className="font-medium text-slate-900">{type} Testi</span>
                    <span className="tabular-nums">%{pct}</span>
                  </div>
                  <div className="text-xl font-semibold text-slate-900 tabular-nums">{count}</div>
                  <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 rounded-full transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Layers className="w-4 h-4 text-amber-600" />
              Demo Modu Kayıtları (Ayrı İzlenir)
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Ücretsiz Demo Modu ile oluşturulan kayıtlar açıkça &ldquo;Örnek / Simüle Edilmiş
              Sonuç&rdquo; olarak etiketlenir ve yukarıdaki gerçek AI performans metriklerine dahil
              edilmez.
            </p>
          </div>
          <div className="border-t border-slate-200 pt-4 flex items-baseline justify-between">
            <span className="text-xs text-slate-500">Kayıtlı Demo Çalışması</span>
            <span className="text-xl font-semibold text-slate-900 tabular-nums">
              {demoAnalyses.length}
            </span>
          </div>
        </div>
      </div>

      {/* Recent Analyses */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Son Analiz Çalışmaları</h2>
          <span className="text-xs text-slate-500 tabular-nums">
            Son {Math.min(5, analyses.length)} kayıt
          </span>
        </div>

        {analyses.length === 0 ? (
          <div className="p-10 text-center space-y-4">
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Henüz kayıtlı bir test analiziniz bulunmuyor. Gereksinim metni girerek veya PDF,
              DOCX, XLSX dosyası yükleyerek ilk analizinizi oluşturabilirsiniz.
            </p>
            <button
              type="button"
              onClick={onStartNewAnalysis}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              <Plus className="w-4 h-4" />
              İlk Analizi Oluştur
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {analyses.slice(0, 5).map((item) => {
              const approvedCount = item.testCases.filter((tc) => tc.status === 'approved').length;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenAnalysis(item.id)}
                  className="w-full px-6 py-4 text-left hover:bg-slate-50 transition-colors flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{item.title}</div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span
                        className={
                          item.isSimulated
                            ? 'font-medium text-amber-700'
                            : 'font-medium text-emerald-700'
                        }
                      >
                        {item.modeLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{item.selectedTestTypes.join(', ')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(item.createdAt).toLocaleDateString('tr-TR')}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-5 shrink-0 text-xs text-slate-600 tabular-nums">
                    <span>
                      Kalite: <strong className="text-slate-900">{item.quality.totalScore}/100</strong>
                    </span>
                    <span>
                      Onay: <strong className="text-slate-900">{approvedCount}/{item.testCases.length}</strong>
                    </span>
                    <ArrowRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
