export class LibraryManager {
    constructor() {
        this.chatMessages = document.getElementById('chatMessages');
        this.chatInput = document.getElementById('chatInput');
        this.librariesGrid = document.getElementById('librariesGrid');
        this.libCount = document.getElementById('libCount');
        this.isProcessing = false;
        this.registry = null;
        this.installedLibs = [];

        this.init();
    }

    async init() {
        window.addEventListener("pywebviewready", async() => {
            await this.refresh();
        });
        this.setupEventListeners();
    }

    setupEventListeners() {
        this.chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.executeCommand();
            }
        });
    }

    async refresh() {
        await this.loadRegistry();
        await this.loadInstalled();
        this.renderLibraries();
        this.updateLibCount();
    }

    async loadRegistry() {
        try {
            const result = await pywebview.api.get_registry();
            if (result && !result.error) {
                this.registry = result;
            } else {
                this.registry = {};
                this.addMessage('system', '⚠️ Impossible de charger le registre.');
            }
        } catch (error) {
            this.registry = {};
            this.addMessage('system', `⚠️ Erreur de connexion au registre: ${error.message}`);
        }
    }
    async loadInstalled() {
        try {
            const result = await pywebview.api.get_installed_libs();
            if (result && result.success) {
                this.installedLibs = result.libs || [];
            } else {
                this.installedLibs = [];
            }
        } catch (error) {
            console.error('Erreur chargement librairies installées:', error);
            this.installedLibs = [];
        }
    }
}