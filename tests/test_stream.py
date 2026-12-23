import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tools.stream_logs import poll, sender


class CollectorTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.log = Path(temp.name) / "conn.log"
        self.state = Path(temp.name) / "state.json"
        self.rows = []

    def read(self, start=False):
        return poll(self.log, self.state, lambda data: self.rows.extend(json.loads(data)), start)

    def test_append_restart_and_rotation(self):
        self.log.write_bytes(b'{"uid":"old"}\n')
        self.assertFalse(self.read())
        with self.log.open("ab") as out:
            out.write(b'{"uid":"new')
        self.assertFalse(self.read())
        with self.log.open("ab") as out:
            out.write(b'"}\n{"event_type":"stats"}\n')
        self.assertTrue(self.read())
        self.assertFalse(self.read(True))
        self.log.rename(self.log.with_suffix(".old"))
        self.log.write_bytes(b'{"uid":"rotated"}\n')
        self.assertTrue(self.read())
        self.log.write_bytes(b'{"uid":"truncated-and-regrown"}\n')
        self.assertTrue(self.read())
        self.assertEqual([r["uid"] for r in self.rows], ["new", "rotated", "truncated-and-regrown"])

    def test_failed_post_keeps_checkpoint(self):
        self.log.write_bytes(b'{"uid":"retry"}\n')
        def fail(_):
            raise TimeoutError()
        with self.assertRaises(TimeoutError):
            poll(self.log, self.state, fail, True)
        self.assertTrue(self.read())
        self.assertEqual(self.rows, [{"uid": "retry"}])

    def test_batch_limits(self):
        self.log.write_bytes(b'{"uid":"ok"}\n' * 101)
        self.assertTrue(self.read(True))
        self.assertEqual(len(self.rows), 100)
        self.assertTrue(self.read())
        self.assertEqual(len(self.rows), 101)

    def test_rejects_plaintext_remote(self):
        with self.assertRaises(ValueError):
            sender("http://example.org", "example")


if __name__ == "__main__":
    unittest.main()
