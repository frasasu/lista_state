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
    _highlightDSL(code) {
        if (!code) return '';

        let inMultiLineComment = false;
        const lines = code.split('\n');
        const highlightedLines = [];

        for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
            let line = lines[lineIdx];
            let processed = '';

            if (inMultiLineComment) {
                let endIdx = line.indexOf('*/');
                if (endIdx !== -1) {
                    processed += `<span class="dsl-comment">${this._escapeHtml(line.slice(0, endIdx + 2))}</span>`;
                    inMultiLineComment = false;
                    const rest = line.slice(endIdx + 2);
                    if (rest.trim()) {
                        processed += this._tokenizeAndHighlightLine(rest);
                    }
                } else {
                    processed = `<span class="dsl-comment">${this._escapeHtml(line)}</span>`;
                }
            } else {
                let startIdx = -1;
                let searchIdx = 0;
                let inString = false;
                let stringChar = '';

                while (searchIdx < line.length) {
                    const ch = line[searchIdx];

                    if (ch === '"' || ch === "'") {
                        if (!inString) {
                            inString = true;
                            stringChar = ch;
                        } else if (ch === stringChar && line[searchIdx - 1] !== '\\') {
                            inString = false;
                        }
                    }

                    if (!inString && ch === '/' && searchIdx + 1 < line.length && line[searchIdx + 1] === '*') {
                        startIdx = searchIdx;
                        break;
                    }
                    searchIdx++;
                }

                if (startIdx !== -1) {
                    const before = line.slice(0, startIdx);
                    processed = before ? this._tokenizeAndHighlightLine(before) : '';

                    const commentPart = line.slice(startIdx);
                    let endIdx = commentPart.indexOf('*/');
                    if (endIdx !== -1) {
                        processed += `<span class="dsl-comment">${this._escapeHtml(commentPart.slice(0, endIdx + 2))}</span>`;
                        const rest = commentPart.slice(endIdx + 2);
                        if (rest.trim()) {
                            processed += this._tokenizeAndHighlightLine(rest);
                        }
                    } else {
                        processed += `<span class="dsl-comment">${this._escapeHtml(commentPart)}</span>`;
                        inMultiLineComment = true;
                    }
                } else {
                    let commentType = null;
                    let commentIdx = -1;
                    inString = false;
                    stringChar = '';

                    for (let idx = 0; idx < line.length; idx++) {
                        const ch = line[idx];

                        if (ch === '"' || ch === "'") {
                            if (!inString) {
                                inString = true;
                                stringChar = ch;
                            } else if (ch === stringChar && line[idx - 1] !== '\\') {
                                inString = false;
                            }
                        }

                        if (!inString) {
                            if (ch === '/' && idx + 1 < line.length && line[idx + 1] === '/') {
                                commentType = '//';
                                commentIdx = idx;
                                break;
                            }
                            if (ch === '#') {
                                commentType = '#';
                                commentIdx = idx;
                                break;
                            }
                        }
                    }

                    if (commentIdx !== -1) {
                        const before = line.slice(0, commentIdx);
                        const comment = line.slice(commentIdx);
                        processed = this._tokenizeAndHighlightLine(before);
                        processed += `<span class="dsl-comment">${this._escapeHtml(comment)}</span>`;
                    } else {
                        processed = this._tokenizeAndHighlightLine(line);
                    }
                }
            }

            highlightedLines.push(processed);
        }

        return highlightedLines.join('\n');
    }
    _tokenizeAndHighlightLine(line) {
        if (!line || !line.trim()) return this._escapeHtml(line);

        const tokens = this._tokenizeLine(line);
        return tokens.map(t => this._renderToken(t)).join('');
    }




}