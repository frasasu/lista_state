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
        setTimeout(async () => {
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
            overlay.scrollTop  = this.editor.scrollTop;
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
                        } else if (ch === stringChar && line[searchIdx-1] !== '\\') {
                            inString = false;
                        }
                    }
                    
                    if (!inString && ch === '/' && searchIdx + 1 < line.length && line[searchIdx+1] === '*') {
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
                            } else if (ch === stringChar && line[idx-1] !== '\\') {
                                inString = false;
                            }
                        }
                        
                        if (!inString) {
                            if (ch === '/' && idx + 1 < line.length && line[idx+1] === '/') {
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

    _tokenizeLine(line) {
        const tokens = [];
        let i = 0;
        const len = line.length;

        while (i < len) {
            if (line[i] === '"') {
                let j = i + 1;
                while (j < len && line[j] !== '"') j++;
                tokens.push({ type: 'string', value: line.slice(i, j + 1) });
                i = j + 1;
                continue;
            }
            if (line[i] === "'") {
                let j = i + 1;
                while (j < len && line[j] !== "'") j++;
                tokens.push({ type: 'string', value: line.slice(i, j + 1) });
                i = j + 1;
                continue;
            }
            if (/\d/.test(line[i]) || (line[i] === '.' && i + 1 < len && /\d/.test(line[i+1]))) {
                let j = i;
                while (j < len && /[\d.]/.test(line[j])) j++;
                tokens.push({ type: 'number', value: line.slice(i, j) });
                i = j;
                continue;
            }
            if (/[a-zA-Z_]/.test(line[i])) {
                let j = i;
                while (j < len && /[a-zA-Z0-9_]/.test(line[j])) j++;
                const word = line.slice(i, j);
                tokens.push({ type: this._classifyWord(word, line, j), value: word });
                i = j;
                continue;
            }
            const twoChar = line.slice(i, i + 2);
            if (['==', '!=', '>=', '<='].includes(twoChar)) {
                tokens.push({ type: 'operator', value: twoChar });
                i += 2;
                continue;
            }
            if ('[](){}'.includes(line[i])) {
                tokens.push({ type: 'bracket', value: line[i] });
                i++;
                continue;
            }
            if ('<>='.includes(line[i])) {
                tokens.push({ type: 'operator', value: line[i] });
                i++;
                continue;
            }
            tokens.push({ type: 'plain', value: line[i] });
            i++;
        }
        return tokens;
    }

    _classifyWord(word, line, afterIdx) {
        const KEYWORDS = new Set([
            'Load','Transform','Analyze','Use','Describe','Show','Filter','filter','Viz',
            'Select','Group','group_by','join','drop','Create','Rename','Sort','Limit','agg',
            'With','with','as','by','on','from','into','describe','describe_all','Stats','stats',
            'select','drop','drop_na','fill_na','WHEN','CASE','END','THEN','ELSE','create_feature',
            'Visualize'
        ]);
        const FUNCTIONS = new Set([
            'COUNT','SUM','AVG','MIN','MAX','STD','VAR','MEDIAN','MODE',
            'RANK','DENSE_RANK','ROW_NUMBER','FIRST','LAST','LAG','LEAD','NTILE'
        ]);
        const LIB_FUNCTIONS = new Set([
            'SHAPIRO','LILLIEFORS','JARQUE_BERA','IS_NORMAL',
            'TTEST','TTEST_ONE','WELCH_TTEST','PAIRED_TTEST',
            'PEARSON','SPEARMAN','KENDALL','CORR_PVALUE',
            'ANOVA','ANOVA_ONE','TUKEY_HSD',
            'MANNWHITNEY','WILCOXON','KRUSKAL','FRIEDMAN',
            'CHI2','CHI2_TEST','FISHER_EXACT','CRAMERS_V',
            'LINEAR_REG','MULTIPLE_REG','R_SQUARED','PREDICT',
            'AUTOCORR','LJUNG_BOX','TREND','SEASONALITY'
        ]);
        const LIB_COMMANDS = new Set([
            'TestNorm','TestCorr','TestANOVA','TestNonParam',
            'Regression','Contingency','TimeSeries'
        ]);
        const OPERATORS_WORD = new Set(['AND','OR','NOT']);
        const BOOLEANS = new Set(['true','false']);

        if (BOOLEANS.has(word))                           return 'boolean';
        if (OPERATORS_WORD.has(word))                     return 'operator';
        if (KEYWORDS.has(word))                           return 'keyword';
        
        const afterTrimmed = line.slice(afterIdx).trimStart();
        if (afterTrimmed.startsWith('(')) {
            if (FUNCTIONS.has(word))                      return 'function';
            if (LIB_FUNCTIONS.has(word))                  return 'lib-function';
            return 'function-call';
        }
        
        if (afterTrimmed.startsWith('=')) {
            return 'variable-assign';
        }
        
        if (afterTrimmed.startsWith('{')) {
            return 'object-key';
        }
        
        if (LIB_COMMANDS.has(word))                       return 'lib-command';
        return 'plain';
    }

    _renderToken(token) {
        const escaped = this._escapeHtml(token.value);
        switch (token.type) {
            case 'keyword':          return `<span class="dsl-keyword">${escaped}</span>`;
            case 'function':         return `<span class="dsl-function">${escaped}</span>`;
            case 'lib-function':     return `<span class="dsl-lib-function">${escaped}</span>`;
            case 'lib-command':      return `<span class="dsl-lib-command">${escaped}</span>`;
            case 'string':           return `<span class="dsl-string">${escaped}</span>`;
            case 'number':           return `<span class="dsl-number">${escaped}</span>`;
            case 'boolean':          return `<span class="dsl-boolean">${escaped}</span>`;
            case 'operator':         return `<span class="dsl-operator">${escaped}</span>`;
            case 'bracket':          return `<span class="dsl-bracket">${escaped}</span>`;
            case 'function-call':    return `<span class="dsl-function-call">${escaped}</span>`;
            case 'variable-assign':  return `<span class="dsl-variable-assign">${escaped}</span>`;
            case 'object-key':       return `<span class="dsl-object-key">${escaped}</span>`;
            default:                 return escaped;
        }
    }

    // ============================================================
    // AUTO-COMPLÉTION
    // ============================================================

    loadSuggestions() {
        const keywords = [
            'Load','Transform','Analyze','Use','Describe','Show','Filter','Filter','Viz',
            'Select','Group','group_by','join','drop','Create','Rename','Sort','Limit','agg',
            'With','with','as','by','on','from','into','describe','describe_all','Stats','stats',
            'select','drop','drop_na','fill_na','WHEN','CASE','END','THEN','ELSE','create_feature'
        ];
        const functions = [
            'COUNT','SUM','AVG','MIN','MAX','STD','VAR','MEDIAN','MODE',
            'RANK','DENSE_RANK','ROW_NUMBER','FIRST','LAST','LAG','LEAD','NTILE'
        ];
        const libFunctions = [
            'SHAPIRO','LILLIEFORS','JARQUE_BERA','IS_NORMAL',
            'TTEST','TTEST_ONE','WELCH_TTEST','PAIRED_TTEST',
            'PEARSON','SPEARMAN','KENDALL','CORR_PVALUE',
            'ANOVA','ANOVA_ONE','TUKEY_HSD',
            'MANNWHITNEY','WILCOXON','KRUSKAL','FRIEDMAN',
            'CHI2','CHI2_TEST','FISHER_EXACT','CRAMERS_V',
            'LINEAR_REG','MULTIPLE_REG','R_SQUARED','PREDICT',
            'AUTOCORR','LJUNG_BOX','TREND','SEASONALITY'
        ];
        const libCommands = [
            'TestNorm','TestCorr','TestANOVA','TestNonParam',
            'Regression','Contingency','TimeSeries'
        ];

        this.suggestions = [
            ...keywords.map(k => ({ word: k, type: 'keyword',      desc: 'Mot-clé DSL' })),
            ...functions.map(f => ({ word: f, type: 'function',     desc: 'Fonction intégrée' })),
            ...libFunctions.map(f => ({ word: f, type: 'lib-function', desc: 'Fonction de librairie' })),
            ...libCommands.map(c => ({ word: c, type: 'lib-command',   desc: 'Commande de librairie' }))
        ];
    }

    _getCaretCoords(textarea, pos) {
        const mirror = document.createElement('div');
        const style = window.getComputedStyle(textarea);

        const props = [
            'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight',
            'letterSpacing', 'textTransform', 'wordSpacing', 'tabSize',
            'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
            'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
            'boxSizing', 'whiteSpace', 'overflowWrap', 'wordBreak', 'width'
        ];
        props.forEach(p => { mirror.style[p] = style[p]; });

        mirror.style.position = 'absolute';
        mirror.style.visibility = 'hidden';
        mirror.style.top = '-9999px';
        mirror.style.left = '-9999px';
        mirror.style.height = 'auto';
        mirror.style.overflow = 'hidden';
        mirror.style.whiteSpace = 'pre-wrap';
        mirror.style.padding = style.padding;

        const textBefore = textarea.value.slice(0, pos);
        const span = document.createElement('span');
        span.textContent = textarea.value.slice(pos) || '.';

        mirror.textContent = textBefore;
        mirror.appendChild(span);
        document.body.appendChild(mirror);

        const spanRect = span.getBoundingClientRect();
        const mirrorRect = mirror.getBoundingClientRect();

        document.body.removeChild(mirror);

        const x = spanRect.left - mirrorRect.left;
        const y = spanRect.top - mirrorRect.top - textarea.scrollTop;

        return { x, y };
    }

    _showSuggestions(prefix) {
        this._hideSuggestions();
        if (!prefix || prefix.length < 2) return;

        const lowerPrefix = prefix.toLowerCase();
        const matches = this.suggestions
            .filter(s => s.word.toLowerCase().startsWith(lowerPrefix))
            .slice(0, 8);
        if (matches.length === 0) return;

        const container = document.createElement('div');
        container.className = 'dsl-suggestions';
        container.id        = 'dslSuggestions';

        const TYPE_ICON = {
            'keyword':      '🔑',
            'function':     '📊',
            'lib-function': '📦',
            'lib-command':  '⚡'
        };

        matches.forEach((s, index) => {
            const item = document.createElement('div');
            item.className    = 'suggestion-item' + (index === 0 ? ' active' : '');
            item.dataset.word = s.word;

            item.innerHTML = `
                <span class="suggestion-icon">${TYPE_ICON[s.type] || '📌'}</span>
                <span class="suggestion-word">${s.word}</span>
                <span class="suggestion-desc">${s.desc}</span>
            `;

            item.addEventListener('mousedown', (e) => {
                e.preventDefault();
                this._insertSuggestion(s.word);
            });

            item.addEventListener('mouseenter', () => {
                container.querySelectorAll('.suggestion-item')
                    .forEach(el => el.classList.remove('active'));
                item.classList.add('active');
            });

            container.appendChild(item);
        });

        const caretPos = this.editor.selectionStart;
        const coords   = this._getCaretCoords(this.editor, caretPos);
        const edRect   = this.editor.getBoundingClientRect();

        const wrapper = document.querySelector('.editor-wrapper');
        if (!wrapper) return;

        container.style.position = 'absolute';

        const wrapRect = wrapper.getBoundingClientRect();
        let top  = (edRect.top - wrapRect.top) + coords.y + parseInt(window.getComputedStyle(this.editor).lineHeight || 22);
        let left = (edRect.left - wrapRect.left) + coords.x;

        container.style.top  = top  + 'px';
        container.style.left = left + 'px';

        wrapper.style.position = 'relative';
        wrapper.appendChild(container);

        requestAnimationFrame(() => {
            const cRect = container.getBoundingClientRect();
            const wRect = wrapper.getBoundingClientRect();
            if (cRect.right > wRect.right) {
                container.style.left = Math.max(0, left - (cRect.right - wRect.right)) + 'px';
            }
            if (cRect.bottom > window.innerHeight) {
                const lineH = parseInt(window.getComputedStyle(this.editor).lineHeight || 22);
                container.style.top = (top - cRect.height - lineH) + 'px';
            }
        });
    }

    _hideSuggestions() {
        const el = document.getElementById('dslSuggestions');
        if (el) el.remove();
    }

    _insertSuggestion(word) {
        const textarea  = this.editor;
        const pos       = textarea.selectionStart;
        const text      = textarea.value;

        let start = pos;
        while (start > 0 && /[a-zA-Z0-9_]/.test(text[start - 1])) start--;

        textarea.value = text.slice(0, start) + word + text.slice(pos);

        const newPos = start + word.length;
        textarea.selectionStart = newPos;
        textarea.selectionEnd   = newPos;

        this._hideSuggestions();
        textarea.focus();
        this.updateLineNumbers();
        this._refreshHighlight();
    }

    // ============================================================
    // GESTION DE L'ÉDITEUR
    // ============================================================

    displayAnalysis(name) {
        if (!name || !this.core.payload.analysis[name]) {
            if (this.editor) this.editor.value = '';
            this._refreshHighlight();
            this.updateLineNumbers();
            return;
        }
        this.editor.value = this.core.payload.analysis[name];
        this.updateLineNumbers();
        this._hideSuggestions();
        setTimeout(() => {
            this._refreshHighlight();
            this._syncEditorStyles();
        }, 30);
    }

    shwowAnalysis(me) {
        this.saveCurrentAnalysis();
        this.currentAnalysisName = me.innerText;
        this.displayAnalysis(me.innerText);
        this.highlightCurrentAnalysis();
        this.populateResultSelect();
        this.showStoredResults(me.innerText);
    }

    updateLineNumbers() {
        if (!this.lineNumbers || !this.editor) return;
        const count = this.editor.value.split('\n').length;
        let html = '';
        for (let i = 1; i <= Math.max(count, 10); i++) {
            html += i + '<br>';
        }
        this.lineNumbers.innerHTML = html;
    }

    EventListeners() {
        this.updateLineNumbers();
        
        setTimeout(() => this._syncEditorStyles(), 10);

        this.editor.addEventListener('input', () => {
            this.updateLineNumbers();

            clearTimeout(this.highlightTimeout);
            this.highlightTimeout = setTimeout(() => this._refreshHighlight(), 80);

            const text  = this.editor.value;
            const pos   = this.editor.selectionStart;
            let start   = pos;
            while (start > 0 && /[a-zA-Z0-9_]/.test(text[start - 1])) start--;
            const prefix = text.slice(start, pos);

            if (prefix.length >= 2) {
                this._showSuggestions(prefix);
            } else {
                this._hideSuggestions();
            }
        });

        this.editor.addEventListener('scroll', () => {
            if (this.lineNumbers) {
                this.lineNumbers.scrollTop = this.editor.scrollTop;
            }
        });

        this.editor.addEventListener('keydown', (e) => {
            if (e.ctrlKey && e.key === ' ') {
                e.preventDefault();
                const text  = this.editor.value;
                const pos   = this.editor.selectionStart;
                let start   = pos;
                while (start > 0 && /[a-zA-Z0-9_]/.test(text[start - 1])) start--;
                this._showSuggestions(text.slice(start, pos));
                return;
            }

            const container = document.getElementById('dslSuggestions');

            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && container) {
                e.preventDefault();
                const items = [...container.querySelectorAll('.suggestion-item')];
                if (!items.length) return;

                let idx = items.findIndex(el => el.classList.contains('active'));
                items[idx]?.classList.remove('active');

                if (e.key === 'ArrowDown') {
                    idx = (idx + 1) % items.length;
                } else {
                    idx = (idx - 1 + items.length) % items.length;
                }
                items[idx].classList.add('active');
                items[idx].scrollIntoView({ block: 'nearest' });
                return;
            }

            if (e.key === 'Enter' && !e.shiftKey && container) {
                const active = container.querySelector('.suggestion-item.active');
                if (active) {
                    e.preventDefault();
                    this._insertSuggestion(active.dataset.word);
                    return;
                }
                this._hideSuggestions();
            }

            if (e.key === 'Tab' && container) {
                const active = container.querySelector('.suggestion-item.active');
                if (active) {
                    e.preventDefault();
                    this._insertSuggestion(active.dataset.word);
                    return;
                }
            }

            if (e.key === 'Escape') {
                this._hideSuggestions();
            }
        });

        this.editor.addEventListener('blur', () => {
            setTimeout(() => this._hideSuggestions(), 150);
        });

        document.querySelector(".analysis .left .bottom .box .new")
            .addEventListener("click", (e) => {
                e.preventDefault();
                document.getElementById("modal-new-analysis").style.display = "flex";
            });

        document.querySelector(".analysis .left .bottom .box .delete")
            .addEventListener("click", (e) => {
                e.preventDefault();
                document.getElementById("modal-delete-analysis").style.display = "flex";
            });

        document.querySelector(".modal-delete-analysis .modal-content .btns .cancel")
            .addEventListener("click", () => {
                document.getElementById("modal-delete-analysis").style.display = "none";
            });

        document.querySelector(".modal-new-analysis .modal-content .btns .cancel")
            .addEventListener("click", () => {
                document.getElementById("modal-new-analysis").style.display = "none";
            });

        document.querySelector(".modal-new-analysis .modal-content .btns .add_new")
            .addEventListener("click", async (e) => {
                e.preventDefault();
                const name = document.querySelector(".modal-new-analysis .modal-content .input input").value.trim();
                if (!name) return;

                if (Object.keys(this.core.payload.analysis).includes(name)) {
                    alert(`L'analyse "${name}" existe déjà.`);
                    return;
                }

                this.core.payload.analysis[name] = "# Nouvelle analyse\nLoad demo as data\nDescribe demo";
                this.currentAnalysisName = name;
                this.displayAnalysis(name);
                this.displayListAnalysis();
                this.populateResultSelect();
                await this.core.save();
                document.getElementById("modal-new-analysis").style.display = "none";
                alert(`Le fichier d'analyse "${name}" est sauvegardé avec succès.`);
            });

        document.querySelector(".modal-delete-analysis .modal-content .btns .delete")
            .addEventListener("click", async (e) => {
                e.preventDefault();
                const name = document.querySelector(".modal-delete-analysis .modal-content .input input").value.trim();
                this.deleteAnalysis(name);
            });

        document.addEventListener("keydown", (e) => {
            if (e.ctrlKey && (e.key === "d" || e.key === "D")) {
                e.preventDefault();
                if (this.currentAnalysisName) {
                    this.deleteAnalysis(this.currentAnalysisName);
                }
            }
        });

        document.querySelector(".analysis .left .bottom .box .run")
            .addEventListener("click", async (e) => {
                e.preventDefault();
                await this.runAnalysis();
            });

        this.resultSelect.addEventListener('change', (e) => {
            const selected = e.target.value;
            if (selected) {
                this.showStoredResults(selected);
                if (this.core.payload.analysis[selected]) {
                    this.currentAnalysisName = selected;
                    this.displayAnalysis(selected);
                    this.highlightCurrentAnalysis();
                }
            } else {
                this.resultContent.innerHTML = '<div class="no-results">Aucun résultat à afficher</div>';
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && document.fullscreenElement) {
                document.exitFullscreen();
            }
        });
    }

    // ============================================================
    // MÉTHODES EXISTANTES
    // ============================================================

    async deleteAnalysis(name) {
        if (!this.core.sessionName) {
            alert("Aucune session selectionnée!");
            return;
        }
        const names = Object.keys(this.core.payload.analysis);
        if (!names.includes(name)) {
            alert(`Le fichier d'analyse "${name}" n'existe pas!`);
            return;
        }
        if (!confirm(`Êtes-vous sûr de vouloir supprimer l'analyse "${name}" ?\nCette action est irréversible !`)) return;

        delete this.core.payload.analysis[name];
        this.core.deleteResults(name);

        const remaining = Object.keys(this.core.payload.analysis);
        this.currentAnalysisName = remaining[0] || null;
        this.displayAnalysis(this.currentAnalysisName);
        this.displayListAnalysis();
        this.populateResultSelect();
        await this.core.save();
        document.getElementById("modal-delete-analysis").style.display = "none";
        alert(`L'analyse "${name}" supprimée avec succès!`);

        if (this.currentAnalysisName) {
            this.showStoredResults(this.currentAnalysisName);
        } else {
            this.resultContent.innerHTML = '<div class="no-results">Aucune analyse disponible</div>';
        }
    }

    async saveCurrentAnalysis() {
        if (!this.currentAnalysisName) {
            alert('Aucune analyse selectionnée!');
            return;
        }
        this.core.payload.analysis[this.currentAnalysisName] = this.editor.value;
        await this.core.save();
    }

    async runAnalysis() {
        const code   = this.editor.value;
        const settings = this.core.getSettings();
        const runBtn = document.querySelector(".analysis .left .bottom .box .run");

        await this.saveCurrentAnalysis();
        this.showAnalysisLoading();

        if (runBtn) {
            runBtn.classList.add("running");
            runBtn.style.pointerEvents = "none";
        }

        try {
            const result = await pywebview.api.evaluate_dsl(code, this.core.payload);

            if (result.success) {
                this.core.payload = result.datas;
                this.lastResults  = result.messages;
                this.core.storeResults(this.currentAnalysisName, result.messages);
                this.showResultsInResultTab(result.messages, settings);
                this.displayResultsInAnalysis(result.messages, settings);
                this.populateResultSelect();
                await this.core.save();
            } else {
                const errorResults = result.messages || [{
                    type: 'error',
                    content: result.errors?.join('\n') || 'Erreur inconnue'
                }];
                this.lastResults = errorResults;
                this.core.storeResults(this.currentAnalysisName, errorResults);
                this.showResultsInResultTab(errorResults, settings);
                this.displayResultsInAnalysis(errorResults, settings);
                this.populateResultSelect();
            }
        } catch (error) {
            console.error("Erreur lors de l'exécution:", error);
            const errorResults = [{
                type: 'error',
                content: `Erreur inattendue : ${error?.message || error}`
            }];
            this.core.storeResults(this.currentAnalysisName, errorResults);
            this.showResultsInResultTab(errorResults, settings);
            this.displayResultsInAnalysis(errorResults, settings);
        } finally {
            if (runBtn) {
                runBtn.classList.remove("running");
                runBtn.style.pointerEvents = "";
            }
            this.showResultTab();
        }
    }

    showResultsInResultTab(results, settings) {
        displayEvaluatorResults(results, settings, this.resultContent);
        this.hasResults = true;
    }

    displayResultsInAnalysis(results, settings) {
        const rightPanel = document.querySelector(".analysis .right");
        if (!rightPanel) return;
        rightPanel.innerHTML = "";

        if (!results || results.length === 0) {
            rightPanel.innerHTML = '<div class="no-results">Aucun résultat à afficher</div>';
            return;
        }

        const container = document.createElement("div");
        container.className = "evaluator-results";
        this.buildResultSections(container, this.groupResults(results));
        rightPanel.appendChild(container);
    }

    groupResults(results) {
        const grouped = {
            table: [], analysis: [], stats: [], describe: [],
            describe_all: [], summary: [], svg: [], info: [],
            success: [], error: [], lib_command: []
        };
        results.forEach(result => {
            if (result.type === 'svg') {
                grouped.svg.push(result);
            } else if (result.type === 'analysis' && result.content?.type === 'stats') {
                grouped.stats.push(result);
            } else if (result.type === 'analysis' && result.content?.type === 'describe') {
                grouped.describe.push(result.content);
            } else if (result.type === 'analysis' && result.content?.type === 'describe_all') {
                grouped.describe_all.push(result.content);
            } else if (result.type === 'analysis' && result.content?.type === 'summary') {
                grouped.summary.push(result.content);
            } else if (result.type === 'lib_command') {
                grouped.lib_command.push(result);
            } else if (grouped[result.type] !== undefined) {
                grouped[result.type].push(result);
            } else {
                grouped.info.push(result);
            }
        });
        return grouped;
    }

    buildResultSections(container, grouped) {
        if (grouped.error.length > 0)        container.appendChild(createErrorSection(grouped.error));
        if (grouped.svg.length > 0)          container.appendChild(createSVGSection(grouped.svg));
        if (grouped.lib_command.length > 0)  container.appendChild(createLibCommandSection(grouped.lib_command));
        if (grouped.table.length > 0)        container.appendChild(createTableSection(grouped.table));
        grouped.summary.forEach(s  => container.appendChild(createSummarySection(s)));
        grouped.describe.forEach(d => container.appendChild(createDescribeSection(d)));
        grouped.describe_all.forEach(d => container.appendChild(createDescribeAllSection(d)));
        if (grouped.analysis.length > 0)     container.appendChild(createAnalysisSection(grouped.analysis));
        if (grouped.stats.length > 0)        container.appendChild(createStatsSection(grouped.stats));
        if (grouped.success.length > 0 || grouped.info.length > 0) {
            container.appendChild(createInfoSection([...grouped.success, ...grouped.info]));
        }
    }

    showStoredResults(name) {
        const results = this.core.getResults(name);
        if (results && results.length > 0) {
            this.showResultsInResultTab(results, this.core.getSettings());
            this.hasResults = true;
        } else {
            this.resultContent.innerHTML = '<div class="no-results">Aucun résultat pour cette analyse</div>';
            this.hasResults = false;
        }
    }

    showResultTab() {
        const resultTab = document.getElementById('resultTab');
        if (resultTab) {
            resultTab.style.display = 'block';
            document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
            resultTab.classList.add('active');
        }
        if (typeof dataManager !== 'undefined' && dataManager.switchTab) {
            dataManager.switchTab('result');
        }
    }

    showAnalysisLoading() {
        this.resultContent.innerHTML = `
            <div class="analysis-loading">
                <div class="analysis-loading-spinner"></div>
                <div class="analysis-loading-text">Analyse en cours...</div>
            </div>
        `;
    }

    displayListAnalysis() {
        const names = Object.keys(this.core.payload.analysis);
        this.list_analysis.innerHTML = "";
        for (const name of names) {
            const div = document.createElement("div");
            div.className = "div";
            div.innerHTML = `<div class="${name === this.currentAnalysisName ? 'active' : ''}"
                onclick="analysisManager.shwowAnalysis(this)"
                ondblclick="analysisManager.deleteAnalysis(this.innerText)">${name}</div>`;
            this.list_analysis.appendChild(div);
        }
    }

    highlightCurrentAnalysis() {
        if (!this.list_analysis) return;
        this.list_analysis.querySelectorAll(".div div").forEach(item => {
            item.classList.toggle("active", item.textContent === this.currentAnalysisName);
        });
    }

    populateResultSelect() {
        const names = Object.keys(this.core.payload.analysis);
        const withResults = this.core.getAnalysesWithResults();

        this.resultSelect.innerHTML = '<option value="">-- Sélectionner une analyse --</option>';
        for (const name of names) {
            const opt = document.createElement("option");
            opt.value = name;
            opt.textContent = name + (withResults.includes(name) ? ' 📊' : '');
            if (withResults.includes(name)) opt.dataset.hasResults = 'true';
            if (name === this.currentAnalysisName) opt.selected = true;
            this.resultSelect.appendChild(opt);
        }
    }
}

