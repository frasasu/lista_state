import webview
import os
import sys
import zipfile
import base64
from pathlib import PurePosixPath
import json
from typing import Dict, Any, Optional, Tuple
from core.executors import evaluate_dsl_code
import traceback
from datetime import datetime
from core import TableImporter
from core import (
    get_installed_libs as _get_installed_libs,
    get_registry as _get_registry,
    install_library as _install_library,
    remove_library as _remove_library,
    list_libraries as _list_libraries,
    search_libraries as _search_libraries,
    get_library_info as _get_library_info,
    update_library as _update_library,
    update_all_libraries as _update_all_libraries
)
def get_base_path():
    if getattr(sys, 'frozen', False):
        return sys._MEIPASS
    else:
        return os.path.dirname(os.path.abspath(__file__))


class ManagerApp:
    def __init__(self):
        self.current_file = sys.argv[1] if len(sys.argv) > 1 else None
        self.base_path = get_base_path()
        self.importer = TableImporter(webview)

    def get_ui_path(self):
        """Retourne le chemin vers l'interface HTML"""
        return os.path.join(self.base_path, 'ui', 'index.html')

    def initial_data(self):
        """Charge les données d'une session existante"""
        if not self.current_file or not os.path.exists(self.current_file):
            return {"error": "Aucun fichier charge."}
        if not zipfile.is_zipfile(self.current_file):
            return {"error": "Erreur du fichier .lst"}

        try:
            data = {"tables": {}, "analysis": {}, "analysis_results": {}, "settings": {}}
            with zipfile.ZipFile(self.current_file, "r") as z:
                for info in z.infolist():
                    if info.is_dir():
                        continue

                    path = PurePosixPath(info.filename)
                    folder = path.parts[0]
                    filename = path.name
                    filename = filename.split(".")[0]

                    with z.open(info) as f:
                        content = f.read()
                        if folder == "tables":
                            data["tables"][filename] = json.loads(content)
                        elif folder == "analysis":
                            data["analysis"][filename] = content.decode("utf-8")
                        elif folder == "analysis_results":
                            data["analysis_results"][filename] = json.loads(content)
                        elif folder == "settings" and filename == "config":
                            data["settings"] = json.loads(content)

            return {
                "success": True,
                "name": os.path.basename(self.current_file),
                "data": data
            }
        except Exception as e:
            return {"error": str(e)}

    def save_as(self, data: Dict[str, Any]):
        """Sauvegarde une session avec les résultats d'analyse"""
        if not self.current_file:
            return {"error": "Aucune session"}

        try:
            with zipfile.ZipFile(self.current_file, "w", compression=zipfile.ZIP_DEFLATED) as z:

                for name_table, content_table in data.get("tables", {}).items():
                    z.writestr(f"tables/{name_table}.json", json.dumps(content_table))

                for name_analysis, content_analysis in data.get("analysis", {}).items():
                    z.writestr(f"analysis/{name_analysis}.txt", content_analysis)

                for name_result, content_result in data.get("analysis_results", {}).items():
                    z.writestr(f"analysis_results/{name_result}.json", json.dumps(content_result))

                if "settings" in data:
                    z.writestr("settings/config.json", json.dumps(data["settings"]))

            return {"success": True}
        except Exception as e:
            return {"error": str(e)}

    def ChoosePathNewSession(self, name: str) -> Dict[str, Any]:
        """Crée une nouvelle session."""
        try:
            if not name or not name.strip():
                return {"error": "Nom de session invalide"}

            window = webview.active_window()
            if not window:
                return {"error": "Fenêtre non disponible"}

            file_path = window.create_file_dialog(
                webview.SAVE_DIALOG,
                save_filename=f"{name.strip()}.lst"
            )

            if not file_path:
                return {"cancelled": True}

            if isinstance(file_path, Tuple):
                file_path = file_path[0]

            if not file_path.endswith(".lst"):
                file_path += ".lst"

            self.current_file = file_path

            datas = {
                "tables": {
                    "demo": {
                        "first_variable": [1, 2, 3, 4, 5],
                        "second_variable": [10, 20, 30, 40, 50]
                    }
                },
                "analysis": {
                    "demo": "# Analyse demo\nLoad demo as data\nAnalyze data [total = COUNT(*)] with show=true"
                },
                "analysis_results": {},
                "settings": {
                    "theme": "dark",
                    "editorFontSize": 14
                }
            }

            save_result = self.save_as(datas)
            if "error" in save_result:
                return {"error": save_result["error"]}

            return {
                "success": True,
                "name": os.path.basename(file_path),
                "data": datas
            }

        except Exception as e:
            print(f"Erreur dans ChoosePathNewSession: {e}")
            traceback.print_exc()
            return {"error": str(e)}

    def open_file_dialog(self):
        """Ouvre une session existante"""
        try:
            window = webview.active_window()
            file_types = ('Lista State files (*.lst)',)
            file_paths = window.create_file_dialog(
                webview.OPEN_DIALOG,
                allow_multiple=False,
                file_types=file_types
            )

            if not file_paths:
                return {"cancelled": True}

            self.current_file = file_paths[0]
            result = self.initial_data()

            if "error" in result:
                return result

            return {
                "success": True,
                "name": result["name"],
                "data": result["data"]
            }

        except Exception as e:
            return {"error": str(e)}

    def import_table(self):
        """Importe un fichier CSV ou Excel"""
        try:
            return self.importer.import_table()
        except Exception as e:
            print(f"Erreur import_table: {e}")
            return {"error": str(e)}

    def save_chart_image(self, base64_data: str, suggested_filename: str = "graphique.png") -> Dict[str, Any]:
        """Sauvegarde une image de graphique"""
        try:
            window = webview.active_window()
            if not window:
                return {"error": "Fenêtre non disponible"}

            if not suggested_filename:
                suggested_filename = "graphique.png"
            if not suggested_filename.lower().endswith(".png"):
                suggested_filename += ".png"

            file_path = window.create_file_dialog(
                webview.SAVE_DIALOG,
                save_filename=suggested_filename,
                file_types=('Image PNG (*.png)',)
            )

            if not file_path:
                return {"cancelled": True}

            if isinstance(file_path, (tuple, list)):
                file_path = file_path[0]

            if not file_path.lower().endswith(".png"):
                file_path += ".png"

            comma_index = base64_data.find(",")
            if comma_index != -1 and base64_data[:comma_index].startswith("data:"):
                base64_data = base64_data[comma_index + 1:]

            image_bytes = base64.b64decode(base64_data)

            with open(file_path, "wb") as f:
                f.write(image_bytes)

            return {"success": True, "path": file_path}

        except Exception as e:
            print(f"Erreur dans save_chart_image: {e}")
            traceback.print_exc()
            return {"error": str(e)}

    def evaluate_dsl(self, code: str, datas: dict) -> dict:
        """Évalue du code DSL et retourne les résultats."""
        try:
            result = evaluate_dsl_code(code, datas)
            
            if result.get("success") and result.get("messages"):
                if "analysis" in datas:
                    analysis_name = None
                    
                    for name, content in datas.get("analysis", {}).items():
                        if content == code:
                            analysis_name = name
                            break
                    
                    if not analysis_name:
                        analysis_name = f"result_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
                    
                    if "analysis_results" not in datas:
                        datas["analysis_results"] = {}
                    
                    datas["analysis_results"][analysis_name] = result.get("messages", [])
                    
                    result["stored_results"] = {
                        "analysis_name": analysis_name,
                        "results_count": len(result.get("messages", []))
                    }
            
            return result
            
        except Exception as e:
            error_msg = f"Erreur lors de l'évaluation: {str(e)}"
            print(error_msg)
            traceback.print_exc()
            return {
                "success": False,
                "errors": [error_msg],
                "messages": [{
                    "type": "error",
                    "content": {
                        "message": error_msg,
                        "traceback": traceback.format_exc()
                    },
                    "line": 0,
                    "timestamp": datetime.now().isoformat()
                }],
                "datas": datas
            }

    def get_stored_results(self, analysis_name: str) -> Dict[str, Any]:
        """Récupère les résultats stockés pour une analyse spécifique."""
        try:
            if not self.current_file or not os.path.exists(self.current_file):
                return {"error": "Aucune session chargée"}
            
            if not zipfile.is_zipfile(self.current_file):
                return {"error": "Fichier de session invalide"}
            
            with zipfile.ZipFile(self.current_file, "r") as z:
                try:
                    with z.open(f"analysis_results/{analysis_name}.json") as f:
                        results = json.loads(f.read())
                        return {
                            "success": True,
                            "results": results,
                            "analysis_name": analysis_name
                        }
                except KeyError:
                    return {
                        "success": False,
                        "error": f"Pas de résultats pour l'analyse '{analysis_name}'"
                    }
                    
        except Exception as e:
            return {"error": str(e)}

    def list_analyses_with_results(self) -> Dict[str, Any]:
        """Liste toutes les analyses qui ont des résultats stockés."""
        try:
            if not self.current_file or not os.path.exists(self.current_file):
                return {"error": "Aucune session chargée"}
            
            if not zipfile.is_zipfile(self.current_file):
                return {"error": "Fichier de session invalide"}
            
            analyses_with_results = []
            
            with zipfile.ZipFile(self.current_file, "r") as z:
                for info in z.infolist():
                    if info.is_dir():
                        continue
                    
                    path = PurePosixPath(info.filename)
                    if path.parts[0] == "analysis_results":
                        filename = path.name
                        if filename.endswith(".json"):
                            analysis_name = filename[:-5]
                            analyses_with_results.append(analysis_name)
            
            return {
                "success": True,
                "analyses": analyses_with_results
            }
            
        except Exception as e:
            return {"error": str(e)}

    # ============================================================
    # MÉTHODES POUR LES LIBRAIRIES (APPEL DIRECT)
    # ============================================================

    def get_registry(self) -> Dict[str, Any]:
        """Récupère le registre des librairies."""
        try:
            return _get_registry()
        except Exception as e:
            return {"error": str(e)}

    def install_library(self, name: str, force: bool = False) -> Dict[str, Any]:
        """Installe une librairie."""
        try:
            return _install_library(name,force)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def list_libraries(self, verbose: bool = False) -> Dict[str, Any]:
        """Liste les librairies installées."""
        try:
            return _list_libraries(verbose)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def search_libraries(self, query: str) -> Dict[str, Any]:
        """Recherche des librairies dans le registre."""
        try:
            return _search_libraries(query)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def get_library_info(self, name: str) -> Dict[str, Any]:
        """Récupère les informations d'une librairie."""
        try:
            return _get_library_info(name)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def remove_library(self, name: str) -> Dict[str, Any]:
        """Désinstalle une librairie."""
        try:
            return _remove_library(name)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def update_library(self, name: str) -> Dict[str, Any]:
        """Met à jour une librairie."""
        try:
            return _update_library(name)
        except Exception as e:
            return {"success": False, "error": str(e)}

    def update_all_libraries(self) -> Dict[str, Any]:
        """Met à jour toutes les librairies."""
        try:
            return _update_all_libraries()
        except Exception as e:
            return {"success": False, "error": str(e)}

    def get_installed_libs(self) -> Dict[str, Any]:
        """Récupère la liste des librairies installées."""
        try:
            return {"success": True, "libs": _get_installed_libs()}
        except Exception as e:
            return {"success": False, "error": str(e)}


# ============================================================
# CRÉATION DE LA FENÊTRE ET LANCEMENT
# ============================================================

api = ManagerApp()

window = webview.create_window(
    "Lista State - Statistical Data Analysis",
    api.get_ui_path(),
    js_api=api,
    width=1200,
    height=1000,
    min_size=(1000, 800),
    resizable=True,
    fullscreen=False,
    confirm_close=True,
    text_select=True,
)

if __name__ == '__main__':
    webview.start()