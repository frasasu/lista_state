""" Module de gestion des librairies"""
#!/usr/bin/env python3
"""
liblista.py — Module de gestion des librairies pour Lista State

Ce module fournit des fonctions pour gérer les librairies Lista State.
Il est conçu pour être utilisé directement par l'application.
Adapté pour le registre v2.0 avec API REST compatible.
"""

import os
import sys
import json
import shutil
import urllib.request
import urllib.error
import zipfile
import tempfile
import hashlib
from datetime import datetime
from typing import Dict, Any, List, Optional

#configuration

REGISTRY_URL="https://localhost:3000/api/registry"
DOWNLOAD_BASE="https://localhost:3000/api/libs"
SEARCH_URL="https://localhost:3000/api/registry/search"
PACKAGES_URL="https://localhost:3000/packages"

# classe de Gestion des message

class MessageCollector:
    """elle collecte des message pour les afficher dans l'interface"""
    def __init__(self):
        self.messages=[]
        self.verbose=True

    def add(self,msg_type:str,content:str,details:Dict=None):
        self.messages.append({
            "type":msg_type,
            "content":content,
            "details":details,
            "timestamp":datetime.now().isoformat()
        })
    def get_message(self):
        return self.messages

    def clear(self):
        self.messages=[]

    def to_json(self):
        return json.dumps(self.messages,indent=2,insure_ascii= False)
    
msg_collector=MessageCollector()
# ============================================================
# Configuration
# ============================================================

REGISTRY_URL = "http://localhost:3000/api/registry"
DOWNLOAD_BASE = "http://localhost:3000/api/libs"
SEARCH_URL = "http://localhost:3000/api/registry/search"
PACKAGES_URL = "http://localhost:3000/packages"

# ============================================================
# Gestion des messages
# ============================================================

class MessageCollector:
    """Collecte les messages pour les afficher dans l'interface."""
    def __init__(self):
        self.messages = []
        self.verbose = True
    
    def add(self, msg_type: str, content: str, details: dict = None):
        self.messages.append({
            "type": msg_type,
            "content": content,
            "details": details,
            "timestamp": datetime.now().isoformat()
        })
    
    def get_messages(self):
        return self.messages
    
    def clear(self):
        self.messages = []
    
    def to_json(self):
        return json.dumps(self.messages, indent=2, ensure_ascii=False)

msg_collector = MessageCollector()

# ============================================================
# Gestion des chemins (identique à main.py)
# ============================================================

def get_base_path():
    """
    Retourne le chemin de base selon l'environnement d'exécution.
    
    En mode développement (python main.py) : retourne le dossier du script
    En mode compilé (.exe) : retourne le dossier temporaire de PyInstaller
    """
    if getattr(sys, 'frozen', False):
        return sys._MEIPASS
    else:
        return os.path.dirname(os.path.abspath(__file__))

