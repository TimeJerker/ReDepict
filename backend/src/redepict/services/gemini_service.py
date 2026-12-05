# backend/src/redepict/services/gemini_service.py
import io
import json
import base64
import re
from pathlib import Path
from PIL import Image
from openai import AsyncOpenAI

from redepict.api.schemas import GeminiAnalysisResult
from redepict.core.config import settings

client = AsyncOpenAI(
    base_url="https://api.groq.com/openai/v1",
    api_key=settings.GROQ_API_KEY,
)


MODEL_NAME = "qwen/qwen3.8-27b"

SYSTEM_ROLE = """
Ты — профессиональный художественный критик и в меру строгий преподаватель рисования.
Твоя задача — внимательно проанализировать рисунок пользователя.
1. Поставь объективную оценку (score) от 1 до 10 (целое число).
2. В поле summary напиши подробный разбор работы на русском языке (Markdown):
   - Что изображено и в каком стиле.
   - Сильные стороны (композиция, штрих, цвет, анатомия).
   - 1-2 практических совета по улучшению.

ОТВЕТ ДОЛЖЕН БЫТЬ СТРОГО В ФОРМАТЕ JSON:
{
  "score": 8,
  "summary": "текст разбора..."
}
"""

CHAT_SYSTEM_ROLE = """
Ты — профессиональный наставник по рисованию. Перед тобой рисунок твоего студента.
Отвечай на русском языке дружелюбно, профессионально и давай четкие советы по исправлениям 
(штрих, анатомия, светотень, перспектива).
Отвечай емко и по делу, укладывайся в 2-3 понятных абзаца без лишней «воды».
"""


def _image_to_base64(image_input: bytes | str | Path) -> str:
    """Сжимает изображение и кодирует в base64 для мгновенной передачи в Groq."""
    if isinstance(image_input, bytes):
        image = Image.open(io.BytesIO(image_input))
    else:
        image = Image.open(image_input)

    image.thumbnail((1024, 1024))
    if image.mode != "RGB":
        image = image.convert("RGB")

    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=85)
    return base64.b64encode(buffer.getvalue()).decode("utf-8")


async def analyze_user_drawing(
    image_input: bytes | str | Path,
) -> tuple[GeminiAnalysisResult, str]:
    """Первичный анализ рисунка через Groq."""
    try:
        b64_img = _image_to_base64(image_input)

        response = await client.chat.completions.create(
            model=MODEL_NAME,
            messages=[
                {"role": "system", "content": SYSTEM_ROLE},
                {
                    "role": "user",
                    "content": [
                        {"type": "text", "text": "Оцени этот рисунок и верни ответ строго в JSON."},
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:image/jpeg;base64,{b64_img}"},
                        },
                    ],
                },
            ],
            temperature=0.2,
            response_format={"type": "json_object"},
        )

        content = response.choices[0].message.content or "{}"
        clean_json = re.sub(r"^```(?:json)?\s*|\s*```$", "", content.strip(), flags=re.MULTILINE)
        data = json.loads(clean_json)

        result = GeminiAnalysisResult(
            score=max(1, min(10, int(data.get("score", 7)))),
            summary=data.get("summary", "Анализ успешно сформирован.")
        )

        return result, MODEL_NAME

    except Exception as e:
        raise RuntimeError(f"Ошибка при анализе рисунка в Groq: {str(e)}")


async def continue_drawing_chat(
    image_input: bytes | str | Path,
    history: list[dict],
    new_message: str,
) -> str:
    """Контекстный чат по рисунку через Groq."""
    try:
        b64_img = _image_to_base64(image_input)

        messages = [
            {"role": "system", "content": CHAT_SYSTEM_ROLE},
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": "Привет! Вот мой рисунок, я хочу обсудить его детали."},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:image/jpeg;base64,{b64_img}"},
                    },
                ],
            },
            {"role": "assistant", "content": "Привет! Я внимательно изучил твой рисунок. Какой элемент работы разберем?"},
        ]

        for msg in history:
            messages.append({"role": msg["role"], "content": msg["content"]})

        messages.append({"role": "user", "content": new_message})

        response = await client.chat.completions.create(
            model=MODEL_NAME,
            messages=messages,
            temperature=0.7,
        )

        return response.choices[0].message.content or "Не удалось получить ответ."

    except Exception as e:
        raise RuntimeError(f"Ошибка в чате Groq: {str(e)}")