// library.js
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
        window.addEventListener("pywebviewready", async () => {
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
    
    renderLibraries() {
        if (!this.librariesGrid) return;
        
        const libs = Object.keys(this.registry || {});
        if (libs.length === 0) {
            this.librariesGrid.innerHTML = `
                <div class="loading-message">
                    📭 Aucune librairie disponible dans le registre
                    <br><span style="font-size: 12px;">Assurez-vous que le service de registre est démarré</span>
                </div>
            `;
            return;
        }
        
        let html = '';
        for (const name of libs) {
            const lib = this.registry[name];
            const isInstalled = this.installedLibs.includes(name);
            const latestVersion = lib.versions ? lib.versions[lib.versions.length - 1] : null;
            const version = latestVersion ? latestVersion.version : lib.version || '?';
            
            // Récupérer les fonctions et commandes DSL
            const functions = lib.dsl_functions || [];
            const commands = lib.dsl_commands || [];
            const allFeatures = [...functions, ...commands];
            
            html += `
                <div class="lib-item" onclick="libraryManager.showLibInfo('${name}')">
                    <div class="lib-info">
                        <div class="lib-name">${lib.display_name || name}</div>
                        <div class="lib-version">v${version}</div>
                        <div class="lib-description">${lib.description || ''}</div>
                        <div class="lib-badges">
                            ${functions.slice(0, 3).map(f => 
                                `<span class="lib-badge function">fn:${f}</span>`
                            ).join('')}
                            ${commands.slice(0, 3).map(c => 
                                `<span class="lib-badge command">cmd:${c}</span>`
                            ).join('')}
                            ${allFeatures.length > 3 ? `<span class="lib-badge">+${allFeatures.length - 3}</span>` : ''}
                        </div>
                    </div>
                    <div>
                        <span class="lib-status ${isInstalled ? 'installed' : 'not-installed'}">
                            ${isInstalled ? '✅ Installée' : '❌ Non installée'}
                        </span>
                    </div>
                </div>
            `;
        }
        
        this.librariesGrid.innerHTML = html;
    }
    
    updateLibCount() {
        if (this.libCount) {
            const count = Object.keys(this.registry || {}).length;
            this.libCount.textContent = `${count} librairies disponibles`;
        }
    }
    
    async executeCommand() {
        if (this.isProcessing) return;
        
        const input = this.chatInput.value.trim();
        if (!input) return;
        
        this.addMessage('user', input);
        this.chatInput.value = '';
        
        this.isProcessing = true;
        this.chatInput.disabled = true;
        this.setButtonsDisabled(true);
        
        try {
            await this.processCommand(input);
        } catch (error) {
            this.addMessage('bot', `❌ Erreur: ${error.message}`, 'error');
        } finally {
            this.isProcessing = false;
            this.chatInput.disabled = false;
            this.setButtonsDisabled(false);
            this.chatInput.focus();
        }
    }
    
    setButtonsDisabled(disabled) {
        const buttons = document.querySelectorAll('.chat-input button, .library-btn');
        buttons.forEach(btn => {
            btn.disabled = disabled;
            if (disabled) {
                btn.style.opacity = '0.6';
                btn.style.cursor = 'not-allowed';
            } else {
                btn.style.opacity = '1';
                btn.style.cursor = 'pointer';
            }
        });
    }
    
    /**
     * Parse une ligne de commande en extrayant les options
     * @param {string} input - La ligne de commande
     * @returns {Object} { command, args, options }
     */
    parseCommand(input) {
        const parts = input.split(/\s+/);
        const command = parts[0].toLowerCase();
        const args = [];
        const options = {};
        
        for (let i = 1; i < parts.length; i++) {
            const part = parts[i];
            if (part.startsWith('--')) {
                // Option longue: --force
                const optName = part.slice(2);
                options[optName] = true;
            } else if (part.startsWith('-')) {
                // Option courte: -f
                const optName = part.slice(1);
                options[optName] = true;
            } else {
                args.push(part);
            }
        }
        
        return { command, args, options };
    }
    
    async processCommand(input) {
        const { command, args, options } = this.parseCommand(input);
        
        switch (command) {
            case 'install':
                await this.cmdInstall(args[0], options);
                break;
            case 'list':
            case 'ls':
                await this.cmdList();
                break;
            case 'search':
            case 'find':
                await this.cmdSearch(args.join(' '));
                break;
            case 'info':
                await this.cmdInfo(args[0]);
                break;
            case 'remove':
            case 'uninstall':
                await this.cmdRemove(args[0]);
                break;
            case 'update':
                await this.cmdUpdate(args[0], options);
                break;
            case 'update-all':
                await this.cmdUpdateAll();
                break;
            case 'help':
            case '?':
                this.showHelp();
                break;
            default:
                this.addMessage('bot', `❌ Commande inconnue: "${command}". Tapez "help" pour voir les commandes disponibles.`, 'error');
        }
    }
    
    async cmdInstall(name, options = {}) {
        if (!name) {
            this.addMessage('bot', '❌ Veuillez spécifier le nom de la librairie à installer.', 'error');
            return;
        }
        
        const force = options.force || options.f || false;
        
        if (force && this.installedLibs.includes(name)) {
            this.addMessage('bot', `🔄 Réinstallation forcée de "${name}"...`, 'info');
        } else {
            this.addMessage('bot', `📦 Installation de "${name}" en cours...`, 'info');
        }
        
        this.setButtonsDisabled(true);
        
        try {
            // Appeler l'API avec le paramètre force
            const result = await pywebview.api.install_library(name, force);
            
            if (result && result.success) {
                await this.loadInstalled();
                this.renderLibraries();
                this.addMessage('bot', `✅ Librairie "${name}" installée avec succès !`, 'success');
                
                if (result.messages && result.messages.length > 0) {
                    for (const msg of result.messages) {
                        if (msg.type !== 'info' || !msg.content.includes('📦')) {
                            this.addMessage('bot', msg.content, msg.type === 'success' ? 'success' : msg.type === 'error' ? 'error' : 'info');
                        }
                    }
                }
            } else {
                this.addMessage('bot', `❌ Erreur: ${result?.error || result?.message || 'Échec de l\'installation'}`, 'error');
                if (result?.messages) {
                    for (const msg of result.messages) {
                        if (msg.type === 'error' || msg.type === 'warning') {
                            this.addMessage('bot', msg.content, msg.type);
                        }
                    }
                }
            }
        } catch (error) {
            this.addMessage('bot', `❌ Erreur lors de l'installation: ${error.message}`, 'error');
        } finally {
            this.setButtonsDisabled(false);
            await this.loadInstalled();
            this.renderLibraries();
        }
    }
    
    async cmdList() {
        this.addMessage('bot', '📦 Chargement des librairies installées...', 'info');
        this.setButtonsDisabled(true);
        
        try {
            await this.loadInstalled();
            
            const result = await pywebview.api.list_libraries(true);
            if (result && result.success) {
                const libraries = result.libraries || [];
                if (libraries.length === 0) {
                    this.addMessage('bot', '📭 Aucune librairie installée.', 'info');
                } else {
                    let message = `📦 Librairies installées (${libraries.length}):\n`;
                    for (const lib of libraries) {
                        const cmds = (lib.commands || []).join(', ');
                        const funcs = (lib.functions || []).join(', ');
                        const features = [];
                        if (cmds) features.push(`cmd:${cmds}`);
                        if (funcs) features.push(`fn:${funcs}`);
                        message += `  • ${lib.name} (v${lib.version})`;
                        if (features.length > 0) {
                            message += ` - ${features.join(', ')}`;
                        }
                        message += '\n';
                    }
                    this.addMessage('bot', message, 'info');
                }
                this.renderLibraries();
            } else {
                this.addMessage('bot', `❌ Erreur: ${result?.error || 'Échec du chargement'}`, 'error');
            }
        } catch (error) {
            this.addMessage('bot', `❌ Erreur: ${error.message}`, 'error');
        } finally {
            this.setButtonsDisabled(false);
        }
    }
    
    async cmdSearch(query) {
        if (!query) {
            this.addMessage('bot', '❌ Veuillez spécifier un terme de recherche.', 'error');
            return;
        }
        
        this.addMessage('bot', `🔍 Recherche de "${query}"...`, 'info');
        this.setButtonsDisabled(true);
        
        try {
            const result = await pywebview.api.search_libraries(query);
            if (result && result.success) {
                const results = result.results || {};
                const keys = Object.keys(results);
                if (keys.length === 0) {
                    this.addMessage('bot', `🔍 Aucun résultat pour "${query}"`, 'info');
                } else {
                    let message = `🔍 ${keys.length} résultat(s) pour "${query}":\n`;
                    for (const [name, entry] of Object.entries(results)) {
                        const installed = this.installedLibs.includes(name) ? ' ✅ installée' : '';
                        const version = entry.versions ? entry.versions[entry.versions.length - 1]?.version : entry.version || '?';
                        message += `  • ${name} (v${version}) - ${entry.description || ''}${installed}\n`;
                    }
                    this.addMessage('bot', message, 'info');
                }
            } else {
                this.addMessage('bot', `❌ Erreur: ${result?.error || 'Échec de la recherche'}`, 'error');
            }
        } catch (error) {
            this.addMessage('bot', `❌ Erreur: ${error.message}`, 'error');
        } finally {
            this.setButtonsDisabled(false);
        }
    }
    
    async cmdInfo(name) {
        if (!name) {
            this.addMessage('bot', '❌ Veuillez spécifier le nom de la librairie.', 'error');
            return;
        }
        
        this.addMessage('bot', `📚 Récupération des informations pour "${name}"...`, 'info');
        this.setButtonsDisabled(true);
        
        try {
            await this.loadInstalled();
            
            const result = await pywebview.api.get_library_info(name);
            if (result && result.success) {
                const lib = result.info || {};
                const isInstalled = this.installedLibs.includes(name);
                
                let message = `📚 **${lib.display_name || name}**\n`;
                message += `  Version: ${lib.version || '?'}\n`;
                if (lib.author) message += `  Auteur: ${lib.author}\n`;
                if (lib.license) message += `  Licence: ${lib.license}\n`;
                if (lib.description) message += `  Description: ${lib.description}\n`;
                if (lib.min_lista_version) message += `  Version Lista minimum: ${lib.min_lista_version}\n`;
                if (lib.homepage) message += `  Site: ${lib.homepage}\n`;
                message += `  Statut: ${isInstalled ? '✅ Installée' : '❌ Non installée'}\n`;
                if (lib.dsl_functions && lib.dsl_functions.length > 0) {
                    message += `  Fonctions (${lib.dsl_functions.length}): ${lib.dsl_functions.join(', ')}\n`;
                }
                if (lib.dsl_commands && lib.dsl_commands.length > 0) {
                    message += `  Commandes (${lib.dsl_commands.length}): ${lib.dsl_commands.join(', ')}\n`;
                }
                if (lib.keywords && lib.keywords.length > 0) {
                    message += `  Mots-clés: ${lib.keywords.join(', ')}\n`;
                }
                if (lib.usage) {
                    message += `  Usage: ${lib.usage}\n`;
                }
                this.addMessage('bot', message, 'info');
            } else {
                this.addMessage('bot', `❌ Erreur: ${result?.error || 'Informations non trouvées'}`, 'error');
            }
        } catch (error) {
            this.addMessage('bot', `❌ Erreur: ${error.message}`, 'error');
        } finally {
            this.setButtonsDisabled(false);
        }
    }
    
    async cmdRemove(name) {
        if (!name) {
            this.addMessage('bot', '❌ Veuillez spécifier le nom de la librairie à désinstaller.', 'error');
            return;
        }
        
        await this.loadInstalled();
        
        if (!this.installedLibs.includes(name)) {
            this.addMessage('bot', `❌ Librairie "${name}" n'est pas installée.`, 'error');
            return;
        }
        
        this.addMessage('bot', `🗑️ Désinstallation de "${name}"...`, 'info');
        this.setButtonsDisabled(true);
        
        try {
            const result = await pywebview.api.remove_library(name);
            if (result && result.success) {
                await this.loadInstalled();
                this.renderLibraries();
                this.addMessage('bot', `✅ Librairie "${name}" désinstallée avec succès.`, 'success');
                if (result.messages) {
                    for (const msg of result.messages) {
                        if (msg.type === 'success' || msg.type === 'info') {
                            this.addMessage('bot', msg.content, msg.type);
                        }
                    }
                }
            } else {
                this.addMessage('bot', `❌ Erreur: ${result?.error || 'Échec de la désinstallation'}`, 'error');
            }
        } catch (error) {
            this.addMessage('bot', `❌ Erreur lors de la désinstallation: ${error.message}`, 'error');
        } finally {
            this.setButtonsDisabled(false);
            await this.loadInstalled();
            this.renderLibraries();
        }
    }
    
    async cmdUpdate(name, options = {}) {
        if (!name) {
            this.addMessage('bot', '❌ Veuillez spécifier le nom de la librairie à mettre à jour.', 'error');
            return;
        }
        
        await this.loadInstalled();
        
        if (!this.installedLibs.includes(name)) {
            this.addMessage('bot', `❌ Librairie "${name}" n'est pas installée.`, 'error');
            return;
        }
        
        const force = options.force || options.f || false;
        
        this.addMessage('bot', `🔄 Mise à jour de "${name}"...`, 'info');
        this.setButtonsDisabled(true);
        
        try {
            // update_library utilise force=True par défaut, mais on passe l'option
            const result = await pywebview.api.update_library(name);
            if (result && result.success) {
                await this.loadInstalled();
                this.renderLibraries();
                this.addMessage('bot', `✅ Librairie "${name}" mise à jour avec succès.`, 'success');
                if (result.messages) {
                    for (const msg of result.messages) {
                        if (msg.type === 'success' || msg.type === 'info') {
                            this.addMessage('bot', msg.content, msg.type);
                        }
                    }
                }
            } else {
                this.addMessage('bot', `❌ Erreur: ${result?.error || 'Échec de la mise à jour'}`, 'error');
            }
        } catch (error) {
            this.addMessage('bot', `❌ Erreur lors de la mise à jour: ${error.message}`, 'error');
        } finally {
            this.setButtonsDisabled(false);
            await this.loadInstalled();
            this.renderLibraries();
        }
    }
    
    async cmdUpdateAll() {
        this.addMessage('bot', '🔄 Mise à jour de toutes les librairies...', 'info');
        this.setButtonsDisabled(true);
        
        try {
            const result = await pywebview.api.update_all_libraries();
            if (result && result.success) {
                const updated = result.updated || [];
                await this.loadInstalled();
                this.renderLibraries();
                
                if (updated.length > 0) {
                    this.addMessage('bot', `✅ ${updated.length} librairie(s) mises à jour avec succès.`, 'success');
                    for (const name of updated) {
                        this.addMessage('bot', `  • ${name}`, 'info');
                    }
                } else {
                    this.addMessage('bot', '📭 Aucune librairie à mettre à jour.', 'info');
                }
                if (result.messages) {
                    for (const msg of result.messages) {
                        if (msg.type === 'success' || msg.type === 'info') {
                            this.addMessage('bot', msg.content, msg.type);
                        }
                    }
                }
            } else {
                this.addMessage('bot', `❌ Erreur: ${result?.error || 'Échec de la mise à jour'}`, 'error');
            }
        } catch (error) {
            this.addMessage('bot', `❌ Erreur lors de la mise à jour: ${error.message}`, 'error');
        } finally {
            this.setButtonsDisabled(false);
            await this.loadInstalled();
            this.renderLibraries();
        }
    }
    
    showHelp() {
        const help = `
📚 **Commandes disponibles:**

• \`install <nom>\` - Installer une librairie
• \`install <nom> --force\` ou \`-f\` - Forcer la réinstallation
• \`list\` ou \`ls\` - Lister les librairies installées
• \`search <terme>\` - Rechercher des librairies
• \`info <nom>\` - Voir les détails d'une librairie
• \`remove <nom>\` - Désinstaller une librairie
• \`update <nom>\` - Mettre à jour une librairie
• \`update-all\` - Mettre à jour toutes les librairies
• \`help\` ou \`?\` - Afficher cette aide

💡 **Exemples:**
  install test_lib
  install test_lib --force
  install test_lib -f
  search data
  info stats
        `;
        this.addMessage('bot', help, 'info');
    }
    
    addMessage(type, content, style = '') {
        const messageDiv = document.createElement('div');
        messageDiv.className = `chat-message ${type}`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = `message-content ${style}`;
        contentDiv.innerHTML = content.replace(/\n/g, '<br>');
        
        messageDiv.appendChild(contentDiv);
        this.chatMessages.appendChild(messageDiv);
        this.chatMessages.scrollTop = this.chatMessages.scrollHeight;
    }
    
    async showLibInfo(name) {
        await this.cmdInfo(name);
    }
}

// Initialisation
const libraryManager = new LibraryManager();
window.libraryManager = libraryManager;

export default libraryManager;