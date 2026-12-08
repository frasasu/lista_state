import re
from dataclasses import dataclass,field
from typing import Optional


def create_use_statement(lib_name:str,line:int=0) -> dict:
    """
        Crée un nœud AST pour la commande USE sous forme de dictionnaire. 
        Args:
            lib_name: Nom de la librairie à activer
            line: Numéro de ligne
        
        Returns:
            Dict représentant la commande USE
        """
    return {
            "type": "use",
            "lib_name": lib_name,
            "line": line
        }
def create_lib_command_statement(
        command: str,
        source: str,
        columns: list = None,
        kwargs: dict = None,
        alias: Optional[str] = None,
        line: int = 0
    ) -> dict:
    """
       Crée un nœud AST pour une commande de librairie sous forme de dictionnaire.
        
        Args:
            command: Nom de la commande (ex: 'TestNorm', 'Regression')
            source: Nom du DataFrame source
            columns: Liste des colonnes (optionnelle)
            kwargs: Arguments nommés (optionnels)
            alias: Alias pour le résultat (optionnel)
            line: Numéro de ligne
        
        Returns:
            Dict représentant la commande de librairie
        """
    return {
            "type": "lib_command",
            "command": command,
            "source": source,
            "columns": columns or [],
            "kwargs": kwargs or {},
            "alias": alias,
            "line": line
        }

        

class Parser:
    def __init__(self, tokens):
        self.tokens = tokens
        self.pos = 0
        self.errors = []

        # Types de fonctions existants
        self.function_types = [
            'SUM', 'AVG', 'MEAN', 'MEDIAN', 'MODE', 'COUNT', 'MIN', 'MAX',
            'STD', 'VAR', 'SKEW', 'KURT', 'QUANTILE', 'PERCENTILE', 'CORR',
            'COV', 'CROSSTAB', 'FREQ', 'TOP', 'ENTROPY', 'RANK', 'ROW_NUMBER',
            
            'LOG', 'EXP', 'SQRT', 'ABS', 'ROUND', 'FLOOR', 'CEIL',
            'SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN', 'POWER', 'MOD',
            
            'WORD_COUNT', 'SENTENCE_COUNT', 'TOP_WORDS', 'TOP_PHRASES',
            'SENTIMENT', 'SUBJECTIVITY', 'LDA', 'KEYPHRASES', 'NER',
            'COSINE_SIMILARITY',
            
            'T_TEST','T_TEST_INDEPENDENT', 'ANOVA', 'CHI2', 'MANN_WHITNEY', 'KRUSKAL',
            'KS_TEST', 'ADF_TEST', 'KPSS_TEST', 'ACF', 'PACF',
            'DECOMPOSE', 'CUSUM', 'SEASONAL_STRENGTH', 'TREND', 'EXPONENTIAL_SMOOTHING',
            
            # NOUVELLES FONCTIONS STATISTIQUES
            'MOMENT', 'GINI', 'SKEWNESS', 'KURTOSIS', 'COVARIANCE',
            'F_TEST', 'SHAPIRO', 'SHAPIRO_WILK', 'ANDERSON', 'ANDERSON_DARLING',
            
            # FONCTIONS DE DISTANCE
            'EUCLIDEAN', 'MANHATTAN', 'COSINE', 'JACCARD','MINKOWSKI',
            
           # MOYENNES SPÉCIALISÉES ET DISPERSION (édition Pro)
            'GEOMETRIC_MEAN', 'HARMONIC_MEAN', 'QUADRATIC_MEAN', 'WEIGHTED_MEAN',
            'TRIMMED_MEAN', 'MIDRANGE', 'VARIANCE', 'RANGE', 'IQR', 'MAD', 'CV',
           # CORRÉLATIONS NON PARAMÉTRIQUES ET MATRICES
            'SPEARMAN', 'KENDALL', 'COVARIANCE_MATRIX', 'CORRELATION_MATRIX',
        
           # NORMALISATION / SCORE ET RÉ-ÉCHANTILLONNAGE
            'ZSCORE', 'ROBUST_SCALE', 'PERCENTILE_RANK', 'BOOTSTRAP', 'JACKKNIFE',
       
           # FONCTIONS DE SÉRIES TEMPORELLES
           'LAG', 'DIFF', 'PCT_CHANGE', 'MOVING_AVG', 'EWMA', 'AUTOCORR',
        
           # Ajout de LIB_FUNCTION pour les fonctions de librairie
             'LIB_FUNCTION'
        ]

    def peek(self, offset=0):
        if 0 <= self.pos + offset < len(self.tokens):
            return self.tokens[self.pos + offset]
        return None

    def consume(self, token_type=None):
        token = self.peek()
        if not token:
            self.error(f"Expected {token_type} but found end of file", None)
        if token_type and token["type"] != token_type:
            self.error(f"Expected {token_type} but found {token['type']} ({token['value']})", token)
        self.pos += 1
        return token

    def consume_any(self, token_types=None):
        token = self.peek()
        if not token:
            self.error(f"Expected one of {token_types} but found end of file", None)
        if token_types and token["type"] not in token_types:
            self.error(f"Expected one of {token_types} but found {token['type']} ({token['value']})", token)
        self.pos += 1
        return token

    def error(self, msg, token=None):
        if token is None:
            token = self.peek(-1) if self.pos > 1 else (self.peek() or {'line': 'EOF', 'col': 'EOF'})

        line = token.get('line', '?')
        col = token.get('col', '?')
        error_msg = f"Parsing error at line:{line}, col:{col}, msg:{msg}"
        self.errors.append(error_msg)
        raise Exception(error_msg)

    # Méthodes utilitaires pour les nouvelles commandes

    def current_token_is(self, token_type):
        """Vérifie si le token courant est du type spécifié."""
        token = self.peek()
        return token is not None and token["type"] == token_type 

    def current_is_named_arg(self):
            """
            Vérifie si le token courant est le début d'un arg nommé : IDENTIFIER '='
            """
            if not self.current_token_is('IDENTIFIER'):
                return False
            # Vérifier que le token suivant est '='
            next_tok = self.peek(1)
            return next_tok is not None and next_tok["type"] == 'ASSIGN'
    
    def parse_named_arg(self):
        """
        named_arg ::= IDENTIFIER '=' value
        value ::= STRING | NUMBER | IDENTIFIER | '[' id_list ']' | 'true' | 'false'
        """
        key = self.consume('IDENTIFIER')["value"]
        self.consume('ASSIGN')  # '='
        val = self.parse_value_or_list()
        return key, val
    
    def parse_value_or_list(self):
        """Valeur scalaire ou liste [a, b, c]."""
        tok = self.peek()
        if tok["type"] == 'LBRACKET':
            return self.parse_list()
        elif tok["type"] == 'STRING':
            return self.strip_quotes(self.consume('STRING')["value"])
        elif tok["type"] == 'NUMBER':
            return int(self.consume('NUMBER')["value"])
        elif tok["type"] == 'FLOAT':
            return float(self.consume('FLOAT')["value"])
        elif tok["type"] == 'IDENTIFIER':
            value = self.consume('IDENTIFIER')["value"]
            if value.lower() == 'true':
                return True
            if value.lower() == 'false':
                return False
            return value
        else:
            self.error(f"Valeur attendue, trouvé {tok['type']}", tok)

