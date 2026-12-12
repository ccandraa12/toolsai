from rich.console import Console
from rich.logging import RichHandler
import logging

console = Console()


def setup_logger(name="autopentest", level=logging.INFO):
    logging.basicConfig(
        level=level,
        format="%(message)s",
        datefmt="[%X]",
        handlers=[RichHandler(console=console)],
    )
    return logging.getLogger(name)
