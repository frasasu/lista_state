""" Module de gesstion des librairies"""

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
from typing import List,Dict,Any,Optional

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

def get_base_path():
    """
    Retourne le chemin de base selon l'environnement d'exécution.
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
        return os.path.join(os.path.expanduser('~'), '.local', 'share', 'ListaState')

def _get_base_dir():
    """
    Retourne le dossier racine du projet.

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
    default = os.path.join(_get_base_dir(), 'libs')
    try:
        os.makedirs(default, exist_ok=True)
        return default
    except PermissionError:
        if getattr(sys, 'frozen', False):
            appdata = get_appdata_path()
            default = os.path.join(appdata, 'libs')
            os.makedirs(default, exist_ok=True)
            return default
        else:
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

        appdata = get_appdata_path()
        candidates.append(os.path.join(appdata, 'registry'))
    
    for candidate in candidates:
        if os.path.isdir(candidate):
            return candidate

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
    
    if getattr(sys, 'frozen', False):
        meipass = sys._MEIPASS
        candidates.append(os.path.join(meipass, 'registry', 'cache'))
        if hasattr(sys, 'executable'):
            exe_dir = os.path.dirname(sys.executable)
            candidates.append(os.path.join(exe_dir, 'registry', 'cache'))
        appdata = get_appdata_path()
        candidates.append(os.path.join(appdata, 'registry', 'cache'))
    
    for candidate in candidates:
        if os.path.isdir(candidate):
            return candidate
  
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