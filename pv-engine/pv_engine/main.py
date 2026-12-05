"""pv-engine HTTP API (design spec 6.4); the pv-engine stream implements /simulate and /validate."""

from fastapi import FastAPI, HTTPException

from pv_engine.schemas import SimulateRequest, SimulateResponse, ValidateRequest, ValidateResponse
from pv_engine.simulate import simulate

app = FastAPI(title="Voltis pv-engine")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/simulate", response_model=SimulateResponse)
def post_simulate(request: SimulateRequest) -> SimulateResponse:
    """Plain ``def``: FastAPI runs it in the threadpool, the computation is CPU work."""
    return simulate(request)


@app.post("/validate")
def post_validate(request: ValidateRequest) -> ValidateResponse:
    raise HTTPException(status_code=501, detail="POST /validate is not implemented yet")
