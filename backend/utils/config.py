"""
Configuration management with validation
"""

import os
from pathlib import Path
from typing import Optional
from dotenv import load_dotenv

# Always load the .env from the backend directory, regardless of CWD
_backend_dir = Path(__file__).resolve().parent.parent
load_dotenv(dotenv_path=_backend_dir / ".env")


class Config:
    """Application configuration with validation"""
    
    # Database (MongoDB)
    MONGODB_URL: str = os.getenv("MONGODB_URL", "mongodb://localhost:27017")
    MONGODB_DB_NAME: str = os.getenv("MONGODB_DB_NAME", "travel_planner")
    
    # JWT
    JWT_SECRET_KEY: str = os.getenv("JWT_SECRET_KEY", "")
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "30"))
    JWT_REFRESH_TOKEN_EXPIRE_DAYS: int = int(os.getenv("JWT_REFRESH_TOKEN_EXPIRE_DAYS", "30"))
    COOKIE_DOMAIN: Optional[str] = os.getenv("COOKIE_DOMAIN") or None
    
    # Application
    PORT: int = int(os.getenv("PORT", "8000"))
    NODE_ENV: str = os.getenv("NODE_ENV", "development")
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:3001")
    # Extra browser origins allowed by CORS, comma-separated (e.g. a staging web app).
    CORS_ORIGINS: list = [o.strip() for o in os.getenv("CORS_ORIGINS", "").split(",") if o.strip()]
    
    # API Keys
    GOOGLE_MAPS_API_KEY: Optional[str] = os.getenv("GOOGLE_MAPS_API_KEY")
    WEATHER_API_KEY: Optional[str] = os.getenv("WEATHER_API_KEY")
    OPENWEATHER_API_KEY: Optional[str] = os.getenv("OPENWEATHER_API_KEY") or os.getenv("WEATHER_API_KEY")
    
    # AI Model
    AI_MODEL_URL: str = os.getenv("AI_MODEL_URL", "")  # empty: AI runs inside the API
    AI_MODEL_TIMEOUT: int = int(os.getenv("AI_MODEL_TIMEOUT", "120"))
    AI_SERVICE_TOKEN: str = os.getenv("AI_SERVICE_TOKEN", "")
    
    # Email
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USERNAME: Optional[str] = os.getenv("SMTP_USERNAME") or os.getenv("SMTP_USER")
    SMTP_PASSWORD: Optional[str] = os.getenv("SMTP_PASSWORD")
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "noreply@travelplanner.com")
    SMTP_FROM_NAME: str = os.getenv("SMTP_FROM_NAME", "WandrAI")
    
    # File Upload
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "uploads")
    MAX_FILE_SIZE: int = int(os.getenv("MAX_FILE_SIZE", "10485760"))  # 10MB
    STORAGE_BACKEND: str = os.getenv("STORAGE_BACKEND", "local")
    S3_ENDPOINT_URL: Optional[str] = os.getenv("S3_ENDPOINT_URL")
    S3_REGION: str = os.getenv("S3_REGION", "us-east-1")
    S3_BUCKET: str = os.getenv("S3_BUCKET", "")
    S3_ACCESS_KEY_ID: Optional[str] = os.getenv("S3_ACCESS_KEY_ID") or os.getenv("AWS_ACCESS_KEY_ID")
    S3_SECRET_ACCESS_KEY: Optional[str] = os.getenv("S3_SECRET_ACCESS_KEY") or os.getenv("AWS_SECRET_ACCESS_KEY")
    
    # Shared sign-in service (Google today); see services/auth_hub.py
    AUTH_SERVICE_URL: str = os.getenv("AUTH_SERVICE_URL", "https://auth.dhiranreddy.cyou").rstrip("/")
    AUTH_PROJECT_ID: str = os.getenv("AUTH_PROJECT_ID", "wandrai")

    # Logging
    LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO")
    
    @classmethod
    def get_database_url(cls) -> str:
        """Get MongoDB connection URL"""
        return cls.MONGODB_URL
    
    @classmethod
    def is_production(cls) -> bool:
        """Check if running in production mode"""
        return cls.NODE_ENV.lower() == "production"
    
    @classmethod
    def cors_origins(cls) -> list:
        """Browser origins allowed to call the API with credentials."""
        origins = [cls.FRONTEND_URL, *cls.CORS_ORIGINS]
        if not cls.is_production():
            origins += [
                "http://localhost:3000", "http://127.0.0.1:3000",
                "http://localhost:3001", "http://127.0.0.1:3001",
                "capacitor://localhost", "http://localhost", "https://localhost",
            ]
        return list(dict.fromkeys(origins))

    @classmethod
    def validate(cls) -> None:
        """Validate required configuration"""
        if cls.STORAGE_BACKEND not in {"local", "s3"}:
            raise ValueError("STORAGE_BACKEND must be 'local' or 's3'")
        if cls.STORAGE_BACKEND == "s3" and not all(
            [cls.S3_BUCKET, cls.S3_ACCESS_KEY_ID, cls.S3_SECRET_ACCESS_KEY]
        ):
            raise ValueError("S3_BUCKET and S3 credentials are required when STORAGE_BACKEND=s3")
        if cls.is_production():
            for name in ("JWT_SECRET_KEY", "AI_SERVICE_TOKEN"):
                if getattr(cls, name, "").startswith("replace-with"):
                    raise ValueError(f"{name} still has the example placeholder value in production!")
            if not cls.FRONTEND_URL.startswith("https://"):
                raise ValueError("FRONTEND_URL must be an https:// origin in production!")
            if not cls.JWT_SECRET_KEY:
                raise ValueError("JWT_SECRET_KEY is required in production!")
            if cls.JWT_SECRET_KEY in {"travel-planner-secret-key-change-in-production", "your-secret-key-here-change-in-production"}:
                raise ValueError("JWT_SECRET_KEY must be changed in production!")
            if len(cls.JWT_SECRET_KEY) < 32:
                raise ValueError("JWT_SECRET_KEY must be at least 32 characters in production!")
            if not cls.MONGODB_URL:
                raise ValueError("MONGODB_URL is required in production!")
            if len(cls.AI_SERVICE_TOKEN) < 32:
                raise ValueError("AI_SERVICE_TOKEN must be at least 32 characters in production!")
            if not cls.SMTP_USERNAME or not cls.SMTP_PASSWORD:
                raise ValueError("SMTP credentials are required in production!")


# Validate configuration on import
config = Config()
Config.validate()

