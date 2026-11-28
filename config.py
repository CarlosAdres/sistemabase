import os

from dotenv import load_dotenv

load_dotenv()


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "cambia-esta-clave-secreta-en-produccion")

    BASE_DIR = os.path.abspath(os.path.dirname(__file__))
    UPLOAD_FOLDER = os.path.join(BASE_DIR, "static", "uploads", "proyectos")
    ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp", "gif"}
    MAX_CONTENT_LENGTH = 5 * 1024 * 1024  # 5 MB

    # En local (HTTP): SameSite=Lax y Secure=false
    # En producción (HTTPS entre GitHub Pages y backend): SameSite=None y Secure=true
    SESSION_COOKIE_SAMESITE = os.getenv("SESSION_COOKIE_SAMESITE", "Lax")
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SECURE = (
        os.getenv("SESSION_COOKIE_SECURE", "false").strip().lower() == "true"
    )

    # Cadena de conexión de PostgreSQL (se lee desde .env o variables de entorno)
    DATABASE_URL = os.getenv("DATABASE_URL", "").strip()

    @classmethod
    def get_database_url(cls):
        if not cls.DATABASE_URL:
            raise ValueError("Falta configurar DATABASE_URL en el entorno o en .env")
        return cls.DATABASE_URL
