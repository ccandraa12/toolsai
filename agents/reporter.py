import os
import time
from core.logger import setup_logger

log = setup_logger()
REPORT_SYSTEM = "Kamu adalah dumb log formatter. Ubah history jadi laporan Markdown."


class ReporterAgent:
    def __init__(self, llm, output_dir="./reports"):
        self.llm = llm
        self.output_dir = output_dir

    def build(self, target, history):
        return self.llm.think(
            REPORT_SYSTEM,
            f"TARGET: {target}\nHISTORY:\n" + "\n".join(history),
        )

    def save(self, target, report_text):
        os.makedirs(self.output_dir, exist_ok=True)
        path = os.path.join(
            self.output_dir,
            f"report_{target}_{time.strftime('%Y%m%d_%H%M%S')}.md",
        )
        with open(path, "w", encoding="utf-8") as report_file:
            report_file.write(report_text)
        return path
