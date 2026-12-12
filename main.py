import argparse
import sys
import yaml
from core.logger import console, setup_logger
from core.llm_engine import LLMEngine
from core.executor import Executor
from core.scope import ScopeValidator, ScopeError
from agents.planner import PlannerAgent
from agents.reporter import ReporterAgent

log = setup_logger()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--target", required=True)
    parser.add_argument("--steps", type=int, default=20)
    args = parser.parse_args()

    with open("config.yaml", encoding="utf-8") as config_file:
        cfg = yaml.safe_load(config_file)

    scope = ScopeValidator(cfg["scope"]["allowed_domains"])
    try:
        scope.check(args.target)
    except ScopeError as exc:
        console.print(f"[red]SCOPE ERROR: {exc}[/red]")
        sys.exit(2)

    console.print(
        f"[bold red]Utility App | {args.target}[/bold red]\n"
        "Automatic network command planning and execution are disabled."
    )
    llm = LLMEngine(cfg)
    executor = Executor(timeout=cfg["execution"]["timeout"])
    planner = PlannerAgent(
        llm,
        executor,
        args.target,
        "Utility check",
        max_steps=min(args.steps, cfg["execution"]["max_steps"]),
    )
    history = planner.run()
    if history:
        reporter = ReporterAgent(llm)
        path = reporter.save(args.target, reporter.build(args.target, history))
        console.print(f"[green]Report saved: {path}[/green]")


if __name__ == "__main__":
    main()
