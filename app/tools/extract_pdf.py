"""Извлекает текст из PDF в .txt-файлы, разбитые на части (~35k символов).

Запуск:  python tools/extract_pdf.py
Результат: tools/<имя>_part_XX.txt
"""
import sys
from pathlib import Path

CHUNK_SIZE = 35_000
ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "tools" / "extracted"


def extract(path: Path) -> str:
    try:
        from pypdf import PdfReader  # type: ignore  # пакет ставится: python -m pip install -r tools/requirements.txt
    except ImportError:
        try:
            from PyPDF2 import PdfReader  # type: ignore
        except ImportError:
            sys.exit("Нужен pypdf: python -m pip install pypdf")

    reader = PdfReader(str(path))
    pages = []
    for number, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        pages.append(f"\n===== СТРАНИЦА {number} =====\n{text}")
    return "".join(pages)


def split_and_write(stem: str, text: str) -> list[Path]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    written = []
    for index, start in enumerate(range(0, len(text), CHUNK_SIZE), start=1):
        target = OUT_DIR / f"{stem}_part_{index:02d}.txt"
        target.write_text(text[start:start + CHUNK_SIZE], encoding="utf-8")
        written.append(target)
    return written


def main() -> None:
    pdfs = sorted(ROOT.glob("*.pdf"))
    if not pdfs:
        sys.exit("В корне проекта нет PDF-файлов")

    for pdf in pdfs:
        text = extract(pdf)
        parts = split_and_write(pdf.stem, text)
        total = len(text)
        print(f"{pdf.name}: {total} символов -> {len(parts)} частей")
        for part in parts:
            print(f"  {part.relative_to(ROOT)}")


if __name__ == "__main__":
    main()