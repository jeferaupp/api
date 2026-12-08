# api

Repositório de teste da factory: servidor HTTP em Python (biblioteca padrão). `GET /health` e `GET /items` respondem JSON.

Linux/WSL2, Python 3.12, Docker Compose v2.20+:

```bash
python3 -m unittest discover -s tests
docker compose up -d --build --wait   # porta 8000; mude com API_PORT
docker compose down -v
```