def get_appdata_path():
    """
    Retourne le chemin dans AppData pour les données utilisateur.
    """
    if sys.platform == 'win32':
        appdata = os.environ.get('APPDATA', os.path.expanduser('~'))
        return os.path.join(appdata, 'ListaState')
    else:
    Utilisé en mode compilé pour éviter les problèmes de permissions.
    """
    if sys.platform == 'win32':
        # Windows: %APPDATA%/ListaState
        appdata = os.environ.get('APPDATA', os.path.expanduser('~'))
        return os.path.join(appdata, 'ListaState')
    else:
        # Linux/Mac: ~/.local/share/ListaState
        return os.path.join(os.path.expanduser('~'), '.local', 'share', 'ListaState')

def _get_base_dir():
    """
    Retourne le dossier racine du projet.
    
    En mode développement : remonte d'un niveau depuis core/
    En mode compilé : utilise le dossier de l'exécutable ou AppData
    """
    base = get_base_path()
    
    if getattr(sys, 'frozen', False):
        appdata = get_appdata_path()
        
        exe_dir = os.path.dirname(sys.executable) if hasattr(sys, 'executable') else base
        
        if os.access(exe_dir, os.W_OK):
            return exe_dir
        else:
            os.makedirs(appdata, exist_ok=True)
            return appdata
    else:
        # En mode compilé, on utilise AppData pour les données utilisateur
        appdata = get_appdata_path()
        
        # Vérifier si on peut écrire dans le dossier de l'exe
        exe_dir = os.path.dirname(sys.executable) if hasattr(sys, 'executable') else base
        
        # Essayer d'abord le dossier de l'exe, puis AppData
        if os.access(exe_dir, os.W_OK):
            return exe_dir
        else:
            # Créer le dossier AppData
            os.makedirs(appdata, exist_ok=True)
            return appdata
    else:
        # En développement, remonter de core/ vers la racine
        return os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def _find_libs_dir():
    """Trouve le dossier libs/ en fonction de l'environnement."""
    base = _get_base_dir()
    
    candidates = [
        os.path.join(base, 'libs'),
        os.path.join(os.getcwd(), 'libs'),
    ]
    
    if getattr(sys, 'frozen', False):
        meipass = sys._MEIPASS
        candidates.append(os.path.join(meipass, 'libs'))
        
        if hasattr(sys, 'executable'):
            exe_dir = os.path.dirname(sys.executable)
            candidates.append(os.path.join(exe_dir, 'libs'))
       
        appdata = get_appdata_path()
        candidates.append(os.path.join(appdata, 'libs'))
    
    for candidate in candidates:
        if os.path.isdir(candidate):
            return candidate
    # En mode compilé, chercher aussi dans sys._MEIPASS et AppData
    if getattr(sys, 'frozen', False):
        meipass = sys._MEIPASS
        candidates.append(os.path.join(meipass, 'libs'))
        # Chercher aussi dans le dossier de l'exe
        if hasattr(sys, 'executable'):
            exe_dir = os.path.dirname(sys.executable)
            candidates.append(os.path.join(exe_dir, 'libs'))
        # Chercher dans AppData
        appdata = get_appdata_path()
        candidates.append(os.path.join(appdata, 'libs'))
    
    # Vérifier chaque candidat
    for candidate in candidates:
        if os.path.isdir(candidate):
            return candidate
    
    # Créer le dossier par défaut (priorité au dossier avec permissions)
    default = os.path.join(_get_base_dir(), 'libs')
    try:
        os.makedirs(default, exist_ok=True)
        return default
    except PermissionError:
        # Si pas de permissions, utiliser AppData
        if getattr(sys, 'frozen', False):
            appdata = get_appdata_path()
            default = os.path.join(appdata, 'libs')
            os.makedirs(default, exist_ok=True)
            return default
        else:
            # En développement, essayer le dossier courant
            default = os.path.join(os.getcwd(), 'libs')
            os.makedirs(default, exist_ok=True)
            return default

def _find_registry_dir():
    """Trouve le dossier registry/ en fonction de l'environnement."""
    base = _get_base_dir()
    
    candidates = [
        os.path.join(base, 'registry'),
        os.path.join(os.getcwd(), 'registry'),
    ]

    if getattr(sys, 'frozen', False):
        meipass = sys._MEIPASS
        candidates.append(os.path.join(meipass, 'registry'))

        if hasattr(sys, 'executable'):
            exe_dir = os.path.dirname(sys.executable)
            candidates.append(os.path.join(exe_dir, 'registry'))

    
    # En mode compilé, chercher aussi dans sys._MEIPASS et AppData
    if getattr(sys, 'frozen', False):
        meipass = sys._MEIPASS
        candidates.append(os.path.join(meipass, 'registry'))
        # Chercher aussi dans le dossier de l'exe
        if hasattr(sys, 'executable'):
            exe_dir = os.path.dirname(sys.executable)
            candidates.append(os.path.join(exe_dir, 'registry'))
        # Chercher dans AppData
        appdata = get_appdata_path()
        candidates.append(os.path.join(appdata, 'registry'))
    
    for candidate in candidates:
        if os.path.isdir(candidate):
            return candidate

    
    # Créer le dossier par défaut
    default = os.path.join(_get_base_dir(), 'registry')
    try:
        os.makedirs(default, exist_ok=True)
        return default
    except PermissionError:
        if getattr(sys, 'frozen', False):
            appdata = get_appdata_path()
            default = os.path.join(appdata, 'registry')
            os.makedirs(default, exist_ok=True)
            return default
        else:
            default = os.path.join(os.getcwd(), 'registry')
            os.makedirs(default, exist_ok=True)
            return default

