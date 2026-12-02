# backend/src/redepict/services/gemini_service.py
import io
from pathlib import Path
from PIL import Image
from google import genai
from google.genai import types

from redepict.api.schemas import GeminiAnalysisResult
from redepict.core.config import settings

client = genai.Client(api_key=settings.GEMINI_API_KEY)

GEMINI_MODEL_NAME = "models/gemini-3.8-flash"

SYSTEM_ROLE = """
Ты — профессиональный художественный критик и в меру строгий преподаватель рисования.
Твоя задача — внимательно проанализировать рисунок пользователя.
1. Поставь объективную, но мотивирующую оценку (score) от 1 до 10 (целое число).
2. В поле summary напиши полный, красивый и развернутый разбор рисунка (с использованием Markdown):
   - Опиши, что изображено на рисунке, какой стиль.
   - Похвали сильные стороны работы (композиция, цвета, идея или линии).
   - Дай 1-2 конкретных совета, как сделать рисунок еще лучше.
"""

CHAT_SYSTEM_ROLE = """
Ты — профессиональный наставник и преподаватель академического и цифрового рисунка.
Ученик задает тебе вопросы по своей конкретной работе.
Твоя задача:
- Отвечать дружелюбно, профессионально и по делу.
- Давать четкие практические рекомендации: как исправить штрих, анатомию, светотень, перспективу или подобрать материалы.
- Опираться на изображение рисунка, которое предоставлено в контексте диалога.
"""


def _get_image_part(image_input: bytes | str | Path) -> types.Part:
    """Сжимает картинку и упаковывает её в правильный формат types.Part для Gemini."""
    if isinstance(image_input, bytes):
        image = Image.open(io.BytesIO(image_input))
    else:
        image = Image.open(image_input)

    # Уменьшаем до 1024px для быстрой передачи
    image.thumbnail((1024, 1024))
    if image.mode != "RGB":
        image = image.convert("RGB")

    # Сохраняем в JPEG-байты в оперативную память
    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=85)
    jpeg_bytes = buffer.getvalue()

    # Возвращаем строго правильный объект types.Part
    return types.Part.from_bytes(
        data=jpeg_bytes,
        mime_type="image/jpeg",
    )


async def analyze_user_drawing(
    image_input: bytes | str | Path,
) -> tuple[GeminiAnalysisResult, str]:
    """Первичный анализ рисунка."""
    try:
        image_part = _get_image_part(image_input)
        user_prompt = "Проанализируй этот рисунок и оцени его от 1 до 10."

        response = await client.aio.models.generate_content(
            model=GEMINI_MODEL_NAME,
            contents=[image_part, user_prompt],
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_ROLE,
                temperature=0.5,
                response_mime_type="application/json",
                response_schema=GeminiAnalysisResult,
            ),
        )

        result: GeminiAnalysisResult = response.parsed

        result.score = max(1, min(10, result.score))

        return result, GEMINI_MODEL_NAME

    except Exception as e:
        raise RuntimeError(f"Ошибка при анализе изображения в Gemini: {str(e)}")


async def continue_drawing_chat(
    image_input: bytes | str | Path,
    history: list[dict],  # [{'role': 'user'|'assistant', 'content': '...'}, ...]
    new_message: str,
) -> str:
    """Продолжение диалога по рисунку с учетом контекста переписки."""
    try:
        # Получаем правильный Part с картинкой
        image_part = _get_image_part(image_input)

        # Контекст диалога: первым сообщением прикрепляем упакованную картинку
        contents: list[types.Content] = [
            types.Content(
                role="user",
                parts=[
                    image_part,
                    types.Part.from_text(text="Привет! Вот мой рисунок, я хочу обсудить его детали.")
                ],
            ),
            types.Content(
                role="model",
                parts=[
                    types.Part.from_text(text="Привет! Я внимательно изучил твой рисунок. Какой элемент работы разберем?")
                ],
            ),
        ]
        # Добавляем историю переписки из БД
        for msg in history:
            api_role = "user" if msg["role"] == "user" else "model"
            contents.append(
                types.Content(
                    role=api_role,
                    parts=[types.Part.from_text(text=msg["content"])],
                )
            )

        # Добавляем новый вопрос
        contents.append(
            types.Content(
                role="user",
                parts=[types.Part.from_text(text=new_message)],
            )
        )

        # Отправляем запрос
        response = await client.aio.models.generate_content(
            model=GEMINI_MODEL_NAME,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=CHAT_SYSTEM_ROLE,
                temperature=0.7,
            ),
        )

        return response.text

    except Exception as e:
        raise RuntimeError(f"Ошибка в чате Gemini: {str(e)}")