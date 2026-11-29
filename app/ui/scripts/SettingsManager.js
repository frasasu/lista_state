// SettingsManager.js
import { DataCore } from "./DataCore.js";

// Valeurs par défaut complètes — garantit qu'on a toujours une structure valide
const DEFAULT_SETTINGS = {
    general: {
        defaultSession: 'new',
        autoSave: true,
        autoSaveInterval: 30,
        defaultFolder: '',
        defaultExportFormat: 'csv'
    },
    editor: {
        theme: 'dracula',
        fontSize: 14,
        fontFamily: "'Fira Code', monospace",
        ligatures: true,
        indentation: 'spaces-4',
        autocomplete: true,
        highlightLine: true,
        lineNumbers: true
    },
    appearance: {
        theme: 'dark',
        accentColor: '#4299e1',
        density: 'comfortable',
        showPreviews: true,
        sidebarCollapsed: false
    },
    performance: {
        memoryLimit: 2048,
        dataCache: true,
        cacheSize: 512,
        parallelThreads: 4,
        asyncLoading: true
    }
};

class SettingsManager {
    constructor() {
        this.core = DataCore;
        this._listenersBound = false;
    }

    init() {
        this.loadSettingsToUI();
        this.setupEventListeners();
        this.applySettings();
        this.startPerformanceMonitoring();
    }

    // ============================================================
    // LECTURE / ÉCRITURE DES SETTINGS
    // ============================================================
    /** Retourne toujours un objet complet (merge avec les defaults). */
    getSettings() {
        const stored = (this.core.payload && this.core.payload.settings) || {};
        return {
            general: {...DEFAULT_SETTINGS.general, ...(stored.general || {}) },
            editor: {...DEFAULT_SETTINGS.editor, ...(stored.editor || {}) },
            appearance: {...DEFAULT_SETTINGS.appearance, ...(stored.appearance || {}) },
            performance: {...DEFAULT_SETTINGS.performance, ...(stored.performance || {}) }
        };
    }

    loadSettingsToUI() {
        const s = this.getSettings();

        const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
        const setChk = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };

        // Général
        setVal('default-session', s.general.defaultSession);
        setChk('auto-save', s.general.autoSave);
        setVal('auto-save-interval', s.general.autoSaveInterval);
        setVal('default-folder', s.general.defaultFolder);
        setVal('default-export-format', s.general.defaultExportFormat);

        // Éditeur
        setVal('editor-theme', s.editor.theme);
        setVal('editor-font-size', s.editor.fontSize);
        setVal('editor-font-family', s.editor.fontFamily);
        setChk('editor-ligatures', s.editor.ligatures);
        setVal('editor-indentation', s.editor.indentation);
        setChk('editor-autocomplete', s.editor.autocomplete);
        setChk('editor-highlight-line', s.editor.highlightLine);
        setChk('editor-line-numbers', s.editor.lineNumbers);

        // Apparence
        setVal('app-theme', s.appearance.theme);
        setVal('accent-color', s.appearance.accentColor);
        setVal('ui-density', s.appearance.density);
        setChk('show-previews', s.appearance.showPreviews);
        setChk('sidebar-collapsed', s.appearance.sidebarCollapsed);

