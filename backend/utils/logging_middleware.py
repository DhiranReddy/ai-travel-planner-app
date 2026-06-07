"""
Backend request logging middleware for tracking API performance and errors
"""

import time
import json
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.types import ASGIApp
import logging

logger = logging.getLogger(__name__)


class RequestLoggingMiddleware(BaseHTTPMiddleware):
    """
    Middleware to log all HTTP requests and responses with timing information
    """

    async def dispatch(self, request: Request, call_next: ASGIApp) -> Response:
        """Log request and response with performance metrics"""
        
        # Record start time
        start_time = time.time()
        
        # Extract request information
        method = request.method
        path = request.url.path
        query_string = request.url.query
        client_host = request.client.host if request.client else "unknown"
        
        request_id = request.headers.get("x-request-id", "unknown")
        
        # Log incoming request
        logger.info(
            f"[{request_id}] {method} {path}",
            extra={
                "method": method,
                "path": path,
                "query": query_string,
                "client_ip": client_host,
                "request_id": request_id
            }
        )
        
        try:
            # Process request
            response = await call_next(request)
            
            # Calculate processing time
            duration = time.time() - start_time
            
            # Log response
            logger.info(
                f"[{request_id}] {method} {path} - {response.status_code} ({duration:.3f}s)",
                extra={
                    "method": method,
                    "path": path,
                    "status_code": response.status_code,
                    "duration_ms": round(duration * 1000),
                    "client_ip": client_host,
                    "request_id": request_id
                }
            )
            
            # Add timing headers to response
            response.headers["X-Process-Time"] = str(duration)
            response.headers["X-Request-ID"] = str(request_id)
            
            # Log warnings for slow requests
            if duration > 5.0:
                logger.warning(
                    f"[{request_id}] Slow request detected: {method} {path} took {duration:.3f}s"
                )
            
            return response
            
        except Exception as exc:
            # Log error
            duration = time.time() - start_time
            logger.error(
                f"[{request_id}] Error processing {method} {path}: {str(exc)}",
                extra={
                    "method": method,
                    "path": path,
                    "duration_ms": round(duration * 1000),
                    "client_ip": client_host,
                    "request_id": request_id,
                    "error": str(exc)
                },
                exc_info=True
            )
            raise


class ErrorTrackingMiddleware(BaseHTTPMiddleware):
    """
    Middleware to track and aggregate error statistics
    """
    
    def __init__(self, app: ASGIApp):
        super().__init__(app)
        self.error_stats = {}

    async def dispatch(self, request: Request, call_next: ASGIApp) -> Response:
        """Track errors and their frequency"""
        
        response = await call_next(request)
        
        # Track errors (4xx and 5xx)
        if response.status_code >= 400:
            error_key = f"{request.method} {request.url.path} ({response.status_code})"
            
            if error_key not in self.error_stats:
                self.error_stats[error_key] = 0
            
            self.error_stats[error_key] += 1
            
            # Log aggregated error stats periodically
            total_errors = sum(self.error_stats.values())
            if total_errors % 10 == 0:  # Log every 10 errors
                logger.warning(
                    f"Error statistics: {json.dumps(self.error_stats, indent=2)}"
                )
        
        return response


class PerformanceTrackingMiddleware(BaseHTTPMiddleware):
    """
    Middleware to track performance metrics per endpoint
    """
    
    def __init__(self, app: ASGIApp):
        super().__init__(app)
        self.metrics = {}

    async def dispatch(self, request: Request, call_next: ASGIApp) -> Response:
        """Track endpoint performance"""
        
        start_time = time.time()
        response = await call_next(request)
        duration = time.time() - start_time
        
        # Store metrics
        endpoint_key = f"{request.method} {request.url.path}"
        
        if endpoint_key not in self.metrics:
            self.metrics[endpoint_key] = {
                "count": 0,
                "total_time": 0,
                "min_time": float('inf'),
                "max_time": 0,
                "errors": 0
            }
        
        metric = self.metrics[endpoint_key]
        metric["count"] += 1
        metric["total_time"] += duration
        metric["min_time"] = min(metric["min_time"], duration)
        metric["max_time"] = max(metric["max_time"], duration)
        
        if response.status_code >= 400:
            metric["errors"] += 1
        
        return response

    def get_metrics(self) -> dict:
        """Get current performance metrics"""
        result = {}
        
        for endpoint, data in self.metrics.items():
            result[endpoint] = {
                "count": data["count"],
                "avg_time_ms": round((data["total_time"] / data["count"]) * 1000, 2),
                "min_time_ms": round(data["min_time"] * 1000, 2),
                "max_time_ms": round(data["max_time"] * 1000, 2),
                "error_rate": f"{(data['errors'] / data['count'] * 100):.2f}%"
            }
        
        return result

    def reset_metrics(self):
        """Reset all metrics"""
        self.metrics = {}


# Utility function to setup all logging middlewares
def setup_request_logging(app):
    """
    Setup all request logging and performance tracking middlewares
    
    Usage in main.py:
        from utils.logging_middleware import setup_request_logging
        setup_request_logging(app)
    """
    
    # Add middleware in reverse order (last added = first executed)
    app.add_middleware(PerformanceTrackingMiddleware)
    app.add_middleware(ErrorTrackingMiddleware)
    app.add_middleware(RequestLoggingMiddleware)
    
    # Create endpoint to view metrics
    from fastapi import APIRouter
    
    router = APIRouter()
    
    @router.get("/debug/metrics", tags=["Debug"])
    async def get_metrics(request: Request):
        """Get performance metrics (development only)"""
        if not request.app.state.performance_middleware:
            return {"error": "Performance tracking not enabled"}
        
        return request.app.state.performance_middleware.get_metrics()
    
    @router.post("/debug/metrics/reset", tags=["Debug"])
    async def reset_metrics(request: Request):
        """Reset performance metrics (development only)"""
        if not request.app.state.performance_middleware:
            return {"error": "Performance tracking not enabled"}
        
        request.app.state.performance_middleware.reset_metrics()
        return {"message": "Metrics reset"}
    
    return router
