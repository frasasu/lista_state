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
}