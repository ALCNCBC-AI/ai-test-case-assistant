import { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FlaskConical,
  History,
  LayoutDashboard,
  Menu,
  Plus,
  X,
} from 'lucide-react';
import type {
  AnalysisRecord,
  BenchmarkComparisonResult,
  ServerHealthInfo,
} from './types/testAssistant.ts';
import { analysisStorage } from './services/storageAdapter.ts';
import { DashboardView } from './components/DashboardView.tsx';
import { NewAnalysisView } from './components/NewAnalysisView.tsx';
import { AnalysisWorkspaceView } from './components/AnalysisWorkspaceView.tsx';
import { HistoryView } from './components/HistoryView.tsx';
import { BenchmarkView } from './components/BenchmarkView.tsx';

type ActiveRoute = 'dashboard' | 'new' | 'workspace' | 'history' | 'benchmark';

export default function App() {
  const [route, setRoute] = useState<ActiveRoute>('dashboard');
  const [analyses, setAnalyses] = useState<AnalysisRecord[]>([]);
  const [benchmarkResults, setBenchmarkResults] = useState<BenchmarkComparisonResult[]>([]);
  const [activeAnalysisId, setActiveAnalysisId] = useState<string | null>(null);
  const [healthInfo, setHealthInfo] = useState<ServerHealthInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let mounted = true;

    async function bootstrap() {
      try {
        const [storedAnalyses, storedBenchmarks, healthRes] = await Promise.all([
          analysisStorage.listAnalyses(),
          analysisStorage.listBenchmarkResults(),
          fetch('/api/health').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);

        if (!mounted) return;
        setAnalyses(storedAnalyses);
        setBenchmarkResults(storedBenchmarks);
        if (healthRes) {
          setHealthInfo(healthRes as ServerHealthInfo);
        }
        if (storedAnalyses.length > 0) {
          setActiveAnalysisId(storedAnalyses[0].id);
        }
      } finally {
        if (mounted) {
          setIsLoading(false);
        }
      }
    }

    void bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  const activeAnalysis = analyses.find((item) => item.id === activeAnalysisId) ?? null;

  const handleAnalysisCreated = async (record: AnalysisRecord) => {
    await analysisStorage.saveAnalysis(record);
    const nextList = await analysisStorage.listAnalyses();
    setAnalyses(nextList);
    setActiveAnalysisId(record.id);
    setRoute('workspace');
  };

  const handleUpdateAnalysis = async (updated: AnalysisRecord) => {
    await analysisStorage.saveAnalysis(updated);
    const nextList = await analysisStorage.listAnalyses();
    setAnalyses(nextList);
  };

  const handleDeleteAnalysis = async (id: string) => {
    await analysisStorage.deleteAnalysis(id);
    const nextList = await analysisStorage.listAnalyses();
    setAnalyses(nextList);
    if (activeAnalysisId === id) {
      setActiveAnalysisId(nextList[0]?.id ?? null);
      if (route === 'workspace') {
        setRoute('history');
      }
    }
  };

  const handleClearAll = async () => {
    await analysisStorage.clearAllAnalyses();
    setAnalyses([]);
    setBenchmarkResults([]);
    setActiveAnalysisId(null);
  };

  const handleSaveBenchmarkAnalysis = async (
    record: AnalysisRecord,
    comparison: BenchmarkComparisonResult,
  ) => {
    await Promise.all([
      analysisStorage.saveAnalysis(record),
      analysisStorage.saveBenchmarkResult(comparison),
    ]);
    const [nextAnalyses, nextBenchmarks] = await Promise.all([
      analysisStorage.listAnalyses(),
      analysisStorage.listBenchmarkResults(),
    ]);
    setAnalyses(nextAnalyses);
    setBenchmarkResults(nextBenchmarks);
    setActiveAnalysisId(record.id);
  };

  const navItems: Array<{
    id: ActiveRoute;
    label: string;
    icon: typeof LayoutDashboard;
    disabled?: boolean;
  }> = [
    { id: 'dashboard', label: 'Başarı Paneli', icon: LayoutDashboard },
    { id: 'new', label: 'Yeni Analiz', icon: Plus },
    {
      id: 'workspace',
      label: 'Senaryo Çalışma Alanı',
      icon: FileSpreadsheet,
      disabled: !activeAnalysis,
    },
    { id: 'history', label: 'Analiz Geçmişi', icon: History },
    { id: 'benchmark', label: 'Değerlendirme Seti', icon: FlaskConical },
  ];

  const routeBreadcrumb: Record<ActiveRoute, string> = {
    dashboard: 'Genel Başarı Paneli',
    new: 'Yeni Test Analizi',
    workspace: activeAnalysis ? activeAnalysis.title : 'Senaryo Çalışma Alanı',
    history: 'Analiz Geçmişi',
    benchmark: 'Ölçülebilir Değerlendirme Seti',
  };

  const navigate = (target: ActiveRoute) => {
    setRoute(target);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-16 px-6 border-b border-slate-200 flex items-center">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            AI Test Case Assistant
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white'
                    : item.disabled
                      ? 'text-slate-300 cursor-not-allowed'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-[11px] text-slate-500 space-y-1">
          <div className="font-medium text-slate-700">İlk Sürüm · Yerel Kayıt (IndexedDB)</div>
          <p className="leading-relaxed">
            Kullanıcı hesabı gerekmez. Gerçek şirket ve müşteri verisi girmeyiniz.
          </p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-900 whitespace-nowrap">
                AI Test Case Assistant
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="p-4 space-y-1 flex-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg whitespace-nowrap ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : item.disabled
                          ? 'text-slate-300 cursor-not-allowed'
                          : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Menüyü Aç"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="hidden sm:inline text-slate-400">Çalışma Alanı</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-medium text-slate-900 truncate">
                {routeBreadcrumb[route]}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('new')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Yeni Analiz
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {isLoading ? (
            <div className="space-y-4">
              <div className="h-10 w-64 bg-slate-200 rounded-lg animate-pulse" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 bg-slate-200 rounded-xl animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <>
              {route === 'dashboard' && (
                <DashboardView
                  analyses={analyses}
                  benchmarkResults={benchmarkResults}
                  onStartNewAnalysis={() => navigate('new')}
                  onOpenAnalysis={(id) => {
                    setActiveAnalysisId(id);
                    navigate('workspace');
                  }}
                  onOpenBenchmarks={() => navigate('benchmark')}
                />
              )}

              {route === 'new' && (
                <NewAnalysisView
                  healthInfo={healthInfo}
                  onAnalysisCreated={handleAnalysisCreated}
                />
              )}

              {route === 'workspace' && activeAnalysis && (
                <AnalysisWorkspaceView
                  analysis={activeAnalysis}
                  onUpdateAnalysis={handleUpdateAnalysis}
                />
              )}

              {route === 'history' && (
                <HistoryView
                  analyses={analyses}
                  onOpenAnalysis={(id) => {
                    setActiveAnalysisId(id);
                    navigate('workspace');
                  }}
                  onDeleteAnalysis={handleDeleteAnalysis}
                  onClearAll={handleClearAll}
                  onExportBackup={() => analysisStorage.exportBackupJson()}
                  onImportBackup={async (jsonText) => {
                    const count = await analysisStorage.importBackupJson(jsonText);
                    const nextList = await analysisStorage.listAnalyses();
                    setAnalyses(nextList);
                    return count;
                  }}
                />
              )}

              {route === 'benchmark' && (
                <BenchmarkView
                  healthInfo={healthInfo}
                  benchmarkResults={benchmarkResults}
                  analyses={analyses}
                  onSaveBenchmarkAnalysis={handleSaveBenchmarkAnalysis}
                  onOpenAnalysis={(id) => {
                    setActiveAnalysisId(id);
                    navigate('workspace');
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
