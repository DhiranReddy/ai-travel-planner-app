"""
WandrAI FastAPI backend
Main application entry point
"""

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.exceptions import RequestValidationError
from contextlib import asynccontextmanager
import contextlib
import asyncio
import uvicorn
import uuid
import time
import os
from backend.services import ai_inprocess, db_backup
from backend.services.ai_client import ai_client
import secrets

from backend.database import connect_to_mongo, close_mongo_connection, check_db_connected
from backend.routers import trip, participant, questionnaire, itinerary, auth, invitation, external, files, expense, packing_list, weather, currency, maps, chatbot, group_voting, collaboration, calendar_export, advanced_expense, analytics, map_builder, explore, passport, hometown
from backend.utils.config import config
from backend.utils.logging_config import logger
from backend.utils.responses import error_response
from backend.utils.rate_limiter import limiter, RateLimitExceeded
from backend.services.file_storage_service import file_storage
from backend.utils.error_tracking import init_error_tracking

# Before the app is built, so Sentry's FastAPI integration can hook in.
init_error_tracking()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan events"""
    # Startup: Connect to MongoDB
    logger.info("Starting WandrAI API...")
    await connect_to_mongo()
    if ai_client.in_process:
        # Load the AI app now, so a broken deploy shows in the log rather than on the first plan.
        try:
            ai_inprocess.transport()
            logger.info("AI service runs inside the API")
        except Exception:
            logger.exception("Could not load the in-process AI service")
    # A separate AI service on Render's free plan sleeps after 15 min without traffic. While the
    # API is awake, ping it so an itinerary request doesn't also wait for its cold start.
    keepalive = None
    try:
        interval = float(os.getenv("AI_KEEPALIVE_SECONDS") or 0)
    except ValueError:
        logger.warning("AI_KEEPALIVE_SECONDS is not a number of seconds; keepalive is off")
        interval = 0
    if interval > 0 and not ai_client.in_process:
        async def ping_ai():
            while True:
                try:
                    (await ai_client.health(90.0)).raise_for_status()
                except Exception as exc:
                    logger.warning(f"AI keepalive ping failed: {exc}")
                await asyncio.sleep(interval)
        keepalive = asyncio.create_task(ping_ai())
    # Weekly database backup into the private storage bucket (production only).
    backups = asyncio.create_task(db_backup.weekly_loop()) if config.is_production() else None
    yield
    for task in (keepalive, backups):
        if task:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task
    # Shutdown: Close MongoDB connection
    await close_mongo_connection()
    logger.info("Shutting down WandrAI API...")


# Create FastAPI application
app = FastAPI(
    title="WandrAI API",
    description="AI-powered collaborative travel planning platform",
    version="1.0.0",
    # Interactive docs only outside production.
    docs_url=None if config.is_production() else "/docs",
    redoc_url=None if config.is_production() else "/redoc",
    openapi_url=None if config.is_production() else "/openapi.json",
    lifespan=lifespan
)

# Register rate limiter (used via @limiter.limit(...) decorators on routers)
app.state.limiter = limiter


@app.middleware("http")
async def csrf_protection(request: Request, call_next):
    """Double-submit protection for state changes authenticated by cookies."""
    exempt = {"/auth/login", "/auth/register", "/auth/forgot-password", "/auth/reset-password", "/auth/verify-email"}
    uses_cookie_auth = bool(request.cookies.get("access_token") or request.cookies.get("refresh_token"))
    uses_bearer = request.headers.get("authorization", "").lower().startswith("bearer ")
    if request.method in {"POST", "PUT", "PATCH", "DELETE"} and request.url.path not in exempt and uses_cookie_auth and not uses_bearer:
        cookie_token = request.cookies.get("csrf_token")
        header_token = request.headers.get("x-csrf-token")
        if not cookie_token or not header_token or not secrets.compare_digest(cookie_token, header_token):
            return JSONResponse(status_code=403, content={"detail": "Invalid CSRF token"})
    return await call_next(request)


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    """Return a consistent JSON error when a rate limit is exceeded."""
    request_id = getattr(request.state, "request_id", "unknown")
    logger.warning(f"[{request_id}] Rate limit exceeded: {exc.detail} on {request.url.path}")
    return JSONResponse(
        status_code=429,
        content=error_response(
            error="Too Many Requests",
            detail=f"Rate limit exceeded: {exc.detail}. Please slow down and try again."
        ),
    )



@app.middleware("http")
async def db_connection_middleware(request: Request, call_next):
    """Ensure database is connected for API routes."""
    if not request.url.path.startswith("/health") and request.url.path not in ["/docs", "/redoc", "/openapi.json", "/"]:
        if not check_db_connected():
            return JSONResponse(
                status_code=503,
                content={"detail": "Service unavailable: Database connection is not established."}
            )
    return await call_next(request)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    """Apply safe browser defaults to every API response."""
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if config.is_production():
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


# Request ID and logging middleware
@app.middleware("http")
async def add_request_id_and_logging(request: Request, call_next):
    """Add request ID to each request and log request/response"""
    request_id = str(uuid.uuid4())
    request.state.request_id = request_id
    
    start_time = time.time()
    # Log incoming request with method, path and client info
    client_host = request.client.host if request.client else "unknown"
    logger.info(f"[{request_id}] --> {request.method} {request.url.path} from {client_host}")
    
    try:
        response = await call_next(request)
        process_time = time.time() - start_time
        
        # Log completion with status code and timing
        status_symbol = "OK" if 200 <= response.status_code < 400 else "ERR"
        logger.info(
            f"[{request_id}] <-- {status_symbol} {response.status_code} {request.url.path} ({process_time:.3f}s)"
        )
        
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Process-Time"] = str(process_time)
        return response
    except Exception as e:
        process_time = time.time() - start_time
        # Starlette raises this when the browser goes away mid-request (closed tab, navigation).
        # Nothing failed on our side, so log it quietly instead of as a crash.
        if isinstance(e, RuntimeError) and str(e) == "No response returned." and await request.is_disconnected():
            logger.info(f"[{request_id}] <-- client closed request {request.url.path} ({process_time:.3f}s)")
            return Response(status_code=499)
        logger.error(f"[{request_id}] <-- ERR Request failed ({process_time:.3f}s): {str(e)}")
        raise

# Global exception handlers
_FIELD_LABELS = {
    "split_between": "Split",
    "paid_by": "Paid by",
    "start_date": "Start date",
    "end_date": "End date",
    "currency_preference": "Currency",
}


def _field_label(loc) -> str:
    names = [str(x) for x in loc if x not in ("body", "query", "path") and not isinstance(x, int)]
    if not names:
        return ""
    if len(names) > 1 and names[0] in _FIELD_LABELS:  # split_between.0.amount -> "Split amount"
        return f"{_FIELD_LABELS[names[0]]} {names[-1].replace('_', ' ')}"
    last = names[-1]
    return _FIELD_LABELS.get(last, last.replace("_", " ").capitalize())


def _readable_validation_error(err) -> str:
    field = _field_label(err.get("loc", ()))
    ctx = err.get("ctx") or {}
    kind = err.get("type", "")
    msg = str(err.get("msg", "Invalid value"))
    if kind == "value_error" or msg.startswith("Value error, "):
        # Our own validators already speak in sentences ("At least 2 unique options are required").
        return msg.removeprefix("Value error, ")
    subject = field or "This value"
    friendly = {
        "missing": f"{subject} is required",
        "greater_than": f"{subject} must be more than {ctx.get('gt')}",
        "greater_than_equal": f"{subject} must be {ctx.get('ge')} or more",
        "less_than": f"{subject} must be less than {ctx.get('lt')}",
        "less_than_equal": f"{subject} must be {ctx.get('le')} or less",
        "string_too_short": f"{subject} needs at least {ctx.get('min_length')} characters",
        "string_too_long": f"{subject} must be at most {ctx.get('max_length')} characters",
        "too_short": f"{subject} needs at least {ctx.get('min_length')} items",
        "too_long": f"{subject} can have at most {ctx.get('max_length')} items",
        "date_from_datetime_parsing": f"{subject} must be a valid date",
        "date_parsing": f"{subject} must be a valid date",
        "float_parsing": f"{subject} must be a number",
        "int_parsing": f"{subject} must be a whole number",
        "enum": f"{subject} has an unsupported value",
        "literal_error": f"{subject} has an unsupported value",
        "string_pattern_mismatch": f"{subject} is not in the expected format",
    }.get(kind)
    return friendly or (f"{field}: {msg}" if field else msg)


def _readable_validation_errors(errors) -> str:
    """One or two plain sentences for the UI, e.g. "Amount must be more than 0." """
    parts = list(dict.fromkeys(_readable_validation_error(err) for err in errors))
    if not parts:
        return "Some of the details are not valid."
    text = ". ".join(p.rstrip(".") for p in parts[:2]) + "."
    return text if len(parts) <= 2 else f"{text} ({len(parts) - 2} more)"


# CORS is added last so it is the outermost layer: the 503/403 responses from the middleware
# above then still carry CORS headers, and the browser shows the real error.
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.cors_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    """Handle validation errors with detailed response"""
    request_id = getattr(request.state, "request_id", "unknown")
    logger.warning(f"[{request_id}] Validation error: {exc.errors()}")
    
    return JSONResponse(
        status_code=422,
        content=error_response(
            error="Validation Error",
            detail=_readable_validation_errors(exc.errors()),
        )
    )

@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    """Catch-all exception handler for unexpected errors"""
    request_id = getattr(request.state, "request_id", "unknown")
    logger.error(f"[{request_id}] Unhandled exception: {str(exc)}", exc_info=True)
    
    return JSONResponse(
        status_code=500,
        content=error_response(
            error="Internal Server Error",
            detail=str(exc) if config.NODE_ENV == "development" else "An unexpected error occurred"
        )
    )

# Include routers
app.include_router(auth.router, prefix="/auth", tags=["Authentication"])
app.include_router(trip.router, prefix="/trips", tags=["Trips"])
app.include_router(participant.router, prefix="/participants", tags=["Participants"])
app.include_router(questionnaire.router, prefix="/questionnaires", tags=["Questionnaires"])
app.include_router(itinerary.router, prefix="/itineraries", tags=["Itineraries"])
app.include_router(invitation.router, prefix="/invitations", tags=["Invitations"])
app.include_router(external.router, prefix="/external", tags=["External APIs"])
app.include_router(files.router, prefix="/files", tags=["Files"])
app.include_router(expense.router, prefix="/expenses", tags=["Expenses"])
app.include_router(packing_list.router, prefix="/packing-list", tags=["Packing List"])
app.include_router(weather.router, prefix="/weather", tags=["Weather"])
app.include_router(currency.router, prefix="/currency", tags=["Currency"])
app.include_router(maps.router, prefix="/maps", tags=["Maps"])
app.include_router(chatbot.router, prefix="/chatbot", tags=["Chatbot"])
app.include_router(group_voting.router, prefix="/group-voting", tags=["Group Voting"])
app.include_router(collaboration.router, prefix="/collaboration", tags=["Real-Time Collaboration"])
app.include_router(calendar_export.router, prefix="/calendar-export", tags=["Calendar Export"])
app.include_router(advanced_expense.router, prefix="/advanced-expenses", tags=["Advanced Expenses"])
app.include_router(analytics.router, prefix="/analytics", tags=["Analytics"])
app.include_router(map_builder.router, prefix="/map-builder", tags=["Map Builder"])
app.include_router(explore.router, prefix="/explore", tags=["Explore"])
app.include_router(passport.router, prefix="/passport", tags=["Digital Passport"])
app.include_router(hometown.router, prefix="/hometown", tags=["Hometown"])


@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "WandrAI API",
        "version": "1.0.0",
    }




@app.get("/health/live")
async def liveness_check():
    """Report whether the API process can serve requests."""
    return {"status": "healthy", "service": "api"}


@app.get("/health")
@app.get("/health/ready")
async def readiness_check():
    """Report whether the API and everything it needs (database, AI, storage) work.

    /health/live stays a bare process check for the platform's restart probe.
    """
    dependencies = {"mongodb": "healthy" if check_db_connected() else "unavailable"}

    try:
        response = await ai_client.health()
        # The AI service answers 503 when it has no model key: reachable but useless.
        dependencies["ai_service"] = "healthy" if response.status_code == 200 else (
            response.json().get("detail") or "unavailable" if response.headers.get("content-type", "").startswith("application/json")
            else "unavailable"
        )
    except Exception:
        # Asleep on Render's free plan: start it, and report "waking" rather than "down".
        dependencies["ai_service"] = "waking" if (ai_client.warm_up() or ai_client.waking) else "unreachable"

    dependencies["storage"] = "healthy" if await file_storage.healthcheck() else "unavailable"

    ready = all(value == "healthy" for value in dependencies.values())
    return JSONResponse(
        status_code=200 if ready else 503,
        content={"status": "ready" if ready else "not_ready", "dependencies": dependencies},
    )


if __name__ == "__main__":
    port = int(os.getenv("PORT", 8000))
    uvicorn.run(
        "backend.main:app",
        host="0.0.0.0",
        port=port,
        reload=True,
        log_level="info"
    )

