import type {
  AnalysisRecord,
  BenchmarkComparisonResult,
} from '../types/testAssistant.ts';

/**
 * Abstract storage contract so UI components never couple directly to IndexedDB.
 * Future versions can swap this implementation with Firebase Firestore + Auth
 * without changing views or state orchestration.
 */
export interface IAnalysisStorage {
  listAnalyses(): Promise<AnalysisRecord[]>;
  getAnalysis(id: string): Promise<AnalysisRecord | null>;
  saveAnalysis(record: AnalysisRecord): Promise<void>;
  deleteAnalysis(id: string): Promise<void>;
  clearAllAnalyses(): Promise<void>;
  listBenchmarkResults(): Promise<BenchmarkComparisonResult[]>;
  saveBenchmarkResult(result: BenchmarkComparisonResult): Promise<void>;
  exportBackupJson(): Promise<string>;
  importBackupJson(jsonText: string): Promise<number>;
}

const DB_NAME = 'ai_test_case_assistant_db';
const DB_VERSION = 1;
const STORE_ANALYSES = 'analyses';
const STORE_BENCHMARKS = 'benchmarks';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('Tarayıcınız IndexedDB yerel depolamayı desteklemiyor.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_ANALYSES)) {
        const store = db.createObjectStore(STORE_ANALYSES, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BENCHMARKS)) {
        db.createObjectStore(STORE_BENCHMARKS, {
          keyPath: ['benchmarkId', 'analyzedAt'],
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Yerel veri tabanı açılamadı.'));
  });
}

export class IndexedDBStorageAdapter implements IAnalysisStorage {
  async listAnalyses(): Promise<AnalysisRecord[]> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ANALYSES, 'readonly');
      const store = tx.objectStore(STORE_ANALYSES);
      const request = store.getAll();

      request.onsuccess = () => {
        const items = (request.result as AnalysisRecord[]) || [];
        items.sort(
          (a, b) =>
            new Date(b.updatedAt || b.createdAt).getTime() -
            new Date(a.updatedAt || a.createdAt).getTime(),
        );
        resolve(items);
      };
      request.onerror = () =>
        reject(request.error ?? new Error('Analiz geçmişi okunamadı.'));
    });
  }

  async getAnalysis(id: string): Promise<AnalysisRecord | null> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ANALYSES, 'readonly');
      const store = tx.objectStore(STORE_ANALYSES);
      const request = store.get(id);

      request.onsuccess = () =>
        resolve((request.result as AnalysisRecord | undefined) ?? null);
      request.onerror = () =>
        reject(request.error ?? new Error('Analiz kaydı okunamadı.'));
    });
  }

  async saveAnalysis(record: AnalysisRecord): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ANALYSES, 'readwrite');
      const store = tx.objectStore(STORE_ANALYSES);
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Analiz yerel depolamaya kaydedilemedi.'));
    });
  }

  async deleteAnalysis(id: string): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ANALYSES, 'readwrite');
      const store = tx.objectStore(STORE_ANALYSES);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Analiz kaydı silinemedi.'));
    });
  }

  async clearAllAnalyses(): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_ANALYSES, STORE_BENCHMARKS], 'readwrite');
      tx.objectStore(STORE_ANALYSES).clear();
      tx.objectStore(STORE_BENCHMARKS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Yerel kayıtlar temizlenemedi.'));
    });
  }

  async listBenchmarkResults(): Promise<BenchmarkComparisonResult[]> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BENCHMARKS, 'readonly');
      const store = tx.objectStore(STORE_BENCHMARKS);
      const request = store.getAll();
      request.onsuccess = () => {
        const items = (request.result as BenchmarkComparisonResult[]) || [];
        items.sort(
          (a, b) =>
            new Date(b.analyzedAt).getTime() - new Date(a.analyzedAt).getTime(),
        );
        resolve(items);
      };
      request.onerror = () =>
        reject(request.error ?? new Error('Değerlendirme sonuçları okunamadı.'));
    });
  }

  async saveBenchmarkResult(result: BenchmarkComparisonResult): Promise<void> {
    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_BENCHMARKS, 'readwrite');
      tx.objectStore(STORE_BENCHMARKS).put(result);
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Değerlendirme sonucu kaydedilemedi.'));
    });
  }

  async exportBackupJson(): Promise<string> {
    const [analyses, benchmarks] = await Promise.all([
      this.listAnalyses(),
      this.listBenchmarkResults(),
    ]);
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        schemaVersion: 1,
        analyses,
        benchmarks,
      },
      null,
      2,
    );
  }

  async importBackupJson(jsonText: string): Promise<number> {
    const parsed = JSON.parse(jsonText) as {
      analyses?: AnalysisRecord[];
      benchmarks?: BenchmarkComparisonResult[];
    };
    const analyses = Array.isArray(parsed?.analyses) ? parsed.analyses : [];
    const benchmarks = Array.isArray(parsed?.benchmarks) ? parsed.benchmarks : [];

    const db = await openDatabase();
    return new Promise((resolve, reject) => {
      const tx = db.transaction([STORE_ANALYSES, STORE_BENCHMARKS], 'readwrite');
      const analysisStore = tx.objectStore(STORE_ANALYSES);
      const benchmarkStore = tx.objectStore(STORE_BENCHMARKS);

      for (const item of analyses) {
        if (item && typeof item.id === 'string' && Array.isArray(item.testCases)) {
          analysisStore.put(item);
        }
      }
      for (const bm of benchmarks) {
        if (bm && typeof bm.benchmarkId === 'string' && typeof bm.analyzedAt === 'string') {
          benchmarkStore.put(bm);
        }
      }

      tx.oncomplete = () => resolve(analyses.length);
      tx.onerror = () =>
        reject(tx.error ?? new Error('Yedek dosyası içe aktarılamadı.'));
    });
  }
}

export const analysisStorage: IAnalysisStorage = new IndexedDBStorageAdapter();
