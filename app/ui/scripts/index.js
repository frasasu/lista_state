import { DataCore } from "./DataCore.js";
import settingsManager from './SettingsManager.js';

// Constante pour marquer les valeurs manquantes
const MISSING_VALUE = null; // null = valeur manquante
const EMPTY_STRING = ""; // "" = chaîne vide intentionnelle

class DataTableManager {
    constructor() {
        this.core = DataCore;
        this.currentNameTable = null;
        this.grid_table = document.querySelector(".data-table .grid-table");
        this.list_table = document.querySelector(".data-table .list-table");
    }

    // ============================================================
    // FALLBACKS — garantit que DataCore a les méthodes de résultats
    // (analysis.js les ajoute aussi, mais index.js peut être chargé en premier)
    // ============================================================
    _ensureResultsApi() {
        if (!this.core.results) this.core.results = {};

        if (typeof this.core.syncResults !== 'function') {
            this.core.syncResults = async() => {};
        }
        if (typeof this.core.getResults !== 'function') {
            this.core.getResults = (name) => (this.core.results && this.core.results[name]) || null;
        }
        if (typeof this.core.storeResults !== 'function') {
            this.core.storeResults = (name, results) => {
                if (!this.core.results) this.core.results = {};
                this.core.results[name] = results;
            };
        }
        if (typeof this.core.deleteResults !== 'function') {
            this.core.deleteResults = (name) => {
                if (this.core.results) delete this.core.results[name];
            };
        }
        if (typeof this.core.getAnalysesWithResults !== 'function') {
            this.core.getAnalysesWithResults = () => Object.keys(this.core.results || {});
        }
    }

    async init() {
        this._ensureResultsApi();

        window.addEventListener("pywebviewready", async() => {
            const initial = await pywebview.api.initial_data();

            if (initial && initial.error) {
                alert(`Erreur: ${initial.error}`);
                return;
            }
            if (initial && initial.success) {
                this.core.update(initial.name, initial.data);
                this.refreshUI();

                settingsManager.init();

                const session_tile = document.querySelectorAll(".session-tile-data");
                session_tile.forEach(tile => {
                    tile.innerHTML = `<div>Session - ${this.core.sessionName}</div>`;
                });

                // Attendre que tout soit chargé avant d'afficher l'onglet Result
                setTimeout(() => {
                    this.showResultTabAfterLoad();
                }, 500);
            }
        });
    }

    showResultTabAfterLoad() {
        if (!window.analysisManager) {
            console.warn("analysisManager non disponible");
            return;
        }

        this.core.syncResults().then(() => {
            const analysesWithResults = this.core.getAnalysesWithResults();
            const hasResults = analysesWithResults.length > 0;

            if (hasResults) {
                const resultTab = document.getElementById('resultTab');
                if (resultTab) {
                    resultTab.style.display = 'block';

                    const navItems = document.querySelectorAll('.nav-item');
                    navItems.forEach(item => item.classList.remove('active'));
                    resultTab.classList.add('active');

                    document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
                    const resultTabContent = document.getElementById('result');
                    if (resultTabContent) resultTabContent.classList.add('active');
                }

                const firstAnalysis = analysesWithResults[0];

                if (window.analysisManager.resultSelect) {
                    window.analysisManager.populateResultSelect();
                    window.analysisManager.resultSelect.value = firstAnalysis;
                    const event = new Event('change', { bubbles: true });
                    window.analysisManager.resultSelect.dispatchEvent(event);
                }

                window.analysisManager.showStoredResults(firstAnalysis);

                console.log(`📊 ${analysesWithResults.length} analyse(s) avec résultats affichées`);
            } else {
                this.switchTab('session');

                const resultContent = document.getElementById('resultContent');
                if (resultContent) {
                    resultContent.innerHTML = `
                        <div class="no-results">
                            <div style="font-size: 48px; margin-bottom: 20px;">📊</div>
                            <h3>Aucun résultat d'analyse</h3>
                            <p>Exécutez une analyse dans l'onglet "Data Analysis" pour voir les résultats ici.</p>
                        </div>
                    `;
                }

                if (window.analysisManager.resultSelect) {
                    window.analysisManager.resultSelect.innerHTML = '<option value="">-- Sélectionner une analyse --</option>';
                }
            }
        }).catch(error => {
            console.error("Erreur lors de la synchronisation des résultats:", error);
        });
    }

