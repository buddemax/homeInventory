import os
import io
from groq import Groq
from dotenv import load_dotenv

load_dotenv()


class GroqSTTService:
    def __init__(self):
        api_key = os.getenv("GROQ_API_KEY")
        if not api_key:
            raise ValueError("GROQ_API_KEY environment variable is required")
        self.client = Groq(api_key=api_key)

    async def transcribe(
        self,
        audio_data: bytes,
        filename: str = "audio.webm",
        language: str = "de",
    ) -> dict:
        # Create a file-like object from bytes
        audio_file = io.BytesIO(audio_data)
        audio_file.name = filename

        transcription = self.client.audio.transcriptions.create(
            model="whisper-large-v3",
            file=audio_file,
            language=language,
            response_format="verbose_json",
        )

        return {
            "text": transcription.text,
            "duration": getattr(transcription, "duration", None),
        }


def get_groq_service() -> GroqSTTService:
    return GroqSTTService()
