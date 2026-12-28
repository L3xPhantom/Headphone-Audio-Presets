import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioEngine } from '../contracts.ts';
import { I18nProvider } from '../i18n/I18nProvider.tsx';
import { createPresetStore, encodeShareFragment, BUILT_IN_PRESETS } from '../presets/index.ts';
import { TEST_IDS } from '../testIds.ts';
import { App } from './App.tsx';
import { isAudioFile } from './player/usePlayer.ts';
import { ServicesContext, type Services } from './services.ts';

function fakeEngine(): AudioEngine {
  return {
    sampleRate: 48000,
    spectrumBinCount: 8,
    connect: vi.fn(),
    resume: vi.fn(async () => {}),
    setSettings: vi.fn(),
    setBypass: vi.fn(),
    setVolume: vi.fn(),
    readSpectrum: vi.fn(),
    readMeter: vi.fn(() => ({ left: 0, right: 0, clipped: false })),
    dispose: vi.fn(async () => {}),
  };
}

function setup(overrides: Partial<Services> = {}) {
  const engine = fakeEngine();
  const services: Services = {
    createEngine: vi.fn(() => engine),
    isAudioSupported: () => true,
    createDemoTrack: async () => new File(['x'], 'demo.wav', { type: 'audio/wav' }),
    store: createPresetStore(localStorage),
    loadSession: () => null,
    saveSession: vi.fn(),
    canPersist: () => true,
    ...overrides,
  };
  render(
    <ServicesContext.Provider value={services}>
      <I18nProvider initial="en">
        <App />
      </I18nProvider>
    </ServicesContext.Provider>,
  );
  return { engine, services, user: userEvent.setup() };
}

const byId = <T extends HTMLElement = HTMLElement>(id: string) => screen.getByTestId(id) as T;
const range = (id: string) => byId<HTMLInputElement>(id);
const builtIn = BUILT_IN_PRESETS[1]!;

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  URL.createObjectURL = vi.fn(() => 'blob:test');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {});
});

describe('editing', () => {
  it('applies a preset, marks it modified and undoes a reset', async () => {
    const { user } = setup();
    await user.click(byId(TEST_IDS.preset(builtIn.id)));
    expect(byId(TEST_IDS.preset(builtIn.id)).getAttribute('aria-pressed')).toBe('true');
    fireEvent.change(range(TEST_IDS.bandSlider(0)), { target: { value: '7' } });
    expect(byId(TEST_IDS.currentPreset).dataset.modified).toBe('true');
    expect(range(TEST_IDS.bandSlider(0)).getAttribute('aria-valuetext')).toBe('+7.0 dB');

    await user.click(byId(TEST_IDS.resetButton));
    expect(range(TEST_IDS.bandSlider(0)).value).toBe('0');
    await user.click(byId(TEST_IDS.toastAction));
    expect(range(TEST_IDS.bandSlider(0)).value).toBe('7');
  });

  it('keeps A and B apart', async () => {
    const { user } = setup();
    fireEvent.change(range(TEST_IDS.toneSlider('bass')), { target: { value: '4' } });
    await user.click(byId(TEST_IDS.slotButton('B')));
    expect(range(TEST_IDS.toneSlider('bass')).value).toBe('0');
    await user.click(byId(TEST_IDS.slotButton('A')));
    await user.click(byId(TEST_IDS.copySlotButton));
    await user.click(byId(TEST_IDS.slotButton('B')));
    expect(range(TEST_IDS.toneSlider('bass')).value).toBe('4');
  });

  it('suggests a preamp when the predicted peak is above 0 dB', async () => {
    const { user } = setup();
    fireEvent.change(range(TEST_IDS.bandSlider(3)), { target: { value: '9' } });
    expect(Number(byId(TEST_IDS.peakGain).dataset.db)).toBeGreaterThan(0);
    await user.click(byId(TEST_IDS.autoPreampButton));
    expect(Number(byId(TEST_IDS.peakGain).dataset.db)).toBeLessThanOrEqual(0);
  });
});

describe('custom presets', () => {
  it('saves, renames with the keyboard, deletes and restores', async () => {
    const { user, services } = setup();
    expect(byId(TEST_IDS.customPresetsEmpty)).toBeTruthy();
    await user.type(byId(TEST_IDS.presetNameInput), 'Mine{Enter}');
    expect(byId(TEST_IDS.currentPreset).textContent).toBe('Mine');

    await user.click(byId(TEST_IDS.renamePresetButton));
    await user.type(byId(TEST_IDS.renamePresetInput), 'Other{Escape}');
    expect(services.store.list()[0]!.name).toBe('Mine');
    await user.click(byId(TEST_IDS.renamePresetButton));
    await user.clear(byId(TEST_IDS.renamePresetInput));
    await user.type(byId(TEST_IDS.renamePresetInput), 'Other{Enter}');
    expect(byId(TEST_IDS.currentPreset).textContent).toBe('Other');
    expect(document.activeElement).toBe(byId(TEST_IDS.renamePresetButton));

    await user.click(byId(TEST_IDS.deletePresetButton));
    expect(services.store.list()).toHaveLength(0);
    await user.click(byId(TEST_IDS.toastAction));
    expect(byId(TEST_IDS.currentPreset).textContent).toBe('Other');
  });
});

