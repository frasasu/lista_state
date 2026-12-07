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















}