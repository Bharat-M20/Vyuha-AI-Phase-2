"""Opt-in CTI conversion and retrieval. No tenant telemetry is read by this tool."""

import argparse
import json
import os
from datetime import datetime, timezone
from ipaddress import ip_address
from pathlib import Path
from urllib.parse import urlsplit
from uuid import uuid4

import requests


def indicator(address, provider, verdict, confidence):
    ip = ip_address(address)
    now = (
        datetime.now(timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )
    return {
        "type": "indicator",
        "spec_version": "2.1",
        "id": "indicator--" + str(uuid4()),
        "created": now,
        "modified": now,
        "valid_from": now,
        "name": provider,
        "pattern_type": "stix",
        "pattern": f"[ipv{ip.version}-addr:value = '{ip}']",
        "confidence": int(confidence),
        "labels": [verdict],
    }


def get(url, headers):
    u = urlsplit(url)
    if u.scheme != "https" or not u.hostname or u.username or u.password:
        raise ValueError("A trusted HTTPS endpoint is required")
    response = requests.get(url, headers=headers, timeout=20, allow_redirects=False)
    if response.status_code != 200:
        raise ValueError(f"Provider returned HTTP {response.status_code}")
    return response.json()


def lookup(provider, address):
    ip = ip_address(address)
    if not ip.is_global:
        raise ValueError("Only explicit public IPs may be submitted")
    if provider == "virustotal":
        data = get(
            f"https://www.virustotal.com/api/v3/ip_addresses/{ip}",
            {"x-apikey": os.environ["VT_API_KEY"]},
        )["data"]["attributes"]["last_analysis_stats"]
        malicious = data["malicious"]
        if not malicious:
            return []
        score = min(90, 30 + malicious * 5)
    elif provider == "abuseipdb":
        from urllib.parse import quote

        data = get(
            "https://api.abuseipdb.com/api/v2/check?ipAddress="
            + quote(str(ip), safe=""),
            {"Key": os.environ["ABUSEIPDB_KEY"], "Accept": "application/json"},
        )["data"]
        score = data["abuseConfidenceScore"]
        if not score:
            return []
    else:
        data = get(
            f"https://otx.alienvault.com/api/v1/indicators/IPv{ip.version}/{ip}/general",
            {"X-OTX-API-KEY": os.environ["OTX_KEY"]},
        )
        if not data["pulse_info"]["count"]:
            return []
        score = 40
    return [indicator(str(ip), provider, "malicious", score)]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", choices=["taxii", "virustotal", "abuseipdb", "otx"])
    parser.add_argument(
        "value", help="TAXII 2.1 objects endpoint or an explicitly authorized public IP"
    )
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.source == "taxii":
        headers = {"Accept": "application/taxii+json;version=2.1"}
        if os.getenv("TAXII_TOKEN"):
            headers["Authorization"] = "Bearer " + os.environ["TAXII_TOKEN"]
        data = get(args.value, headers)
        objects = [o for o in data["objects"] if o["type"] == "indicator"]
        if data.get("more"):
            print(
                "First TAXII page only. Pass a paginated endpoint to retrieve further pages."
            )
    else:
        objects = lookup(args.source, args.value)
    bundle = {"type": "bundle", "id": "bundle--" + str(uuid4()), "objects": objects}
    args.output.write_text(json.dumps(bundle, indent=2), encoding="utf8")


if __name__ == "__main__":
    main()
