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

};
//Export par defaut pour la comptabilite
export default DataCore;