import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FlaskConical,
  Loader2,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  AnalysisRecord,
  ServerHealthInfo,
  TestType,
} from '../types/testAssistant.ts';
import { buildSimulatedDemoAnalysis } from '../data/benchmarkSet.ts';

interface NewAnalysisViewProps {
  healthInfo: ServerHealthInfo | null;
  onAnalysisCreated: (record: AnalysisRecord) => Promise<void>;
}

const ALL_TEST_TYPES: TestType[] = ['Manuel', 'API', 'Entegrasyon'];

export const NewAnalysisView: React.FC<NewAnalysisViewProps> = ({
  healthInfo,
  onAnalysisCreated,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState('');
  const [requirementText, setRequirementText] = useState('');
  const [sourceType, setSourceType] = useState<'text' | 'pdf' | 'docx' | 'xlsx'>('text');
  const [sourceName, setSourceName] = useState('Doğrudan Metin Girişi');
  const [selectedTestTypes, setSelectedTestTypes] = useState<TestType[]>(['Manuel', 'API']);
  const [modelInput, setModelInput] = useState(
    healthInfo?.configuredModel || 'gemini-4-hydrogen',
  );

  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isCheckingModel, setIsCheckingModel] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [modelStatusMsg, setModelStatusMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  const toggleTestType = (type: TestType) => {
    setSelectedTestTypes((prev) => {
      if (prev.includes(type)) {
        return prev.length === 1 ? prev : prev.filter((item) => item !== type);
      }
      return [...prev, type];
    });
  };

  const handleFileUpload = async (file: File) => {
    setErrorMessage(null);
    setIsParsingFile(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/parse-file', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(data.error || 'Dosya okunamadı.');
        return;
      }

      setRequirementText(data.text || '');
      setSourceType(data.sourceType || 'pdf');
      setSourceName(data.fileName || file.name);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.(pdf|docx|xlsx)$/i, ''));
      }
    } catch {
      setErrorMessage('Dosya sunucuya aktarılırken bağlantı hatası oluştu.');
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleCheckModelAccess = async () => {
    setModelStatusMsg(null);
    setIsCheckingModel(true);
    try {
      const response = await fetch('/api/check-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: modelInput.trim() }),
      });
      const data = await response.json();
      setModelStatusMsg({
        ok: Boolean(data.accessible),
        text: data.message || 'Model durumu kontrol edildi.',
      });
    } catch {
      setModelStatusMsg({
        ok: false,
        text: 'Model kontrolü sırasında sunucuya ulaşılamadı.',
      });
    } finally {
      setIsCheckingModel(false);
    }
  };

  const handleRunRealAiAnalysis = async () => {
    setErrorMessage(null);
    if (requirementText.trim().length < 20) {
      setErrorMessage('Lütfen analiz için en az 20 karakterlik gereksinim metni girin.');
      return;
    }

    setIsAnalyzing(true);
    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requirementText,
          testTypes: selectedTestTypes,
          model: modelInput.trim(),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(
          data.error ||
            'Gemini API analizi tamamlanamadı. Ücretli servis etkinleştirilmez; isterseniz Ücretsiz Demo Modu ile devam edebilirsiniz.',
        );
        return;
      }

      const now = new Date().toISOString();
      const record: AnalysisRecord = {
        id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: title.trim() || `Gereksinim Analizi (${new Date().toLocaleDateString('tr-TR')})`,
        createdAt: now,
        updatedAt: now,
        sourceType,
        sourceName,
        language: 'tr',
        selectedTestTypes,
        requirementSummary: data.requirementSummary,
        requirementTextPreview: requirementText.slice(0, 420),
        requirementTextFull: requirementText.trim(),
        executionMode: 'real_ai',
        isSimulated: false,
        modeLabel: 'Gerçek Gemini AI Analizi',
        modelUsed: data.modelUsed || modelInput.trim(),
        quality: data.quality,
        requirementGaps: data.requirementGaps,
        clarificationPoints: data.clarificationPoints || [],
        testCases: data.testCases,
      };

      await onAnalysisCreated(record);
    } catch {
      setErrorMessage('Analiz isteği sırasında ağ hatası oluştu.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRunDemoMode = async () => {
    setErrorMessage(null);
    if (requirementText.trim().length < 20) {
      setErrorMessage(
        'Lütfen Demo Modu analizi için en az 20 karakterlik gereksinim metni girin veya "Örnek Metin Yerleştir" butonunu kullanın.',
      );
      return;
    }

    const record = buildSimulatedDemoAnalysis({
      title:
        title.trim() ||
        'Örnek Gereksinim Analizi (Demo Modu)',
      requirementText: requirementText.trim(),
      selectedTestTypes,
      sourceType,
      sourceName,
    });

    await onAnalysisCreated(record);
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-slate-200 pb-5 space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Yeni Test Analizi Oluştur
        </h1>
        <p className="text-sm text-slate-600">
          Gereksinim metnini yapıştırın veya PDF, DOCX, XLSX dokümanı yükleyin. Test türlerini
          seçip analiz yöntemini belirleyin.
        </p>
      </div>

      {/* Mandatory Privacy & Storage Warnings */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-2 text-xs text-amber-950">
        <div className="flex items-center gap-2 font-semibold text-amber-900">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          Veri Güvenliği, Harici Servis ve İlk Sürüm Sınırları
        </div>
        <ul className="space-y-1 list-disc list-inside text-amber-900">
          <li>
            <strong>Gerçek Veri Yasağı:</strong> Gerçek şirket, müşteri, kişisel veya gizli proje
            verileri girmeyiniz. Yalnızca temsili veya anonim gereksinimler kullanınız.
          </li>
          <li>
            <strong>Harici AI Bildirimi:</strong> Canlı Gemini analizi başlatıldığında metin içeriği
            harici Google Gemini servisine gönderilir. Yüklenen orijinal dosyalar sunucuda veya
            tarayıcıda kalıcı olarak saklanmaz.
          </li>
          <li>
            <strong>Yerel Kayıt:</strong> Analiz sonuçları yalnızca bu tarayıcıdaki IndexedDB
            alanında tutulur; tarayıcı verileri silindiğinde kayıtlar kaybolur.
          </li>
        </ul>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Left: Input & Document Upload */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 lg:col-span-2">
          <div className="space-y-1.5">
            <label htmlFor="analysis-title" className="block text-xs font-medium text-slate-700">
              Analiz Başlığı
            </label>
            <input
              id="analysis-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Üyelik Girişi ve Parola Kuralları Modülü"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          {/* File upload dropzone */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">
                Doküman Yükle (İsteğe Bağlı)
              </span>
              <span className="text-xs text-slate-500">
                Yalnızca .pdf, .docx, .xlsx (en fazla 10 MB)
              </span>
            </div>
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) void handleFileUpload(dropped);
              }}
              className="border border-dashed border-slate-300 rounded-lg p-4 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 shrink-0">
                  {isParsingFile ? (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                </div>
                <div className="text-xs">
                  <div className="font-medium text-slate-900">
                    {isParsingFile
                      ? 'Doküman bellek üzerinde okunuyor...'
                      : sourceType !== 'text'
                        ? `Okunan dosya: ${sourceName}`
                        : 'Dosyayı buraya sürükleyin veya seçin'}
                  </div>
                  <div className="text-slate-500">
                    Metin çıkarılır, orijinal dosya kalıcı olarak kaydedilmez.
                  </div>
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.xlsx"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleFileUpload(file);
                }}
              />
              <button
                type="button"
                disabled={isParsingFile}
                onClick={() => fileInputRef.current?.click()}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                Dosya Seç
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="req-text" className="block text-xs font-medium text-slate-700">
                Gereksinim Metni (Türkçe)
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setTitle((prev) => prev || 'Kullanıcı Girişi (Basit Gereksinim)');
                    setRequirementText(
                      'Kullanıcı e-posta ve şifre ile giriş yapabilmelidir. Hatalı şifre girildiğinde uyarı verilmeli, boş alan bırakıldığında giriş yapılmamalıdır.',
                    );
                    setSourceType('text');
                    setSourceName('Doğrudan Metin Girişi');
                    setErrorMessage(null);
                  }}
                  className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
                >
                  Örnek Metin Yerleştir
                </button>
                <span className="text-xs text-slate-500 tabular-nums">
                  {requirementText.length} karakter
                </span>
              </div>
            </div>
            <textarea
              id="req-text"
              rows={9}
              value={requirementText}
              onChange={(e) => {
                setRequirementText(e.target.value);
                if (sourceType !== 'text' && e.target.value.trim() === '') {
                  setSourceType('text');
                  setSourceName('Doğrudan Metin Girişi');
                }
              }}
              placeholder="Analiz edilecek yazılım gereksinimini veya kullanıcı hikayesini buraya yazın..."
              className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>
        </div>

        {/* Right: Settings & Flexible Gemini Model Controls */}
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-900">
                Kapsanacak Test Türleri
              </span>
              <div className="flex flex-wrap gap-2">
                {ALL_TEST_TYPES.map((type) => {
                  const active = selectedTestTypes.includes(type);
                  return (
                    <button
                      key={type}
                      type="button"
                      onClick={() => toggleTestType(type)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {type}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-slate-200">
              <span className="block text-xs font-semibold text-slate-900">Doküman Dili</span>
              <div className="grid grid-cols-2 gap-2">
                <div className="px-3 py-2 text-xs font-medium text-slate-900 bg-slate-100 border border-slate-300 rounded-lg text-center">
                  Türkçe (Aktif)
                </div>
                <div
                  title="İngilizce doküman analizi sonraki sürümlerde eklenecektir"
                  className="px-3 py-2 text-xs text-slate-400 bg-slate-50 border border-slate-200 rounded-lg text-center cursor-not-allowed"
                >
                  İngilizce (Yakında)
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="space-y-1">
              <label htmlFor="model-input" className="block text-xs font-semibold text-slate-900">
                Esnek Gemini Model Seçimi
              </label>
              <p className="text-xs text-slate-500 leading-relaxed">
                Model adı sabit değildir. Kendi API projenizde ücretsiz erişimi ve kotası açık olan
                modeli girip doğrulayabilirsiniz.
              </p>
            </div>

            <input
              id="model-input"
              type="text"
              value={modelInput}
              onChange={(e) => {
                setModelInput(e.target.value);
                setModelStatusMsg(null);
              }}
              placeholder="Örn: API projenizdeki model kimliği"
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500">Öneriler:</span>
              {(healthInfo?.suggestedModels || ['gemini-4-hydrogen', 'gemini-3.5-flash-lite']).map(
                (m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setModelInput(m);
                      setModelStatusMsg(null);
                    }}
                    className="px-2 py-1 font-mono text-[11px] bg-slate-100 hover:bg-slate-200 text-slate-700 rounded transition-colors"
                  >
                    {m}
                  </button>
                ),
              )}
            </div>

            <button
              type="button"
              disabled={isCheckingModel}
              onClick={() => void handleCheckModelAccess()}
              className="w-full px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 transition-colors flex items-center justify-center gap-2"
            >
              {isCheckingModel ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              API Projesinde Erişimi Kontrol Et
            </button>

            {modelStatusMsg && (
              <div
                className={`p-3 rounded-lg border text-xs leading-relaxed flex items-start gap-2 ${
                  modelStatusMsg.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {modelStatusMsg.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                )}
                <span>{modelStatusMsg.text}</span>
              </div>
            )}
          </div>

          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed">
              {errorMessage}
            </div>
          )}

          {/* Action Buttons: Clear separation between Real AI and Demo Mode */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void handleRunRealAiAnalysis()}
              className="w-full px-4 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
            >
              {isAnalyzing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {isAnalyzing ? 'Gemini AI Analiz Ediyor...' : 'Gerçek Gemini AI ile Analiz Et'}
            </button>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void handleRunDemoMode()}
              className="w-full px-4 py-2.5 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
            >
              <FlaskConical className="w-4 h-4 text-amber-600" />
              Ücretsiz Demo Modu (Simüle Edilmiş)
            </button>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Demo Modu sonuçları &ldquo;Örnek / Simüle Edilmiş Sonuç&rdquo; olarak etiketlenir ve
              gerçek AI performans ölçümlerine dahil edilmez.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
