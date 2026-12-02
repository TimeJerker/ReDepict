from datetime import datetime, timezone
from pathlib import Path
from src.redepict.db.crud import create_analysis, create_drawing
from src.redepict.services.gemini_service import analyze_user_drawing
from fastapi import APIRouter, UploadFile, File, HTTPException, status, Depends
from sqlalchemy.orm import Session
from src.redepict.db.base import get_db
from src.redepict.api.schemas import AnalysisResponse, DrawingResponse, ChatMessageCreate, ChatMessageResponse
from src.redepict.api.dependencies import get_current_user
from src.redepict.models.models import Drawing, User, ChatMessage
from src.redepict.storage import minio_client
from src.redepict.core.config import settings #!!!
from src.redepict.storage.minio_client import download_bytes
from redepict.services.gemini_service import continue_drawing_chat

import src.redepict.db.crud as crud

router = APIRouter(prefix="/upload-drawing", tags=["Upload-drawing"])

ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"]

MAX_FILE_SIZE = 5 * 1024 * 1024

@router.post("/upload-drawing", response_model=DrawingResponse)
async def upload_drawing(
    file: UploadFile = File(...),
    technique: str | None = None,
    level: str | None = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # валидация типа ДО сохранения (константа у вас объявлена, но не используется)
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

    if file.size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Файл слишком большой. Максимальный размер: 5 МБ."
        )

    # Придумываем уникальный ключ и кладём файл в MinIO.
    object_key = minio_client.build_object_key(
        user_id=current_user.id,
        original_name=file.filename or "drawing.png",
    )
    minio_client.upload_bytes(object_key, content, file.content_type)

    # file_path = await save_upload_file(file)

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

    # В ответ добавляем свежую временную ссылку на картинку.
    resp = DrawingResponse.model_validate(drawing,
                                          from_attributes=True)
    resp.image_url = minio_client.get_presigned_url(
        drawing.minio_bucket, drawing.minio_object_key)
    return resp

@router.post("/drawings/{drawing_id}/analyze", response_model=AnalysisResponse)
async def analyze_existing_drawing(
    drawing_id: int, db: Session = Depends(get_db)
):

    drawing = db.query(Drawing).filter(Drawing.id == drawing_id).first()
    if not drawing:
        raise HTTPException(status_code=404, detail="Image not found")

    if drawing.analysis:
        return drawing.analysis
      
    image_bytes = minio_client.download_bytes(drawing.bucket, drawing.object_key)
    if not image_bytes.exists():
        raise HTTPException(
            status_code=404, detail="Image file not found in storage"
        )

    try:
        ai_result, model_name = await analyze_user_drawing(image_bytes)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    analysis_record = create_analysis(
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

    return analysis_record

@router.post("/drawings/{drawing_id}/chat", response_model=ChatMessageResponse)
async def send_chat_message(
    drawing_id: int,
    message_data: ChatMessageCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):

    drawing = db.query(Drawing).filter(Drawing.id == drawing_id).first()
    if not drawing:
        raise HTTPException(status_code=404, detail="Рисунок не найден")

    try:
        image_bytes = minio_client.download_bytes(drawing.minio_bucket, drawing.minio_object_key)

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Не удалось загрузить файл из MinIO: {str(e)}")

    past_messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.drawing_id == drawing_id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )

    history = [{"role": msg.role, "content": msg.content} for msg in past_messages]

    user_db_message = ChatMessage(
        drawing_id=drawing_id,
        user_id=current_user.id,
        role="user",
        content=message_data.content,
    )
    db.add(user_db_message)
    db.commit()


    try:
        ai_reply = await continue_drawing_chat(
            image_input=image_bytes,
            history=history,
            new_message=message_data.content,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    assistant_db_message = ChatMessage(
        drawing_id=drawing_id,
        user_id=current_user.id,
        role="assistant",
        content=ai_reply,
    )
    db.add(assistant_db_message)
    db.commit()
    db.refresh(assistant_db_message)

    return assistant_db_message


@router.get("/drawings/{drawing_id}/chat", response_model=list[ChatMessageResponse])
async def get_drawing_chat_history(
    drawing_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """для фронтенда: получить всю историю чата по рисунку."""
    messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.drawing_id == drawing_id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )
    return messages 