def _find_cache_dir():
    """Trouve le dossier cache/ en fonction de l'environnement."""
    base = _get_base_dir()
    
    candidates = [
        os.path.join(base, 'registry', 'cache'),
        os.path.join(os.getcwd(), 'registry', 'cache'),
    ]
    
    # En mode compilé, chercher aussi dans sys._MEIPASS et AppData
    if getattr(sys, 'frozen', False):
        meipass = sys._MEIPASS
        candidates.append(os.path.join(meipass, 'registry', 'cache'))
        if hasattr(sys, 'executable'):
            exe_dir = os.path.dirname(sys.executable)
            candidates.append(os.path.join(exe_dir, 'registry', 'cache'))
        # Chercher dans AppData
        appdata = get_appdata_path()
        candidates.append(os.path.join(appdata, 'registry', 'cache'))
    
    for candidate in candidates:
        if os.path.isdir(candidate):
            return candidate
  
    
    # Créer le dossier par défaut
    default = os.path.join(_get_base_dir(), 'registry', 'cache')
    try:
        os.makedirs(default, exist_ok=True)
        return default
    except PermissionError:
        if getattr(sys, 'frozen', False):
            appdata = get_appdata_path()
            default = os.path.join(appdata, 'registry', 'cache')
            os.makedirs(default, exist_ok=True)
            return default
        else:
            default = os.path.join(os.getcwd(), 'registry', 'cache')
            os.makedirs(default, exist_ok=True)
            return default
        

# ============================================================
# Initialisation des chemins
# ============================================================

LIBS_DIR = _find_libs_dir()
REGISTRY_DIR = _find_registry_dir()
CACHE_DIR = _find_cache_dir()
LOCAL_INDEX_PATH = os.path.join(REGISTRY_DIR, 'local_index.json')

def _ensure_dirs():
    """Crée les dossiers nécessaires s'ils n'existent pas."""
    global LIBS_DIR, REGISTRY_DIR, CACHE_DIR
    
    try:
        os.makedirs(LIBS_DIR, exist_ok=True)
    except PermissionError:
        # Fallback vers le dossier courant
        fallback = os.path.join(os.getcwd(), 'libs')
        os.makedirs(fallback, exist_ok=True)
        LIBS_DIR = fallback
        print(f"[liblista] ⚠️ Utilisation du dossier fallback pour libs: {LIBS_DIR}")
    
    try:
        os.makedirs(REGISTRY_DIR, exist_ok=True)
    except PermissionError:
        fallback = os.path.join(os.getcwd(), 'registry')
        os.makedirs(fallback, exist_ok=True)
        REGISTRY_DIR = fallback
        print(f"[liblista] ⚠️ Utilisation du dossier fallback pour registry: {REGISTRY_DIR}")
    
    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
    except PermissionError:
        fallback = os.path.join(os.getcwd(), 'registry', 'cache')
        os.makedirs(fallback, exist_ok=True)
        CACHE_DIR = fallback
        print(f"[liblista] ⚠️ Utilisation du dossier fallback pour cache: {CACHE_DIR}")

_ensure_dirs()

# ============================================================
# Helpers réseau
# ============================================================

def _download_json(url, timeout=10):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'liblista/2.0.0'})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.URLError as e:
        raise ConnectionError(f"Impossible de joindre {url} : {e}")
    except json.JSONDecodeError as e:
        raise ValueError(f"Réponse JSON invalide depuis {url} : {e}")

def _download_file(url, dest_path, timeout=60):
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'liblista/2.0.0'})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            total = int(resp.headers.get('Content-Length', 0))
            downloaded = 0
            with open(dest_path, 'wb') as f:
                while True:
                    chunk = resp.read(8192)
                    if not chunk:
                        break
                    f.write(chunk)
                    downloaded += len(chunk)
                    if total:
                        pct = downloaded * 100 // total
                        print(f"\r  Téléchargement... {pct}%", end='', flush=True)
            print()
    except urllib.error.URLError as e:
        raise ConnectionError(f"Erreur téléchargement {url} : {e}")

def _sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(8192), b''):
            h.update(chunk)
    return h.hexdigest()

# ============================================================
# Registre local
# ============================================================

def _load_local_index():
    if os.path.isfile(LOCAL_INDEX_PATH):
        try:
            with open(LOCAL_INDEX_PATH, 'r', encoding='utf-8') as f:
                return json.load(f)
        except (json.JSONDecodeError, IOError):
            return {}
    return {}

