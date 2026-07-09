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
    
    # Application
    PORT: int = int(os.getenv("PORT", "8000"))
    NODE_ENV: str = os.getenv("NODE_ENV", "development")
    FRONTEND_URL: str = os.getenv("FRONTEND_URL", "http://localhost:3001")
    
    # API Keys
    GOOGLE_MAPS_API_KEY: Optional[str] = os.getenv("GOOGLE_MAPS_API_KEY")
    WEATHER_API_KEY: Optional[str] = os.getenv("WEATHER_API_KEY")
    OPENWEATHER_API_KEY: Optional[str] = os.getenv("OPENWEATHER_API_KEY") or os.getenv("WEATHER_API_KEY")
    
    # AI Model
    AI_MODEL_URL: str = os.getenv("AI_MODEL_URL", "http://localhost:8000")
    AI_MODEL_TIMEOUT: int = int(os.getenv("AI_MODEL_TIMEOUT", "120"))
    
    # Email
    SMTP_HOST: str = os.getenv("SMTP_HOST", "smtp.gmail.com")
    SMTP_PORT: int = int(os.getenv("SMTP_PORT", "587"))
    SMTP_USERNAME: Optional[str] = os.getenv("SMTP_USERNAME") or os.getenv("SMTP_USER")
    SMTP_PASSWORD: Optional[str] = os.getenv("SMTP_PASSWORD")
    SMTP_FROM_EMAIL: str = os.getenv("SMTP_FROM_EMAIL", "noreply@travelplanner.com")
    SMTP_FROM_NAME: str = os.getenv("SMTP_FROM_NAME", "Surfr")
    
    # File Upload
    UPLOAD_DIR: str = os.getenv("UPLOAD_DIR", "uploads")
    MAX_FILE_SIZE: int = int(os.getenv("MAX_FILE_SIZE", "10485760"))  # 10MB
    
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
    def validate(cls) -> None:
        """Validate required configuration"""
        if cls.is_production():
            if not cls.JWT_SECRET_KEY:
                raise ValueError("JWT_SECRET_KEY is required in production!")
            if cls.JWT_SECRET_KEY in {"travel-planner-secret-key-change-in-production", "your-secret-key-here-change-in-production"}:
                raise ValueError("JWT_SECRET_KEY must be changed in production!")
            if len(cls.JWT_SECRET_KEY) < 32:
                raise ValueError("JWT_SECRET_KEY must be at least 32 characters in production!")
            if not cls.MONGODB_URL:
                raise ValueError("MONGODB_URL is required in production!")
            if not cls.SMTP_USERNAME or not cls.SMTP_PASSWORD:
                raise ValueError("SMTP credentials are required in production!")


# Validate configuration on import
config = Config()
Config.validate()

