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




   


        