    refreshUI() {
        const firstTable = Object.keys(this.core.payload.tables)[0];
        if (firstTable) {
            this.displayTable(firstTable);
            this.currentNameTable = firstTable;
        }
        this.displayListTable();
        this.highlightCurrentTable();

        if (window.analysisManager) {
            window.analysisManager.displayListAnalysis();
            const firstAnalysis = Object.keys(this.core.payload.analysis)[0];
            if (firstAnalysis) {
                window.analysisManager.currentAnalysisName = firstAnalysis;
                window.analysisManager.displayAnalysis(firstAnalysis);
            }
        }
    }

    switchTab(id) {
        document.querySelectorAll(".nav-item").forEach(nav => nav.classList.remove("active"));
        document.querySelectorAll(".tab").forEach(tab => tab.classList.remove("active"));

        const tabElement = document.getElementById(id);
        if (tabElement) tabElement.classList.add("active");

        const activeNav = document.querySelector(`.nav-item[onclick*="switchTab('${id}')"]`);
        if (activeNav) activeNav.classList.add("active");
    }

    formatCellValue(value) {
        if (value === null) return "⚪";
        if (value === "") return "␣";
        return String(value);
    }

    parseCellValue(textContent) {
        if (textContent === "⚪") return null;
        if (textContent === "␣") return null;
        return textContent;
    }

    displayTable(name) {
        const tableData = this.core.payload.tables[name];
        const columns = Object.keys(tableData);
        const length_columns = columns.length;

        if (length_columns === 0) return;

        const first_column = columns[0];
        const length_rows = tableData[first_column].length;
        const rows = [];

        for (let i = 0; i < length_rows; i++) {
            let row = [];
            for (let values of Object.values(tableData)) row.push(values[i]);
            rows.push(row);
        }

        this.grid_table.innerHTML = '';
        let table = document.createElement("table");

        // En-tête avec numérotation
        let trh = document.createElement("tr");
        let thNumber = document.createElement("th");
        thNumber.className = "row-number-header";
        thNumber.textContent = "#";
        trh.appendChild(thNumber);

        for (let i = 0; i < length_columns; i++) {
            let head = document.createElement("th");
            head.textContent = columns[i];
            trh.appendChild(head);
        }
        table.appendChild(trh);

        // Lignes avec numérotation
        for (let r = 0; r < length_rows; r++) {
            let row = document.createElement("tr");
            row.className = "cell";

            let tdNumber = document.createElement("td");
            tdNumber.className = "row-number";
            tdNumber.textContent = r + 1;
            tdNumber.contentEditable = false;
            row.appendChild(tdNumber);

            for (let c = 0; c < length_columns; c++) {
                let cell = document.createElement("td");
                const value = rows[r][c];
                cell.textContent = this.formatCellValue(value);

                if (value === null) {
                    cell.style.color = "#999";
                    cell.style.fontStyle = "italic";
                } else if (value === "") {
                    cell.style.color = "#ccc";
                }

                cell.contentEditable = true;
                row.appendChild(cell);
            }
            table.appendChild(row);
        }

        this.grid_table.appendChild(table);
    }

    displayListTable() {
        this.list_table.innerHTML = '';
        for (let name of Object.keys(this.core.payload.tables)) {
            let list = document.createElement("div");
            list.className = "list-table-item" + (name === this.currentNameTable ? " active" : "");
            list.innerHTML = `<div ondblclick="dataManager.OpenModalTableUtils(this)" onclick="dataManager.playTable(this)">${name}</div>`;
            this.list_table.appendChild(list);
        }
    }

    highlightCurrentTable() {
        if (!this.list_table) return;
        this.list_table.querySelectorAll(".list-table-item").forEach(item => {
            const nameEl = item.querySelector("div");
            const name = nameEl ? nameEl.textContent : item.textContent;
            item.classList.toggle("active", name === this.currentNameTable);
        });
    }

