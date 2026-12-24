# Study App Planner — PDF extraction & AI quiz backend

FastAPI service that extracts PDF text with **PyMuPDF** and sends it to an AI model to generate quiz questions.

## Install

```bash
python -m pip install -r requirements.txt
```

## Configure

Copy `.env.example` to `.env` and set:

```env
AI_PROVIDER=openai        # openai | anthropic | gemini | none
AI_API_KEY=sk-...
AI_MODEL=gpt-4o-mini
```

## Run

```bash
python -m uvicorn app:app --host 0.0.0.0 --port 8000 --reload
```

## Endpoints

| Method | Path                 | Description                                            |
| ------ | -------------------- | ------------------------------------------------------ |
| GET    | `/health`            | Service status and whether AI is configured            |
| POST   | `/extract`           | Upload a PDF (`file`) → per-page text + full text      |
| POST   | `/generate-quiz`     | JSON `{ text, question_count, difficulty }` → questions |
| POST   | `/extract-and-quiz`  | Upload a PDF (`file`) → extracts text and generates questions |

### Example: extract a PDF

```bash
curl -X POST http://localhost:8000/extract \
  -F "file=@lecture.pdf"
```

### Example: generate questions from text

```bash
curl -X POST http://localhost:8000/generate-quiz \
  -H "Content-Type: application/json" \
  -d "{\"text\": \"Photosynthesis converts light energy...\", \"question_count\": 5, \"difficulty\": \"medium\"}"
```

### Example: PDF → questions in one call

```bash
curl -X POST http://localhost:8000/extract-and-quiz \
  -F "file=@lecture.pdf" -F "question_count=5" -F "difficulty=medium"
```

The response `questions` array matches the `quiz_questions` / `quiz_choices` tables:
`question_text`, `question_type`, `difficulty`, `correct_answer`, `explanation`, `choices`.

## Notes

- The mobile app connects from a device/emulator, so use your machine's LAN IP (e.g. `http://192.168.1.20:8000`) and run with `--host 0.0.0.0`.
- If no AI key is configured, `/health` reports `ai_configured: false` and generation endpoints return `503`.