// ============================================================
// FONCTIONS D'AFFICHAGE DES RÉSULTATS
// ============================================================

function displayEvaluatorResults(results, settings = {}, container = null) {
    const target = container || document.querySelector(".analysis .right");
    if (!target) return;
    target.innerHTML = "";

    if (!results || results.length === 0) {
        target.innerHTML = '<div class="no-results">Aucun résultat à afficher</div>';
        return;
    }

    const wrap = document.createElement("div");
    wrap.className = "evaluator-results";

    const grouped = {
        table: [], analysis: [], stats: [], describe: [],
        describe_all: [], summary: [], svg: [], info: [],
        success: [], error: [], lib_command: []
    };

    results.forEach(r => {
        if (r.type === 'svg') {
            grouped.svg.push(r);
        } else if (r.type === 'analysis' && r.content?.type === 'stats') {
            grouped.stats.push(r);
        } else if (r.type === 'analysis' && r.content?.type === 'describe') {
            grouped.describe.push(r.content);
        } else if (r.type === 'analysis' && r.content?.type === 'describe_all') {
            grouped.describe_all.push(r.content);
        } else if (r.type === 'analysis' && r.content?.type === 'summary') {
            grouped.summary.push(r.content);
        } else if (r.type === 'lib_command') {
            grouped.lib_command.push(r);
        } else if (grouped[r.type] !== undefined) {
            grouped[r.type].push(r);
        } else {
            grouped.info.push(r);
        }
    });

    if (grouped.error.length > 0)        wrap.appendChild(createErrorSection(grouped.error));
    if (grouped.svg.length > 0)          wrap.appendChild(createSVGSection(grouped.svg));
    if (grouped.lib_command.length > 0)  wrap.appendChild(createLibCommandSection(grouped.lib_command));
    if (grouped.table.length > 0)        wrap.appendChild(createTableSection(grouped.table));
    grouped.summary.forEach(s  => wrap.appendChild(createSummarySection(s)));
    grouped.describe.forEach(d => wrap.appendChild(createDescribeSection(d)));
    grouped.describe_all.forEach(d => wrap.appendChild(createDescribeAllSection(d)));
    if (grouped.analysis.length > 0)     wrap.appendChild(createAnalysisSection(grouped.analysis));
    if (grouped.stats.length > 0)        wrap.appendChild(createStatsSection(grouped.stats));
    if (grouped.success.length > 0 || grouped.info.length > 0) {
        wrap.appendChild(createInfoSection([...grouped.success, ...grouped.info]));
    }

    target.appendChild(wrap);
}