def _save_local_index(index):
    try:
        os.makedirs(os.path.dirname(LOCAL_INDEX_PATH), exist_ok=True)
        with open(LOCAL_INDEX_PATH, 'w', encoding='utf-8') as f:
            json.dump(index, f, indent=2, ensure_ascii=False)
    except PermissionError:
        fallback = os.path.join(os.getcwd(), 'local_index.json')
        with open(fallback, 'w', encoding='utf-8') as f:
            json.dump(index, f, indent=2, ensure_ascii=False)
        print(f"[liblista] Sauvegarde dans le dossier courant: {fallback}")
        # Si on ne peut pas sauvegarder, essayer dans le dossier courant
        fallback = os.path.join(os.getcwd(), 'local_index.json')
        with open(fallback, 'w', encoding='utf-8') as f:
            json.dump(index, f, indent=2, ensure_ascii=False)
        print(f"[liblista] ⚠️ Sauvegarde dans le dossier courant: {fallback}")

def _get_installed_manifest(lib_name):
    mpath = os.path.join(LIBS_DIR, lib_name, 'manifest.json')
    if os.path.isfile(mpath):
        try:
            with open(mpath, 'r', encoding='utf-8') as f:
                return json.load(f)
        except (json.JSONDecodeError, IOError):
            return None
    return None

def _now():
    return datetime.now().isoformat(timespec='seconds')

# ============================================================
# Fonctions publiques (appelables directement)
# ============================================================

def get_installed_libs() -> List[str]:
    """Retourne la liste des librairies installées."""
    libs = []
    if os.path.isdir(LIBS_DIR):
        for entry in os.listdir(LIBS_DIR):
            if os.path.isdir(os.path.join(LIBS_DIR, entry)):
                libs.append(entry)
    return libs

def get_registry() -> Dict[str, Any]:
    """
    Récupère le registre des librairies.
    Compatible avec l'API v2.0 qui retourne un objet JSON.
    """
    try:
        return _download_json(REGISTRY_URL)
    except Exception as e:
        return {"error": str(e)}

def get_registry_stats() -> Dict[str, Any]:
    """Récupère les statistiques du registre."""
    try:
        return _download_json(f"{REGISTRY_URL}/stats")
    except Exception as e:
        return {"error": str(e)}

def search_registry(query: str) -> Dict[str, Any]:
    """Recherche dans le registre via l'API."""
    try:
        url = f"{SEARCH_URL}?q={urllib.parse.quote(query)}"
        return _download_json(url)
    except Exception as e:
        return {"error": str(e)}

