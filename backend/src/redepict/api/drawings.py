from io import BytesIO
from urllib.parse import quote

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from src.redepict.api.dependencies import get_current_user
from src.redepict.api.schemas import (
    AnalysisResponse,
    ChatMessageCreate,
    ChatMessageResponse,
    DrawingResponse,
)
from src.redepict.core.config import settings
from src.redepict.db.base import get_db
from src.redepict.models.models import User
from src.redepict.services.gemini_service import (
    analyze_user_drawing,
    continue_drawing_chat,
)
from src.redepict.storage import minio_client

import src.redepict.db.crud as crud

router = APIRouter(prefix="/drawings", tags=["Drawings"])

ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"]

MAX_FILE_SIZE = 5 * 1024 * 1024


def _with_url(drawing) -> DrawingResponse:
    """Берём запись из базы и строим свежую presigned-ссылку."""
    resp = DrawingResponse.model_validate(drawing, from_attributes=True)

    resp.image_url = minio_client.get_presigned_url(
        drawing.minio_bucket, drawing.minio_object_key)

    return resp


@router.post("", response_model=DrawingResponse)
async def upload_drawing(
    file: UploadFile = File(...),
    technique: str | None = None,
    level: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Допустимы только jpeg / png / webp",
        )

    content = await file.read()
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Файл пустой",
        )

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Файл слишком большой. Максимальный размер: 5 МБ."
        )

    object_key = minio_client.build_object_key(
        user_id=current_user.id,
        original_name=file.filename or "drawing.png",
    )
    minio_client.upload_bytes(object_key, content, file.content_type)

    drawing = crud.create_drawing(
        db=db,
        user_id=current_user.id,
        bucket=settings.MINIO_BUCKET,
        object_key=object_key,
        original_name=file.filename or "unnamed",
        mime_type=file.content_type,
        size_bytes=len(content),
        technique=technique,
        level=level,
    )

    return _with_url(drawing)


@router.get("/my", response_model=list[DrawingResponse])
def my_drawings(db: Session = Depends(get_db),
                current_user: User = Depends(get_current_user),):
    """Все рисунки текущего пользователя: из базы по user_id,
     ссылка на каждую картинку строится по её бакету и ключу."""
    drawings = crud.get_user_drawings(db, user_id=current_user.id)
    return [_with_url(d) for d in drawings]


@router.post("/{drawing_id}/analyze", response_model=AnalysisResponse)
async def analyze_existing_drawing(
    drawing_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    drawing = crud.get_user_drawing(db, current_user.id, drawing_id)
    if drawing is None:
        raise HTTPException(status_code=404, detail="Рисунок не найден")

    if drawing.analysis:
        return drawing.analysis

    try:
        image_bytes = minio_client.download_bytes(
            drawing.minio_bucket, drawing.minio_object_key)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Не удалось загрузить файл из MinIO: {str(e)}",
        )

    try:
        ai_result, model_name = await analyze_user_drawing(image_bytes)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    return crud.create_analysis(
        db=db,
        drawing_id=drawing.id,
        model_name=model_name,
        score=ai_result.score,
        summary=ai_result.summary,
    )


@router.get("/{drawing_id}/chat", response_model=list[ChatMessageResponse])
async def get_drawing_chat_history(
    drawing_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Для фронтенда: получить всю историю чата по рисунку."""
    drawing = crud.get_user_drawing(db, current_user.id, drawing_id)
    if drawing is None:
        raise HTTPException(status_code=404, detail="Рисунок не найден")

    return crud.get_drawing_chat(db, drawing_id)


@router.post("/{drawing_id}/chat", response_model=ChatMessageResponse)
async def send_chat_message(
    drawing_id: int,
    message_data: ChatMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    drawing = crud.get_user_drawing(db, current_user.id, drawing_id)
    if drawing is None:
        raise HTTPException(status_code=404, detail="Рисунок не найден")

    try:
        image_bytes = minio_client.download_bytes(
            drawing.minio_bucket, drawing.minio_object_key)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Не удалось загрузить файл из MinIO: {str(e)}",
        )

    history = [
        {"role": msg.role, "content": msg.content}
        for msg in crud.get_drawing_chat(db, drawing_id)
    ]

    crud.add_chat_message(
        db=db,
        drawing_id=drawing_id,
        user_id=current_user.id,
        role="user",
        content=message_data.content,
    )

    try:
        ai_reply = await continue_drawing_chat(
            image_input=image_bytes,
            history=history,
            new_message=message_data.content,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    return crud.add_chat_message(
        db=db,
        drawing_id=drawing_id,
        user_id=current_user.id,
        role="assistant",
        content=ai_reply,
    )


@router.get("/{drawing_id}/file")
def download_drawing(
    drawing_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    drawing = crud.get_user_drawing(db, current_user.id, drawing_id)
    if drawing is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Рисунок не найден",
        )
    data = minio_client.download_bytes(
        drawing.minio_bucket, drawing.minio_object_key)

    filename = drawing.original_name or "file"
    return StreamingResponse(
        BytesIO(data),
        media_type=drawing.mime_type,
        headers={
            "Content-Disposition":
                f"inline; filename''{quote(filename)}"
        },
    )