// ============================================================
// FORMAT COMPLEX RESULT - VERSION AMÉLIORÉE
// ============================================================

function formatComplexResult(obj) {
    if (!obj || typeof obj !== 'object') return String(obj);
    
    let html = '<div class="complex-result">';
    
    if (Array.isArray(obj)) {
        if (obj.length === 0) {
            html += '<div class="empty-array">📭 Tableau vide</div>';
        } else {
            html += `<div class="complex-array-header">📋 Tableau (${obj.length} éléments)</div>`;
            html += '<ul class="complex-list">';
            obj.forEach((item, index) => {
                const isObject = item && typeof item === 'object';
                const isArray = Array.isArray(item);
                const icon = isArray ? '📁' : isObject ? '📄' : '•';
                html += `<li class="complex-list-item ${isObject ? 'has-children' : ''}">
                    <span class="list-item-index">${index + 1}.</span>
                    <span class="list-item-icon">${icon}</span>
                    <span class="list-item-content">${typeof item === 'object' ? formatComplexResult(item) : formatSimpleValue(item)}</span>
                </li>`;
            });
            html += '</ul>';
        }
    } else if (obj.type && obj.type === 'dataframe') {
        html += `<div class="dataframe-result">
            <div class="dataframe-header">📊 DataFrame</div>
            <div class="dataframe-info">
                <span class="dataframe-shape">${obj.shape ? `${obj.shape[0]} lignes × ${obj.shape[1]} colonnes` : ''}</span>
            </div>
            ${obj.columns ? `<div class="dataframe-columns">Colonnes: ${obj.columns.join(', ')}</div>` : ''}
            ${obj.preview ? createDataframePreview(obj) : ''}
        </div>`;
    } else {
        const entries = Object.entries(obj);
        const hasNested = entries.some(([_, v]) => v && typeof v === 'object');
        
        html += `<div class="object-result ${hasNested ? 'nested' : 'flat'}">`;
        html += `<div class="object-header">📄 Objet (${entries.length} propriétés)</div>`;
        
        const simpleProps = entries.filter(([_, v]) => !v || typeof v !== 'object');
        const complexProps = entries.filter(([_, v]) => v && typeof v === 'object');
        
        if (simpleProps.length > 0) {
            html += '<div class="object-simple-props">';
            simpleProps.forEach(([k, v]) => {
                html += `<div class="object-entry simple">
                    <span class="object-key">${escapeHtml(k)}</span>
                    <span class="object-value">${formatSimpleValue(v)}</span>
                </div>`;
            });
            html += '</div>';
        }
        
        if (complexProps.length > 0) {
            html += '<div class="object-complex-props">';
            complexProps.forEach(([k, v]) => {
                const isArray = Array.isArray(v);
                const icon = isArray ? '📁' : '📦';
                html += `<div class="object-entry complex">
                    <span class="object-key">${escapeHtml(k)}</span>
                    <span class="object-value-wrapper">
                        <span class="complex-indicator">${icon}</span>
                        ${formatComplexResult(v)}
                    </span>
                </div>`;
            });
            html += '</div>';
        }
        
        html += '</div>';
    }
    
    html += '</div>';
    return html;
}

