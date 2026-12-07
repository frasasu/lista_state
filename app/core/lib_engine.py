"""Moteur central du système de librairies Lista State 
son rôle est de servir de pont entre le lexer/parser/executor et les librairies installées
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