    ChooseOptionCreateSession() {
        const session_life = document.getElementById("session-life");
        const new_session = document.getElementById("new_session");
        const div_for_session = document.getElementById("div_for_new_session");

        if (session_life.checked === true && new_session.checked === true) {
            const rslt = document.getElementById("rslt-create-session-option");
            rslt.style.display = "block";
            rslt.textContent = "Choose one among of those options plz!";
            setTimeout(() => { rslt.style.display = "none"; }, 2000);
        } else {
            if (new_session.checked === true) {
                div_for_session.innerHTML = `
                    <div class="new-session">
                        <div class="form">
                            <div class="name-session">Name of new session</div>
                            <input type="text" id="name-session">
                            <div class="path-session" onclick="dataManager.ChoosePathNewSession()">Choose path your session</div>
                        </div>
                    </div>
                `;
            } else if (session_life.checked === true) {
                div_for_session.innerHTML = `
                    <div class="session-life">
                        <div class="form">
                            <div class="path-session" onclick="dataManager.ChoosePathSessionLife()">Choose that session</div>
                        </div>
                    </div>
                `;
            } else {
                const rslt = document.getElementById("rslt-create-session-option");
                rslt.style.display = "block";
                rslt.textContent = "Choose one among of those options plz!";
                setTimeout(() => { rslt.style.display = "none"; }, 2000);
            }
        }
    }

    async ChoosePathNewSession() {
        const nameInput = document.getElementById("name-session");
        if (!nameInput || !nameInput.value) {
            alert("Veuillez entrer un nom de session");
            return;
        }

        try {
            const result = await pywebview.api.ChoosePathNewSession(nameInput.value);
            if (result && result.error) { alert(`Erreur: ${result.error}`); return; }
            if (result && result.cancelled) { return; }
            if (result && result.success) { await this.handleNewSession(result.name, result.data); }
        } catch (error) {
            console.error("Erreur:", error);
            alert("Une erreur est survenue lors de la création de la session");
        }
    }

    async handleNewSession(name, data) {
        this.core.sessionName = name;
        this.core.payload = data;

        const session_tiles = document.querySelectorAll(".session-tile-data");
        session_tiles.forEach(tile => {
            tile.innerHTML = `<div>Session - ${name}</div>`;
        });

        const first_table = Object.keys(data.tables)[0];
        if (first_table) {
            this.currentNameTable = first_table;
            this.displayTable(first_table);
        }
        this.displayListTable();
        this.highlightCurrentTable();

        if (window.analysisManager) {
            window.analysisManager.displayListAnalysis();
            const firstAnalysis = Object.keys(data.analysis)[0];
            if (firstAnalysis) {
                window.analysisManager.currentAnalysisName = firstAnalysis;
                window.analysisManager.displayAnalysis(firstAnalysis);
            } else {
                window.analysisManager.editor.value = "";
                window.analysisManager.updateLineNumbers();
            }
        }

        await this.core.save();
        alert(`Session "${name}" créée avec succès !`);
    }

    async ChoosePathSessionLife() {
        try {
            const name_session = await pywebview.api.open_file_dialog();

            if (name_session && name_session.error) {
                alert(`Erreur: ${name_session.error}`);
                return;
            }

            if (name_session && name_session.success) {
                this.core.sessionName = name_session.name;
                this.core.payload = name_session.data;

                settingsManager.init();

                const session_tile = document.querySelectorAll(".session-tile-data");
                session_tile.forEach(tile => {
                    tile.innerHTML = `<div>Session - ${this.core.sessionName}</div>`;
                });

                const first_table = Object.keys(this.core.payload.tables)[0];
                if (first_table) {
                    this.currentNameTable = first_table;
                    this.displayTable(first_table);
                } else {
                    this.grid_table.innerHTML = '<div class="empty-state">Aucune table dans cette session</div>';
                }
                this.displayListTable();
                this.highlightCurrentTable();

                if (window.analysisManager) {
                    window.analysisManager.displayListAnalysis();
                    const firstAnalysis = Object.keys(this.core.payload.analysis)[0];
                    if (firstAnalysis) {
                        window.analysisManager.currentAnalysisName = firstAnalysis;
                        window.analysisManager.displayAnalysis(firstAnalysis);
                    } else {
                        window.analysisManager.editor.value = "";
                        window.analysisManager.updateLineNumbers();
                    }

                    await this.core.syncResults();
                    this.showResultTabAfterLoad();
                }
            }
        } catch (error) {
            alert("Une erreur est survenue lors du chargement de la session.");
        }
    }

