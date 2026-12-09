"""Moteur central du système de librairies Lista State 
son rôle est de servir de pont entre le lexer/parser/executor et les librairies installées
"""
app/core/lib_engine.py
Moteur central du système de librairies Lista State.

Rôle : pont entre le lexer/parser/executor et les librairies installées.

Ce module est importé UNE SEULE FOIS au démarrage de Lista State.
Il expose :
  - LibEngine.instance()         → singleton global
  - engine.activate(name)        → active une lib pour la session DSL
  - engine.get_function(name)    → retourne une fonction DSL de lib
  - engine.get_command(name)     → retourne une commande DSL de lib
  - engine.is_lib_keyword(name)  → le lexer demande si c'est un mot-clé de lib
  - engine.is_lib_function(name) → le lexer demande si c'est une fonction de lib
  - engine.list_available()      → toutes les libs installées dans app/libs/
"""

import os
import sys
import json
import importlib.util
import traceback
from typing import Optional


def get_base_path():
    """
    Retourne le chemin de base selon l'environnement d'exécution.
# ============================================================
# Gestion des chemins (identique à liblista.py)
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
    Utilisé en mode compilé pour éviter les problèmes de permissions.
    """
    if sys.platform == 'win32':
        appdata = os.environ.get('APPDATA', os.path.expanduser('~'))
        return os.path.join(appdata, 'ListaState')
    else:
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

LIBS_DIR = _find_libs_dir()


# ============================================================
# Constantes
# ============================================================

LIBS_DIR = _find_libs_dir()


# ============================================================
# LibEngine — singleton
# ============================================================

class LibEngine:
    _instance = None

    @classmethod
    def instance(cls):
        if cls._instance is None:
            cls._instance = cls()
            cls._instance._scan()
        return cls._instance

    def __init__(self):
        self._loaded: dict[str, dict] = {}
        self._active_functions: dict[str, callable] = {}
        self._active_commands: dict[str, callable] = {}
        self._active_libs: set[str] = set()
        self._load_errors: dict[str, str] = {}

        # Toutes les libs connues (chargées en mémoire, pas encore activées)
        self._loaded: dict[str, dict] = {}
        # Fonctions DSL actives pour la session courante
        self._active_functions: dict[str, callable] = {}
        # Commandes DSL actives pour la session courante
        self._active_commands: dict[str, callable] = {}
        # Noms des libs actives
        self._active_libs: set[str] = set()
        # Erreurs de chargement
        self._load_errors: dict[str, str] = {}

    # ------------------------------------------------------------------
    # Scan initial : charge toutes les libs présentes dans app/libs/
    # ------------------------------------------------------------------

    def _scan(self):
        global LIBS_DIR
        
        if not os.path.isdir(LIBS_DIR):
            try:
                os.makedirs(LIBS_DIR, exist_ok=True)
            except PermissionError:
                # Si on ne peut pas créer le dossier, on utilise le dossier courant
                fallback = os.path.join(os.getcwd(), 'libs')
                os.makedirs(fallback, exist_ok=True)
                LIBS_DIR = fallback
            return
        
        for entry in os.listdir(LIBS_DIR):
            lib_path = os.path.join(LIBS_DIR, entry)
            if os.path.isdir(lib_path) and os.path.isfile(os.path.join(lib_path, '__init__.py')):
                self._load_lib(entry, lib_path)

    def _load_lib(self, name: str, path: str):
        """Charge le module Python d'une lib (sans l'activer)."""
        manifest_path = os.path.join(path, 'manifest.json')
        if not os.path.isfile(manifest_path):
            self._load_errors[name] = f"manifest.json manquant dans {path}"
            return
        
        try:
            with open(manifest_path, 'r', encoding='utf-8') as f:
                manifest = json.load(f)

            module = self._import_module(name, path)

            if not hasattr(module, 'DSL_FUNCTIONS') or not hasattr(module, 'DSL_COMMANDS'):
                self._load_errors[name] = "__init__.py doit exposer DSL_FUNCTIONS et DSL_COMMANDS"
                return

            self._loaded[name] = {
                'manifest': manifest,
                'module': module,
                'functions': module.DSL_FUNCTIONS,  
                'commands': module.DSL_COMMANDS,    
                'functions': module.DSL_FUNCTIONS,  # dict {NOM: callable}
                'commands': module.DSL_COMMANDS,    # dict {NOM: callable}
                'path': path,
            }
        except Exception:
            self._load_errors[name] = traceback.format_exc()

    def _import_module(self, name: str, path: str):
        """Import dynamique d'un dossier-paquet Python."""
        parent = os.path.dirname(path)
        if parent not in sys.path:
            sys.path.insert(0, parent)
        
        spec = importlib.util.spec_from_file_location(
            f'lista_lib_{name}',
            os.path.join(path, '__init__.py'),
            submodule_search_locations=[path]
        )
        module = importlib.util.module_from_spec(spec)
        sys.modules[f'lista_lib_{name}'] = module
        spec.loader.exec_module(module)
        return module
    

    # ------------------------------------------------------------------
    # Activation / désactivation (pour une session DSL)
    # ------------------------------------------------------------------

    def activate(self, name: str) -> dict:
        """
        Active une lib pour la session DSL en cours.
        Injecte ses fonctions et commandes dans les registres actifs.
        Retourne le manifest.
        """
        if name not in self._loaded:
            available = list(self._loaded.keys())
            raise LibNotFoundError(
                f"Librairie '{name}' non installée.\n"
                f"Disponibles : {available}\n"
                f"Installer avec : liblista install {name}"
            )
        lib = self._loaded[name]
        self._active_functions.update(lib['functions'])
        self._active_commands.update(lib['commands'])
        self._active_libs.add(name)
        return lib['manifest']
    
    def reset_session(self):
            """Appelé avant chaque nouvelle exécution DSL pour repartir propre."""
            self._active_functions.clear()
            self._active_commands.clear()
            self._active_libs.clear()

    def is_lib_keyword(self, word: str) -> bool:
            """
            Le Lexer appelle cette méthode pour savoir si 'word' est
            une commande de librairie (à tokeniser comme LIB_COMMAND).
            On vérifie dans TOUTES les libs chargées (pas seulement actives)
            pour que le parser puisse donner un bon message d'erreur.
            """
            for lib in self._loaded.values():
                if word in lib['commands']:
                    return True
            return False
    
    def is_lib_function(self, word: str) -> bool:
            """
            Le Lexer appelle cette méthode pour savoir si 'word' est
            une fonction de librairie (à tokeniser comme LIB_FUNCTION).
            On vérifie dans TOUTES les libs chargées.
            """
            for lib in self._loaded.values():
                if word in lib['functions']:
                    return True
            return False
    
    def get_lib_for_keyword(self, word: str) -> Optional[str]:
            """
            Retourne le nom de la librairie qui contient ce mot-clé (commande ou fonction).
            """
            for lib_name, lib in self._loaded.items():
                if word in lib['commands'] or word in lib['functions']:
                    return lib_name
            return None
    def get_function(self, name: str):
            return self._active_functions.get(name)
    

    def reset_session(self):
        """Appelé avant chaque nouvelle exécution DSL pour repartir propre."""
        self._active_functions.clear()
        self._active_commands.clear()
        self._active_libs.clear()

    # ------------------------------------------------------------------
    # API pour le Lexer
    # ------------------------------------------------------------------

    def is_lib_keyword(self, word: str) -> bool:
        """
        Le Lexer appelle cette méthode pour savoir si 'word' est
        une commande de librairie (à tokeniser comme LIB_COMMAND).
        On vérifie dans TOUTES les libs chargées (pas seulement actives)
        pour que le parser puisse donner un bon message d'erreur.
        """
        for lib in self._loaded.values():
            if word in lib['commands']:
                return True
        return False

    def is_lib_function(self, word: str) -> bool:
        """
        [NOUVEAU] Le Lexer appelle cette méthode pour savoir si 'word' est
        une fonction de librairie (à tokeniser comme LIB_FUNCTION).
        On vérifie dans TOUTES les libs chargées.
        """
        for lib in self._loaded.values():
            if word in lib['functions']:
                return True
        return False

    def get_lib_for_keyword(self, word: str) -> Optional[str]:
        """
        Retourne le nom de la librairie qui contient ce mot-clé (commande ou fonction).
        """
        for lib_name, lib in self._loaded.items():
            if word in lib['commands'] or word in lib['functions']:
                return lib_name
        return None

    # ------------------------------------------------------------------
    # API pour l'Executor
    # ------------------------------------------------------------------

    def get_function(self, name: str):
        return self._active_functions.get(name)

    def get_command(self, name: str):
        return self._active_commands.get(name)

    def has_function(self, name: str) -> bool:
        return name in self._active_functions

    def has_command(self, name: str) -> bool:
        return name in self._active_commands

    def list_available(self) -> list[dict]:
            result = []
            for name, lib in self._loaded.items():
                m = lib['manifest']
                result.append({
                    'name': name,
                    'version': m.get('version', '?'),
                    'description': m.get('description', ''),
                    'functions': list(lib['functions'].keys()),
                    'commands': list(lib['commands'].keys()),
                    'active': name in self._active_libs,
                })
            return result
    # ------------------------------------------------------------------
    # Introspection
    # ------------------------------------------------------------------

    def list_available(self) -> list[dict]:
        result = []
        for name, lib in self._loaded.items():
            m = lib['manifest']
            result.append({
                'name': name,
                'version': m.get('version', '?'),
                'description': m.get('description', ''),
                'functions': list(lib['functions'].keys()),
                'commands': list(lib['commands'].keys()),
                'active': name in self._active_libs,
            })
        return result

    def get_errors(self) -> dict:
        return dict(self._load_errors)

    def reload(self, name: str = None):
        """Recharge une lib (après mise à jour). Si name=None, recharge tout."""
        if name:
            path = os.path.join(LIBS_DIR, name)
            if os.path.isdir(path):
                self._load_lib(name, path)
        else:
            self._loaded.clear()
            self._scan()

    def get_all_keywords(self) -> dict:
        """
        Retourne tous les mots-clés des librairies (commandes et fonctions)
        pour une utilisation dans le lexer.
        """
        keywords = {
            'commands': [],
            'functions': []
        }
        for lib in self._loaded.values():
            keywords['commands'].extend(lib['commands'].keys())
            keywords['functions'].extend(lib['functions'].keys())
        return keywords

    
    def get_lib_path(self, name: str) -> Optional[str]:
        """
        Retourne le chemin absolu d'une librairie installée.
        """
        if name in self._loaded:
            return self._loaded[name]['path']
        return None

    
class LibNotFoundError(Exception): #pour la gestion des erreurs lors de l'activation d'une librairie non installée
    pass

def get_engine() -> LibEngine:
    return LibEngine.instance()

class LibNotFoundError(Exception):
    pass


# ---------------------------------------------------------------------------
# Raccourcis globaux
# ---------------------------------------------------------------------------

def get_engine() -> LibEngine:
    return LibEngine.instance()

