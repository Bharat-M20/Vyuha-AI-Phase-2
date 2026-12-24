"""Internal PyG explanations for fixed anonymous graph windows. No identifiers or labels."""

import json
import os
from hashlib import sha256
from threading import Lock
from typing import Annotated

import torch
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from redis import Redis, RedisError

from .common import DEST
from .graph import KINDS, TYPES, Ranker, encode, explanation

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
weights = (DEST / "graph.json").read_bytes()
version = sha256(weights).hexdigest()
model = json.loads(weights)
torch.set_num_threads(1)
net = Ranker("SAGE")
net.load_state_dict({k: torch.tensor(v) for k, v in model["weights"].items()})
net.eval()
temperature = model["models"]["Temporal GraphSAGE"]["temperature"]
lock = Lock()
cache = (
    Redis.from_url(
        os.environ["RESEARCH_REDIS"], socket_connect_timeout=0.2, socket_timeout=0.2
    )
    if os.getenv("RESEARCH_REDIS")
    else None
)

Unit = Annotated[float, Field(ge=0, le=1)]
Index = Annotated[int, Field(ge=0, lt=120)]


class Node(BaseModel):
    type: str = Field(max_length=16)
    intel: Unit


class Edge(BaseModel):
    source: Index
    target: Index
    kind: str = Field(max_length=16)
    at: float = Field(ge=0, le=1e11)
    risk: Unit


class Window(BaseModel):
    nodes: list[Node] = Field(min_length=3, max_length=120)
    edges: list[Edge] = Field(min_length=5, max_length=60)


@app.post("/explain")
def explain(window: Window):
    data = window.model_dump()
    nodes, edges = data["nodes"], data["edges"]
    for i, n in enumerate(nodes):
        if n["type"] not in TYPES:
            raise HTTPException(422)
        n["id"] = i
    if any(
        max(e["source"], e["target"]) >= len(nodes) or e["kind"] not in KINDS
        for e in edges
    ):
        raise HTTPException(422)
    key = (
        "mask:"
        + version
        + ":"
        + sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()
    )
    if cache is not None:
        try:
            value = cache.get(key)
            if value:
                return json.loads(value)
        except RedisError:
            pass
    try:
        encoded = encode(data, labeled=False)
    except ValueError as exc:
        raise HTTPException(422) from exc
    if not lock.acquire(blocking=False):
        raise HTTPException(503)
    try:
        result = explanation(net, encoded, temperature)
        if cache is not None:
            try:
                cache.setex(key, 300, json.dumps(result))
            except RedisError:
                pass
        return result
    finally:
        lock.release()
