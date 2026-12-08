import { DataCore } from "./DataCore.js";
import settingsManager from './SettingsManager.js';
// Constante pour marquer les valeurs manquantes
const MISSING_VALUE = null; // Utiliser null pour les valeurs manquantes
const EMPTY_STRING = ""; // Chaîne vide intentionnelle
class DataTableManager {
    constructor() {
        this.core = DataCore;
        this.currentNameTable = null;
        this.grid_table = document.querySelector(".data-table .grid-table");
        this.list_table = document.querySelector(".data-table .list-table");
    }
    async init() {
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

                // [CORRECTION] Attendre que tout soit chargé avant d'afficher l'onglet Result
                setTimeout(() => {
                    this.showResultTabAfterLoad();
                }, 500);
            }
        });
    }

    showResultTabAfterLoad() {
        // Vérifier si analysisManager existe
        if (!window.analysisManager) {
            console.warn("analysisManager non disponible");
            return;
        }

        // Synchroniser les résultats depuis le backend
        this.core.syncResults().then(() => {
            // Vérifier si des résultats existent
            const analysesWithResults = this.core.getAnalysesWithResults();
            const hasResults = analysesWithResults.length > 0;

            if (hasResults) {
                // Afficher l'onglet Result
                const resultTab = document.getElementById('resultTab');
                if (resultTab) {
                    resultTab.style.display = 'block';

                    // Activer l'onglet Result
                    const navItems = document.querySelectorAll('.nav-item');
                    navItems.forEach(item => {
                        item.classList.remove('active');
                    });
                    resultTab.classList.add('active');

                    // Cacher les autres onglets
                    document.querySelectorAll('.tab').forEach(tab => {
                        tab.classList.remove('active');
                    });
                    const resultTabContent = document.getElementById('result');
                    if (resultTabContent) {
                        resultTabContent.classList.add('active');
                    }
                }

                // Afficher les résultats de la première analyse
                const firstAnalysis = analysesWithResults[0];

                // Mettre à jour le sélecteur
                if (window.analysisManager.resultSelect) {
                    // Remplir le sélecteur avec toutes les analyses
                    window.analysisManager.populateResultSelect();

                    // Sélectionner la première analyse avec des résultats
                    window.analysisManager.resultSelect.value = firstAnalysis;

                    // Forcer l'événement change
                    const event = new Event('change', { bubbles: true });
                    window.analysisManager.resultSelect.dispatchEvent(event);
                }

                // Afficher les résultats
                window.analysisManager.showStoredResults(firstAnalysis);

                console.log(`📊 ${analysesWithResults.length} analyse(s) avec résultats affichées`);

            } else {
                // Si pas de résultats, afficher l'onglet Analysis par défaut
                this.switchTab('session');

                // Afficher un message dans l'onglet Result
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

                // Vider le sélecteur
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

        // Mettre à jour l'analyse manager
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
            document.querySelectorAll(".nav-item").forEach(nav => {
                nav.classList.remove("active");
            });
            document.querySelectorAll(".tab").forEach(tab => {
                tab.classList.remove("active");
            });
            const tabElement = document.getElementById(id);
            if (tabElement) {
                tabElement.classList.add("active");
            }
            // Ne pas utiliser event si non défini
            const activeNav = document.querySelector(`.nav-item[onclick*="switchTab('${id}')"]`);
            if (activeNav) {
                activeNav.classList.add("active");
            }
        }
        // Helper pour afficher les valeurs de manière appropriée
    formatCellValue(value) {
            if (value === null) {
                return "⚪"; // Symbole pour valeur manquante
            }
            if (value === "") {
                return "␣"; // Symbole pour chaîne vide (optionnel)
            }
            return String(value);
        }
        // Helper pour parser les valeurs depuis l'affichage
    parseCellValue(textContent) {
        if (textContent === "⚪") {
            return null; // Valeur manquante
        }
        if (textContent === "␣") {
            return null; // Valeur manquante
        }
        return textContent; // Valeur normale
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
            for (let values of Object.values(tableData)) {
                row.push(values[i]);
            }
            rows.push(row);
        }

        this.grid_table.innerHTML = '';
        let table = document.createElement("table");

        // Création de l'en-tête avec la colonne de numérotation
        let trh = document.createElement("tr");

        // Cellule d'en-tête pour la numérotation
        let thNumber = document.createElement("th");
        thNumber.className = "row-number-header";
        thNumber.textContent = "#";
        trh.appendChild(thNumber);

        // En-têtes des colonnes
        for (let i = 0; i < length_columns; i++) {
            let head = document.createElement("th");
            head.textContent = columns[i];
            trh.appendChild(head);
        }
        table.appendChild(trh);

        // Création des lignes avec numérotation
        for (let r = 0; r < length_rows; r++) {
            let row = document.createElement("tr");
            row.className = "cell";

            // Cellule de numérotation
            let tdNumber = document.createElement("td");
            tdNumber.className = "row-number";
            tdNumber.textContent = r + 1;
            tdNumber.contentEditable = false; // La numérotation n'est pas éditable
            row.appendChild(tdNumber);

            // Cellules de données
            for (let c = 0; c < length_columns; c++) {
                let cell = document.createElement("td");
                const value = rows[r][c];

                // Formatage spécial pour null et chaîne vide
                cell.textContent = this.formatCellValue(value);

                // Styling optionnel pour distinguer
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
        /** Met en surbrillance, dans la liste, l'élément correspondant à la table courante. */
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
            const rslt_create_session_alert = document.getElementById("rslt-create-session-option");
            rslt_create_session_alert.style.display = "block";
            rslt_create_session_alert.textContent = "Choose one among of those options plz!";
            setTimeout(() => {
                rslt_create_session_alert.style.display = "none";
            }, 2000);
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
                const rslt_create_session_alert = document.getElementById("rslt-create-session-option");
                rslt_create_session_alert.style.display = "block";
                rslt_create_session_alert.textContent = "Choose one among of those options plz!";
                setTimeout(() => {
                    rslt_create_session_alert.style.display = "none";
                }, 2000);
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

            if (result && result.error) {
                alert(`Erreur: ${result.error}`);
                return;
            }
            if (result && result.cancelled) {
                return;
            }

            if (result && result.success) {
                await this.handleNewSession(result.name, result.data);
            }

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

                    // Synchroniser et afficher les résultats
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

        const columns = Object.keys(this.core.payload.tables[this.currentNameTable])
        const nbColumns = columns.length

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
            cell.textContent = ""; // Vide par défaut = chaîne vide intentionnelle
            div_editable.appendChild(cell);
        }
    }

    setupEventListeners() {
        document.getElementById("submit_add_row").addEventListener("click", async(e) => {
            e.stopPropagation();

            if (!this.currentNameTable || !this.core.payload.tables[this.currentNameTable]) {
                alert("Aucune table sélectionnée !");
                return;
            }

            const tableData = this.core.payload.tables[this.currentNameTable];

            const headers = document.querySelectorAll(
                ".modal_add_row .modal-content .div_editable .add_row.header"
            );
            const valuesDiv = document.querySelectorAll(
                ".modal_add_row .modal-content .div_editable .add_row.value"
            );

            const columns_for_added = Array.from(headers).map(h => h.textContent.trim());
            const datas_added_for_row = Array.from(valuesDiv).map(v => v.textContent.trim());

            if (columns_for_added.length !== datas_added_for_row.length) {
                alert("Erreur : nombre de valeurs différent du nombre de colonnes.");
                return;
            }

            // Permettre les cellules vides (qui seront des chaînes vides intentionnelles)
            // Note: on ne force plus à remplir toutes les cellules

            const newRowData = {};

            for (let i = 0; i < columns_for_added.length; i++) {
                // Si l'utilisateur a laissé vide, c'est une chaîne vide intentionnelle
                newRowData[columns_for_added[i]] = datas_added_for_row[i] === "" ? EMPTY_STRING : datas_added_for_row[i];
            }

            const columns = Object.keys(tableData);

            for (let column of columns) {
                if (!Array.isArray(tableData[column])) {
                    console.error(`Erreur: ${column} n'est pas un tableau`);
                    continue;
                }
                // Si la colonne n'est pas dans newRowData, c'est une valeur manquante (null)
                const valueToAdd = newRowData[column] !== undefined ? newRowData[column] : MISSING_VALUE;
                tableData[column].push(valueToAdd);
            }

            const rowCounts = columns.map(col => tableData[col].length);
            const allSameLength = rowCounts.every(count => count === rowCounts[0]);

            if (!allSameLength) {
                const targetLength = Math.max(...rowCounts);
                for (let column of columns) {
                    while (tableData[column].length < targetLength) {
                        tableData[column].push(MISSING_VALUE); // Valeur manquante pour les trous
                    }
                }
            }

            this.displayTable(this.currentNameTable);
            await this.core.save();

            document.getElementById("modal_add_row").style.display = "none";

            const div_editable = document.querySelector(".modal_add_row .modal-content .div_editable");
            const valueCells = div_editable.querySelectorAll(".add_row.value");
            valueCells.forEach(cell => cell.textContent = "");
        });

        document.querySelector(".modal_add_row .modal-content .footer .cancel_add_row").addEventListener("click", (e) => {
            e.stopPropagation();
            document.getElementById("modal_add_row").style.display = "none";
        });

        document.querySelector("#modal_add_column .add_column_new").addEventListener("click", async(e) => {
            e.stopPropagation();

            const input = document.getElementById("name_column_new");
            const new_column_added = input.value.trim();

            const Columns = Object.keys(this.core.payload.tables[this.currentNameTable])
            const currentTable = this.core.payload.tables[this.currentNameTable];

            if (new_column_added && this.currentNameTable !== "") {
                if (Columns.includes(new_column_added)) {
                    alert("Cette colonne existe déjà !");
                    return;
                }

                const rowCount = Columns.length > 0 ? currentTable[Columns[0]].length : 0;
                // Nouvelle colonne initialisée avec des valeurs manquantes (null)
                currentTable[new_column_added] = Array(rowCount).fill(MISSING_VALUE);

                this.displayTable(this.currentNameTable);
                await this.core.save();
                input.value = "";
                document.getElementById("modal_add_column").style.display = "none";
                document.getElementById("modal_table_utils").style.display = "none";
            }
        });

        document.querySelector("#modal_delete_column .delete_column").addEventListener("click", async(e) => {
            e.stopPropagation();

            const input = document.getElementById("name_column_delete");
            const new_column_delete = input.value.trim();

            const Columns = Object.keys(this.core.payload.tables[this.currentNameTable])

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

        document.querySelector(".modal-add-table .modal-content .footer .cancel").addEventListener("click", function(e) {
            e.preventDefault();
            document.getElementById("modal-add-table").style.display = "none";
        });

        document.querySelector(".modal-delete-table .modal-content .cancel").addEventListener("click", function() {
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

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape") {
                const deleteModal = document.getElementById("modal-delete-table");
                if (deleteModal.style.display === "flex") {
                    deleteModal.style.display = "none";
                    document.getElementById("name_table_to_delete").value = "";
                }
            }
        });

        document.addEventListener("keydown", (e) => {
            if (e.ctrlKey && (e.key === 't' || e.key === 'T')) {
                e.preventDefault();
                this.SaveCurrentTable();
            }
        });

        document.addEventListener("keydown", async(e) => {
            if (e.ctrlKey && (e.key === "s" || e.key === "S")) {
                e.preventDefault();
                await pywebview.api.save_as(this.datas)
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

        // Récupérer les noms des colonnes (en ignorant la colonne de numérotation)
        const divValues = document.querySelectorAll("#grid-table-columns-variables [contenteditable='true']");
        const columnsNames = Array.from(divValues)
            .map(div => div.textContent.trim())
            .filter(name => name && name !== "#");

        if (columnsNames.length === 0) {
            alert("Aucun nom de colonne valide !");
            return;
        }

        for (let name of columnsNames) {
            changedDatas[name] = [];
        }

        // Récupérer les cellules éditables du tableau principal (en ignorant la colonne de numérotation)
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

                // Utiliser parseCellValue pour interpréter l'affichage
                const cellValue = this.parseCellValue(cellText);
                changedDatas[columnsNames[colIndex]].push(cellValue);
            }
        }

        this.core.payload.tables[this.currentNameTable] = changedDatas;
        this.displayTable(this.currentNameTable);

        pywebview.api.save_as(this.datas);
        document.getElementById("modal_table_utils").style.display = "none";
        console.log("Changements sauvegardés avec succès !", changedDatas);
    }

    async SaveCurrentTable() {
        if (!this.currentNameTable) {
            alert("Aucune table sélectionnée !");
            return;
        }

        const changedDatas = {};

        // Récupérer les noms des colonnes (en ignorant la colonne de numérotation)
        const divValues = document.querySelectorAll(".data-table .grid-table table th");
        const columnsNames = Array.from(divValues)
            .map(div => div.textContent.trim())
            .filter(name => name && name !== "#"); // Ignorer la colonne de numérotation

        if (columnsNames.length === 0) {
            alert("Aucun nom de colonne valide !");
            return;
        }

        for (let name of columnsNames) {
            changedDatas[name] = [];
        }

        // Récupérer les cellules éditables (les cellules de données, pas la numérotation)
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

                // Utiliser parseCellValue pour interpréter l'affichage
                const cellValue = this.parseCellValue(cellText);
                changedDatas[columnsNames[colIndex]].push(cellValue);
            }
        }

        this.core.payload.tables[this.currentNameTable] = changedDatas;
        await this.core.save();
    }
    switchTabOption(id) {
        document.querySelectorAll(".table_added").forEach(tab => {
            tab.classList.remove("active");
        });
        document.querySelectorAll(".table_option").forEach(tab => {
            tab.classList.remove("active");
        });
        document.getElementById(id).classList.add("active");
        // Ne pas utiliser event si non défini
        const activeTab = document.querySelector(`.table_added[onclick*="switchTabOption('${id}')"]`);
        if (activeTab) {
            activeTab.classList.add("active");
        }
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

        if (!tableName) {
            alert("Veuillez entrer un nom de table !");
            return;
        }

        if (!columnsInputValue) {
            alert("Veuillez entrer des noms de colonnes (séparés par des virgules) !");
            return;
        }

        const names_columns = columnsInputValue
            .split(",")
            .map(col => col.trim())
            .filter(col => col.length > 0);

        if (names_columns.length === 0) {
            alert("Aucune colonne valide trouvée !");
            return;
        }

        if (this.core.payload.tables[tableName]) {
            alert(`La table "${tableName}" existe déjà !`);
            return;
        }

        const tableDatas = {};
        const initialRows = 3;
        for (let name_column of names_columns) {
            // Initialiser avec des valeurs manquantes (null) plutôt que chaînes vides
            tableDatas[name_column] = Array(initialRows).fill(MISSING_VALUE);
        }

        this.core.payload.tables[tableName] = tableDatas;

        await this.core.save();

        this.currentNameTable = tableName;
        this.displayTable(tableName);
        this.displayListTable();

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

        if (!tableName) {
            alert("Veuillez entrer un nom de table !");
            return;
        }

        if (!this.core.payload.tables || !this.core.payload.tables[tableName]) {
            alert(`La table "${tableName}" n'existe pas !`);
            return;
        }

        const confirmDelete = confirm(`Êtes-vous sûr de vouloir supprimer la table "${tableName}" ?\nCette action est irréversible !`);

        if (!confirmDelete) {
            return;
        }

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
            if (modalUtils && modalUtils.style.display === "flex") {
                modalUtils.style.display = "none";
            }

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