def install_library(lib_name: str, force: bool = False) -> Dict[str, Any]:
    """Installe une librairie."""
    result = {"success": False, "messages": []}
    
    def add_msg(msg_type, content):
        result["messages"].append({"type": msg_type, "content": content})
        msg_collector.add(msg_type, content)
    
    add_msg('info', f"📦 Installation de '{lib_name}'...")
    add_msg('info', "  Récupération du registre officiel...")

    dest = os.path.join(LIBS_DIR, lib_name)
    if os.path.isdir(dest) and not force:
        add_msg('warning', f"  '{lib_name}' est déjà installée. Utilisez --force pour réinstaller.")
        result["success"] = False
        return result

    try:
        registry = get_registry()
        if "error" in registry:
            add_msg('error', f"  Erreur: {registry['error']}")
            result["success"] = False
            return result
    except Exception as e:
        add_msg('warning', f"  Hors ligne : {e}")
        add_msg('info', "  Tentative d'installation depuis le cache local...")
        return _install_from_cache(lib_name, dest, force)

    if lib_name not in registry:
        add_msg('error', f"  Librairie '{lib_name}' introuvable dans le registre.")
        available = list(registry.keys())
        if available:
            add_msg('info', f"  Librairies disponibles : {', '.join(available[:10])}")
            if len(available) > 10:
                add_msg('info', f"  ... et {len(available) - 10} autres")
        result["success"] = False
        return result

    entry = registry[lib_name]
    
    if 'versions' in entry and entry['versions']:
    # Gestion des versions (format v2.0)
    if 'versions' in entry and entry['versions']:
        # Trouver la dernière version publiée
        published_versions = [v for v in entry['versions'] if v.get('isPublished', True)]
        if published_versions:
            latest = published_versions[-1]
        else:
            latest = entry['versions'][-1]
        version = latest.get('version', 'latest')
        download_url = latest.get('download_url')
        download_url = f"http://localhost:3000{download_url}"
        expected_sha = latest.get('sha256')
        # Si download_url n'est pas dans la version, construire l'URL
        if not download_url:
            download_url = f"{DOWNLOAD_BASE}/{lib_name}"
    else:
        version = entry.get('version', 'latest')
        download_url = entry.get('download_url')
        expected_sha = entry.get('sha256')
        if not download_url:
            download_url = f"{DOWNLOAD_BASE}/{lib_name}"

    if download_url and download_url.startswith('/'):
    # Si l'URL est relative, la rendre absolue
    if download_url and download_url.startswith('/'):
        # Extraire le base_url de REGISTRY_URL
        base_url = REGISTRY_URL.replace('/api/registry', '')
        download_url = f"{base_url}{download_url}"

    with tempfile.TemporaryDirectory() as tmpdir:
        zip_path = os.path.join(tmpdir, f'{lib_name}.zip')
        add_msg('info', f"  URL : {download_url}")
        
        try:
            _download_file(download_url, zip_path)
        except ConnectionError as e:
            add_msg('error', f"  {e}")
            result["success"] = False
            return result

        if expected_sha:
            actual_sha = _sha256(zip_path)
            if actual_sha != expected_sha:
                add_msg('error', "  Intégrité compromise (sha256 incorrect). Abandon.")
                result["success"] = False
                return result
            add_msg('success', "  Intégrité vérifiée (sha256 OK)")

        extract_dir = os.path.join(tmpdir, 'extracted')
        with zipfile.ZipFile(zip_path, 'r') as zf:
            zf.extractall(extract_dir)

        contents = os.listdir(extract_dir)
        if len(contents) == 1 and os.path.isdir(os.path.join(extract_dir, contents[0])):
            lib_root = os.path.join(extract_dir, contents[0])
        else:
            lib_root = extract_dir

        mpath = os.path.join(lib_root, 'manifest.json')
        if not os.path.isfile(mpath):
            add_msg('error', "  manifest.json absent dans l'archive. Archive corrompue ?")
            result["success"] = False
            return result

        if os.path.isdir(dest):
            shutil.rmtree(dest)
        shutil.copytree(lib_root, dest)

    manifest = _get_installed_manifest(lib_name)
    if manifest:
        _update_local_index(lib_name, manifest, download_url)
        add_msg('success', f"  ✓ '{lib_name}' v{manifest.get('version','?')} installée avec succès !")
        _print_lib_summary(manifest)
        result["success"] = True
    else:
        add_msg('error', "  Échec de l'installation : manifest introuvable")
        result["success"] = False
    
    return result

def _install_from_cache(lib_name, dest, force):
    """Tente d'installer depuis un zip local en cache."""
    result = {"success": False, "messages": []}
    
    def add_msg(msg_type, content):
        result["messages"].append({"type": msg_type, "content": content})
        msg_collector.add(msg_type, content)
    
    cache_zip = os.path.join(CACHE_DIR, f'{lib_name}.zip')
    if not os.path.isfile(cache_zip):
        add_msg('error', f"  Aucun cache local pour '{lib_name}'.")
        return result
    
    try:
        if os.path.isdir(dest) and force:
            shutil.rmtree(dest)
        elif os.path.isdir(dest):
            add_msg('warning', f"  '{lib_name}' existe déjà. Utilisez --force pour réinstaller.")
            return result
        
        with zipfile.ZipFile(cache_zip, 'r') as zf:
            zf.extractall(LIBS_DIR)
        
        manifest = _get_installed_manifest(lib_name)
        if manifest:
            _update_local_index(lib_name, manifest, f'cache:{cache_zip}')
            add_msg('success', f"  ✓ '{lib_name}' installée depuis le cache.")
            _print_lib_summary(manifest)
            result["success"] = True
        else:
            add_msg('error', "  Échec de l'installation depuis le cache")
    except Exception as e:
        add_msg('error', f"  Erreur lors de l'installation depuis le cache : {e}")
    
    return result

