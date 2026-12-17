from fastapi import FastAPI

def service(name: str):
    app = FastAPI(title=name, version="0.1.0")

    @app.get("/health")
    def health():
        return {"status": "ok", "service": name}

    @app.get("/ready")
    def ready():
        return {"status": "ready", "service": name}

    return app
