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
}