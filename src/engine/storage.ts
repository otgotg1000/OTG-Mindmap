import {
  CanvasPattern,
  CustomTemplate,
  LayoutDensity,
  MapSnapshot,
  MindMapDocument,
  StylePreset,
  ThemeMode,
} from '../types/mindmap';
import { createSampleWelcomeMap } from './sampleMap';

const DB_NAME = 'otg_mindmap_db';
const DB_VERSION = 4;
const STORE_MAPS = 'maps';
const STORE_SNAPSHOTS = 'snapshots';
const STORE_TEMPLATES = 'templates';
const STORE_AUDIO = 'audio_blobs';
const PREFS_KEY = 'otg_mindmap_prefs_v1';
const PRESETS_KEY = 'otg_mindmap_style_presets_v1';
const FALLBACK_MAPS_KEY = 'otg_mindmap_maps_fallback_v1';
const FALLBACK_SNAPSHOTS_KEY = 'otg_mindmap_snapshots_fallback_v1';
const FALLBACK_TEMPLATES_KEY = 'otg_mindmap_templates_fallback_v1';
const FALLBACK_AUDIO_PREFIX = 'otg_mindmap_audio_';

const VALID_THEMES: ThemeMode[] = [
  'dark',
  'light',
  'warm-paper',
  'ocean',
  'cotton-candy',
  'cyberpunk-volt',
];

const VALID_DENSITIES: LayoutDensity[] = ['compact', 'normal', 'spacious'];
const VALID_PATTERNS: CanvasPattern[] = ['dots', 'grid', 'blank'];

export interface UserPreferences {
  theme: ThemeMode;
  density: LayoutDensity;
  canvasPattern: CanvasPattern;
  activeMapId: string;
  minimapCollapsed: boolean;
}

