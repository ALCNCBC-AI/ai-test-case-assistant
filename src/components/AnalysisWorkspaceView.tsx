import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  HelpCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AnalysisRecord,
  GroundingType,
  TestCaseItem,
  TestCategory,
  TestPriority,
  TestType,
} from '../types/testAssistant.ts';
import { evaluateTestSuiteQuality } from '../services/qualityEngine.ts';

interface AnalysisWorkspaceViewProps {
  analysis: AnalysisRecord;
  onUpdateAnalysis: (updated: AnalysisRecord) => Promise<void>;
}

export const AnalysisWorkspaceView: React.FC<AnalysisWorkspaceViewProps> = ({
  analysis,
  onUpdateAnalysis,
}) => {
  const [typeFilter, setTypeFilter] = useState<'Tümü' | TestType>('Tümü');
  const [categoryFilter, setCategoryFilter] = useState<'Tümü' | TestCategory>('Tümü');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'approved'>('all');
  const [groundingFilter, setGroundingFilter] = useState<'all' | GroundingType>('all');
  const [editingCase, setEditingCase] = useState<TestCaseItem | null>(null);
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const approvedCount = useMemo(
    () => analysis.testCases.filter((tc) => tc.status === 'approved').length,
    [analysis.testCases],
  );

  const assumptionCount = useMemo(
    () => analysis.testCases.filter((tc) => tc.groundingType === 'assumption_based').length,
    [analysis.testCases],
  );

  const filteredCases = useMemo(() => {
    return analysis.testCases.filter((tc) => {
      if (typeFilter !== 'Tümü' && tc.testType !== typeFilter) return false;
      if (
        categoryFilter !== 'Tümü' &&
        tc.category !== categoryFilter &&
        !(tc.secondaryCategories ?? []).includes(categoryFilter)
      ) {
        return false;
      }
      if (statusFilter !== 'all' && tc.status !== statusFilter) return false;
      const gType = tc.groundingType ?? 'source_based';
      if (groundingFilter !== 'all' && gType !== groundingFilter) return false;
      return true;
    });
  }, [analysis.testCases, typeFilter, categoryFilter, statusFilter, groundingFilter]);

  const persistCases = async (nextCases: TestCaseItem[]) => {
    const sourceText = analysis.requirementTextFull ?? analysis.requirementTextPreview;
    const updatedQuality = evaluateTestSuiteQuality(
      nextCases,
      analysis.selectedTestTypes,
      sourceText,
    );
    await onUpdateAnalysis({
      ...analysis,
      updatedAt: new Date().toISOString(),
      testCases: nextCases,
      quality: updatedQuality,
    });
  };

  const handleToggleApprove = async (id: string) => {
    const nextCases = analysis.testCases.map((tc) =>
      tc.id === id
        ? { ...tc, status: tc.status === 'approved' ? ('draft' as const) : ('approved' as const) }
        : tc,
    );
    await persistCases(nextCases);
  };

  const handleApproveAll = async () => {
    const nextCases = analysis.testCases.map((tc) => ({ ...tc, status: 'approved' as const }));
    await persistCases(nextCases);
  };

  const handleDeleteCase = async (id: string) => {
    const nextCases = analysis.testCases.filter((tc) => tc.id !== id);
    await persistCases(nextCases);
  };

  const handleSaveEditedCase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCase) return;

    const cleanedSecondary = (editingCase.secondaryCategories ?? []).filter(
      (c) => c !== editingCase.category,
    );

    const cleaned: TestCaseItem = {
      ...editingCase,
      id: editingCase.id.trim() || `TS-${String(analysis.testCases.length + 1).padStart(3, '0')}`,
      title: editingCase.title.trim() || 'Başlıksız Senaryo',
      steps: editingCase.steps.map((s) => s.trim()).filter(Boolean),
      secondaryCategories: cleanedSecondary.length > 0 ? cleanedSecondary : undefined,
      groundingType: editingCase.groundingType ?? 'source_based',
      assumptionNote:
        editingCase.groundingType === 'assumption_based'
          ? editingCase.assumptionNote?.trim() ||
            'Varsayım: Eksik gereksinim bilgisi nedeniyle varsayım olarak eklendi.'
          : undefined,
    };

    const nextCases = isAddingNew
      ? [...analysis.testCases, cleaned]
      : analysis.testCases.map((tc) => (tc.id === cleaned.id ? cleaned : tc));

    setEditingCase(null);
    setIsAddingNew(false);
    await persistCases(nextCases);
  };

  const handleOpenNewModal = () => {
    setIsAddingNew(true);
    setEditingCase({
      id: `TS-${String(analysis.testCases.length + 1).padStart(3, '0')}`,
      title: '',
      testType: analysis.selectedTestTypes[0] ?? 'Manuel',
      category: 'Pozitif',
      preconditions: '',
      steps: [''],
      expectedResult: '',
      priority: 'Orta',
      status: 'draft',
      groundingType: 'source_based',
      assumptionNote: '',
    });
  };

  const handleExportExcel = async () => {
    setExportError(null);
    if (approvedCount === 0) {
      setExportError(
        'Excel aktarımı için en az 1 test senaryosunu inceleyip "Onayla" olarak işaretlemelisiniz.',
      );
      return;
    }

    setIsExporting(true);
    try {
      const response = await fetch('/api/export-excel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: analysis.title,
          modeLabel: analysis.modeLabel,
          modelUsed: analysis.modelUsed,
          qualityScore: analysis.quality.totalScore,
          testCases: analysis.testCases,
          requirementGaps: analysis.requirementGaps,
          clarificationPoints: analysis.clarificationPoints ?? [],
        }),
      });

      if (!response.ok) {
        const err = await response.json();
        setExportError(err.error || 'Excel dosyası oluşturulamadı.');
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `onayli-test-senaryolari-${analysis.id.slice(0, 12)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setExportError('Excel indirilirken bağlantı hatası oluştu.');
    } finally {
      setIsExporting(false);
    }
  };

  const clarificationPoints = analysis.clarificationPoints ?? [];

  return (
    <div className="space-y-6">
      {/* Mode & Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={
                  analysis.isSimulated
                    ? 'font-semibold text-amber-700'
                    : 'font-semibold text-emerald-700'
                }
              >
                {analysis.modeLabel}
              </span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="font-mono text-slate-600">{analysis.modelUsed}</span>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="text-slate-500">{analysis.sourceName}</span>
            </div>
            <h1 className="text-xl font-semibold text-slate-900">{analysis.title}</h1>
            <p className="text-sm text-slate-600 max-w-3xl">{analysis.requirementSummary}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenNewModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Senaryo Ekle
            </button>
            <button
              type="button"
              onClick={() => void handleApproveAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              Tümünü Onayla
            </button>
            <button
              type="button"
              disabled={isExporting || approvedCount === 0}
              onClick={() => void handleExportExcel()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              {isExporting
                ? 'Hazırlanıyor...'
                : `Onaylıları Excel'e Aktar (${approvedCount})`}
            </button>
          </div>
        </div>

        {analysis.isSimulated && (
          <div className="px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
            Bu çalışma <strong>Ücretsiz Demo Modu</strong> tarafından üretilmiş bir{' '}
            <strong>Örnek / Simüle Edilmiş Sonuç</strong> kaydıdır. Kaynak gereksinime sadık
            kalınmıştır ve gerçek AI performans ölçümlerine dahil edilmez.
          </div>
        )}

        {exportError && (
          <div className="px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900">
            {exportError}
          </div>
        )}
      </div>

      {/* Separated Assessment Grid: Test Case Quality vs Requirement Gaps & Clarifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-stretch">
        {/* Test Case Quality Score (100 pt deterministic rubric incl. source fidelity) */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-900">
                  Oluşturulan Test Senaryoları Kalite Puanı
                </h2>
                <p className="text-xs text-slate-500">
                  Yapısal tamlık (25), kapsam (25), adım kalitesi (25) ve kaynağa sadakat (25)
                  kriterlerinin toplamıdır; gereksinim eksiklerinden ayrı hesaplanır.
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="text-3xl font-bold text-slate-900 tabular-nums">
                  {analysis.quality.totalScore}
                  <span className="text-base font-medium text-slate-400"> / 100</span>
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Alt kriter toplamı:{' '}
                  {analysis.quality.criteria.reduce((sum, c) => sum + c.score, 0)} / 100
                </div>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200">
              {analysis.quality.criteria.map((criterion) => {
                const pct = Math.max(
                  0,
                  Math.min(100, Math.round((criterion.score / criterion.maxScore) * 100)),
                );
                const hasDeduction = criterion.score < criterion.maxScore;
                const reasons = criterion.deductionReasons ?? [];
                return (
                  <div key={criterion.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{criterion.label}</span>
                      <span
                        className={`font-mono tabular-nums ${
                          criterion.score < Math.round(criterion.maxScore * 0.6)
                            ? 'text-amber-700 font-semibold'
                            : 'text-slate-700'
                        }`}
                      >
                        {criterion.score} / {criterion.maxScore}
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          criterion.score < Math.round(criterion.maxScore * 0.6)
                            ? 'bg-amber-500'
                            : 'bg-blue-600'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-600 leading-relaxed">{criterion.details}</p>
                    {hasDeduction && reasons.length > 0 && (
                      <ul className="pl-3 border-l-2 border-amber-300 space-y-0.5 text-[11px] text-amber-900">
                        {reasons.slice(0, 4).map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                        {reasons.length > 4 && (
                          <li className="text-amber-700">
                            +{reasons.length - 4} ek kesinti gerekçesi daha
                          </li>
                        )}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>

            {analysis.quality.ungroundedWarnings &&
              analysis.quality.ungroundedWarnings.length > 0 && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 space-y-1 text-xs text-red-900">
                  <div className="font-semibold">Kaynağa Sadakat Uyarıları</div>
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {analysis.quality.ungroundedWarnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
          </div>
        </section>

        {/* Right Column: Missing Requirements + Dedicated Clarification Points */}
        <div className="space-y-6 flex flex-col">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-slate-900">
                  Gereksinim Eksikleri ve Belirsizlikler
                </h2>
                <p className="text-xs text-slate-500">
                  Kaynak dokümandaki eksik kabul kriterleri (senaryo puanından ayrıdır).
                </p>
              </div>
              <span className="text-xs font-medium text-slate-700 tabular-nums">
                {analysis.requirementGaps.length} bulgu
              </span>
            </div>

            {analysis.requirementGaps.length === 0 ? (
              <p className="text-xs text-slate-500">
                Belirgin bir gereksinim eksikliği tespit edilmedi.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {analysis.requirementGaps.map((gap) => (
                  <div
                    key={gap.id}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">{gap.area}</span>
                      <span
                        className={`font-medium ${
                          gap.severity === 'Kritik'
                            ? 'text-red-700'
                            : gap.severity === 'Orta'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {gap.severity}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{gap.description}</p>
                    <p className="text-[11px] text-slate-600">
                      <strong>Öneri:</strong> {gap.suggestion}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 flex-1">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-blue-600 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Gereksinimden Netleştirilmesi Gereken Noktalar
                </h2>
              </div>
              <span className="text-xs font-medium text-slate-700 tabular-nums">
                {clarificationPoints.length} soru
              </span>
            </div>

            {clarificationPoints.length === 0 ? (
              <p className="text-xs text-slate-500">
                Bu kayıt için ayrıca netleştirme sorusu listelenmedi.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {clarificationPoints.map((point) => (
                  <div
                    key={point.id}
                    className="p-3 rounded-lg border border-slate-200 bg-white space-y-1"
                  >
                    <div className="text-xs font-semibold text-slate-900">{point.topic}</div>
                    <p className="text-xs text-slate-800 leading-relaxed">{point.question}</p>
                    <p className="text-[11px] text-slate-500">{point.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Interactive Test Cases Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <h2 className="font-semibold text-slate-900">Test Senaryoları</h2>
            <span className="text-xs text-slate-500 tabular-nums">
              {approvedCount} onaylı / {analysis.testCases.length} toplam · {assumptionCount}{' '}
              varsayıma dayalı
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Test Türü Filtresi"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'Tümü' | TestType)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="Tümü">Tüm Türler</option>
              <option value="Manuel">Manuel</option>
              <option value="API">API</option>
              <option value="Entegrasyon">Entegrasyon</option>
            </select>

            <select
              aria-label="Kategori Filtresi"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'Tümü' | TestCategory)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="Tümü">Tüm Kategoriler</option>
              <option value="Pozitif">Pozitif</option>
              <option value="Negatif">Negatif</option>
              <option value="Sınır Değer">Sınır Değer</option>
            </select>

            <select
              aria-label="Dayanak Filtresi"
              value={groundingFilter}
              onChange={(e) => setGroundingFilter(e.target.value as 'all' | GroundingType)}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="all">Tüm Dayanaklar</option>
              <option value="source_based">Kaynağa Dayalı</option>
              <option value="assumption_based">Varsayıma Dayalı</option>
            </select>

            <select
              aria-label="Onay Durumu Filtresi"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'draft' | 'approved')}
              className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-700"
            >
              <option value="all">Tüm Durumlar</option>
              <option value="approved">Onaylandı</option>
              <option value="draft">Taslak (Onay Bekliyor)</option>
            </select>
          </div>
        </div>

        {approvedCount === 0 && analysis.testCases.length > 0 && (
          <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 text-xs text-slate-600">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Kullanıcı onayı olmadan senaryolar kesinleşmez ve Excel dosyasına aktarılmaz.
              Onaylamak istediğiniz satırların yanındaki onay butonunu kullanın.
            </span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">ID</th>
                <th className="py-3 px-4">Senaryo, Dayanak ve Ön Koşul</th>
                <th className="py-3 px-4 whitespace-nowrap">Tür / Kategori</th>
                <th className="py-3 px-4">Test Adımları</th>
                <th className="py-3 px-4">Beklenen Sonuç</th>
                <th className="py-3 px-4 whitespace-nowrap">Öncelik</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Onay ve İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredCases.map((tc) => {
                const isAssumption = tc.groundingType === 'assumption_based';
                return (
                  <tr key={tc.id} className="hover:bg-slate-50/60 align-top">
                    <td className="py-3.5 px-4 font-mono font-medium text-slate-700 whitespace-nowrap">
                      {tc.id}
                    </td>
                    <td className="py-3.5 px-4 space-y-1.5 min-w-[240px]">
                      <div className="text-[11px] font-medium">
                        <span className={isAssumption ? 'text-amber-700' : 'text-emerald-700'}>
                          {isAssumption ? 'Varsayıma Dayalı' : 'Kaynağa Dayalı'}
                        </span>
                      </div>
                      <div className="font-medium text-slate-900">{tc.title}</div>
                      <div className="text-[11px] text-slate-500">
                        <span className="font-medium text-slate-600">Ön Koşul:</span>{' '}
                        {tc.preconditions}
                      </div>
                      {isAssumption && tc.assumptionNote && (
                        <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5 leading-relaxed">
                          {tc.assumptionNote}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap space-y-1">
                      <div className="font-medium text-slate-800">{tc.testType}</div>
                      <div className="text-[11px] text-slate-600">{tc.category}</div>
                      {tc.secondaryCategories && tc.secondaryCategories.length > 0 && (
                        <div className="text-[10px] text-slate-500">
                          + {tc.secondaryCategories.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 min-w-[240px]">
                      <ol className="list-decimal list-inside space-y-1 text-slate-700">
                        {tc.steps.map((step, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {step}
                          </li>
                        ))}
                      </ol>
                    </td>
                    <td className="py-3.5 px-4 min-w-[210px] text-slate-700 leading-relaxed">
                      {tc.expectedResult}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          tc.priority === 'Yüksek'
                            ? 'text-red-700'
                            : tc.priority === 'Orta'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {tc.priority}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleApprove(tc.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium border transition-colors whitespace-nowrap ${
                            tc.status === 'approved'
                              ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          {tc.status === 'approved' ? 'Onaylandı' : 'Onayla'}
                        </button>
                        <button
                          type="button"
                          aria-label="Senaryoyu Düzenle"
                          onClick={() => {
                            setIsAddingNew(false);
                            setEditingCase({
                              ...tc,
                              steps: [...tc.steps],
                              groundingType: tc.groundingType ?? 'source_based',
                              assumptionNote: tc.assumptionNote ?? '',
                            });
                          }}
                          className="p-1.5 text-slate-500 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-100"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Senaryoyu Sil"
                          onClick={() => void handleDeleteCase(tc.id)}
                          className="p-1.5 text-slate-500 hover:text-red-700 border border-slate-200 rounded-md hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit / Add Scenario Modal */}
      {editingCase && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSaveEditedCase(e)}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {isAddingNew ? 'Yeni Test Senaryosu Ekle' : `Senaryoyu Düzenle (${editingCase.id})`}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCase(null)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">ID</label>
                <input
                  type="text"
                  required
                  value={editingCase.id}
                  onChange={(e) => setEditingCase({ ...editingCase, id: e.target.value })}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Test Türü</label>
                <select
                  value={editingCase.testType}
                  onChange={(e) =>
                    setEditingCase({ ...editingCase, testType: e.target.value as TestType })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="Manuel">Manuel</option>
                  <option value="API">API</option>
                  <option value="Entegrasyon">Entegrasyon</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Kategori</label>
                <select
                  value={editingCase.category}
                  onChange={(e) => {
                    const nextCategory = e.target.value as TestCategory;
                    const nextSecondary = (editingCase.secondaryCategories ?? []).filter(
                      (c) => c !== nextCategory,
                    );
                    setEditingCase({
                      ...editingCase,
                      category: nextCategory,
                      secondaryCategories: nextSecondary.length > 0 ? nextSecondary : undefined,
                    });
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="Pozitif">Pozitif</option>
                  <option value="Negatif">Negatif</option>
                  <option value="Sınır Değer">Sınır Değer</option>
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1">
                Ek Kategori Niteliği (İsteğe Bağlı)
              </span>
              <div className="flex flex-wrap gap-4">
                {(['Pozitif', 'Negatif', 'Sınır Değer'] as TestCategory[])
                  .filter((cat) => cat !== editingCase.category)
                  .map((cat) => {
                    const checked = (editingCase.secondaryCategories ?? []).includes(cat);
                    return (
                      <label
                        key={cat}
                        className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const current = editingCase.secondaryCategories ?? [];
                            const updated = e.target.checked
                              ? Array.from(new Set([...current, cat]))
                              : current.filter((c) => c !== cat);
                            setEditingCase({
                              ...editingCase,
                              secondaryCategories: updated.length > 0 ? updated : undefined,
                            });
                          }}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        {cat}
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Başlık</label>
                <input
                  type="text"
                  required
                  value={editingCase.title}
                  onChange={(e) => setEditingCase({ ...editingCase, title: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Öncelik</label>
                <select
                  value={editingCase.priority}
                  onChange={(e) =>
                    setEditingCase({ ...editingCase, priority: e.target.value as TestPriority })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="Yüksek">Yüksek</option>
                  <option value="Orta">Orta</option>
                  <option value="Düşük">Düşük</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Dayanak Türü</label>
                <select
                  value={editingCase.groundingType ?? 'source_based'}
                  onChange={(e) =>
                    setEditingCase({
                      ...editingCase,
                      groundingType: e.target.value as GroundingType,
                    })
                  }
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="source_based">Kaynağa Dayalı</option>
                  <option value="assumption_based">Varsayıma Dayalı</option>
                </select>
              </div>
              {editingCase.groundingType === 'assumption_based' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Varsayım Açıklaması
                  </label>
                  <input
                    type="text"
                    value={editingCase.assumptionNote ?? ''}
                    onChange={(e) =>
                      setEditingCase({ ...editingCase, assumptionNote: e.target.value })
                    }
                    placeholder="Varsayım: ..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ön Koşullar</label>
              <input
                type="text"
                required
                value={editingCase.preconditions}
                onChange={(e) =>
                  setEditingCase({ ...editingCase, preconditions: e.target.value })
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Test Adımları (Her satır bir adım)
              </label>
              <textarea
                rows={4}
                required
                value={editingCase.steps.join('\n')}
                onChange={(e) =>
                  setEditingCase({ ...editingCase, steps: e.target.value.split('\n') })
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Beklenen Sonuç
              </label>
              <textarea
                rows={2}
                required
                value={editingCase.expectedResult}
                onChange={(e) =>
                  setEditingCase({ ...editingCase, expectedResult: e.target.value })
                }
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditingCase(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                İptal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
              >
                Değişiklikleri Kaydet
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
