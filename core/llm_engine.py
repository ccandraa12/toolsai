import openai
import requests


class LLMEngine:
    def __init__(self, config):
        cfg = config["llm"]
        self.model = cfg["model"]
        self.temperature = cfg.get("temperature", 0.1)
        self.max_tokens = cfg.get("max_tokens", 2048)
        self.client = openai.OpenAI(
            api_key=cfg["api_key"],
            base_url=cfg["base_url"],
            timeout=30.0,
        )

    def think(self, system_prompt, user_prompt, retries=2):
        for attempt in range(retries + 1):
            try:
                resp = self.client.chat.completions.create(
                    model=self.model,
                    temperature=self.temperature,
                    max_tokens=self.max_tokens,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                )
                return resp.choices[0].message.content or ""
            except Exception as exc:
                if attempt == retries:
                    raise RuntimeError(f"LLM error: {exc}") from exc
