import os
import secrets
from datetime import datetime, timedelta
from typing import Optional

from dotenv import load_dotenv, set_key
from fastapi import HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext

from database import create_user, get_user_by_id, get_user_by_username, update_user_password

load_dotenv()

ENV_PATH = os.path.join(os.path.dirname(__file__), ".env")
SESSION_HOURS = 12
ALGORITHM = "HS256"
MIN_PASSWORD_LENGTH = 8

# bcrypt is pinned to 4.0.1 in requirements.txt for passlib compatibility
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
bearer = HTTPBearer(auto_error=False)


def _get_secret_key() -> str:
    key = os.getenv("JWT_SECRET_KEY")
    if not key:
        key = secrets.token_hex(32)
        set_key(ENV_PATH, "JWT_SECRET_KEY", key)
        os.environ["JWT_SECRET_KEY"] = key
    return key


# ── DEPRECATED: single-PIN auth ──────────────────────────────────────────────
# Kept only as a migration path from the pre-multi-user app. New installs use
# username/password accounts in the users table. Remove once all devices have
# re-logged-in with an account.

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

# ── End deprecated PIN auth ──────────────────────────────────────────────────


def hash_password(plain: str) -> str:
    return pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


def validate_password_strength(password: str):
    if len(password) < MIN_PASSWORD_LENGTH:
        raise HTTPException(
            status_code=400,
            detail=f"Password must be at least {MIN_PASSWORD_LENGTH} characters",
        )


def register_user(username: str, password: str, display_name: str) -> dict:
    username = username.strip().lower()
    if not username or len(username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters")
    validate_password_strength(password)
    if get_user_by_username(username):
        raise HTTPException(status_code=409, detail="Username already taken")
    display_name = display_name.strip() or username
    return create_user(username, hash_password(password), display_name)


def authenticate_user(username: str, password: str):
    user = get_user_by_username(username.strip().lower())
    if not user or not verify_password(password, user["password_hash"]):
        return None
    return user


def change_password(user_id: int, current_password: str, new_password: str):
    user = get_user_by_id(user_id)
    if not user or not verify_password(current_password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Current password is incorrect")
    validate_password_strength(new_password)
    update_user_password(user_id, hash_password(new_password))


def create_token(user_id: int, username: str) -> str:
    expire = datetime.utcnow() + timedelta(hours=SESSION_HOURS)
    return jwt.encode(
        {"sub": str(user_id), "user_id": user_id, "username": username,
         "exp": expire, "iat": datetime.utcnow()},
        _get_secret_key(),
        algorithm=ALGORITHM,
    )


def validate_token(credentials: Optional[HTTPAuthorizationCredentials] = Security(bearer)) -> dict:
    """FastAPI dependency — returns {"user_id": int, "username": str} for the session."""
    if not credentials:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(credentials.credentials, _get_secret_key(), algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired session")
    user_id = payload.get("user_id")
    username = payload.get("username")
    if user_id is None or username is None:
        # Tokens issued by the old PIN system carry no user identity
        raise HTTPException(status_code=401, detail="Session is from an older version — please log in again")
    return {"user_id": user_id, "username": username}