describe('import and sharing', () => {
  it('reports a bad import and applies a good one', async () => {
    const { user, services } = setup();
    await user.click(byId(TEST_IDS.importButton));
    await user.click(byId(TEST_IDS.importSubmit));
    expect(byId(TEST_IDS.importError).textContent).toBeTruthy();
    fireEvent.change(byId(TEST_IDS.importText), {
      target: { value: 'Preamp: -6.2 dB\nFilter 1: ON PK Fc 105 Hz Gain 4.5 dB Q 0.70' },
    });
    await user.click(byId(TEST_IDS.importSubmit));
    expect(screen.queryByTestId(TEST_IDS.importDialog)).toBeNull();
    expect(services.store.list()).toHaveLength(1);
    expect(range(TEST_IDS.preampSlider).value).toBe('-6.2');
    expect(byId(TEST_IDS.filtersList)).toBeTruthy();
    await user.click(byId(TEST_IDS.toastAction));
    expect(services.store.list()).toHaveLength(0);
    expect(range(TEST_IDS.preampSlider).value).toBe('0');
  });

  it('offers to undo only when a preset replaces unsaved settings', async () => {
    const { user } = setup();
    await user.click(byId(TEST_IDS.preset('warm')));
    await user.click(byId(TEST_IDS.preset('gaming')));
    expect(screen.queryByTestId(TEST_IDS.toastAction)).toBeNull();
    fireEvent.change(byId(TEST_IDS.toneSlider('bass')), { target: { value: '7.5' } });
    await user.click(byId(TEST_IDS.preset('warm')));
    expect(range(TEST_IDS.toneSlider('bass')).value).not.toBe('7.5');
    await user.click(byId(TEST_IDS.toastAction));
    expect(range(TEST_IDS.toneSlider('bass')).value).toBe('7.5');
  });

  it('offers a shared preset without applying it, then clears the address', async () => {
    const draft = { name: 'From a friend', settings: builtIn.settings };
    window.history.replaceState(null, '', `/#${encodeShareFragment(draft).replace(/^#/, '')}`);
    const { user } = setup();
    expect(byId(TEST_IDS.sharedBanner).textContent).toContain('From a friend');
    expect(range(TEST_IDS.toneSlider('bass')).value).toBe('0');
    await user.click(byId(TEST_IDS.sharedApply));
    expect(screen.queryByTestId(TEST_IDS.sharedBanner)).toBeNull();
    expect(window.location.hash).toBe('');
    expect(range(TEST_IDS.toneSlider('bass')).value).toBe(String(builtIn.settings.tone.bass));
    expect(byId<HTMLInputElement>(TEST_IDS.presetNameInput).value).toBe('From a friend');
  });

  it('shows a selectable link when the clipboard is refused', async () => {
    const { user } = setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    await user.click(byId(TEST_IDS.shareButton));
    expect(byId<HTMLInputElement>(TEST_IDS.shareUrl).value).toContain('#');
  });
});

describe('player', () => {
  it('creates the engine only on a gesture and rejects a non-audio file', async () => {
    const { user, services, engine } = setup();
    expect(services.createEngine).not.toHaveBeenCalled();
    fireEvent.change(byId(TEST_IDS.fileInput), { target: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] } });
    expect(byId(TEST_IDS.playerError).textContent).toBeTruthy();
    await act(() => user.click(byId(TEST_IDS.demoButton)));
    expect(services.createEngine).toHaveBeenCalledTimes(1);
    expect(engine.resume).toHaveBeenCalled();
    expect(byId(TEST_IDS.trackName).textContent).toContain('Demo loop');
  });

  it('keeps editing and export without Web Audio', () => {
    setup({ isAudioSupported: () => false });
    expect(byId(TEST_IDS.playerError).textContent).toBeTruthy();
    expect(byId<HTMLButtonElement>(TEST_IDS.exportApoButton).disabled).toBe(false);
    expect(range(TEST_IDS.bandSlider(0)).disabled).toBe(false);
  });

  it('recognises audio by type or extension', () => {
    expect(isAudioFile(new File([], 'a.mp3'))).toBe(true);
    expect(isAudioFile(new File([], 'a.bin', { type: 'audio/x-test' }))).toBe(true);
    expect(isAudioFile(new File([], 'a.png', { type: 'image/png' }))).toBe(false);
  });
});
