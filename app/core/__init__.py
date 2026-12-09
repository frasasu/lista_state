# core/__init__.py
from .lexers import Lexer
from .parsers import Parser
from .executors import Evaluator, evaluate_dsl_code
from .simple_dataframe import to_numeric, is_numeric, ensure_list_length
from .table_importer import TableImporter
from .stats_calculator import StatsCalculator
from .vis import Visualizer

from .liblista import (
        get_installed_libs,
        get_registry,
        install_library,
        remove_library,
        list_libraries,
        search_libraries,
        get_library_info,
        update_library,
        update_all_libraries
    )


# ============================================================
# EXPORTATION
# ============================================================

__all__ = [
    # Analyse DSL
    'Lexer', 'Parser', 'Evaluator', 'evaluate_dsl_code',
    
    # Data
    'TableImporter', 'to_numeric', 'is_numeric', 'ensure_list_length',
    
    # Statistiques et visualisation
    'StatsCalculator', 'Visualizer',
    
    # Gestion des librairies
    'get_installed_libs', 'get_registry', 'install_library',
    'remove_library', 'list_libraries', 'search_libraries',
    'get_library_info', 'update_library', 'update_all_libraries',

]
=======

__all__ = ['Lexer', 'Parser', 'Evaluator', 'evaluate_dsl_code', 'TableImporter',
           'to_numeric', 'is_numeric', 'ensure_list_length', 'StatsCalculator', 'Visualizer']
>>>>>>> upstream/master