        // Performance
        setVal('memory-limit', s.performance.memoryLimit);
        setChk('data-cache', s.performance.dataCache);
        setVal('cache-size', s.performance.cacheSize);
        setVal('parallel-threads', s.performance.parallelThreads);
        setChk('async-loading', s.performance.asyncLoading);
    }

    saveSettingsFromUI() {
        const val = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
        const chk = (id) => { const el = document.getElementById(id); return el ? el.checked : false; };
        const num = (id, fallback) => {
            const el = document.getElementById(id);
            const parsed = el ? parseInt(el.value, 10) : NaN;
            return Number.isFinite(parsed) ? parsed : fallback;
        };

        this.core.payload.settings = {
            general: {
                defaultSession: val('default-session'),
                autoSave: chk('auto-save'),
                autoSaveInterval: num('auto-save-interval', DEFAULT_SETTINGS.general.autoSaveInterval),
                defaultFolder: val('default-folder') || '',
                defaultExportFormat: val('default-export-format')
            },
            editor: {
                theme: val('editor-theme'),
                fontSize: num('editor-font-size', DEFAULT_SETTINGS.editor.fontSize),
                fontFamily: val('editor-font-family'),
                ligatures: chk('editor-ligatures'),
                indentation: val('editor-indentation'),
                autocomplete: chk('editor-autocomplete'),
                highlightLine: chk('editor-highlight-line'),
                lineNumbers: chk('editor-line-numbers')
            },
            appearance: {
                theme: val('app-theme'),
                accentColor: val('accent-color'),
                density: val('ui-density'),
                showPreviews: chk('show-previews'),
                sidebarCollapsed: chk('sidebar-collapsed')
            },
            performance: {
                memoryLimit: num('memory-limit', DEFAULT_SETTINGS.performance.memoryLimit),
                dataCache: chk('data-cache'),
                cacheSize: num('cache-size', DEFAULT_SETTINGS.performance.cacheSize),
                parallelThreads: num('parallel-threads', DEFAULT_SETTINGS.performance.parallelThreads),
                asyncLoading: chk('async-loading')
            }
        };
    }

    async saveSettings() {
        this.saveSettingsFromUI();
        this.applySettings();

        try {
            const result = await this.core.save();
            if (result && result.error) {
                this.showNotification(`Erreur : ${result.error}`, 'error');
            } else {
                this.showNotification('Paramètres sauvegardés', 'success');
            }
        } catch (error) {
            console.error("Erreur saveSettings:", error);
            this.showNotification('Erreur lors de la sauvegarde', 'error');
        }
    }

    // ============================================================
    // APPLICATION DES SETTINGS
    // ============================================================
    applySettings() {
        this.applyTheme();
        this.applyEditorSettings();
        this.applyAppearanceSettings();

        document.dispatchEvent(new CustomEvent('settings-changed', {
            detail: this.getSettings()
        }));
    }

    applyTheme() {
        const s = this.getSettings();
        const theme = s.appearance.theme || 'dark';
        const accentColor = s.appearance.accentColor || '#4299e1';

        document.documentElement.style.setProperty('--accent-color', accentColor);

        // Gestion du thème 'system' → suit l'OS
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        const isDark = theme === 'dark' || (theme === 'system' && prefersDark);

        document.body.classList.toggle('dark-theme', isDark);
    }

    applyEditorSettings() {
        // Le textarea est DANS .analysis .left .top, alors que la section
        // #editor est l'onglet Data Editor → on cible explicitement la textarea
        const editor = document.querySelector('.analysis .left .top #editor');
        if (!editor || editor.tagName !== 'TEXTAREA') return;

        const s = this.getSettings();
        editor.style.fontSize = `${s.editor.fontSize || 14}px`;
        editor.style.fontFamily = s.editor.fontFamily || "'Fira Code', monospace";
        editor.style.fontVariantLigatures = s.editor.ligatures ? 'normal' : 'none';
    }

    applyAppearanceSettings() {
        const s = this.getSettings();
        const density = s.appearance.density || 'comfortable';
        const container = document.querySelector('.app-shell');
        const sideLeft = document.querySelector('.side-left');
        if (!sideLeft || !container) return;

        // Densité
        container.classList.remove('density-compact', 'density-spacious');
        if (density !== 'comfortable') {
            container.classList.add(`density-${density}`);
        }

        // Sidebar réduite / étendue
        if (s.appearance.sidebarCollapsed) {
            sideLeft.style.transition = 'width 0.3s ease, padding 0.3s ease';
            sideLeft.style.width = '80px';
            sideLeft.style.padding = '30px 5px';

            sideLeft.querySelectorAll('.nav-item').forEach(item => {
                const icon = item.querySelector('.menu-icon');
                const originalText = item.textContent.trim().replace('✓', '').trim();
                item.setAttribute('data-original-text', originalText);

                if (icon) {
                    item.innerHTML = '';
                    item.appendChild(icon);
                }
                item.setAttribute('title', originalText);
                item.style.justifyContent = 'center';
                item.style.padding = '15px 0';
                item.style.margin = '5px 0';
                item.style.borderRadius = '8px';
                if (icon) {
                    icon.style.fontSize = '24px';
                    icon.style.margin = '0';
                }
            });

            const title = sideLeft.querySelector('.title');
            if (title) {
                title.style.transition = 'all 0.3s ease';
                title.style.fontSize = '24px';
                title.style.padding = '10px 0';
                title.style.marginBottom = '30px';
                title.style.borderBottom = 'none';
                title.innerHTML = '📊';
                title.setAttribute('title', 'Lista State');
                title.style.letterSpacing = '0';
            }

            const spacer = sideLeft.querySelector('.spacer');
            if (spacer) spacer.style.display = 'none';

            document.querySelectorAll('.session-tile-data').forEach(el => {
                el.setAttribute('data-full-text', el.textContent);
                el.style.fontSize = '12px';
                el.style.justifyContent = 'center';
            });

        } else {
            sideLeft.style.transition = 'width 0.3s ease, padding 0.3s ease';
            sideLeft.style.width = '280px';
            sideLeft.style.padding = '30px 20px';

            const navTexts = ['Data Editor', 'Data Analysis', 'Session', 'Settings'];

            sideLeft.querySelectorAll('.nav-item').forEach((item, index) => {
                const icon = item.querySelector('.menu-icon');
                const originalText = item.getAttribute('data-original-text') || navTexts[index] || '';

                if (icon) {
                    item.innerHTML = '';
                    item.appendChild(icon);
                    item.appendChild(document.createTextNode(` ${originalText}`));
                    icon.style.fontSize = '20px';
                    icon.style.margin = '';
                }
                item.removeAttribute('title');
                item.style.justifyContent = 'space-between';
                item.style.padding = '15px 20px';
                item.style.margin = '0';
                item.style.borderRadius = '12px';
            });

            const title = sideLeft.querySelector('.title');
            if (title) {
                title.style.fontSize = '28px';
                title.style.padding = '';
                title.style.marginBottom = '';
                title.style.borderBottom = '';
                title.innerHTML = 'Lista State';
                title.removeAttribute('title');
                title.style.letterSpacing = '1px';
            }

            const spacer = sideLeft.querySelector('.spacer');
            if (spacer) spacer.style.display = 'block';

            document.querySelectorAll('.session-tile-data').forEach(el => {
                const fullText = el.getAttribute('data-full-text') || 'New session';
                el.textContent = fullText;
                el.style.fontSize = '16px';
                el.style.justifyContent = '';
            });
        }
    }

    // ============================================================
    // NAVIGATION ENTRE PANNEAUX DE SETTINGS
    // ============================================================
    switchSettingsTab(tabId) {
        document.querySelectorAll('.settings-menu-item').forEach(item => item.classList.remove('active'));
        document.querySelectorAll('.settings-pane').forEach(pane => pane.classList.remove('active'));

        // Trouver le menu correspondant (onclick contient 'tabId')
        const items = document.querySelectorAll('.settings-menu-item');
        for (const item of items) {
            const onclick = item.getAttribute('onclick') || '';
            if (onclick.includes(`'${tabId}'`)) {
                item.classList.add('active');
                break;
            }
        }

        const pane = document.getElementById(`settings-${tabId}`);
        if (pane) pane.classList.add('active');
    }

    // ============================================================
    // ACTIONS
    // ============================================================
    async browseFolder() {
        if (!window.pywebview) return;
        try {
            const folder = await pywebview.api.choose_folder();
            if (folder) {
                const input = document.getElementById('default-folder');
                if (input) input.value = folder;
                if (this.getSettings().general.autoSave) {
                    this.saveSettings();
                }
            }
        } catch (error) {
            console.error("Erreur browseFolder:", error);
        }
    }

    async resetSettings() {
        if (!confirm('Réinitialiser tous les paramètres ?')) return;

        // Deep copy pour éviter que les modifs suivantes écrasent les defaults
        this.core.payload.settings = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
        this.loadSettingsToUI();
        this.applySettings();

        try {
            const result = await this.core.save();
            if (result && result.error) {
                this.showNotification(`Erreur : ${result.error}`, 'error');
            } else {
                this.showNotification('Paramètres réinitialisés', 'info');
            }
        } catch (error) {
            this.showNotification('Erreur lors de la réinitialisation', 'error');
        }
    }

    exportSettings() {
        const settings = this.getSettings();
        const dataStr = JSON.stringify(settings, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);

        const a = document.createElement('a');
        a.href = dataUri;
        a.download = 'lista-settings.json';
        a.click();

        this.showNotification('Paramètres exportés', 'success');
    }

    importSettings() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';

        input.onchange = (e) => {
            const file = e.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = async(evt) => {
                try {
                    const parsed = JSON.parse(evt.target.result);
                    // Merge avec defaults pour ne pas casser si le JSON est partiel
                    this.core.payload.settings = {
                        general: {...DEFAULT_SETTINGS.general, ...(parsed.general || {}) },
                        editor: {...DEFAULT_SETTINGS.editor, ...(parsed.editor || {}) },
                        appearance: {...DEFAULT_SETTINGS.appearance, ...(parsed.appearance || {}) },
                        performance: {...DEFAULT_SETTINGS.performance, ...(parsed.performance || {}) }
                    };
                    this.loadSettingsToUI();
                    this.applySettings();
                    await this.core.save();
                    this.showNotification('Paramètres importés', 'success');
                } catch (error) {
                    console.error("Erreur importSettings:", error);
                    this.showNotification("Erreur lors de l'import", 'error');
                }
            };
            reader.readAsText(file);
        };
        input.click();
    }

    async clearCache() {
        if (!confirm('Vider le cache ?')) return;
        // À brancher sur une vraie API si nécessaire
        this.showNotification('Cache vidé', 'success');
    }

    // ============================================================
    // MONITORING PERFORMANCE
    // ============================================================
    startPerformanceMonitoring() {
        setInterval(() => this.updatePerformanceStats(), 5000);
    }

    updatePerformanceStats() {
        const tables = Object.keys(this.core.payload.tables || {}).length;

        const memEl = document.getElementById('memory-usage');
        const tblEl = document.getElementById('loaded-tables');
        const lastEl = document.getElementById('last-analysis');
        const avgEl = document.getElementById('avg-response');

        if (memEl) {
            // performance.memory n'existe que sur Chrome — fallback "N/A"
            if (performance.memory) {
                memEl.textContent = `${Math.round(performance.memory.usedJSHeapSize / 1048576)} MB`;
            } else {
                memEl.textContent = 'N/A';
            }
        }
        if (tblEl) tblEl.textContent = tables;
        if (lastEl) lastEl.textContent = new Date().toLocaleTimeString();
        // avg-response n'a pas de source fiable — on ne le met pas à jour
        // (laisser la valeur HTML par défaut)
    }

    // ============================================================
    // NOTIFICATIONS
    // ============================================================
    showNotification(message, type = 'info') {
        const n = document.createElement('div');
        n.className = `notification ${type}`;
        n.textContent = message;
        document.body.appendChild(n);

        setTimeout(() => n.classList.add('show'), 10);
        setTimeout(() => {
            n.classList.remove('show');
            setTimeout(() => n.remove(), 300);
        }, 3000);
    }

    // ============================================================
    // LISTENERS
    // ============================================================
    setupEventListeners() {
        // Guard : évite les doublons si init() est appelé plusieurs fois
        if (this._listenersBound) return;
        this._listenersBound = true;

        // Auto-save au changement
        const autoSaveInputs = document.querySelectorAll('#settings input, #settings select');
        autoSaveInputs.forEach(input => {
            input.addEventListener('change', () => {
                if (this.getSettings().general.autoSave) {
                    this.saveSettings();
                }
            });
        });

        // Ctrl+S dans l'onglet Settings
        document.addEventListener('keydown', (e) => {
            const settingsTab = document.getElementById('settings');
            if (e.ctrlKey && e.key === 's' && settingsTab && settingsTab.classList.contains('active')) {
                e.preventDefault();
                this.saveSettings();
            }
        });
    }
}

const settingsManager = new SettingsManager();
export default settingsManager;