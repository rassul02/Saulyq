import uuid

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from .config import Settings, get_settings
from .crypto import DataCipher
from .database import session_factory
from .routes import auth, state
from .security import Signer

SAFE = {"GET", "HEAD", "OPTIONS"}
MAX_BODY = 5 * 1024 * 1024  # a diary of ten years is well under this


def create_app(cfg: Settings | None = None) -> FastAPI:
    cfg = cfg or get_settings()
    docs = cfg.docs_enabled
    app = FastAPI(title="Saulyq API", docs_url="/api/docs" if docs else None, redoc_url=None,
                  openapi_url="/api/openapi.json" if docs else None)
    app.state.settings = cfg
    app.state.signer = Signer(cfg.secret("hmac_key"))
    app.state.cipher = DataCipher(str(cfg.secret_path("data_keys")))
    app.state.sessions = session_factory(cfg)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        request.state.request_id = str(uuid.uuid4())
        if request.method not in SAFE:
            origin = request.headers.get("origin")
            if origin is not None and origin.rstrip("/") not in cfg.origins:
                return JSONResponse({"detail": "origin"}, status_code=403)
            length = request.headers.get("content-length")
            if request.method in {"POST", "PUT"} and (length is None or not length.isdigit()):
                return JSONResponse({"detail": "length_required"}, status_code=411)  # no unbounded chunked uploads
            if length is not None and (not length.isdigit() or int(length) > MAX_BODY):
                return JSONResponse({"detail": "too_large"}, status_code=413)
        return await _respond(request, call_next)

    async def _respond(request: Request, call_next):
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "no-referrer"
        response.headers["X-Request-ID"] = request.state.request_id
        return response

    app.add_middleware(TrustedHostMiddleware, allowed_hosts=cfg.hosts)
    app.include_router(auth.router)
    app.include_router(state.router)

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    return app
