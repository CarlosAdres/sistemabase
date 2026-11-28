import os

from dotenv import load_dotenv

load_dotenv()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "cambia-esta-clave-secreta-en-produccion")

    BASE_DIR = os.path.abspath(os.path.dirname(__file__))
    UPLOAD_FOLDER = os.path.join(BASE_DIR, "static", "uploads", "proyectos")
    ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
    MAX_CONTENT_LENGTH = 5 * 1024 * 1024  # 5 MB

    # Cookies de sesión compatibles entre React (localhost:5173) y Flask (127.0.0.1:5000)
    SESSION_COOKIE_SAMESITE = os.getenv("SESSION_COOKIE_SAMESITE", "Lax")
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SECURE = (
        os.getenv("SESSION_COOKIE_SECURE", "false").strip().lower() == "true"
    )

    # Datos de conexión a SQL Server
    DB_SERVER = os.getenv("DB_SERVER", r"DESKTOP-LE4AR7I\SQLEXPRESS")
    DB_NAME = os.getenv("DB_NAME", "PortafolioEquipoDB")
    DB_USER = os.getenv("DB_USER", "")
    DB_PASSWORD = os.getenv("DB_PASSWORD", "")
    USE_TRUSTED_CONNECTION = (
        os.getenv("USE_TRUSTED_CONNECTION", "true").strip().lower() == "true"
    )

    @classmethod
    def get_connection_string(cls):
        driver = os.getenv("ODBC_DRIVER", "{ODBC Driver 17 for SQL Server}")
        if cls.USE_TRUSTED_CONNECTION:
            return (
                f"DRIVER={driver};"
                f"SERVER={cls.DB_SERVER};"
                f"DATABASE={cls.DB_NAME};"
                "Trusted_Connection=yes;"
                "TrustServerCertificate=yes;"
            )
        return (
            f"DRIVER={driver};"
            f"SERVER={cls.DB_SERVER};"
            f"DATABASE={cls.DB_NAME};"
            f"UID={cls.DB_USER};"
            f"PWD={cls.DB_PASSWORD};"
            "TrustServerCertificate=yes;"
        )
