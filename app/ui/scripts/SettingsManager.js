import { DataCore } from "./DataCore.js";
const DEFAULT_SETTINGS = {
    theme: 'dark',
    editorFontSize: 14
};
class SettingsManager {
    constructor() {
        this.core = DataCore;
    }
    init() {
        this.loadSettingsToUI();
        this.setupEventListeners();
        this.applySettings();
    }
};