const DEFAULT_PREFS: UserPreferences = {
  theme: 'dark',
  density: 'normal',
  canvasPattern: 'dots',
  activeMapId: 'map_welcome_guide',
  minimapCollapsed: false,
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      theme: VALID_THEMES.includes(parsed.theme as ThemeMode)
        ? (parsed.theme as ThemeMode)
        : 'dark',
      density: VALID_DENSITIES.includes(parsed.density as LayoutDensity)
        ? (parsed.density as LayoutDensity)
        : 'normal',
      canvasPattern: VALID_PATTERNS.includes(parsed.canvasPattern as CanvasPattern)
        ? (parsed.canvasPattern as CanvasPattern)
        : 'dots',
      activeMapId:
        typeof parsed.activeMapId === 'string' && parsed.activeMapId
          ? parsed.activeMapId
          : DEFAULT_PREFS.activeMapId,
      minimapCollapsed: Boolean(parsed.minimapCollapsed),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePreferences(patch: Partial<UserPreferences>): UserPreferences {
  const next = { ...loadPreferences(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors for prefs
  }
  return next;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MAPS)) {
        db.createObjectStore(STORE_MAPS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        const snapStore = db.createObjectStore(STORE_SNAPSHOTS, {
          keyPath: 'id',
        });
        snapStore.createIndex('by_map', 'mapId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_TEMPLATES)) {
        db.createObjectStore(STORE_TEMPLATES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO)) {
        db.createObjectStore(STORE_AUDIO);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

function readFallbackMaps(): MindMapDocument[] {
  try {
    const raw = localStorage.getItem(FALLBACK_MAPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallbackMaps(maps: MindMapDocument[]): void {
  try {
    localStorage.setItem(FALLBACK_MAPS_KEY, JSON.stringify(maps));
  } catch {
    // Ignore quota errors
  }
}

function readFallbackSnapshots(): MapSnapshot[] {
  try {
    const raw = localStorage.getItem(FALLBACK_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallbackSnapshots(snapshots: MapSnapshot[]): void {
  try {
    localStorage.setItem(FALLBACK_SNAPSHOTS_KEY, JSON.stringify(snapshots));
  } catch {
    // Ignore quota errors
  }
}

export async function getAllMaps(): Promise<MindMapDocument[]> {
  try {
    const db = await openDB();
    const list = await new Promise<MindMapDocument[]>((resolve, reject) => {
      const tx = db.transaction(STORE_MAPS, 'readonly');
      const store = tx.objectStore(STORE_MAPS);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as MindMapDocument[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (list.length === 0) {
      const sample = createSampleWelcomeMap();
      await saveMap(sample);
      return [sample];
    }
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    const fallback = readFallbackMaps();
    if (fallback.length === 0) {
      const sample = createSampleWelcomeMap();
      writeFallbackMaps([sample]);
      return [sample];
    }
    return fallback.sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export async function saveMap(doc: MindMapDocument): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MAPS, 'readwrite');
      tx.objectStore(STORE_MAPS).put(doc);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const maps = readFallbackMaps();
    const idx = maps.findIndex((m) => m.id === doc.id);
    if (idx >= 0) maps[idx] = doc;
    else maps.push(doc);
    writeFallbackMaps(maps);
  }
}

export async function deleteMapFromStorage(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MAPS, 'readwrite');
      tx.objectStore(STORE_MAPS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    const maps = readFallbackMaps().filter((m) => m.id !== id);
    writeFallbackMaps(maps);
  }
}

export async function getMapSnapshots(mapId: string): Promise<MapSnapshot[]> {
  try {
    const db = await openDB();
    const list = await new Promise<MapSnapshot[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const store = tx.objectStore(STORE_SNAPSHOTS);
      const index = store.index('by_map');
      const req = index.getAll(mapId);
      req.onsuccess = () => resolve((req.result as MapSnapshot[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return readFallbackSnapshots()
      .filter((s) => s.mapId === mapId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function saveMapSnapshot(
  snapshot: MapSnapshot,
  maxPerMap = 25
): Promise<MapSnapshot[]> {
  try {
    const existing = await getMapSnapshots(snapshot.mapId);
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      const store = tx.objectStore(STORE_SNAPSHOTS);
      store.put(snapshot);
      // Trim oldest snapshots if exceeding cap
      if (existing.length >= maxPerMap) {
        for (const old of existing.slice(maxPerMap - 1)) {
          if (old.id !== snapshot.id) {
            store.delete(old.id);
          }
        }
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return await getMapSnapshots(snapshot.mapId);
  } catch {
    const all = readFallbackSnapshots();
    const others = all.filter((s) => s.mapId !== snapshot.mapId);
    const forMap = [
      snapshot,
      ...all.filter((s) => s.mapId === snapshot.mapId && s.id !== snapshot.id),
    ]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, maxPerMap);
    writeFallbackSnapshots([...others, ...forMap]);
    return forMap;
  }
}

export async function deleteMapSnapshot(
  snapshotId: string,
  mapId: string
): Promise<MapSnapshot[]> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
      tx.objectStore(STORE_SNAPSHOTS).delete(snapshotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return await getMapSnapshots(mapId);
  } catch {
    const next = readFallbackSnapshots().filter((s) => s.id !== snapshotId);
    writeFallbackSnapshots(next);
    return next
      .filter((s) => s.mapId === mapId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }
}

function readFallbackTemplates(): CustomTemplate[] {
  try {
    const raw = localStorage.getItem(FALLBACK_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeFallbackTemplates(templates: CustomTemplate[]): void {
  try {
    localStorage.setItem(FALLBACK_TEMPLATES_KEY, JSON.stringify(templates));
  } catch {
    // Ignore storage quota errors
  }
}

export async function getCustomTemplates(): Promise<CustomTemplate[]> {
  try {
    const db = await openDB();
    const list = await new Promise<CustomTemplate[]>((resolve, reject) => {
      const tx = db.transaction(STORE_TEMPLATES, 'readonly');
      const req = tx.objectStore(STORE_TEMPLATES).getAll();
      req.onsuccess = () => resolve((req.result as CustomTemplate[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return list.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return readFallbackTemplates().sort((a, b) => b.createdAt - a.createdAt);
  }
}

export async function saveCustomTemplate(
  tpl: CustomTemplate
): Promise<CustomTemplate[]> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TEMPLATES, 'readwrite');
      tx.objectStore(STORE_TEMPLATES).put(tpl);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return await getCustomTemplates();
  } catch {
    const list = readFallbackTemplates().filter((t) => t.id !== tpl.id);
    const next = [tpl, ...list].sort((a, b) => b.createdAt - a.createdAt);
    writeFallbackTemplates(next);
    return next;
  }
}

export async function deleteCustomTemplate(
  id: string
): Promise<CustomTemplate[]> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_TEMPLATES, 'readwrite');
      tx.objectStore(STORE_TEMPLATES).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
    return await getCustomTemplates();
  } catch {
    const next = readFallbackTemplates()
      .filter((t) => t.id !== id)
      .sort((a, b) => b.createdAt - a.createdAt);
    writeFallbackTemplates(next);
    return next;
  }
}

export async function saveAudioBlob(id: string, blob: Blob): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      tx.objectStore(STORE_AUDIO).put(blob, id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Audio read failed'));
        reader.readAsDataURL(blob);
      });
      localStorage.setItem(`${FALLBACK_AUDIO_PREFIX}${id}`, dataUrl);
    } catch {
      // Ignore quota errors
    }
  }
}

export async function getAudioBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDB();
    const result = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readonly');
      const req = tx.objectStore(STORE_AUDIO).get(id);
      req.onsuccess = () => resolve((req.result as Blob | undefined) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (result) return result;
  } catch {
    // Fall through to localStorage fallback
  }
  try {
    const dataUrl = localStorage.getItem(`${FALLBACK_AUDIO_PREFIX}${id}`);
    if (!dataUrl) return null;
    const res = await fetch(dataUrl);
    return await res.blob();
  } catch {
    return null;
  }
}

export async function deleteAudioBlob(id: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_AUDIO, 'readwrite');
      tx.objectStore(STORE_AUDIO).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
  try {
    localStorage.removeItem(`${FALLBACK_AUDIO_PREFIX}${id}`);
  } catch {
    // Ignore
  }
}

export const BUILTIN_STYLE_PRESETS: StylePreset[] = [
  {
    id: 'preset_focus_pill',
    name: 'Focus Pill',
    shape: 'pill',
    fontSize: 'lg',
    variant: 'outline',
    color: '#38BDF8',
    isBuiltIn: true,
    createdAt: 1,
  },
  {
    id: 'preset_soft_note',
    name: 'Soft Tint',
    shape: 'rect',
    fontSize: 'md',
    variant: 'outline',
    color: '#34D399',
    isBuiltIn: true,
    createdAt: 2,
  },
  {
    id: 'preset_alert_box',
    name: 'Alert Callout',
    shape: 'rect',
    fontSize: 'md',
    variant: 'filled',
    color: '#FB7185',
    isBuiltIn: true,
    createdAt: 3,
  },
  {
    id: 'preset_minimal_line',
    name: 'Minimal Line',
    shape: 'underline',
    fontSize: 'sm',
    variant: 'filled',
    color: '#A78BFA',
    isBuiltIn: true,
    createdAt: 4,
  },
];

export function loadStylePresets(): StylePreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    const custom: StylePreset[] = raw ? JSON.parse(raw) : [];
    const safeCustom = Array.isArray(custom)
      ? custom.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
      : [];
    return [...safeCustom, ...BUILTIN_STYLE_PRESETS];
  } catch {
    return [...BUILTIN_STYLE_PRESETS];
  }
}

export function saveStylePreset(preset: StylePreset): StylePreset[] {
  const existing = loadStylePresets().filter(
    (p) => !p.isBuiltIn && p.id !== preset.id
  );
  const nextCustom = [{ ...preset, isBuiltIn: false }, ...existing];
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(nextCustom));
  } catch {
    // Ignore storage quota errors
  }
  return [...nextCustom, ...BUILTIN_STYLE_PRESETS];
}

export function deleteStylePreset(presetId: string): StylePreset[] {
  const nextCustom = loadStylePresets().filter(
    (p) => !p.isBuiltIn && p.id !== presetId
  );
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(nextCustom));
  } catch {
    // Ignore
  }
  return [...nextCustom, ...BUILTIN_STYLE_PRESETS];
}


