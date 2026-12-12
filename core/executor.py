class Executor:
    def __init__(self, timeout=240):
        self.timeout = timeout

    def run(self, command):
        return {
            "stdout": "",
            "stderr": "Command execution is disabled in this safe scaffold.",
            "returncode": -1,
            "blocked": True,
        }