    playTable(me) {
        this.SaveCurrentTable();
        this.currentNameTable = me.innerText;
        this.displayTable(me.innerText);
        this.highlightCurrentTable();
    }

    OpenModalTableUtils(me) {
        this.SaveCurrentTable();
        this.displayTable(me ? .innerText);
        const modal = document.getElementById("modal_table_utils");
        modal.style.display = "flex";

        const title_modal = document.querySelector(".modal_table_utils .modal-content .title");
        const name_ = me ? .innerText || "Table inconnue";
        title_modal.innerHTML = `<h2>Table: ${name_}</h2>`;

        this.currentNameTable = name_ !== "Table inconnue" ? name_ : this.currentNameTable;
        this.highlightCurrentTable();

        if (name_ === "Table inconnue") {
            modal.style.display = "none";
            return;
        }

        const table = document.getElementById("grid-table-columns-variables");
        table.innerHTML = "";

        const columns = Object.keys(this.core.payload.tables[this.currentNameTable]);
        const nbColumns = columns.length;

        for (let i = 0; i < nbColumns + 1; i++) {
            const div_var = document.createElement("div");
            div_var.className = i === 0 ? "div_var header" : "div_var";
            div_var.textContent = i === 0 ? "Code's variable" : `var ${i}`;
            table.appendChild(div_var);
        }

        for (let i = 0; i < nbColumns + 1; i++) {
            const div_var = document.createElement("div");
            div_var.className = i === 0 ? "div_var header" : "div_var";
            div_var.textContent = i === 0 ? "Name's variable" : columns[i - 1];
            div_var.contentEditable = i === 0 ? "false" : "true";
            table.appendChild(div_var);
        }

        table.style.display = "grid";
        table.style.gridTemplateColumns = `repeat(${nbColumns + 1}, 300px)`;
    }

    OpenModalAddRow() {
        if (!this.currentNameTable || !this.core.payload.tables[this.currentNameTable]) {
            alert("Aucune table sélectionnée !");
            return;
        }

        document.querySelector(".modal_add_row").style.display = "flex";
        const div_editable = document.querySelector(".modal_add_row .modal-content .div_editable");
        div_editable.innerHTML = "";

        const columns = Object.keys(this.core.payload.tables[this.currentNameTable]);
        const nbColumns = columns.length;

        div_editable.style.display = "grid";
        div_editable.style.gridTemplateColumns = `repeat(${nbColumns}, 200px)`;
        div_editable.style.gap = "5px";

        for (let i = 0; i < nbColumns; i++) {
            const header = document.createElement("div");
            header.className = "add_row header";
            header.textContent = columns[i];
            div_editable.appendChild(header);
        }
        for (let i = 0; i < nbColumns; i++) {
            const cell = document.createElement("div");
            cell.className = "add_row value";
            cell.contentEditable = "true";
            cell.textContent = "";
            div_editable.appendChild(cell);
        }
    }

