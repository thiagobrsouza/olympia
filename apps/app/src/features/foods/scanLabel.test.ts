import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { deviceScanDeps, scanNutritionLabel, type ScanDeps } from './scanLabel';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
}));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
const mockExtractor = { isSupported: true, extractTextFromImage: jest.fn() };
let mockNativeExtractor: typeof mockExtractor | null = mockExtractor;
jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'ExpoTextExtractor' ? mockNativeExtractor : null,
}));

const LABEL = ['Porção: 30 g', '100 g 30 g %VD', 'Valor energético (kcal) 380 114 6'];

function fakeDeps(overrides: Partial<ScanDeps> = {}): ScanDeps & { discarded: string[] } {
  const discarded: string[] = [];
  return {
    requestCamera: async () => true,
    takePhoto: async () => 'file:///cache/foto.jpg',
    extractText: async () => LABEL,
    discard: (uri) => discarded.push(uri),
    discarded,
    ...overrides,
  };
}

describe('foto da tabela nutricional (H21)', () => {
  it('lê a tabela e apaga a foto', async () => {
    const deps = fakeDeps();
    await expect(scanNutritionLabel(deps)).resolves.toEqual({
      status: 'read',
      reading: { unit: 'g', servingSize: 30, kcal100: 380 },
    });
    expect(deps.discarded).toEqual(['file:///cache/foto.jpg']);
  });

  it('sem permissão da câmera, nem abre a câmera', async () => {
    const takePhoto = jest.fn();
    await expect(
      scanNutritionLabel(fakeDeps({ requestCamera: async () => false, takePhoto })),
    ).resolves.toEqual({ status: 'denied' });
    expect(takePhoto).not.toHaveBeenCalled();
  });

  it('desistir da foto não é erro', async () => {
    await expect(scanNutritionLabel(fakeDeps({ takePhoto: async () => null }))).resolves.toEqual({
      status: 'cancelled',
    });
  });

  it.each([
    ['o leitor não existe aqui (Expo Go)', async () => null],
    ['o texto não é uma tabela', async () => ['Ingredientes: farinha']],
    [
      'o leitor quebra',
      async () => {
        throw new Error('ML Kit');
      },
    ],
  ])('falha quando %s, e a foto é apagada mesmo assim', async (_, extractText) => {
    const deps = fakeDeps({ extractText });
    await expect(scanNutritionLabel(deps)).resolves.toEqual({ status: 'failed' });
    expect(deps.discarded).toHaveLength(1);
  });
});

describe('integração com o aparelho', () => {
  beforeEach(() => jest.clearAllMocks());

  it('pede a permissão da câmera', async () => {
    jest.mocked(ImagePicker.requestCameraPermissionsAsync).mockResolvedValue({
      granted: false,
    } as never);
    await expect(deviceScanDeps.requestCamera()).resolves.toBe(false);
  });

  it('tira a foto só de imagem e devolve o endereço', async () => {
    jest.mocked(ImagePicker.launchCameraAsync).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///cache/a.jpg' }],
    } as never);
    await expect(deviceScanDeps.takePhoto()).resolves.toBe('file:///cache/a.jpg');
    expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith(
      expect.objectContaining({ mediaTypes: ['images'] }),
    );
  });

  it('câmera cancelada devolve null', async () => {
    jest.mocked(ImagePicker.launchCameraAsync).mockResolvedValue({
      canceled: true,
      assets: null,
    } as never);
    await expect(deviceScanDeps.takePhoto()).resolves.toBeNull();
  });

  it('lê o texto com o leitor do aparelho (caminho sem "file://")', async () => {
    mockExtractor.extractTextFromImage.mockResolvedValue(LABEL);
    await expect(deviceScanDeps.extractText('file:///cache/a.jpg')).resolves.toEqual(LABEL);
    expect(mockExtractor.extractTextFromImage).toHaveBeenCalledWith('/cache/a.jpg');
  });

  it('se o leitor falhar, devolve null', async () => {
    mockExtractor.extractTextFromImage.mockRejectedValue(new Error('ML Kit'));
    await expect(deviceScanDeps.extractText('file:///cache/a.jpg')).resolves.toBeNull();
  });

  it('sem o módulo nativo (Expo Go, web) ou sem suporte, devolve null', async () => {
    mockNativeExtractor = null;
    await expect(deviceScanDeps.extractText('file:///cache/a.jpg')).resolves.toBeNull();
    mockNativeExtractor = { ...mockExtractor, isSupported: false };
    await expect(deviceScanDeps.extractText('file:///cache/a.jpg')).resolves.toBeNull();
    mockNativeExtractor = mockExtractor;
  });

  it('apaga o arquivo da foto e não quebra se ele já sumiu', () => {
    const remove = jest.fn();
    jest.mocked(File).mockImplementation(() => ({ delete: remove }) as never);
    deviceScanDeps.discard('file:///cache/a.jpg');
    expect(File).toHaveBeenCalledWith('file:///cache/a.jpg');
    expect(remove).toHaveBeenCalled();

    jest.mocked(File).mockImplementation(() => {
      throw new Error('não existe');
    });
    expect(() => deviceScanDeps.discard('file:///cache/b.jpg')).not.toThrow();
  });
});