def remove_library(lib_name: str) -> Dict[str, Any]:
    """Désinstalle une librairie."""
    result = {"success": False, "messages": []}
    
    def add_msg(msg_type, content):
        result["messages"].append({"type": msg_type, "content": content})
        msg_collector.add(msg_type, content)
    
    dest = os.path.join(LIBS_DIR, lib_name)
    if not os.path.isdir(dest):
        add_msg('error', f"  '{lib_name}' n'est pas installée.")
        return result
    
    shutil.rmtree(dest)
    idx = _load_local_index()
    idx.pop(lib_name, None)
    _save_local_index(idx)
    
    add_msg('success', f"  ✓ '{lib_name}' désinstallée.")
    result["success"] = True
    return result

def list_libraries(verbose: bool = False) -> Dict[str, Any]:
    """Liste les librairies installées."""
    result = {"success": True, "messages": [], "libraries": []}
    
    def add_msg(msg_type, content):
        result["messages"].append({"type": msg_type, "content": content})
        msg_collector.add(msg_type, content)
    
    installed = []
    if os.path.isdir(LIBS_DIR):
        for entry in os.listdir(LIBS_DIR):
            lib_path = os.path.join(LIBS_DIR, entry)
            if os.path.isdir(lib_path):
                m = _get_installed_manifest(entry)
                if m:
                    installed.append((entry, m))

    if not installed:
        add_msg('info', "  Aucune librairie installée.")
        add_msg('info', "  Installer avec : install <nom>")
        result["libraries"] = []
        return result

    add_msg('info', f"  {'Librairies installées':<35} {'Version':<10} {'Commandes DSL'}")
    
    for name, m in installed:
        cmds = ', '.join(m.get('dsl_commands', []))[:30]
        add_msg('info', f"  {name:<35} {m.get('version', '?'):<10} {cmds}")
        result["libraries"].append({
            "name": name,
            "version": m.get('version', '?'),
            "commands": m.get('dsl_commands', [])
        })
    
    if verbose:
        for name, m in installed:
            add_msg('info', f"\n  {m.get('display_name', name)}")
            add_msg('info', f"    Version : {m.get('version', '?')}")
            add_msg('info', f"    Auteur  : {m.get('author', '?')}")
            funcs = m.get('dsl_functions', [])
            if funcs:
                add_msg('info', f"    Fonctions : {', '.join(funcs)}")

    
    return result

def search_libraries(query: str) -> Dict[str, Any]:
    """
    Cherche dans le registre officiel.
    Utilise l'API de recherche si disponible, sinon fait une recherche locale.
    """
    result = {"success": True, "messages": [], "results": {}}
    
    def add_msg(msg_type, content):
        result["messages"].append({"type": msg_type, "content": content})
        msg_collector.add(msg_type, content)
    
    add_msg('info', f"  Recherche de '{query}' dans le registre...")
    
    try:
        search_result = search_registry(query)
        if "error" not in search_result:
        # Essayer d'utiliser l'API de recherche
        search_result = search_registry(query)
        if "error" not in search_result:
            # Convertir le résultat en format compatible
            # L'API retourne une liste de librairies
            if isinstance(search_result, list):
                for lib in search_result:
                    name = lib.get('name', '')
                    if name:
                        result["results"][name] = {
                            'name': name,
                            'display_name': lib.get('displayName', name),
                            'description': lib.get('description', ''),
                            'version': lib.get('latestVersion', '?'),
                            'author': lib.get('author', {}).get('username', ''),
                            'license': lib.get('license', 'MIT'),
                            'downloads': lib.get('downloads', 0),
                            'keywords': lib.get('keywords', [])
                        }
            elif isinstance(search_result, dict):
                result["results"] = search_result
            else:
                # Fallback sur le registre complet
                registry = get_registry()
                if "error" not in registry:
                    q = query.lower()
                    for name, entry in registry.items():
                        if q in name.lower():
                            result["results"][name] = entry
                        elif q in entry.get('description', '').lower():
                            result["results"][name] = entry
                        elif any(q in kw.lower() for kw in entry.get('keywords', [])):
                            result["results"][name] = entry
        else:
            # Fallback sur le registre complet
            registry = get_registry()
            if "error" in registry:
                add_msg('error', f"  ✗ Erreur: {registry['error']}")
                result["success"] = False
                return result
            q = query.lower()
            for name, entry in registry.items():
                if q in name.lower():
                    result["results"][name] = entry
                elif q in entry.get('description', '').lower():
                    result["results"][name] = entry
                elif any(q in kw.lower() for kw in entry.get('keywords', [])):
                    result["results"][name] = entry
                
    except Exception as e:
        add_msg('error', f"  ✗ Erreur : {e}")
        result["success"] = False
        return result

    if not result["results"]:
        add_msg('info', f"  Aucun résultat pour '{query}'.")
        return result

    add_msg('info', f"  {'Nom':<25} {'Version':<10} Description")
    for name, entry in list(result["results"].items())[:20]:
        installed = os.path.isdir(os.path.join(LIBS_DIR, name))
        status = ' ✓ installée' if installed else ''
        desc = entry.get('description', '')[:40]
        add_msg('info', f"  {name:<25} {entry.get('version', '?'):<10} {desc}{status}")
    
    if len(result["results"]) > 20:
        add_msg('info', f"\n  ... et {len(result['results']) - 20} autres résultats.")
    
    return result