    setupEventListeners() {
        // --- Add row ---
        document.getElementById("submit_add_row").addEventListener("click", async(e) => {
            e.stopPropagation();
            if (!this.currentNameTable || !this.core.payload.tables[this.currentNameTable]) {
                alert("Aucune table sélectionnée !");
                return;
            }
            const tableData = this.core.payload.tables[this.currentNameTable];
            const headers = document.querySelectorAll(".modal_add_row .modal-content .div_editable .add_row.header");
            const valuesDiv = document.querySelectorAll(".modal_add_row .modal-content .div_editable .add_row.value");

            const columns_for_added = Array.from(headers).map(h => h.textContent.trim());
            const datas_added_for_row = Array.from(valuesDiv).map(v => v.textContent.trim());

            if (columns_for_added.length !== datas_added_for_row.length) {
                alert("Erreur : nombre de valeurs différent du nombre de colonnes.");
                return;
            }

            const newRowData = {};
            for (let i = 0; i < columns_for_added.length; i++) {
                newRowData[columns_for_added[i]] = datas_added_for_row[i] === "" ? EMPTY_STRING : datas_added_for_row[i];
            }

            const columns = Object.keys(tableData);
            for (let column of columns) {
                if (!Array.isArray(tableData[column])) {
                    console.error(`Erreur: ${column} n'est pas un tableau`);
                    continue;
                }
                const valueToAdd = newRowData[column] !== undefined ? newRowData[column] : MISSING_VALUE;
                tableData[column].push(valueToAdd);
            }

            const rowCounts = columns.map(col => tableData[col].length);
            const allSameLength = rowCounts.every(count => count === rowCounts[0]);
            if (!allSameLength) {
                const targetLength = Math.max(...rowCounts);
                for (let column of columns) {
                    while (tableData[column].length < targetLength) tableData[column].push(MISSING_VALUE);
                }
            }

            this.displayTable(this.currentNameTable);
            await this.core.save();
            document.getElementById("modal_add_row").style.display = "none";
            const valueCells = document.querySelectorAll(".modal_add_row .modal-content .div_editable .add_row.value");
            valueCells.forEach(cell => cell.textContent = "");
        });

        document.querySelector(".modal_add_row .modal-content .footer .cancel_add_row").addEventListener("click", (e) => {
            e.stopPropagation();
            document.getElementById("modal_add_row").style.display = "none";
        });

        // --- Add column ---
        document.querySelector("#modal_add_column .add_column_new").addEventListener("click", async(e) => {
            e.stopPropagation();
            const input = document.getElementById("name_column_new");
            const new_column_added = input.value.trim();

            const Columns = Object.keys(this.core.payload.tables[this.currentNameTable]);
            const currentTable = this.core.payload.tables[this.currentNameTable];

            if (new_column_added && this.currentNameTable !== "") {
                if (Columns.includes(new_column_added)) {
                    alert("Cette colonne existe déjà !");
                    return;
                }
                const rowCount = Columns.length > 0 ? currentTable[Columns[0]].length : 0;
                currentTable[new_column_added] = Array(rowCount).fill(MISSING_VALUE);

                this.displayTable(this.currentNameTable);
                await this.core.save();
                input.value = "";
                document.getElementById("modal_add_column").style.display = "none";
                document.getElementById("modal_table_utils").style.display = "none";
            }
        });

        // --- Delete column ---
        document.querySelector("#modal_delete_column .delete_column").addEventListener("click", async(e) => {
            e.stopPropagation();
            const input = document.getElementById("name_column_delete");
            const new_column_delete = input.value.trim();
            const Columns = Object.keys(this.core.payload.tables[this.currentNameTable]);

            if (new_column_delete && this.currentNameTable !== NaN) {
                if (!Columns.includes(new_column_delete)) {
                    alert("Cette colonne n'existe pas !");
                    return;
                }
                delete this.core.payload.tables[this.currentNameTable][new_column_delete];
                this.displayTable(this.currentNameTable);
                await this.core.save();
                input.value = "";
                document.getElementById("modal_delete_column").style.display = "none";
                document.getElementById("modal_table_utils").style.display = "none";
            }
        });

        // --- Modals fermeture ---
        document.querySelector(".modal-add-table .modal-content .footer .cancel").addEventListener("click", (e) => {
            e.preventDefault();
            document.getElementById("modal-add-table").style.display = "none";
        });

        document.querySelector(".modal-delete-table .modal-content .cancel").addEventListener("click", () => {
            document.getElementById("modal-delete-table").style.display = "none";
        });

        document.querySelector(".modal-delete-table .delete-table-aply").addEventListener("click", async(e) => {
            e.preventDefault();
            e.stopPropagation();
            await this.DeleteTable();
        });

        document.getElementById("name_table_to_delete").addEventListener("keypress", async(e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                await this.DeleteTable();
            }
        });

        document.querySelector(".modal_add_column .modal_content .cancel").addEventListener("click", (e) => {
            e.stopPropagation();
            document.getElementById("modal_add_column").style.display = "none";
        });

        document.querySelector(".modal_delete_column .modal_content .cancel").addEventListener("click", (e) => {
            e.stopPropagation();
            document.getElementById("modal_delete_column").style.display = "none";
        });

        document.querySelector(".modal_table_utils .modal-content .func_utils .cancel").addEventListener("click", (e) => {
            e.stopPropagation();
            document.getElementById("modal_table_utils").style.display = "none";
        });

