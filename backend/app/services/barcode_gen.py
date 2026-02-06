import barcode
from barcode.writer import ImageWriter
import io
import base64


def generate_barcode(data: str, barcode_type: str = "code128") -> str:
    barcode_class = barcode.get_barcode_class(barcode_type)
    barcode_instance = barcode_class(data, writer=ImageWriter())

    buffer = io.BytesIO()
    barcode_instance.write(buffer)
    buffer.seek(0)

    base64_string = base64.b64encode(buffer.read()).decode("utf-8")
    return f"data:image/png;base64,{base64_string}"


def generate_barcode_bytes(data: str, barcode_type: str = "code128") -> bytes:
    barcode_class = barcode.get_barcode_class(barcode_type)
    barcode_instance = barcode_class(data, writer=ImageWriter())

    buffer = io.BytesIO()
    barcode_instance.write(buffer)
    buffer.seek(0)

    return buffer.read()


def get_supported_barcode_types() -> list[str]:
    return [
        "code128",
        "code39",
        "ean13",
        "ean8",
        "upca",
        "isbn13",
        "isbn10",
    ]