def get_library_info(lib_name: str) -> Dict[str, Any]:
    """Affiche les détails d'une librairie."""
    result = {"success": True, "messages": [], "info": {}}
    
    def add_msg(msg_type, content):
        result["messages"].append({"type": msg_type, "content": content})
        msg_collector.add(msg_type, content)

    
    # Vérifier d'abord si la librairie est installée localement
    m = _get_installed_manifest(lib_name)
    
    if not m:
        add_msg('info', f"  '{lib_name}' n'est pas installée. Recherche dans le registre...")
        try:
            lib_info = None
            try:
                url = f"{REGISTRY_URL}/{lib_name}"
                lib_info = _download_json(url)

            except Exception:
            # Essayer de récupérer depuis l'API
            lib_info = None
            try:
                # L'API /api/registry/:name existe
                url = f"{REGISTRY_URL}/{lib_name}"
                lib_info = _download_json(url)
            except Exception:
                # Fallback sur le registre complet
                registry = get_registry()
                if "error" not in registry:
                    lib_info = registry.get(lib_name)
            
            if not lib_info or "error" in lib_info:
                add_msg('error', f"  Librairie '{lib_name}' introuvable.")
                result["success"] = False
                return result
            m = lib_info
        except Exception as e:
            add_msg('error', f"  ✗ Erreur : {e}")
            result["success"] = False
            return result

    if not isinstance(m, dict):
        add_msg('error', f"  Données invalides pour '{lib_name}'.")
        result["success"] = False
        return result

    # Normaliser les clés pour l'affichage
    display_name = m.get('display_name', m.get('displayName', lib_name))
    add_msg('info', f"  📚 {display_name}")
    
    info_keys = [
        ('version', 'Version'),
        ('author', 'Auteur'),
        ('license', 'Licence'),
        ('min_lista_version', 'Version Lista min'),
        ('homepage', 'Site web'),
        ('description', 'Description')
    ]
    
    for key, label in info_keys:  
    for key, label in info_keys:
        # Gérer les deux formats de clés
        value = m.get(key) or m.get(key.lower()) or m.get(key.upper())
        if value:
            add_msg('info', f"  {label:<20}: {value}")
            result["info"][key] = value
    
    if 'keywords' in m and m['keywords']:
        add_msg('info', f"  {'Mots-clés':<20}: {', '.join(m['keywords'])}")
        result["info"]["keywords"] = m['keywords']
    
    functions = m.get('dsl_functions', []) or m.get('dslFunctions', [])
    if functions:
        add_msg('info', f"\n  Fonctions DSL ({len(functions)})")
        for i in range(0, len(functions), 5):
            group = functions[i:i+5]
            add_msg('info', f"    {', '.join(group)}")
        result["info"]["dsl_functions"] = functions
    
    commands = m.get('dsl_commands', []) or m.get('dslCommands', [])
    if commands:
        add_msg('info', f"\n  Commandes DSL ({len(commands)})")
        for i in range(0, len(commands), 5):
            group = commands[i:i+5]
            add_msg('info', f"    {', '.join(group)}")
        result["info"]["dsl_commands"] = commands
    
    add_msg('info', f"\n  Usage dans Lista State :")
    add_msg('info', f"    Use {lib_name}")
    result["info"]["usage"] = f"Use {lib_name}"
    
    is_installed = _get_installed_manifest(lib_name) is not None
    status = "✅ Installée" if is_installed else "❌ Non installée"
    add_msg('info', f"  Statut: {status}")
    result["info"]["installed"] = is_installed
    
    # Afficher les versions disponibles si présentes
    versions = m.get('versions', [])
    if versions:
        add_msg('info', f"\n  Versions disponibles:")
        for v in versions[:5]:
            v_str = v.get('version', '?')
            date = v.get('released_at', '')[:10] if v.get('released_at') else ''
            add_msg('info', f"    {v_str} {date}")
        if len(versions) > 5:
            add_msg('info', f"    ... et {len(versions) - 5} autres versions")
        result["info"]["versions"] = versions
    
    return result

