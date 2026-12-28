/** data-testid values shared by the UI and the browser tests. */
export const TEST_IDS = {
  languageSelect: 'language-select', // native <select>, values ro | en | es
  fileInput: 'file-input', // <input type="file"> for audio (may be visually hidden)
  dropZone: 'drop-zone',
  demoButton: 'demo-button', // loads the synthesised demo loop
  trackName: 'track-name',
  playButton: 'play-button', // data-playing = playing; the label switches between Play and Pause
  loopButton: 'loop-button', // aria-pressed
  seekSlider: 'seek-slider', // native range, seconds
  volumeSlider: 'volume-slider', // native range, 0..1
  playerError: 'player-error', // role="alert", only present when there is an error
  spectrum: 'spectrum', // <canvas>; its full width is 20 Hz..20 kHz on a log scale; blank when idle
  clipIndicator: 'clip-indicator', // data-clipped="true" | "false"
  eqGraph: 'eq-graph', // <svg>
  eqCurve: 'eq-curve', // <path> of the active total response
  toneSlider: (key: 'bass' | 'voice' | 'treble') => `tone-${key}`, // native range, dB
  bandSlider: (index: number) => `band-${index}`, // native range, dB, index 0..9
  preampSlider: 'preamp-slider', // native range, dB
  autoPreampButton: 'auto-preamp',
  peakGain: 'peak-gain', // data-db = calculated peak gain with a decimal point, e.g. "3.5"
  filtersList: 'filters-list', // extra parametric filters; only present when there are any
  clearFiltersButton: 'clear-filters',
  resetButton: 'reset-button',
  bypassButton: 'bypass-button', // aria-pressed = bypassed
  slotButton: (slot: 'A' | 'B') => `slot-${slot}`, // aria-pressed = active
  copySlotButton: 'copy-slot', // copies the active slot into the other one
  currentPreset: 'current-preset', // name of the active preset; data-modified="true" | "false"
  preset: (id: string) => `preset-${id}`, // button; aria-pressed = applied to the active slot and unchanged since
  customPresetList: 'custom-presets',
  customPresetsEmpty: 'custom-presets-empty',
  presetNameInput: 'preset-name',
  savePresetButton: 'save-preset',
  /* One of each per custom preset card. */
  deletePresetButton: 'delete-preset', // immediate, the toast offers undo
  updatePresetButton: 'update-preset', // overwrites the preset with the current settings
  renamePresetButton: 'rename-preset',
  renamePresetInput: 'rename-preset-input', // Enter saves, Escape cancels
  exportAllButton: 'export-all', // JSON with every custom preset
  shareButton: 'share-button', // copies the link and shows it in shareUrl
  shareUrl: 'share-url', // readonly <input>
  exportJsonButton: 'export-json', // current settings
  exportApoButton: 'export-apo',
  importButton: 'import-button', // opens the import dialog
  importDialog: 'import-dialog', // native <dialog>
  importText: 'import-text', // <textarea>, accepts preset JSON or AutoEQ text
  importFile: 'import-file', // <input type="file">, .json / .txt
  importSubmit: 'import-submit',
  importError: 'import-error', // role="alert"
  sharedBanner: 'shared-banner', // shown when the page opened from a preset link
  sharedApply: 'shared-apply',
  sharedDismiss: 'shared-dismiss',
  toast: 'toast', // role="status"
  toastAction: 'toast-action', // undo
} as const;