# Nouvelle commande USE pour version dictionnaire

    def parse_use(self) -> dict:
            """
            use_stmt ::= USE IDENTIFIER

            Returns:
                Dict avec type='use'
            """
            use_tok = self.consume('USE')  
            name_tok = self.consume('IDENTIFIER')  
            return create_use_statement(
                lib_name=name_tok["value"],
                line=use_tok["line"]
            )

    # Nouvelle commande LIB_COMMAND pour version dictionnaire 

    def parse_lib_command(self, cmd_token) -> dict:
            """
            lib_command_stmt ::= LIB_COMMAND IDENTIFIER
                                ( '[' col_list ']' )?
                                ( named_args )*
                                ( 'with' named_args )?
                                ( 'as' IDENTIFIER )?
            """

            cmd_name = cmd_token["value"]
            self.pos += 1  

            source_tok = self.consume('IDENTIFIER')
            source = source_tok["value"]

            columns = []
            kwargs = {}

            if self.peek() and self.peek()["type"] == 'LBRACKET':
                columns = self.parse_list()

            while self.peek() and self.current_is_named_arg():
                key, val = self.parse_named_arg()
                kwargs[key] = val

            if self.peek() and self.peek()["type"] == 'WITH':
                self.pos += 1  
                while self.peek() and self.current_is_named_arg():
                    key, val = self.parse_named_arg()
                    kwargs[key] = val

            alias = None
            if self.peek() and self.peek()["type"] in ['AS', 'SHIFT_RIGHT']:
                self.pos += 1  
                alias_tok = self.consume('IDENTIFIER')
                alias = alias_tok["value"]

            return create_lib_command_statement(
                command=cmd_name,
                source=source,
                columns=columns,
                kwargs=kwargs,
                alias=alias,
                line=cmd_token["line"]
            )




