from fastapi import APIRouter, Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import register_exception_handlers
from app.modules.households.router import router as households_router
from app.modules.items.router import router as items_router
from app.modules.lists.router import router as lists_router

app = FastAPI(
    title="Markart API",
    version="0.1.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
    openapi_url="/api/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)

api_router = APIRouter(prefix="/api")


@api_router.get("/health", tags=["Health"])
async def healthcheck(db: AsyncSession = Depends(get_db)) -> dict[str, str]:
    """Verifica a disponibilidade da API e a conectividade com o PostgreSQL."""
    try:
        await db.execute(text("SELECT 1"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Falha ao conectar ao banco de dados.",
        ) from exc

    return {
        "status": "ok",
        "database": "connected",
        "environment": settings.environment,
    }


api_router.include_router(households_router)
api_router.include_router(lists_router)
api_router.include_router(items_router)
app.include_router(api_router)