function formatSimpleValue(value) {
    if (value === null || value === undefined) {
        return '<span class="null-value">NULL</span>';
    }
    if (typeof value === 'number') {
        if (Number.isInteger(value)) {
            return `<span class="number-value">${value}</span>`;
        }
        return `<span class="number-value">${value.toFixed(6)}</span>`;
    }
    if (typeof value === 'boolean') {
        return `<span class="boolean-value ${value ? 'true' : 'false'}">${value ? '✅ Vrai' : '❌ Faux'}</span>`;
    }
    if (typeof value === 'string') {
        const display = value.length > 100 ? value.slice(0, 100) + '…' : value;
        return `<span class="string-value" title="${escapeHtml(value)}">"${escapeHtml(display)}"</span>`;
    }
    return escapeHtml(String(value));
}

function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function createDataframePreview(df) {
    if (!df.preview || df.preview.length === 0) return '';
    
    let html = '<div class="dataframe-preview"><table class="dataframe-table"><thead><tr>';
    html += '<th class="row-header">#</th>';
    if (df.columns) {
        df.columns.forEach(col => {
            html += `<th>${escapeHtml(col)}</th>`;
        });
    }
    html += '</tr></thead><tbody>';
    
    df.preview.forEach((row, idx) => {
        html += `<tr>`;
        html += `<td class="row-index">${idx + 1}</td>`;
        if (df.columns) {
            df.columns.forEach(col => {
                const val = row[col];
                html += `<td>${formatSimpleValue(val)}</td>`;
            });
        }
        html += `</tr>`;
    });
    
    html += '</tbody></table>';
    if (df.shape && df.shape[0] > df.preview.length) {
        html += `<div class="dataframe-more">... et ${df.shape[0] - df.preview.length} lignes supplémentaires</div>`;
    }
    html += '</div>';
    return html;
}

// ============================================================
// SECTIONS DE RÉSULTATS
// ============================================================

