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


   


        





