class ScopeError(Exception):
    pass


class ScopeValidator:
    def __init__(self, allowed_domains=None):
        self.allowed_domains = [domain.lower() for domain in (allowed_domains or [])]

    def check(self, target):
        normalized_target = target.strip().lower()
        if any(
            normalized_target == domain
            or normalized_target.endswith("." + domain)
            for domain in self.allowed_domains
        ):
            return True
        raise ScopeError(f"Target '{target}' out of scope.")