function createLibCommandSection(libCommands) {
    const section = document.createElement("div");
    section.className = "results-section lib-command-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = '📦 Commandes de librairie';
    section.appendChild(title);
    addSectionCopyButton(title, () => section);

    libCommands.forEach(cmd => {
        const content = cmd.content || {};
        const card = document.createElement("div");
        card.className = "lib-command-card";

        const header = document.createElement("div");
        header.className = "lib-command-header";

        const nameSpan = document.createElement("span");
        nameSpan.className = "lib-command-name";
        nameSpan.textContent = content.command || 'Commande inconnue';

        const srcSpan = document.createElement("span");
        srcSpan.className = "lib-command-source";
        srcSpan.textContent = `📁 ${content.source || '?'}`;

        header.appendChild(nameSpan);
        header.appendChild(srcSpan);

        if (content.columns?.length > 0) {
            const b = document.createElement("span");
            b.className = "lib-command-badge";
            b.textContent = `Colonnes: ${content.columns.join(', ')}`;
            header.appendChild(b);
        }

        if (content.kwargs && Object.keys(content.kwargs).length > 0) {
            const kStr = Object.entries(content.kwargs).map(([k,v]) => {
                if (typeof v === 'string') return `${k}="${v}"`;
                if (Array.isArray(v))     return `${k}=[${v.join(', ')}]`;
                return `${k}=${v}`;
            }).join(', ');
            const b = document.createElement("span");
            b.className = "lib-command-badge";
            b.textContent = `Paramètres: ${kStr}`;
            header.appendChild(b);
        }

        if (content.alias) {
            const b = document.createElement("span");
            b.className = "lib-command-badge alias";
            b.textContent = `→ ${content.alias}`;
            header.appendChild(b);
        }

        const rtBadge = document.createElement("span");
        rtBadge.className = `lib-command-badge result-type ${content.result_type === 'dataframe' ? 'dataframe' : 'value'}`;
        rtBadge.textContent = content.result_type === 'dataframe' ? '📊 DataFrame' : '📈 Résultat';
        header.appendChild(rtBadge);
        card.appendChild(header);

        if (content.result_type === 'dataframe' && content.preview) {
            const tw = document.createElement("div");
            tw.className = "table-wrapper";
            const table = document.createElement("table");
            table.className = "data-preview";
            const thead = document.createElement("thead");
            const hrow = document.createElement("tr");
            const thIdx = document.createElement("th");
            thIdx.textContent = "#";
            hrow.appendChild(thIdx);
            (content.columns_list || []).forEach((col, ci) => {
                const th = document.createElement("th");
                th.textContent = col;
                if (content.types?.[ci]) th.title = `Type: ${content.types[ci]}`;
                hrow.appendChild(th);
            });
            thead.appendChild(hrow);
            table.appendChild(thead);

            const tbody = document.createElement("tbody");
            (content.preview || []).forEach((row, idx) => {
                const tr = document.createElement("tr");
                const tdI = document.createElement("td");
                tdI.className = "row-index";
                tdI.textContent = idx + 1;
                tr.appendChild(tdI);
                (content.columns_list || []).forEach(col => {
                    const td = document.createElement("td");
                    const v  = row[col];
                    if (v === null || v === undefined)   { td.textContent = "NULL"; td.className = "null-value"; }
                    else if (typeof v === 'boolean')     { td.textContent = v ? "✓" : "✗"; td.className = v ? "boolean-true" : "boolean-false"; }
                    else if (typeof v === 'number')      { td.textContent = v; td.className = "number-value"; }
                    else {
                        td.textContent = String(v).length > 50 ? String(v).slice(0, 50) + '…' : String(v);
                        if (String(v).length > 50) td.title = String(v);
                    }
                    tr.appendChild(td);
                });
                tbody.appendChild(tr);
            });
            table.appendChild(tbody);
            tw.appendChild(table);
            card.appendChild(tw);

            if (content.shape) {
                const mi = document.createElement("div");
                mi.className = "table-more-info";
                mi.textContent = `${content.shape[0]} lignes × ${content.shape[1]} colonnes`;
                if (content.shape[0] > (content.preview || []).length) {
                    mi.textContent += ` (affichage des ${(content.preview || []).length} premières lignes)`;
                }
                card.appendChild(mi);
            }
        } else {
            const rc = document.createElement("div");
            rc.className = "lib-command-result";
            const rl = document.createElement("span");
            rl.className = "result-label";
            rl.textContent = "Résultat:";
            const rv = document.createElement("span");
            rv.className = "result-value";
            const val = content.result;
            if (typeof val === 'number')                { rv.textContent = Number.isInteger(val) ? val : val.toFixed(6); rv.classList.add("number-value"); }
            else if (val === null || val === undefined) { rv.textContent = "NULL"; rv.classList.add("null-value"); }
            else if (typeof val === 'boolean')          { rv.textContent = val ? "Vrai" : "Faux"; }
            else if (typeof val === 'object')           { rv.innerHTML = formatComplexResult(val); }
            else                                        { rv.textContent = String(val); }
            rc.appendChild(rl);
            rc.appendChild(rv);
            card.appendChild(rc);
        }

        section.appendChild(card);
    });
    return section;
}

function createErrorSection(errors) {
    const section = document.createElement("div");
    section.className = "results-section error-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = '❌ Erreurs';
    section.appendChild(title);
    addSectionCopyButton(title, () => section);

    errors.forEach(error => {
        const card = document.createElement("div");
        card.className = "error-card";
        let msg = error.content;
        if (typeof msg === 'object') msg = msg.message || JSON.stringify(msg);
        card.innerHTML = `<div class="error-line">Ligne ${error.line || '?'}</div><div class="error-message">${msg}</div>`;
        section.appendChild(card);
    });
    return section;
}

function createTableSection(tables) {
    const section = document.createElement("div");
    section.className = "results-section table-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = '📊 Tables';
    section.appendChild(title);
    addSectionCopyButton(title, () => section);

    tables.forEach(table => {
        const card = document.createElement("div");
        card.className = "table-card";
        const header = document.createElement("div");
        header.className = "table-header";
        header.innerHTML = `<span class="table-name">${table.content.name || 'Table'}</span><span class="table-dimensions">${table.content.shape?.[0] || 0} lignes × ${table.content.shape?.[1] || 0} colonnes</span>`;
        header.appendChild(createCopyButton(() => card, '📋 Copier le tableau'));
        card.appendChild(header);

        if (table.content.preview?.length > 0) {
            const tw = document.createElement("div");
            tw.className = "table-wrapper";
            const ht = document.createElement("table");
            ht.className = "data-preview";
            const thead = document.createElement("thead");
            const hr = document.createElement("tr");
            const thI = document.createElement("th");
            thI.textContent = "#";
            hr.appendChild(thI);
            table.content.columns.forEach(col => {
                const th = document.createElement("th");
                th.textContent = col;
                th.title = `Type: ${table.content.types?.[table.content.columns.indexOf(col)] || 'unknown'}`;
                hr.appendChild(th);
            });
            thead.appendChild(hr);
            ht.appendChild(thead);

            const tbody = document.createElement("tbody");
            table.content.preview.forEach((row, idx) => {
                const tr = document.createElement("tr");
                const tdI = document.createElement("td");
                tdI.className = "row-index";
                tdI.textContent = idx + 1;
                tr.appendChild(tdI);
                table.content.columns.forEach(col => {
                    const td = document.createElement("td");
                    const v  = row[col];
                    if (v === null || v === undefined)  { td.textContent = "NULL"; td.className = "null-value"; }
                    else if (typeof v === 'boolean')    { td.textContent = v ? "✓" : "✗"; td.className = v ? "boolean-true" : "boolean-false"; }
                    else if (typeof v === 'number')     { td.textContent = v; td.className = "number-value"; }
                    else                                { td.textContent = String(v); }
                    tr.appendChild(td);
                });
                tbody.appendChild(tr);
            });
            ht.appendChild(tbody);
            tw.appendChild(ht);
            card.appendChild(tw);

            if (table.content.shape?.[0] > table.content.preview.length) {
                const mi = document.createElement("div");
                mi.className = "table-more-info";
                mi.textContent = `... et ${table.content.shape[0] - table.content.preview.length} lignes supplémentaires`;
                card.appendChild(mi);
            }
        }
        section.appendChild(card);
    });
    return section;
}

function createAnalysisSection(analyses) {
    const section = document.createElement("div");
    section.className = "results-section analysis-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = '📈 Analyses';
    section.appendChild(title);
    addSectionCopyButton(title, () => section);

    analyses.forEach(analysis => {
        const card = document.createElement("div");
        card.className = "analysis-card";
        const header = document.createElement("div");
        header.className = "analysis-header";
        header.innerHTML = `<span class="analysis-name">${analysis.content.name || 'Analyse'}</span><span class="analysis-target">cible: ${analysis.content.target || '?'}</span>`;
        card.appendChild(header);

        if (analysis.content.results) {
            const grid = document.createElement("div");
            grid.className = "analysis-results-grid";
            Object.entries(analysis.content.results).forEach(([k, v]) => {
                const item = document.createElement("div");
                item.className = "analysis-result-item";
                let fv = typeof v === 'number' ? v.toFixed(4) : v == null ? "NULL" : typeof v === 'boolean' ? (v ? "Vrai" : "Faux") : typeof v === 'object' ? JSON.stringify(v) : v;
                item.innerHTML = `<span class="result-key">${k}:</span><span class="result-value">${fv}</span>`;
                grid.appendChild(item);
            });
            card.appendChild(grid);
        }

        if (analysis.content.options && Object.keys(analysis.content.options).length > 0) {
            const opt = document.createElement("div");
            opt.className = "analysis-options";
            opt.innerHTML = `<span>Options: ${JSON.stringify(analysis.content.options)}</span>`;
            card.appendChild(opt);
        }
        section.appendChild(card);
    });
    return section;
}

