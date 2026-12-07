export const DataCore = {
    sessionName: "",
    payload: {
        tables: {},
        analysis: {},
        analysis_results: {}, // [NOUVEAU] Stockage des résultats d'analyse
        // 2 réglages simples 
        settings: {
            theme: 'dark',
            editorFontSize: 14
        }
    },
    update(name, data) {
        this.sessionName = name;

        if (data.settings) {
            this.payload = data;
        } else {
            this.payload = {
                ...data,
                settings: this.payload.settings,
                analysis_results: data.analysis_results || this.payload.analysis_results || {}
            };
        }
    },
    async save() {
        return await pywebview.api.save_as(this.payload);
    },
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
    // ============================================================
    // [NOUVEAU] Méthodes pour la gestion des résultats d'analyse
    // ============================================================

    /**
     * Stocke les résultats d'une analyse
     * @param {string} analysisName - Nom de l'analyse
     * @param {Array} results - Résultats à stocker
     */
    storeResults(analysisName, results) {
        if (!this.payload.analysis_results) {
            this.payload.analysis_results = {};
        }
        this.payload.analysis_results[analysisName] = results;
        // Sauvegarde automatique après stockage
        this.save();
    },

    /**
     * Récupère les résultats d'une analyse
     * @param {string} analysisName - Nom de l'analyse
     * @returns {Array|null} - Résultats ou null si non trouvés
     */
    getResults(analysisName) {
        if (!this.payload.analysis_results) {
            return null;
        }
        return this.payload.analysis_results[analysisName] || null;
    },

};
//Export par defaut pour la comptabilite
export default DataCore;