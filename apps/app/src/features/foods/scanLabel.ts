import { requireOptionalNativeModule } from 'expo';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { parseNutritionLabel, type LabelReading } from './nutritionLabel';

/**
 * H21 em beta (ADR-027): no primeiro teste num celular a leitura falhou com fotos reais.
 * Enquanto for false, o botão aparece desativado com o aviso de beta.
 */
export const SCAN_READY = false;

export type ScanResult =
  | { status: 'read'; reading: LabelReading }
  | { status: 'failed' }
  | { status: 'denied' }
  | { status: 'cancelled' };

export interface ScanDeps {
  requestCamera: () => Promise<boolean>;
  /** Tira a foto; null se a pessoa desistiu. */
  takePhoto: () => Promise<string | null>;
  /** Texto reconhecido no aparelho; null se o leitor não existe aqui (web, Expo Go). */
  extractText: (uri: string) => Promise<string[] | null>;
  discard: (uri: string) => void;
}

/** Módulo nativo do pacote expo-text-extractor (ML Kit no Android, Vision no iOS). */
interface TextExtractorModule {
  isSupported: boolean;
  extractTextFromImage: (path: string) => Promise<string[]>;
}

/**
 * Lê o texto no próprio aparelho. No Expo Go e na web o módulo nativo não existe (null), por
 * isso não se importa o pacote direto: a importação dele quebraria a tela.
 */
async function extractOnDevice(uri: string): Promise<string[] | null> {
  const extractor = requireOptionalNativeModule<TextExtractorModule>('ExpoTextExtractor');
  if (!extractor?.isSupported) return null;
  try {
    return await extractor.extractTextFromImage(uri.replace('file://', ''));
  } catch {
    return null;
  }
}

export const deviceScanDeps: ScanDeps = {
  requestCamera: async () => (await ImagePicker.requestCameraPermissionsAsync()).granted,
  takePhoto: async () => {
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    return result.canceled ? null : (result.assets[0]?.uri ?? null);
  },
  extractText: extractOnDevice,
  discard: (uri) => {
    try {
      new File(uri).delete();
    } catch {
      // A foto fica no cache do app, que o sistema limpa sozinho.
    }
  },
};

/**
 * Foto da tabela nutricional (H21): lê o texto no aparelho e apaga a foto em seguida. Nada é
 * enviado nem guardado.
 */
export async function scanNutritionLabel(deps: ScanDeps = deviceScanDeps): Promise<ScanResult> {
  if (!(await deps.requestCamera())) return { status: 'denied' };
  const uri = await deps.takePhoto();
  if (!uri) return { status: 'cancelled' };
  try {
    const text = await deps.extractText(uri);
    const reading = text ? parseNutritionLabel(text) : null;
    return reading ? { status: 'read', reading } : { status: 'failed' };
  } catch {
    return { status: 'failed' };
  } finally {
    deps.discard(uri);
  }
}