function createInfoSection(messages) {
    const section = document.createElement("div");
    section.className = "results-section info-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = 'ℹ️ Informations';
    section.appendChild(title);
    addSectionCopyButton(title, () => section);

    messages.forEach(msg => {
        const card = document.createElement("div");
        card.className = `info-card ${msg.type}`;
        const icon = msg.type === 'success' ? '✅' : 'ℹ️';
        card.innerHTML = `
            <span class="info-icon">${icon}</span>
            <span class="info-message">${msg.content || msg.content?.message || JSON.stringify(msg.content)}</span>
            ${msg.line ? `<span class="info-line">ligne ${msg.line}</span>` : ''}
        `;
        section.appendChild(card);
    });
    return section;
}

function createDescribeSection(results) {
    const section = document.createElement("div");
    section.className = "results-section describe-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = `📊 Statistiques descriptives - ${results.target || 'Table'}`;
    section.appendChild(title);
    addSectionCopyButton(title, () => section);

    const data   = results.results || {};
    const format = results.format  || 'table';

    if (Object.keys(data).length === 0) {
        const em = document.createElement("div");
        em.className = "empty-message";
        em.textContent = "Aucune colonne numérique trouvée";
        section.appendChild(em);
        return section;
    }

    const metrics = [
        { key: 'count', label: 'Count' }, { key: 'mean', label: 'Mean' },
        { key: 'std',   label: 'Std Dev' }, { key: 'min', label: 'Min' },
        { key: '25%',   label: '25%' }, { key: '50%', label: '50% (Median)' },
        { key: '75%',   label: '75%' }, { key: 'max', label: 'Max' },
        { key: 'skew',  label: 'Skewness' }, { key: 'kurt', label: 'Kurtosis' }
    ];

    if (format === 'table') {
        const tw = document.createElement("div");
        tw.className = "table-wrapper stats-table";
        const table = document.createElement("table");
        table.className = "stats-table";
        const thead = document.createElement("thead");
        const hr = document.createElement("tr");
        const thM = document.createElement("th");
        thM.textContent = "Métrique";
        hr.appendChild(thM);
        Object.keys(data).forEach(col => {
            const th = document.createElement("th");
            th.textContent = col;
            hr.appendChild(th);
        });
        thead.appendChild(hr);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");
        metrics.forEach(m => {
            const row = document.createElement("tr");
            const tdM = document.createElement("td");
            tdM.className = "metric-name";
            tdM.textContent = m.label;
            row.appendChild(tdM);
            Object.keys(data).forEach(col => {
                const td = document.createElement("td");
                const v  = data[col]?.[m.key];
                if (v === undefined || v === null || (typeof v === 'number' && isNaN(v))) {
                    td.textContent = "-"; td.className = "null-value";
                } else {
                    td.textContent = typeof v === 'number' ? v.toFixed(4) : v;
                    if (typeof v === 'number') td.className = "number-value";
                }
                row.appendChild(td);
            });
            tbody.appendChild(row);
        });
        table.appendChild(tbody);
        tw.appendChild(table);
        section.appendChild(tw);
    } else {
        const grid = document.createElement("div");
        grid.className = "stats-cards-grid";
        Object.entries(data).forEach(([colName, stats]) => {
            const card = document.createElement("div");
            card.className = "stats-card";
            const header = document.createElement("div");
            header.className = "stats-card-header";
            header.innerHTML = `<h3>${colName}</h3>`;
            card.appendChild(header);
            const body = document.createElement("div");
            body.className = "stats-card-body";
            metrics.forEach(m => {
                const row = document.createElement("div");
                row.className = "stat-row";
                const sl = document.createElement("span");
                sl.className = "stat-label";
                sl.textContent = m.label + ":";
                const sv = document.createElement("span");
                sv.className = "stat-value";
                const v = stats[m.key];
                if (v === undefined || v === null || (typeof v === 'number' && isNaN(v))) {
                    sv.textContent = "-"; sv.classList.add("null-value");
                } else {
                    sv.textContent = typeof v === 'number' ? v.toFixed(4) : v;
                }
                row.appendChild(sl);
                row.appendChild(sv);
                body.appendChild(row);
            });
            card.appendChild(body);
            grid.appendChild(card);
        });
        section.appendChild(grid);
    }
    return section;
}

function createDescribeAllSection(results) {
    const section = document.createElement("div");
    section.className = "results-section describe-all-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = `📈 Statistiques complètes - ${results.target || 'Table'}`;
    section.appendChild(title);
    addSectionCopyButton(title, () => section);

    if (results.shape) {
        const bar = document.createElement("div");
        bar.className = "info-bar";
        bar.innerHTML = `<span class="info-badge">📊 ${results.shape[0]} lignes</span><span class="info-badge">📋 ${results.shape[1]} colonnes</span>`;
        section.appendChild(bar);
    }

    const data = results.results || {};
    const tabsC = document.createElement("div");
    tabsC.className = "stats-tabs";
    const numTab = document.createElement("div");
    numTab.className = "stats-tab active";
    numTab.textContent = "Numériques";
    const catTab = document.createElement("div");
    catTab.className = "stats-tab";
    catTab.textContent = "Catégorielles";
    tabsC.appendChild(numTab);
    tabsC.appendChild(catTab);
    section.appendChild(tabsC);

    const numC = document.createElement("div");
    numC.className = "stats-content active";
    const catC = document.createElement("div");
    catC.className = "stats-content";

    const numCols = [], catCols = [];
    Object.entries(data).forEach(([col, info]) => {
        if (info.type === 'numeric') numCols.push([col, info]);
        else catCols.push([col, info]);
    });

    const numStats = [
        { label:'Count',   key:'count'  }, { label:'Missing', key:'missing' },
        { label:'Mean',    key:'mean'   }, { label:'Std Dev',  key:'std'    },
        { label:'Min',     key:'min'    }, { label:'Max',      key:'max'    },
        { label:'Median',  key:'median' }
    ];
    const catStats = [
        { label:'Count',   key:'count'  }, { label:'Missing', key:'missing' },
        { label:'Unique',  key:'unique' }, { label:'Top',      key:'top'    },
        { label:'Freq',    key:'freq'   }, { label:'Entropy',  key:'entropy'}
    ];

    function buildStatCard(colName, stats, statList, extraClass) {
        const card = document.createElement("div");
        card.className = `stats-card ${extraClass}`;
        const header = document.createElement("div");
        header.className = "stats-card-header";
        header.innerHTML = `<h3>${colName}</h3><span class="col-type">${extraClass === 'numeric' ? '🔢 numérique' : '🏷️ catégorielle'}</span>`;
        card.appendChild(header);
        const body = document.createElement("div");
        body.className = "stats-card-body";
        statList.forEach(m => {
            const row = document.createElement("div");
            row.className = "stat-row";
            const sl = document.createElement("span");
            sl.className = "stat-label";
            sl.textContent = m.label + ":";
            const sv = document.createElement("span");
            sv.className = "stat-value";
            const v = stats[m.key];
            if (v === undefined || v === null) {
                sv.textContent = "-";
            } else if (typeof v === 'number' && (m.label === 'Entropy' || extraClass === 'numeric')) {
                sv.textContent = Number.isInteger(v) ? v : v.toFixed(4);
            } else {
                sv.textContent = v;
            }
            row.appendChild(sl);
            row.appendChild(sv);
            body.appendChild(row);
        });
        card.appendChild(body);
        return card;
    }

    if (numCols.length > 0) {
        const g = document.createElement("div");
        g.className = "stats-cards-grid";
        numCols.forEach(([col, info]) => g.appendChild(buildStatCard(col, info, numStats, 'numeric')));
        numC.appendChild(g);
    } else {
        const em = document.createElement("div");
        em.className = "empty-message";
        em.textContent = "Aucune colonne numérique";
        numC.appendChild(em);
    }

    if (catCols.length > 0) {
        const g = document.createElement("div");
        g.className = "stats-cards-grid";
        catCols.forEach(([col, info]) => g.appendChild(buildStatCard(col, info, catStats, 'categorical')));
        catC.appendChild(g);
    } else {
        const em = document.createElement("div");
        em.className = "empty-message";
        em.textContent = "Aucune colonne catégorielle";
        catC.appendChild(em);
    }

    section.appendChild(numC);
    section.appendChild(catC);

    numTab.addEventListener('click', () => {
        numTab.classList.add('active'); catTab.classList.remove('active');
        numC.classList.add('active');   catC.classList.remove('active');
    });
    catTab.addEventListener('click', () => {
        catTab.classList.add('active'); numTab.classList.remove('active');
        catC.classList.add('active');   numC.classList.remove('active');
    });

    return section;
}

