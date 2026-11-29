from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Munim API"
    environment: str = "development"
    port: int = 8000
    database_url: str = "sqlite:///./munim.db"
    sarvam_api_key: str = ""
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_jwt_secret: str = ""
    openai_api_key: str = ""
    cors_origins: str = "http://localhost:5173,http://localhost:3002,http://localhost:8000"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


settings = Settings()
