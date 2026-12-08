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
        // ============================================================
        // OVERLAY MIRROR — SYNTAX HIGHLIGHTING
        // ============================================================

    _setupOverlay() {
        const wrapper = document.querySelector('.editor-wrapper');
        if (!wrapper || this._overlay) return;

        const overlay = document.createElement('div');
        overlay.className = 'dsl-highlight-overlay';
        wrapper.appendChild(overlay);
        this._overlay = overlay;

        this._syncEditorStyles();

        this._scrollBound = () => {
            overlay.scrollTop = this.editor.scrollTop;
            overlay.scrollLeft = this.editor.scrollLeft;
        };
        this.editor.addEventListener('scroll', this._scrollBound);
        this._scrollBound();
    }

    _syncEditorStyles() {
        if (!this._overlay || !this.editor) return;
        const style = window.getComputedStyle(this.editor);

        const props = [
            'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight',
            'letterSpacing', 'wordSpacing', 'tabSize', 'paddingTop', 'paddingRight',
            'paddingBottom', 'paddingLeft', 'boxSizing', 'whiteSpace'
        ];

        props.forEach(p => {
            this._overlay.style[p] = style[p];
        });

        this._overlay.style.padding = style.padding;
    }
    _refreshHighlight() {
        if (!this._overlay || !this.editor) return;
        const raw = this.editor.value;
        this._overlay.innerHTML = this._highlightDSL(raw);

        this._syncEditorStyles();

        this._overlay.scrollTop = this.editor.scrollTop;
        this._overlay.scrollLeft = this.editor.scrollLeft;
    }
    _escapeHtml(text) {
        return text
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }




}