function createSummarySection(results) {
    const section = document.createElement("div");
    section.className = "results-section summary-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = `📋 Résumé - ${results.target || 'Table'}`;
    section.appendChild(title);
    addSectionCopyButton(title, () => section);

    const data = results.results || {};
    const grid = document.createElement("div");
    grid.className = "summary-grid";

    [
        { label:'Lignes',               value: data.shape?.[0] },
        { label:'Colonnes',             value: data.shape?.[1] },
        { label:'Total cellules',       value: data.total_cells },
        { label:'Cellules manquantes',  value: data.missing_cells },
        { label:'Colonnes numériques',  value: data.numeric_columns },
        { label:'Colonnes catégorielles', value: data.categorical_columns }
    ].forEach(m => {
        const card = document.createElement("div");
        card.className = "summary-card";
        const v = document.createElement("div");
        v.className = "summary-value";
        v.textContent = m.value !== undefined ? m.value : '-';
        const l = document.createElement("div");
        l.className = "summary-label";
        l.textContent = m.label;
        card.appendChild(v);
        card.appendChild(l);
        grid.appendChild(card);
    });
    section.appendChild(grid);

    if (data.columns?.length > 0) {
        const cl = document.createElement("div");
        cl.className = "columns-list";
        const ct = document.createElement("div");
        ct.className = "columns-title";
        ct.textContent = "Colonnes:";
        cl.appendChild(ct);
        const cg = document.createElement("div");
        cg.className = "columns-grid";
        data.columns.forEach(col => {
            const tag = document.createElement("span");
            tag.className = "column-tag";
            tag.textContent = col;
            cg.appendChild(tag);
        });
        cl.appendChild(cg);
        section.appendChild(cl);
    }
    return section;
}

function createSVGSection(svgs) {
    const section = document.createElement("div");
    section.className = "results-section svg-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = '📈 Graphiques';
    section.appendChild(title);

    svgs.forEach((svg, index) => {
        const card = document.createElement("div");
        card.className = "svg-card";
        card.dataset.index = index;

        const header = document.createElement("div");
        header.className = "svg-header";
        header.innerHTML = `<span class="svg-title">${svg.content?.title || 'Graphique'}</span>`;
        card.appendChild(header);

        const controls = document.createElement("div");
        controls.className = "svg-controls";

        const dlBtn = document.createElement("button");
        dlBtn.innerHTML = '💾 Télécharger';
        dlBtn.title = "Télécharger en PNG";
        dlBtn.onclick = (e) => { e.stopPropagation(); downloadSVGAsPNG(container, svg.content?.title); };

        const fsBtn = document.createElement("button");
        fsBtn.innerHTML = '🖥️ Plein écran';
        fsBtn.onclick = (e) => { e.stopPropagation(); toggleFullscreen(container); };

        controls.appendChild(dlBtn);
        controls.appendChild(fsBtn);
        card.appendChild(controls);

        const container = document.createElement("div");
        container.className = "svg-container";
        container.innerHTML = svg.content?.content || '';
        card.appendChild(container);

        section.appendChild(card);
    });
    return section;
}

// ============================================================
// CREATE STATS SECTION - VERSION AMÉLIORÉE
// ============================================================

function createStatsSection(stats) {
    const section = document.createElement("div");
    section.className = "results-section stats-section";
    const title = document.createElement("div");
    title.className = "section-title";
    title.innerHTML = '📊 Statistiques avancées';
    section.appendChild(title);
    addSectionCopyButton(title, () => section);

    const grid = document.createElement("div");
    grid.className = "stats-grid";

    stats.forEach(stat => {
        const card = document.createElement("div");
        card.className = "stats-card";
        
        const header = document.createElement("div");
        header.className = "stats-header";
        
        const nameSpan = document.createElement("span");
        nameSpan.className = "stats-name";
        nameSpan.textContent = stat.content?.name || 'Analyse statistique';
        
        const targetSpan = document.createElement("span");
        targetSpan.className = "stats-target";
        targetSpan.textContent = `cible: ${stat.content?.target || '?'}`;
        
        header.appendChild(nameSpan);
        header.appendChild(targetSpan);
        card.appendChild(header);

        const body = document.createElement("div");
        body.className = "stats-body";

        if (stat.content?.results) {
            const resultsGrid = document.createElement("div");
            resultsGrid.className = "stats-results-grid";
            
            const entries = Object.entries(stat.content.results);
            
            // Grouper les résultats par type
            const simpleValues = [];
            const pValues = [];
            const confidenceIntervals = [];
            const complexValues = [];
            
            entries.forEach(([k, v]) => {
                const keyLower = k.toLowerCase();
                if (keyLower.includes('pvalue') || keyLower.includes('p_value') || keyLower.includes('p-val') || keyLower.includes('pvalue_')) {
                    pValues.push([k, v]);
                } else if (keyLower.includes('ci') || keyLower.includes('interval') || keyLower.includes('conf_int') || keyLower.includes('confidence')) {
                    confidenceIntervals.push([k, v]);
                } else if (typeof v === 'object' && v !== null) {
                    complexValues.push([k, v]);
                } else {
                    simpleValues.push([k, v]);
                }
            });
            
            // Valeurs simples
            simpleValues.forEach(([k, v]) => {
                const item = document.createElement("div");
                item.className = "stats-result-item";
                
                const keySpan = document.createElement("span");
                keySpan.className = "result-key";
                keySpan.textContent = k.replace(/_/g, ' ');
                
                const valueSpan = document.createElement("span");
                valueSpan.className = "result-value";
                
                if (typeof v === 'number') {
                    valueSpan.textContent = Number.isInteger(v) ? v : v.toFixed(6);
                    valueSpan.classList.add("number-value");
                } else if (v === null || v === undefined) {
                    valueSpan.textContent = "NULL";
                    valueSpan.classList.add("null-value");
                } else if (typeof v === 'boolean') {
                    valueSpan.textContent = v ? "✅ Vrai" : "❌ Faux";
                    valueSpan.classList.add("boolean-value");
                } else {
                    valueSpan.textContent = String(v);
                }
                
                item.appendChild(keySpan);
                item.appendChild(valueSpan);
                resultsGrid.appendChild(item);
            });
            
            // P-values avec mise en évidence
            if (pValues.length > 0) {
                pValues.forEach(([k, v]) => {
                    const item = document.createElement("div");
                    item.className = "stats-result-item p-value";
                    
                    const keySpan = document.createElement("span");
                    keySpan.className = "result-key";
                    keySpan.textContent = k.replace(/_/g, ' ');
                    
                    const valueSpan = document.createElement("span");
                    valueSpan.className = "result-value";
                    
                    if (typeof v === 'number') {
                        const val = Number.isInteger(v) ? v : v.toFixed(6);
                        valueSpan.textContent = val;
                        valueSpan.classList.add("number-value");
                        
                        if (v < 0.05) {
                            valueSpan.style.color = '#48bb78';
                            valueSpan.style.fontWeight = 'bold';
                        } else if (v < 0.1) {
                            valueSpan.style.color = '#ed8936';
                            valueSpan.style.fontWeight = 'bold';
                        } else {
                            valueSpan.style.color = '#f56565';
                        }
                    } else {
                        valueSpan.textContent = String(v);
                    }
                    
                    item.appendChild(keySpan);
                    item.appendChild(valueSpan);
                    resultsGrid.appendChild(item);
                });
            }
            
            // Intervalles de confiance
            if (confidenceIntervals.length > 0) {
                confidenceIntervals.forEach(([k, v]) => {
                    const item = document.createElement("div");
                    item.className = "stats-result-item confidence-interval";
                    
                    const keySpan = document.createElement("span");
                    keySpan.className = "result-key";
                    keySpan.textContent = k.replace(/_/g, ' ');
                    
                    const valueSpan = document.createElement("span");
                    valueSpan.className = "result-value";
                    
                    if (Array.isArray(v) && v.length === 2) {
                        const lower = typeof v[0] === 'number' ? v[0].toFixed(4) : v[0];
                        const upper = typeof v[1] === 'number' ? v[1].toFixed(4) : v[1];
                        valueSpan.textContent = `[${lower}, ${upper}]`;
                        valueSpan.style.color = '#4299e1';
                        valueSpan.style.fontWeight = 'bold';
                    } else if (typeof v === 'object' && v !== null) {
                        valueSpan.innerHTML = formatComplexResult(v);
                    } else {
                        valueSpan.textContent = String(v);
                    }
                    
                    item.appendChild(keySpan);
                    item.appendChild(valueSpan);
                    resultsGrid.appendChild(item);
                });
            }
            
            // Valeurs complexes
            if (complexValues.length > 0) {
                complexValues.forEach(([k, v]) => {
                    const item = document.createElement("div");
                    item.className = "stats-result-item complex";
                    
                    const keySpan = document.createElement("span");
                    keySpan.className = "result-key";
                    keySpan.textContent = k.replace(/_/g, ' ');
                    
                    const valueSpan = document.createElement("span");
                    valueSpan.className = "result-value";
                    valueSpan.innerHTML = formatComplexResult(v);
                    
                    item.appendChild(keySpan);
                    item.appendChild(valueSpan);
                    resultsGrid.appendChild(item);
                });
            }
            
            body.appendChild(resultsGrid);
        }

        // Métriques supplémentaires
        if (stat.content?.metrics) {
            const metricsDiv = document.createElement("div");
            metricsDiv.className = "stats-metrics";
            
            Object.entries(stat.content.metrics).forEach(([k, v]) => {
                const metric = document.createElement("span");
                metric.className = "stats-metric";
                
                const label = document.createElement("span");
                label.textContent = k + ': ';
                
                const value = document.createElement("span");
                value.className = "metric-value";
                value.textContent = typeof v === 'number' ? v.toFixed(4) : String(v);
                
                if (typeof v === 'number') {
                    if (v > 0.8) value.classList.add('high');
                    else if (v > 0.5) value.classList.add('medium');
                    else value.classList.add('low');
                }
                
                metric.appendChild(label);
                metric.appendChild(value);
                metricsDiv.appendChild(metric);
            });
            
            body.appendChild(metricsDiv);
        }

        card.appendChild(body);
        grid.appendChild(card);
    });

    section.appendChild(grid);
    return section;
}

