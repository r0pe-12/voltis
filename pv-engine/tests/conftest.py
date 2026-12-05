import json
from collections.abc import Callable
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="session")
def real_data() -> dict:
    return json.loads((REPO_ROOT / "docs/design/data/real-data.json").read_text())


@pytest.fixture
def make_hour() -> Callable[..., dict]:
    def make(ts: str, ghi: float, dni: float, dhi: float, temp: float = 10.0, wind: float = 1.0) -> dict:
        return {"ts": ts, "ghi": ghi, "dni": dni, "dhi": dhi, "temp": temp, "wind": wind}

    return make
