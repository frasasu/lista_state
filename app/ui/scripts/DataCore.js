export const DataCore = {
    sessionName: "",
    payload: {
        tables: {},
        analysis: {},
        analysis_results: {}, // Stockage des résultats d'analyse
        settings: {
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
        }
    },

    // ============================================================
    // MISE À JOUR DU PAYLOAD
    // ============================================================
    update(name, data) {
        this.sessionName = name;

        if (data.settings) {
            this.payload = {
                tables: data.tables || {},
                analysis: data.analysis || {},
                analysis_results: data.analysis_results || {},
                settings: data.settings
            };
        } else {
            this.payload = {
                ...data,
                settings: this.payload.settings,
                analysis_results: data.analysis_results || this.payload.analysis_results || {}
            };
        }
    },

    // ============================================================
    // SAUVEGARDE
    // ============================================================
    async save() {
        // Le backend renvoie {success:true} ou {error:"..."}
        // → l'appelant peut vérifier si la sauvegarde a réussi
        return await pywebview.api.save_as(this.payload);
    },

    // ============================================================
    // SETTINGS
    // ============================================================
    getSettings() {
        return this.payload.settings;
    },

    updateSettings(newSettings) {
        this.payload.settings = {
            ...this.payload.settings,
            ...newSettings
        };
        this.save();
    },

    updateSettingsCategory(category, values) {
        if (!this.payload.settings[category]) {
            this.payload.settings[category] = {};
        }
        this.payload.settings[category] = {
            ...this.payload.settings[category],
            ...values
        };
        this.save();
    },

    // ============================================================
    // RÉSULTATS D'ANALYSE (persistance par analyse)
    // ============================================================
    /**
     * Stocke les résultats d'une analyse
     * ⚠️ N'appelle PAS save() — l'appelant doit le faire après
     * @param {string} analysisName - Nom de l'analyse
     * @param {Array} results - Résultats à stocker
     */
    storeResults(analysisName, results) {
        if (!this.payload.analysis_results) {
            this.payload.analysis_results = {};
        }
        this.payload.analysis_results[analysisName] = results;
    },

    /**
     * Récupère les résultats d'une analyse
     * @param {string} analysisName - Nom de l'analyse
     * @returns {Array|null}
     */
    getResults(analysisName) {
        if (!this.payload.analysis_results) return null;
        return this.payload.analysis_results[analysisName] || null;
    },

    /**
     * Vérifie si une analyse a des résultats
     * @param {string} analysisName
     * @returns {boolean}
     */
    hasResults(analysisName) {
        if (!this.payload.analysis_results) return false;
        const results = this.payload.analysis_results[analysisName];
        return results && results.length > 0;
    },

    /**
     * Liste des analyses avec résultats non-vides
     * @returns {Array<string>}
     */
    getAnalysesWithResults() {
        if (!this.payload.analysis_results) return [];
        return Object.keys(this.payload.analysis_results).filter(
            name => this.payload.analysis_results[name] &&
            this.payload.analysis_results[name].length > 0
        );
    },

    /**
     * Supprime les résultats d'une analyse
     * ⚠️ N'appelle PAS save() — l'appelant doit le faire après
     * @param {string} analysisName
     * @returns {boolean}
     */
    deleteResults(analysisName) {
        if (!this.payload.analysis_results || !this.payload.analysis_results[analysisName]) {
            return false;
        }
        delete this.payload.analysis_results[analysisName];
        return true;
    },

    /**
     * Efface tous les résultats
     */
    clearAllResults() {
        this.payload.analysis_results = {};
        this.save();
    },

    // ============================================================
    // SYNCHRONISATION AVEC LE BACKEND
    // ============================================================
    /**
     * Récupère les résultats depuis le backend (après ouverture session)
     * @param {string} analysisName
     * @returns {Promise<Array|null>}
     */
    async fetchStoredResults(analysisName) {
        try {
            const result = await pywebview.api.get_stored_results(analysisName);
            if (result.success) return result.results;
            return null;
        } catch (error) {
            console.error("Erreur lors de la récupération des résultats:", error);
            return null;
        }
    },

    /**
     * Liste toutes les analyses avec résultats depuis le backend
     * @returns {Promise<Array<string>>}
     */
    async listAnalysesWithResults() {
        try {
            const result = await pywebview.api.list_analyses_with_results();
            if (result.success) return result.analyses;
            return [];
        } catch (error) {
            console.error("Erreur lors de la liste des analyses:", error);
            return [];
        }
    },

    /**
     * Synchronise les résultats backend → payload local
     * @returns {Promise<boolean>}
     */
    async syncResults() {
        try {
            const analyses = await this.listAnalysesWithResults();
            for (const analysisName of analyses) {
                const results = await this.fetchStoredResults(analysisName);
                if (results) {
                    if (!this.payload.analysis_results) {
                        this.payload.analysis_results = {};
                    }
                    this.payload.analysis_results[analysisName] = results;
                }
            }
            return true;
        } catch (error) {
            console.error("Erreur lors de la synchronisation:", error);
            return false;
        }
    },

    // ============================================================
    // STATISTIQUES / EXPORT / IMPORT
    // ============================================================
    /**
     * Statistiques sur les résultats stockés
     * @returns {{total: number, analyses: number, types: Object}}
     */
    getResultsStats() {
        if (!this.payload.analysis_results) {
            return { total: 0, analyses: 0, types: {} };
        }

        const stats = {
            total: 0,
            analyses: Object.keys(this.payload.analysis_results).length,
            types: {}
        };

        for (const [, results] of Object.entries(this.payload.analysis_results)) {
            if (results && results.length > 0) {
                stats.total += results.length;
                for (const result of results) {
                    const type = result.type || 'unknown';
                    stats.types[type] = (stats.types[type] || 0) + 1;
                }
            }
        }
        return stats;
    },

    /**
     * Exporte les résultats au format JSON
     * @returns {string}
     */
    exportResultsToJSON() {
        return JSON.stringify(this.payload.analysis_results || {}, null, 2);
    },

    /**
     * Importe des résultats depuis un JSON
     * @param {string} jsonData
     * @returns {boolean}
     */
    importResultsFromJSON(jsonData) {
        try {
            const data = JSON.parse(jsonData);
            if (typeof data === 'object') {
                this.payload.analysis_results = data;
                this.save();
                return true;
            }
            return false;
        } catch (error) {
            console.error("Erreur lors de l'import des résultats:", error);
            return false;
        }
    },

    /**
     * Nettoie les résultats vides ou invalides
     */
    cleanResults() {
        if (!this.payload.analysis_results) return;
        for (const [name, results] of Object.entries(this.payload.analysis_results)) {
            if (!results || results.length === 0) {
                delete this.payload.analysis_results[name];
            }
        }
        this.save();
    }
};

// Export par défaut pour compatibilité
export default DataCore;