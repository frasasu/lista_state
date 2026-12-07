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

    /** Retourne toujours un objet de settings complet (fusion avec les valeurs par défaut). */
    getSettings() {
        return {...DEFAULT_SETTINGS, ...(this.core.payload.settings || {}) };
    }

    loadSettingsToUI() {
        const settings = this.getSettings();

        document.getElementById('app-theme').value = settings.theme;
        document.getElementById('editor-font-size').value = settings.editorFontSize;
    }

    saveSettingsFromUI() {
        const fontSize = parseInt(document.getElementById('editor-font-size').value, 10);

        this.core.payload.settings = {
            theme: document.getElementById('app-theme').value,
            editorFontSize: Number.isFinite(fontSize) ? fontSize : DEFAULT_SETTINGS.editorFontSize
        };
    }
}