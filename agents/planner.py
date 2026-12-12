from core.logger import setup_logger

log = setup_logger()

PLANNER_SYSTEM = "Command planning and automatic network execution are disabled."


class PlannerAgent:
    def __init__(self, llm, executor, target, goal, max_steps=20):
        self.llm = llm
        self.executor = executor
        self.target = target
        self.goal = goal
        self.max_steps = max_steps
        self.history = []

    def next_command(self):
        return "DONE"

    def run(self):
        log.info("Automatic network command planning is disabled.")
        return self.history