def update_library(lib_name: str) -> Dict[str, Any]:
    """Met à jour une librairie."""
    return install_library(lib_name, force=True)

def update_all_libraries() -> Dict[str, Any]:
    """Met à jour toutes les librairies."""
    result = {"success": True, "messages": [], "updated": []}
    
    def add_msg(msg_type, content):
        result["messages"].append({"type": msg_type, "content": content})
        msg_collector.add(msg_type, content)
    
    if not os.path.isdir(LIBS_DIR):
        add_msg('info', "  Aucune librairie installée.")
        result["success"] = False
        return result
    
    names = []
    for entry in os.listdir(LIBS_DIR):
        lib_path = os.path.join(LIBS_DIR, entry)
        if os.path.isdir(lib_path) and _get_installed_manifest(entry):
            names.append(entry)
    
    if not names:
        add_msg('info', "  Aucune librairie installée.")
        return result
    
    add_msg('info', f"\n  Mise à jour de {len(names)} librairies...")
    for i, name in enumerate(names, 1):
        add_msg('info', f"\n  [{i}/{len(names)}] {name}")
        lib_result = install_library(name, force=True)
        if lib_result["success"]:
            result["updated"].append(name)
    
    return result

def get_registry_stats_formatted() -> Dict[str, Any]:
    """Récupère les statistiques du registre formatées."""
    result = {"success": True, "messages": [], "stats": {}}
    
    def add_msg(msg_type, content):
        result["messages"].append({"type": msg_type, "content": content})
        msg_collector.add(msg_type, content)
    
    try:
        stats = get_registry_stats()
        if "error" in stats:
            add_msg('error', f"  Erreur: {stats['error']}")
            result["success"] = False
            return result
        
        result["stats"] = stats
        add_msg('info', "  Statistiques du registre:")
        add_msg('info', f"    📦 Total librairies: {stats.get('totalLibs', 0)}")
        add_msg('info', f"    📋 Total versions: {stats.get('totalVersions', 0)}")
        add_msg('info', f"    ⬇️ Total téléchargements: {stats.get('totalDownloads', 0)}")
        add_msg('info', f"    👥 Total utilisateurs: {stats.get('totalUsers', 0)}")
        
    except Exception as e:
        add_msg('error', f"  ✗ Erreur : {e}")
        result["success"] = False
    return result

    
    return result

# ============================================================
# Helpers d'affichage
# ============================================================

def _print_lib_summary(manifest):
    if not manifest:
        return
    
    msg_collector.add('info', f"📚 {manifest.get('display_name', manifest.get('name', '?'))}")
    msg_collector.add('info', f"  Version   : {manifest.get('version', '?')}")
    msg_collector.add('info', f"  Auteur    : {manifest.get('author', '?')}")
    
    functions = manifest.get('dsl_functions', [])
    if functions:
        msg_collector.add('info', f"  Fonctions : {', '.join(functions)}")
    
    commands = manifest.get('dsl_commands', [])
    if commands:
        msg_collector.add('info', f"  Commandes : {', '.join(commands)}")
    
    msg_collector.add('info', f"  Dans le DSL Lista State :")
    msg_collector.add('info', f"    Use {manifest.get('name', '<lib>')}")

def _update_local_index(lib_name, manifest, source):
    idx = _load_local_index()
    idx[lib_name] = {
        'version': manifest.get('version', '?'),
        'source': source,
        'installed_at': _now()
    }
    _save_local_index(idx)

    
    _save_local_index(idx)
