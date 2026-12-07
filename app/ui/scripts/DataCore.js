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

    /**
     * Récupère la liste des analyses qui ont des résultats
     * @returns {Array} - Liste des noms d'analyses avec résultats
     */
    getAnalysesWithResults() {
        if (!this.payload.analysis_results) {
            return [];
        }
        return Object.keys(this.payload.analysis_results).filter(
            name => this.payload.analysis_results[name] &&
            this.payload.analysis_results[name].length > 0
        );
    },

    /**
     * Supprime les résultats d'une analyse
     * @param {string} analysisName - Nom de l'analyse
     * @returns {boolean} - True si supprimé
     */
    deleteResults(analysisName) {
        if (!this.payload.analysis_results || !this.payload.analysis_results[analysisName]) {
            return false;
        }
        delete this.payload.analysis_results[analysisName];
        this.save();
        return true;
    },

    /**
     * Efface tous les résultats
     */
    clearAllResults() {
        this.payload.analysis_results = {};
        this.save();
    },

    /**
     * Récupère les résultats depuis le backend (pour recharger après ouverture)
     * @param {string} analysisName - Nom de l'analyse
     * @returns {Promise<Array|null>}
     */
    async fetchStoredResults(analysisName) {
        try {
            const result = await pywebview.api.get_stored_results(analysisName);
            if (result.success) {
                return result.results;
            }
            return null;
        } catch (error) {
            console.error("Erreur lors de la récupération des résultats:", error);
            return null;
        }
    },

    /**
     * Liste toutes les analyses avec résultats depuis le backend
     * @returns {Promise<Array>}
     */
    async listAnalysesWithResults() {
        try {
            const result = await pywebview.api.list_analyses_with_results();
            if (result.success) {
                return result.analyses;
            }
            return [];
        } catch (error) {
            console.error("Erreur lors de la liste des analyses:", error);
            return [];
        }
    },



};
//Export par defaut pour la comptabilite
export default DataCore;