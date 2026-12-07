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

};
//Export par defaut pour la comptabilite
export default DataCore;