        // --- ESC ferme modal-delete-table ---
        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                const deleteModal = document.getElementById("modal-delete-table");
                if (deleteModal.style.display === "flex") {
                    deleteModal.style.display = "none";
                    document.getElementById("name_table_to_delete").value = "";
                }
            }
        });

        // --- Ctrl+T sauvegarde table courante ---
        document.addEventListener("keydown", (e) => {
            if (e.ctrlKey && (e.key === 't' || e.key === 'T')) {
                e.preventDefault();
                this.SaveCurrentTable();
            }
        });

        // --- Ctrl+S sauvegarde session ---
        document.addEventListener("keydown", async(e) => {
            if (e.ctrlKey && (e.key === "s" || e.key === "S")) {
                e.preventDefault();
                await this.core.save();
            }
        });
    }

    OpenModalAddColumn() {
        document.getElementById("modal_add_column").style.display = "flex";
    }

    OpenModalDeleteColumn() {
        document.getElementById("modal_delete_column").style.display = "flex";
    }

    SaveChanges() {
        if (!this.currentNameTable || !this.core.payload.tables[this.currentNameTable]) {
            alert("Aucune table sélectionnée !");
            return;
        }

        const changedDatas = {};
        const divValues = document.querySelectorAll("#grid-table-columns-variables [contenteditable='true']");
        const columnsNames = Array.from(divValues)
            .map(div => div.textContent.trim())
            .filter(name => name && name !== "#");

        if (columnsNames.length === 0) {
            alert("Aucun nom de colonne valide !");
            return;
        }
        for (let name of columnsNames) changedDatas[name] = [];

        const editableCells = document.querySelectorAll(".data-table .grid-table table td[contenteditable='true']");
        const nbColumns = columnsNames.length;

        if (editableCells.length % nbColumns !== 0) {
            console.error("Nombre de cellules incohérent:", editableCells.length, "colonnes:", nbColumns);
            alert("Erreur de structure du tableau!");
            return;
        }

        const nbRows = editableCells.length / nbColumns;
        for (let rowIndex = 0; rowIndex < nbRows; rowIndex++) {
            for (let colIndex = 0; colIndex < nbColumns; colIndex++) {
                const cellIndex = rowIndex * nbColumns + colIndex;
                const cellText = editableCells[cellIndex] ? .textContent;
                changedDatas[columnsNames[colIndex]].push(this.parseCellValue(cellText));
            }
        }

        this.core.payload.tables[this.currentNameTable] = changedDatas;
        this.displayTable(this.currentNameTable);
        this.core.save();
        document.getElementById("modal_table_utils").style.display = "none";
    }

    async SaveCurrentTable() {
        if (!this.currentNameTable) {
            alert("Aucune table sélectionnée !");
            return;
        }

        const changedDatas = {};
        const divValues = document.querySelectorAll(".data-table .grid-table table th");
        const columnsNames = Array.from(divValues)
            .map(div => div.textContent.trim())
            .filter(name => name && name !== "#");

        if (columnsNames.length === 0) {
            alert("Aucun nom de colonne valide !");
            return;
        }
        for (let name of columnsNames) changedDatas[name] = [];

        const editableCells = document.querySelectorAll(".data-table .grid-table table td[contenteditable='true']");
        const nbColumns = columnsNames.length;

        if (editableCells.length % nbColumns !== 0) {
            console.error("Nombre de cellules incohérent:", editableCells.length, "colonnes:", nbColumns);
            alert("Erreur de structure du tableau!");
            return;
        }

        const nbRows = editableCells.length / nbColumns;
        for (let rowIndex = 0; rowIndex < nbRows; rowIndex++) {
            for (let colIndex = 0; colIndex < nbColumns; colIndex++) {
                const cellIndex = rowIndex * nbColumns + colIndex;
                const cellText = editableCells[cellIndex] ? .textContent;
                changedDatas[columnsNames[colIndex]].push(this.parseCellValue(cellText));
            }
        }

        this.core.payload.tables[this.currentNameTable] = changedDatas;
        await this.core.save();
    }

    switchTabOption(id) {
        document.querySelectorAll(".table_added").forEach(tab => tab.classList.remove("active"));
        document.querySelectorAll(".table_option").forEach(tab => tab.classList.remove("active"));

        const tabEl = document.getElementById(id);
        if (tabEl) tabEl.classList.add("active");

        const activeTab = document.querySelector(`.table_added[onclick*="switchTabOption('${id}')"]`);
        if (activeTab) activeTab.classList.add("active");
    }

    openModalAddTable() {
        document.getElementById("modal-add-table").style.display = "flex";
    }

    openModalDeleteTable() {
        document.getElementById("modal-delete-table").style.display = "flex";
    }

    async CreateNewTable() {
        if (!this.core.sessionName) {
            alert("Aucune session sélectionnée !");
            return;
        }

        const nameInput = document.querySelector(".form-group-new-table .table_name_new");
        const columnsInput = document.querySelector(".form-group-new-table .table_columns_new");

        if (!nameInput || !columnsInput) {
            alert("Champs du formulaire non trouvés !");
            return;
        }

        const tableName = nameInput.value.trim();
        const columnsInputValue = columnsInput.value.trim();

        if (!tableName) { alert("Veuillez entrer un nom de table !"); return; }
        if (!columnsInputValue) { alert("Veuillez entrer des noms de colonnes (séparés par des virgules) !"); return; }

        const names_columns = columnsInputValue.split(",").map(c => c.trim()).filter(c => c.length > 0);
        if (names_columns.length === 0) { alert("Aucune colonne valide trouvée !"); return; }

        if (this.core.payload.tables[tableName]) {
            alert(`La table "${tableName}" existe déjà !`);
            return;
        }

        const tableDatas = {};
        const initialRows = 3;
        for (let name_column of names_columns) {
            tableDatas[name_column] = Array(initialRows).fill(MISSING_VALUE);
        }

        this.core.payload.tables[tableName] = tableDatas;
        await this.core.save();

        this.currentNameTable = tableName;
        this.displayTable(tableName);
        this.displayListTable();
        this.highlightCurrentTable();

        nameInput.value = "";
        columnsInput.value = "";
        document.getElementById("modal-add-table").style.display = "none";
    }

    async DeleteTable() {
        if (!this.core.sessionName) {
            alert("Aucune session sélectionnée !");
            return;
        }

        const tableNameInput = document.getElementById("name_table_to_delete");
        const tableName = tableNameInput ? .value.trim();

        if (!tableName) { alert("Veuillez entrer un nom de table !"); return; }
        if (!this.core.payload.tables || !this.core.payload.tables[tableName]) {
            alert(`La table "${tableName}" n'existe pas !`);
            return;
        }

        if (!confirm(`Êtes-vous sûr de vouloir supprimer la table "${tableName}" ?\nCette action est irréversible !`)) return;

        try {
            delete this.core.payload.tables[tableName];
            await this.core.save();

            this.displayListTable();

            const remainingTables = Object.keys(this.core.payload.tables);
            if (remainingTables.length > 0) {
                this.currentNameTable = remainingTables[0];
                this.displayTable(this.currentNameTable);
            } else {
                this.currentNameTable = NaN;
                this.grid_table.innerHTML = '<div class="empty-state">Aucune table disponible</div>';
            }
            this.highlightCurrentTable();

            tableNameInput.value = "";
            document.getElementById("modal-delete-table").style.display = "none";

            const modalUtils = document.getElementById("modal_table_utils");
            if (modalUtils && modalUtils.style.display === "flex") modalUtils.style.display = "none";

            alert(`Table "${tableName}" supprimée avec succès !`);
        } catch (error) {
            alert("Une erreur est survenue lors de la suppression de la table.");
        }
    }

    async ImportTable() {
        const imports_table = await pywebview.api.import_table();

        if (imports_table && imports_table.length === 2) {
            this.core.payload.tables[imports_table[0]] = imports_table[1];
            await this.core.save();

            const name_table = imports_table[0];
            this.currentNameTable = name_table;
            this.displayTable(name_table);
            this.displayListTable();
            this.highlightCurrentTable();

            if (window.analysisManager) {
                window.analysisManager.displayListAnalysis();
                const firstAnalysis = Object.keys(this.core.payload.analysis)[0];
                if (firstAnalysis) window.analysisManager.displayAnalysis(firstAnalysis);
            }

            document.getElementById("modal-add-table").style.display = "none";
        } else {
            alert("Erreur d'import de la table.");
        }
    }
}

const dataManager = new DataTableManager();
dataManager.init();
dataManager.setupEventListeners();

window.dataManager = dataManager;
window.settingsManager = settingsManager;