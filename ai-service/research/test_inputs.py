"""Offline checks for optional conversions. No provider requests or credentials needed."""

import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from . import intelligence
from .captures import project


class Inputs(unittest.TestCase):
    def test_ton(self):
        with TemporaryDirectory() as root:
            src = Path(root) / "in.csv"
            dst = Path(root) / "out.csv"
            src.write_text(
                "duration,src_pkts,dst_pkts,src_bytes,dst_bytes,type,src_ip\n1,2,3,4,5,normal,ignored\n"
            )
            self.assertEqual(project(src, dst, "ton"), 1)
            self.assertEqual(
                dst.read_text().splitlines()[1], "1000000.0,2,3,4,5,BENIGN"
            )

    @patch.dict(os.environ, VT_API_KEY="test", OTX_KEY="test", ABUSEIPDB_KEY="test")
    @patch.object(intelligence, "get")
    def test_providers(self, get):
        with self.assertRaises(ValueError):
            intelligence.lookup("otx", "127.0.0.1")
        get.assert_not_called()
        for provider, value in [
            (
                "virustotal",
                {"data": {"attributes": {"last_analysis_stats": {"malicious": 2}}}},
            ),
            ("abuseipdb", {"data": {"abuseConfidenceScore": 60}}),
            ("otx", {"pulse_info": {"count": 1}}),
        ]:
            get.return_value = value
            (record,) = intelligence.lookup(provider, "1.1.1.1")
            self.assertEqual(record["name"], provider)
            self.assertEqual(record["pattern"], "[ipv4-addr:value = '1.1.1.1']")
        get.return_value = {"pulse_info": {"count": 0}}
        self.assertEqual(intelligence.lookup("otx", "1.1.1.1"), [])
