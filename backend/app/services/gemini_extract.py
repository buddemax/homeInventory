import os
import json
import re
import base64
from typing import Optional, List
import google.generativeai as genai
from dotenv import load_dotenv

load_dotenv()


def sanitize_user_input(text: str) -> str:
    """Sanitizes user input to mitigate prompt injection attempts."""
    # Limit length
    text = text[:500]
    # Remove potential JSON/code markers that could confuse the model
    text = re.sub(r'[{}\[\]]', '', text)
    # Remove potential instruction override attempts
    text = text.replace('```', '').replace('"""', '').replace("'''", '')
    return text.strip()


class GeminiExtractService:
    def __init__(self):
        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise ValueError("GEMINI_API_KEY environment variable is required")
        genai.configure(api_key=api_key)
        self.model = genai.GenerativeModel("gemini-2.5-flash")

    async def extract_item_info(
        self,
        text: str,
        existing_locations: Optional[list] = None,
        existing_items: Optional[list] = None,
    ) -> dict:
        """
        Extrahiert strukturierte Informationen aus Text.

        Wenn existing_locations/existing_items übergeben werden, versucht Gemini
        den gesprochenen Text auf existierende Einträge zu matchen.
        """

        # Typ-Übersetzung für bessere Lesbarkeit
        type_labels = {
            "building": "Gebäude",
            "floor": "Etage",
            "room": "Raum",
            "area": "Bereich",
            "storage": "Lagerort",
        }

        # Standort-Liste für den Prompt aufbauen
        locations_context = ""
        if existing_locations:
            loc_list = []
            for loc in existing_locations:
                loc_id = loc.get("_id", "")
                loc_name = loc.get("name", "")
                loc_type = loc.get("type", "storage")
                loc_type_label = type_labels.get(loc_type, loc_type)
                loc_list.append(f'  - ID: "{loc_id}", Name: "{loc_name}", Typ: {loc_type_label}')
            if loc_list:
                locations_context = f"""
EXISTIERENDE STANDORTE in der Datenbank (Hierarchie: Gebäude → Etage → Raum → Bereich → Lagerort):
{chr(10).join(loc_list)}

Wenn der Benutzer einen Standort erwähnt, versuche ihn einem existierenden Standort zuzuordnen.
Setze "location_id" auf die ID des passenden Standorts.
Setze "location_name" auf den Namen wie er im System existiert.
Wenn kein passender Standort existiert, setze "location_id" auf null und "location_name" auf den gesprochenen Namen (für Neuerstellung).
"""

        # Artikel-Liste für den Prompt aufbauen
        items_context = ""
        if existing_items:
            item_list = []
            for item in existing_items:
                item_id = item.get("_id", "")
                item_name = item.get("name", "")
                item_desc = item.get("description", "")
                desc_part = f', Beschreibung: "{item_desc}"' if item_desc else ""
                item_list.append(f'  - ID: "{item_id}", Name: "{item_name}"{desc_part}')
            if item_list:
                items_context = f"""
EXISTIERENDE ARTIKEL in der Datenbank:
{chr(10).join(item_list)}

Wenn der Benutzer einen Artikel erwähnt, versuche ihn einem existierenden Artikel zuzuordnen (auch bei ähnlichen Namen oder Synonymen).
Setze "item_id" auf die ID des passenden Artikels.
Setze "item_name" auf den Namen wie er im System existiert.
Wenn kein passender Artikel existiert, setze "item_id" auf null und "item_name" auf den gesprochenen Namen (für Neuerstellung).
"""

        # Sanitize user input to mitigate prompt injection
        sanitized_text = sanitize_user_input(text)

        prompt = f"""Analysiere den folgenden deutschen Text und extrahiere strukturierte Informationen für ein Inventarsystem.

Text: "{sanitized_text}"
{locations_context}
{items_context}

Extrahiere folgende Informationen (falls vorhanden):
- item_id: ID eines existierenden Artikels (wenn gefunden, sonst null)
- item_name: Name des Gegenstands (NUR bei Artikel-Aktionen)
- description: Beschreibung des Gegenstands (nur bei Neuerstellung von Artikeln)
- location_id: ID eines existierenden Standorts (wenn gefunden, sonst null)
- location_name: Name des Standorts
- action: Eine der folgenden Aktionen:
  * "create" - neuen Artikel anlegen
  * "find" - Artikel suchen
  * "move" - Artikel an anderen Standort verschieben
  * "loan" - Artikel an jemanden verleihen
  * "return" - Ausgeliehenen Artikel zurückgeben
  * "check_in" - Artikel einchecken (zurück am Platz)
  * "check_out" - Artikel auschecken (wird mitgenommen)
  * "create_location" - neuen Standort/Raum/Bereich erstellen
- borrower_name: Name der Person die den Artikel ausleiht/zurückgibt

Felder NUR bei action="create_location":
- new_location_name: Name des zu erstellenden Standorts
- new_location_type: Typ des Standorts (einer von: "building", "floor", "room", "area", "storage")
- new_location_description: Optionale Beschreibung des Standorts
- parent_location_id: ID des übergeordneten Standorts (wenn gefunden)
- parent_location_name: Name des übergeordneten Standorts (wenn genannt)

WICHTIG für Standort-Erstellung:
- Erkenne Standort-Schlüsselwörter: "Raum", "Zimmer", "Regal", "Schrank", "Bereich", "Etage", "Gebäude", etc.
- Typ-Zuordnung:
  * "building" = Gebäude, Haus, Halle, Werkstatt, Garage
  * "floor" = Etage, Stock, Stockwerk, Erdgeschoss, Obergeschoss, Keller, Dachgeschoss
  * "room" = Raum, Zimmer, Küche, Bad, Büro, Flur, Abstellraum
  * "area" = Bereich, Ecke, Arbeitsplatz, Station, Nische
  * "storage" = Regal, Schrank, Schublade, Box, Kiste, Fach, Ablage, Truhe
- UNTERSCHEIDE klar zwischen Artikel und Standort! "Neues Regal im Keller" = Standort, "Neue Bohrmaschine im Keller" = Artikel

WICHTIG:
- Antworte NUR mit einem gültigen JSON-Objekt ohne zusätzlichen Text
- Felder die nicht extrahiert werden können, setze auf null
- Bei "find" und "move" und "loan" etc. muss ein existierender Artikel gemeint sein
- Bei "create" ist es ein neuer Artikel
- Bei "create_location" ist es ein neuer Standort

Beispiel Antworten:
{{"item_id": null, "item_name": "Bohrmaschine", "description": "Rote Bosch", "location_id": "abc123", "location_name": "Keller", "action": "create", "borrower_name": null, "new_location_name": null, "new_location_type": null, "new_location_description": null, "parent_location_id": null, "parent_location_name": null}}
{{"item_id": "xyz789", "item_name": "Hammer", "description": null, "location_id": null, "location_name": null, "action": "find", "borrower_name": null, "new_location_name": null, "new_location_type": null, "new_location_description": null, "parent_location_id": null, "parent_location_name": null}}
{{"item_id": null, "item_name": null, "description": null, "location_id": null, "location_name": null, "action": "create_location", "borrower_name": null, "new_location_name": "Arbeitszimmer", "new_location_type": "room", "new_location_description": null, "parent_location_id": null, "parent_location_name": null}}
{{"item_id": null, "item_name": null, "description": null, "location_id": "abc123", "location_name": "Keller", "action": "create_location", "borrower_name": null, "new_location_name": "Werkbank", "new_location_type": "area", "new_location_description": null, "parent_location_id": "abc123", "parent_location_name": "Keller"}}
{{"item_id": null, "item_name": null, "description": null, "location_id": null, "location_name": null, "action": "create_location", "borrower_name": null, "new_location_name": "Regal 1", "new_location_type": "storage", "new_location_description": "Großes Metallregal", "parent_location_id": null, "parent_location_name": "Garage"}}
"""

        try:
            response = self.model.generate_content(prompt)
            response_text = response.text.strip()

            # JSON aus Markdown-Codeblock extrahieren
            if response_text.startswith("```json"):
                response_text = response_text[7:]
            if response_text.startswith("```"):
                response_text = response_text[3:]
            if response_text.endswith("```"):
                response_text = response_text[:-3]

            extracted = json.loads(response_text.strip())

            # Sicherstellen dass alle Felder existieren
            extracted.setdefault("item_id", None)
            extracted.setdefault("item_name", None)
            extracted.setdefault("description", None)
            extracted.setdefault("location_id", None)
            extracted.setdefault("location_name", None)
            extracted.setdefault("action", None)
            extracted.setdefault("borrower_name", None)
            # Felder für Standort-Erstellung
            extracted.setdefault("new_location_name", None)
            extracted.setdefault("new_location_type", None)
            extracted.setdefault("new_location_description", None)
            extracted.setdefault("parent_location_id", None)
            extracted.setdefault("parent_location_name", None)

        except json.JSONDecodeError as e:
            print(f"Gemini JSON decode error: {e}")
            print(f"Response was: {response_text if 'response_text' in dir() else 'N/A'}")
            extracted = {
                "item_id": None,
                "item_name": None,
                "description": None,
                "location_id": None,
                "location_name": None,
                "action": None,
                "borrower_name": None,
                "new_location_name": None,
                "new_location_type": None,
                "new_location_description": None,
                "parent_location_id": None,
                "parent_location_name": None,
            }
        except Exception as e:
            print(f"Gemini extraction error: {e}")
            extracted = {
                "item_id": None,
                "item_name": None,
                "description": None,
                "location_id": None,
                "location_name": None,
                "action": None,
                "borrower_name": None,
                "new_location_name": None,
                "new_location_type": None,
                "new_location_description": None,
                "parent_location_id": None,
                "parent_location_name": None,
            }

        extracted["raw_text"] = text
        return extracted

    async def extract_from_images(
        self,
        images: List[bytes],
        mime_types: List[str],
    ) -> dict:
        """
        Extrahiert Artikelinformationen aus Bildern mittels Gemini Vision.

        Args:
            images: Liste von Bilddaten als bytes
            mime_types: Liste der MIME-Typen (z.B. "image/jpeg")

        Returns:
            dict mit extrahierten Informationen:
            - name: Name des Gegenstands
            - description: Beschreibung
            - tags: Liste von Tags/Kategorien
            - estimated_price: Geschätzter Preis in Euro
            - barcode: Barcode falls erkannt
            - confidence: Konfidenz der Erkennung (0.0-1.0)
        """

        prompt = """Analysiere die folgenden Bilder eines Gegenstands für ein Hausinventar-System.

Extrahiere folgende Informationen (falls erkennbar):
- name: Eindeutiger Name des Gegenstands (z.B. "Bosch Akkuschrauber PSR 18 LI-2")
- description: Kurze Beschreibung mit wichtigen Details (Marke, Modell, Farbe, Zustand, Material)
- tags: Liste von Kategorien/Eigenschaften (z.B. ["Werkzeug", "Elektro", "Bosch", "Blau"])
- estimated_price: Geschätzter Wert in Euro (basierend auf Marke, Modell und erkennbarem Zustand)
- barcode: Falls ein Barcode, EAN oder QR-Code sichtbar ist, den Wert extrahieren

WICHTIG:
- Antworte NUR mit einem gültigen JSON-Objekt ohne zusätzlichen Text
- Alle Texte auf Deutsch
- Wenn etwas nicht erkennbar ist, setze es auf null
- Gib eine "confidence" von 0.0-1.0 an (wie sicher bist du bei der Erkennung)
- Bei mehreren Bildern: Kombiniere die Informationen aus allen Bildern
- Sei präzise beim Namen: Wenn Marke/Modell erkennbar, diese angeben
- Tags sollen hilfreich für Suche/Kategorisierung sein

Beispiel-Antwort:
{
  "name": "Bosch Akkuschrauber PSR 18 LI-2",
  "description": "Blauer Akkuschrauber von Bosch mit 18V Lithium-Ionen Akku, guter gebrauchter Zustand, inkl. Ladegerät",
  "tags": ["Werkzeug", "Elektro", "Akkugerät", "Bosch", "Heimwerken"],
  "estimated_price": 89.99,
  "barcode": null,
  "confidence": 0.85
}

Weiteres Beispiel für Bücher:
{
  "name": "Der Herr der Ringe - Die Gefährten",
  "description": "Taschenbuch von J.R.R. Tolkien, deutsche Ausgabe, leichte Gebrauchsspuren",
  "tags": ["Buch", "Fantasy", "Roman", "Tolkien"],
  "estimated_price": 12.99,
  "barcode": "9783608938289",
  "confidence": 0.92
}
"""

        try:
            # Bilder für Gemini vorbereiten
            content_parts = [prompt]

            for image_data, mime_type in zip(images, mime_types):
                content_parts.append({
                    "mime_type": mime_type,
                    "data": base64.b64encode(image_data).decode("utf-8")
                })

            response = self.model.generate_content(content_parts)
            response_text = response.text.strip()

            # JSON aus Markdown-Codeblock extrahieren
            if response_text.startswith("```json"):
                response_text = response_text[7:]
            if response_text.startswith("```"):
                response_text = response_text[3:]
            if response_text.endswith("```"):
                response_text = response_text[:-3]

            extracted = json.loads(response_text.strip())

            # Sicherstellen dass alle Felder existieren
            extracted.setdefault("name", "Unbekannter Gegenstand")
            extracted.setdefault("description", None)
            extracted.setdefault("tags", [])
            extracted.setdefault("estimated_price", None)
            extracted.setdefault("barcode", None)
            extracted.setdefault("confidence", 0.5)

            # Tags als Liste sicherstellen
            if isinstance(extracted.get("tags"), str):
                extracted["tags"] = [extracted["tags"]]
            elif not isinstance(extracted.get("tags"), list):
                extracted["tags"] = []

            return extracted

        except json.JSONDecodeError as e:
            print(f"Gemini Image Analysis JSON decode error: {e}")
            print(f"Response was: {response_text if 'response_text' in dir() else 'N/A'}")
            return {
                "name": "Unbekannter Gegenstand",
                "description": None,
                "tags": [],
                "estimated_price": None,
                "barcode": None,
                "confidence": 0.0,
                "error": "JSON parsing failed"
            }
        except Exception as e:
            print(f"Gemini Image Analysis error: {e}")
            return {
                "name": "Unbekannter Gegenstand",
                "description": None,
                "tags": [],
                "estimated_price": None,
                "barcode": None,
                "confidence": 0.0,
                "error": str(e)
            }


def get_gemini_service() -> GeminiExtractService:
    return GeminiExtractService()
