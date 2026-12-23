import traceback
from typing import Literal, Optional, Dict, Any, List
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
import pandas as pd
from app.inference.ai_engine import AIEngine

router = APIRouter()
engine = AIEngine()

class RiskContext(BaseModel):
    assetCriticality: Literal["standard", "high", "critical"] = "standard"


class PredictionRequest(RiskContext):
    features: List[float]
    model: Optional[str] = "ensemble"

class EventPredictionRequest(RiskContext):
    eventType: str
    attemptCount: Optional[int] = 1
    ports: Optional[List[int]] = None
    packetCount: Optional[int] = None
    durationMs: Optional[float] = None
    ipAddress: Optional[str] = None
    userAgent: Optional[str] = None
    metadata: Optional[Dict[str, Any]] = None

@router.post("/predict")
def predict(request: PredictionRequest):
    try:
        if len(request.features) != len(engine.feature_names):
            raise ValueError("Unexpected feature count")
        sample = pd.DataFrame(
            [request.features],
            columns=engine.feature_names
        )
        result = engine.predict(sample, model_preference=request.model or "ensemble",
                                asset_criticality=request.assetCriticality)
        return result
    except ValueError:
        raise HTTPException(status_code=422, detail="Invalid input or unavailable model")
    except Exception:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail="Inference service error")

@router.post("/predict-event")
def predict_event(request: EventPredictionRequest):
    try:
        event_dict = {
            "eventType": request.eventType,
            "attemptCount": request.attemptCount or 1,
            "ports": request.ports or [],
            "packetCount": request.packetCount,
            "durationMs": request.durationMs,
            "ipAddress": request.ipAddress,
            "userAgent": request.userAgent,
            "metadata": request.metadata or {},
        }
        sample = engine.map_event_to_features(event_dict)
        result = engine.predict(sample, asset_criticality=request.assetCriticality)
        return {**result, "isSimulated": True}
    except ValueError:
        raise HTTPException(status_code=422, detail="Invalid input or unavailable model")
    except Exception:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail="Inference service error")

@router.get("/evaluation")
def get_evaluation():
    try:
        return engine.get_evaluation_metrics()
    except ValueError:
        raise HTTPException(status_code=422, detail="Invalid input or unavailable model")
    except Exception:
        traceback.print_exc()
        raise HTTPException(status_code=500, detail="Inference service error")