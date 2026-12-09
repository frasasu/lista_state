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
}
}