import os
import secrets
from datetime import datetime, timedelta
from typing import Optional

from dotenv import load_dotenv, set_key
from fastapi import Depends, HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext

load_dotenv()

ENV_PATH = os.path.join(os.path.dirname(__file__), ".env")
SESSION_HOURS = 12
ALGORITHM = "HS256"

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer(auto_error=False)


def _get_secret_key() -> str:
    key = os.getenv("JWT_SECRET_KEY")
    if not key:
        key = secrets.token_hex(32)
        set_key(ENV_PATH, "JWT_SECRET_KEY", key)
        os.environ["JWT_SECRET_KEY"] = key
    return key


def is_pin_configured() -> bool:
    return bool(os.getenv("PIN_HASH"))


def set_pin(plain_pin: str):
    hashed = pwd_context.hash(plain_pin)
    set_key(ENV_PATH, "PIN_HASH", hashed)
    os.environ["PIN_HASH"] = hashed


def verify_pin(plain_pin: str) -> bool:
    pin_hash = os.getenv("PIN_HASH")
    if not pin_hash:
        return False
    return pwd_context.verify(plain_pin, pin_hash)


def create_token() -> str:
    expire = datetime.utcnow() + timedelta(hours=SESSION_HOURS)
    return jwt.encode(
        {"exp": expire, "iat": datetime.utcnow()},
        _get_secret_key(),
        algorithm=ALGORITHM,
    )


def validate_token(credentials: Optional[HTTPAuthorizationCredentials] = Security(bearer)):
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        jwt.decode(credentials.credentials, _get_secret_key(), algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
