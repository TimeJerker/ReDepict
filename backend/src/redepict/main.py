from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from src.redepict.api import upload_file, auth
from src.redepict.db.base import Base, engine
from src.redepict.api import drawings


app = FastAPI(
    title="ReDepict Connect API",
    version="1.0",
    description="REST API для управления приложением",
    swagger_ui_parameters={"persistAuthorization": True},
)

app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")

#Cоздать таблицы
Base.metadata.create_all(bind=engine)

#Подключить роутеры
app.include_router(upload_file.router)
app.include_router(auth.router)
app.include_router(drawings.router)


@app.get("/")
def root():
    return {"message": "ReDepict Connect API"}