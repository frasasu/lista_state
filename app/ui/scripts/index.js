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
}