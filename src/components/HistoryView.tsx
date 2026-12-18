import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Download,
  HardDrive,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AnalysisRecord } from '../types/testAssistant.ts';

interface HistoryViewProps {
  analyses: AnalysisRecord[];
  onOpenAnalysis: (id: string) => void;
  onDeleteAnalysis: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onExportBackup: () => Promise<string>;
  onImportBackup: (jsonText: string) => Promise<number>;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  analyses,
  onOpenAnalysis,
  onDeleteAnalysis,
  onClearAll,
  onExportBackup,
  onImportBackup,
}) => {
  const backupFileRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'real_ai' | 'demo_simulated'>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analyses.filter((item) => {
      if (modeFilter === 'real_ai' && (item.isSimulated || item.executionMode !== 'real_ai')) {
        return false;
      }
      if (modeFilter === 'demo_simulated' && !item.isSimulated) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.sourceName.toLowerCase().includes(q) ||
        item.modelUsed.toLowerCase().includes(q)
      );
    });
  }, [analyses, searchQuery, modeFilter]);

  const handleDownloadBackup = async () => {
    const json = await onExportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ai-test-assistant-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    setStatusMessage('Yerel analiz geçmişi JSON yedeği olarak indirildi.');
  };

  const handleRestoreBackup = async (file: File) => {
    try {
      const text = await file.text();
      const count = await onImportBackup(text);
      setStatusMessage(`${count} analiz kaydı yerel depolamaya başarıyla yüklendi.`);
    } catch {
      setStatusMessage('Yedek dosyası okunamadı. Lütfen geçerli bir JSON yedek dosyası seçin.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Analiz Geçmişi
          </h1>
          <p className="text-sm text-slate-600">
            Aynı tarayıcı ve cihaz üzerinden önceki analizlerinize tekrar erişebilir,
            düzenleyebilir veya yedekleyebilirsiniz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleDownloadBackup()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            JSON Yedek Al
          </button>
          <input
            ref={backupFileRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleRestoreBackup(file);
            }}
          />
          <button
            type="button"
            onClick={() => backupFileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            Yedekten Yükle
          </button>
        </div>
      </div>

      {/* Browser-local storage transparency warning */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 text-xs text-slate-600">
          <HardDrive className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-semibold text-slate-900">
              Tarayıcı Yerel Depolama (IndexedDB) Uyarısı
            </div>
            <p className="leading-relaxed">
              İlk sürümde bulut veri tabanı veya kullanıcı hesabı bulunmaz. Kayıtlarınız yalnızca
              bu tarayıcıda tutulur; tarayıcı verilerini temizlerseniz kayıtlar silinir. Orijinal
              PDF/DOCX/XLSX dosyaları kalıcı olarak saklanmaz.
            </p>
          </div>
        </div>

        {analyses.length > 0 && (
          <div className="shrink-0">
            {confirmClearAll ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await onClearAll();
                    setConfirmClearAll(false);
                    setStatusMessage('Tüm yerel analiz geçmişi temizlendi.');
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 whitespace-nowrap"
                >
                  Evet, Tümünü Sil
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
                >
                  Vazgeç
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 whitespace-nowrap"
              >
                Geçmişi Temizle
              </button>
            )}
          </div>
        )}
      </div>

      {statusMessage && (
        <div className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs">
          {statusMessage}
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Başlık, dosya adı veya model ile ara..."
            className="w-full pl-9 pr-3.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(
            [
              { id: 'all', label: 'Tümü' },
              { id: 'real_ai', label: 'Gerçek AI' },
              { id: 'demo_simulated', label: 'Demo (Simüle)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setModeFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                modeFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Arama veya filtre kriterine uyan kayıt bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-4">Analiz Başlığı ve Kaynak</th>
                  <th className="py-3 px-4 whitespace-nowrap">Mod ve Model</th>
                  <th className="py-3 px-4 whitespace-nowrap">Test Türleri</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Senaryo Kalitesi</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Onaylı / Toplam</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Tarih</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filtered.map((item) => {
                  const approvedCount = item.testCases.filter(
                    (tc) => tc.status === 'approved',
                  ).length;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900">{item.title}</div>
                        <div className="text-[11px] text-slate-500">{item.sourceName}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div
                          className={
                            item.isSimulated
                              ? 'font-medium text-amber-700'
                              : 'font-medium text-emerald-700'
                          }
                        >
                          {item.modeLabel}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">{item.modelUsed}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-700">
                        {item.selectedTestTypes.join(', ')}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right font-semibold text-slate-900 tabular-nums">
                        {item.quality.totalScore} / 100
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right text-slate-700 tabular-nums">
                        {approvedCount} / {item.testCases.length}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right text-slate-500 tabular-nums">
                        {new Date(item.createdAt).toLocaleDateString('tr-TR')}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenAnalysis(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                          >
                            Aç
                            <ArrowRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="Kaydı Sil"
                            onClick={() => void onDeleteAnalysis(item.id)}
                            className="p-1.5 text-slate-400 hover:text-red-700 border border-slate-200 rounded-md hover:bg-red-50"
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
        )}
      </div>
    </div>
  );
};
