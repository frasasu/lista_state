import { DataCore } from "./DataCore.js";
class AnalysisManager {
    constructor() {
        this.core = DataCore;
        this.currentAnalysisName = null;
        this.editor = document.querySelector(".analysis .left .top #editor-r");
        this.lineNumbers = document.getElementById('lineNumbers');
        this.list_analysis = document.querySelector(".analysis .left .bottom .under .liste-analysis");
        this.resultContent = document.getElementById('resultContent');
        this.resultSelect = document.getElementById('resultAnalysisSelect');
        this.lastResults = null;
        this.hasResults = false;
        this.highlightTimeout = null;
        this.suggestions = [];
        this.suggestionIndex = -1;

        // Mirror overlay for syntax highlighting
        this._overlay = null;
        this._scrollBound = null;
    }
    Init() {
        setTimeout(async() => {
            await this.core.syncResults();

            if (this.core.payload.analysis) {
                this.displayListAnalysis();
                this.populateResultSelect();
            }

            const first_analysis = Object.keys(this.core.payload.analysis)[0];
            if (first_analysis) {
                this.displayAnalysis(first_analysis);
                this.currentAnalysisName = first_analysis;
                this.displayListAnalysis();
                this.populateResultSelect();
                this.showStoredResults(first_analysis);
            }

            this.loadSuggestions();
            this._setupOverlay();
            this._refreshHighlight();
            this._syncEditorStyles();
        }, 300);
    }

}