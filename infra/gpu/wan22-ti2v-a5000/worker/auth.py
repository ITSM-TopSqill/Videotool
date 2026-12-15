"""Bearer-token authentication for the owned inference worker.

Tokens are read only from process environment. Never log token values.
"""

from __future__ import annotations

import hmac
import os
from typing import Annotated

from fastapi import Depends, HTTPException, Security
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

_bearer = HTTPBearer(auto_error=False)


def get_required_token() -> str:
    token = (os.environ.get("WORKER_AUTH_TOKEN") or os.environ.get("OWNED_INFERENCE_WORKER_TOKEN") or "").strip()
    if not token:
        raise RuntimeError(
            "WORKER_AUTH_TOKEN (or OWNED_INFERENCE_WORKER_TOKEN) must be set. "
            "Refusing to serve authenticated endpoints without a server-side secret."
        )
    if len(token) < 24:
        raise RuntimeError("WORKER_AUTH_TOKEN must be at least 24 characters.")
    return token


def require_bearer(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Security(_bearer)],
) -> str:
    expected = get_required_token()
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(status_code=401, detail="Missing bearer token.")
    provided = credentials.credentials.strip()
    if not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Invalid bearer token.")
    return "ok"


AuthDep = Annotated[str, Depends(require_bearer)]