// ============================================================
// UTILITAIRES COPIE
// ============================================================

function inlineComputedStyles(source, clone) {
    const PROPS = [
        'color','background-color','background','font-weight','font-style',
        'font-size','font-family','text-align','text-decoration-line',
        'border-top','border-right','border-bottom','border-left',
        'border-collapse','border-spacing','border-radius',
        'padding-top','padding-right','padding-bottom','padding-left',
        'margin-top','margin-right','margin-bottom','margin-left',
        'vertical-align','white-space','width'
    ];
    const cs = window.getComputedStyle(source);
    let s = clone.getAttribute('style') || '';
    PROPS.forEach(p => { const v = cs.getPropertyValue(p); if (v) s += `${p}:${v};`; });
    clone.setAttribute('style', s);
    for (let i = 0; i < source.children.length; i++) {
        if (clone.children[i]) inlineComputedStyles(source.children[i], clone.children[i]);
    }
}

async function copyElementToClipboard(element, btn) {
    if (!element) return;
    try {
        const clone = element.cloneNode(true);
        clone.querySelectorAll('.no-copy').forEach(el => el.remove());
        inlineComputedStyles(element, clone);
        const htmlContent = `<div style="font-family:Arial,sans-serif;font-size:13px;">${clone.outerHTML}</div>`;
        const textContent = element.innerText;

        if (navigator.clipboard && window.ClipboardItem) {
            await navigator.clipboard.write([new ClipboardItem({
                'text/html':  new Blob([htmlContent],  { type: 'text/html' }),
                'text/plain': new Blob([textContent], { type: 'text/plain' })
            })]);
        } else if (navigator.clipboard) {
            await navigator.clipboard.writeText(textContent);
        } else {
            throw new Error('Presse-papiers non disponible');
        }

        if (btn) {
            const orig = btn.innerHTML;
            btn.innerHTML = '✅ Copié !';
            btn.disabled = true;
            setTimeout(() => { btn.innerHTML = orig; btn.disabled = false; }, 2000);
        }
    } catch (err) {
        console.error("Erreur copie:", err);
        alert("Erreur lors de la copie dans le presse-papiers");
    }
}

function createCopyButton(getTarget, label = '📋 Copier') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn no-copy';
    btn.innerHTML = label;
    btn.title = "Copier pour coller dans un rapport";
    btn.onclick = (e) => {
        e.stopPropagation();
        const target = typeof getTarget === 'function' ? getTarget() : getTarget;
        copyElementToClipboard(target, btn);
    };
    return btn;
}

function addSectionCopyButton(titleEl, contentGetter) {
    titleEl.classList.add('section-title-with-copy');
    titleEl.appendChild(createCopyButton(contentGetter, '📋 Copier'));
}

// ============================================================
// SVG : TÉLÉCHARGEMENT & PLEIN ÉCRAN
// ============================================================

function downloadSVGAsPNG(container, titleHint) {
    const svg = container.querySelector('svg');
    if (!svg) { alert("Impossible de trouver le graphique"); return; }

    try {
        const clone = svg.cloneNode(true);
        if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

        const bbox = svg.getBoundingClientRect();
        let w = parseFloat(clone.getAttribute('width'))  || bbox.width;
        let h = parseFloat(clone.getAttribute('height')) || bbox.height;

        if (!w || !h) {
            const vb = clone.getAttribute('viewBox');
            if (vb) {
                const p = vb.split(/\s+/).map(Number);
                w = w || p[2] || 800;
                h = h || p[3] || 600;
            }
        }
        w = w || 800; h = h || 600;
        clone.setAttribute('width', w);
        clone.setAttribute('height', h);

        const src = '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
        const url = URL.createObjectURL(new Blob([src], { type: 'image/svg+xml;charset=utf-8' }));
        const img = new Image();

        img.onload = () => {
            const scale = 2;
            const canvas = document.createElement('canvas');
            canvas.width  = w * scale;
            canvas.height = h * scale;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.scale(scale, scale);
            ctx.drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(url);

            canvas.toBlob(blob => {
                if (!blob) { alert("Erreur génération PNG"); return; }

                const safeName = (titleHint || 'graphique').toString()
                    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                    .replace(/[^a-zA-Z0-9-_]+/g, '_')
                    .replace(/^_+|_+$/g, '') || 'graphique';

                if (typeof pywebview !== 'undefined' && pywebview.api?.save_chart_image) {
                    const reader = new FileReader();
                    reader.onload = async () => {
                        try {
                            const res = await pywebview.api.save_chart_image(reader.result, `${safeName}.png`);
                            if (res?.error) alert(`Erreur enregistrement : ${res.error}`);
                        } catch { alert("Erreur lors de l'enregistrement"); }
                    };
                    reader.onerror = () => alert("Erreur lecture image");
                    reader.readAsDataURL(blob);
                    return;
                }

                const pngUrl = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = pngUrl;
                a.download = `${safeName}.png`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(pngUrl), 200);
            }, 'image/png');
        };

        img.onerror = () => { URL.revokeObjectURL(url); alert("Erreur chargement SVG"); };
        img.src = url;
    } catch (err) {
        console.error("Erreur téléchargement:", err);
        alert("Erreur lors du téléchargement");
    }
}

function toggleFullscreen(container) {
    if (!container) return;
    if (!document.fullscreenElement) {
        (container.requestFullscreen || container.webkitRequestFullscreen || container.msRequestFullscreen).call(container);

        const exitBtn = document.createElement('button');
        exitBtn.className = 'fullscreen-exit-btn';
        exitBtn.innerHTML = '✖ Quitter le plein écran';
        Object.assign(exitBtn.style, {
            position:'fixed', top:'20px', right:'20px', zIndex:'10000',
            padding:'10px 20px', background:'#ff6b6b', color:'white',
            border:'none', borderRadius:'5px', cursor:'pointer',
            fontSize:'16px', boxShadow:'0 2px 10px rgba(0,0,0,0.2)'
        });
        exitBtn.onclick = () => (document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen).call(document);
        document.body.appendChild(exitBtn);

        const cleanup = () => {
            if (!document.fullscreenElement && !document.webkitFullscreenElement) {
                document.querySelector('.fullscreen-exit-btn')?.remove();
                document.removeEventListener('fullscreenchange', cleanup);
                document.removeEventListener('webkitfullscreenchange', cleanup);
            }
        };
        document.addEventListener('fullscreenchange', cleanup);
        document.addEventListener('webkitfullscreenchange', cleanup);
    } else {
        (document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen).call(document);
    }
}

window.downloadSVG = (btn) => {
    const card = btn.closest('.svg-card');
    if (card) downloadSVGAsPNG(card.querySelector('.svg-container'), card.querySelector('.svg-title')?.textContent);
};
window.toggleFullscreen = (btn) => {
    const card = btn.closest('.svg-card');
    if (card) toggleFullscreen(card.querySelector('.svg-container'));
};

// ============================================================
// EXPORT & INIT
// ============================================================

export { displayEvaluatorResults };

const analysisManager = new AnalysisManager();
analysisManager.Init();
analysisManager.EventListeners();
window.analysisManager = analysisManager;