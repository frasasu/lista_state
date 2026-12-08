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

}