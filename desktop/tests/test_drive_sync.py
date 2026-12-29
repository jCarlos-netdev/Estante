import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

# Allow importing desktop/drive_sync.py regardless of working directory
DESKTOP_DIR = Path(__file__).resolve().parent.parent
if str(DESKTOP_DIR) not in sys.path:
    sys.path.insert(0, str(DESKTOP_DIR))

from drive_sync import EstanteDriveSync, book_key  # noqa: E402


class DriveSyncTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp_dir = Path(self._tmp.name)
        with patch("drive_sync.get_config_dir", return_value=self.tmp_dir):
            self.sync = EstanteDriveSync()

    def tearDown(self):
        self._tmp.cleanup()

    def test_book_key_matches_android_and_pwa(self):
        self.assertEqual(
            book_key({"isbn": "978-85-7657-313-5", "title": "Duna", "authors": "Frank Herbert"}),
            "isbn:9788576573135",
        )
        self.assertEqual(
            book_key({"isbn": "0-306-40615-x", "title": "X", "authors": "Y"}),
            "isbn:030640615X",
        )
        self.assertEqual(
            book_key({"isbn": "123", "title": " O Hobbit ", "authors": " Tolkien "}),
            "title:o hobbit|author:tolkien",
        )

    def test_save_client_secret_validation(self):
        ok, _ = self.sync.save_client_secret_content(
            json.dumps({"installed": {"client_id": "abc.apps.googleusercontent.com"}})
        )
        self.assertTrue(ok)
        self.assertTrue(self.sync.get_status()["hasClientSecret"])

        ok_bad, msg_bad = self.sync.save_client_secret_content(json.dumps({"foo": "bar"}))
        self.assertFalse(ok_bad)
        self.assertIn("client_id", msg_bad)

        ok_invalid, _ = self.sync.save_client_secret_content("{not json")
        self.assertFalse(ok_invalid)

    def test_fetch_books_filters_tombstones_and_keeps_readded_books(self):
        backup = {
            "schemaVersion": 2,
            "books": [
                {
                    "title": "Duna",
                    "authors": "Frank Herbert",
                    "isbn": "9788576573135",
                    "seriesName": "Crônicas de Duna",
                    "seriesOrder": 1,
                    "updatedAt": 5000,
                    "characters": [{"name": "Paul"}],
                    "characterRelations": [],
                },
                {
                    "title": "Apagado",
                    "authors": "Autor X",
                    "updatedAt": 1000,
                    "characters": [{"name": "Fantasma"}],
                    "characterRelations": [],
                },
                {
                    "title": "Re-adicionado",
                    "authors": "Autor Y",
                    "updatedAt": 4000,
                    "characters": [],
                    "characterRelations": [],
                },
            ],
            "deletedBooks": {
                "title:apagado|author:autor x": 2000,
                "title:re-adicionado|author:autor y": 3000,
            },
        }
        with (
            patch.object(self.sync, "_get_valid_access_token", return_value="tok"),
            patch.object(self.sync, "_download_backup", return_value=("file-1", backup)),
        ):
            res = self.sync.fetch_books()

        self.assertTrue(res["ok"])
        titles = [b["title"] for b in res["books"]]
        self.assertEqual(titles, ["Duna", "Re-adicionado"])
        self.assertEqual(res["books"][0]["seriesName"], "Crônicas de Duna")
        self.assertEqual(res["books"][0]["seriesOrder"], 1)

    def test_sync_book_map_updates_only_target_book_and_sets_timestamp(self):
        backup = {
            "schemaVersion": 2,
            "exportedAt": 1000,
            "books": [
                {
                    "title": "Duna",
                    "authors": "Frank Herbert",
                    "isbn": "9788576573135",
                    "updatedAt": 1000,
                    "characters": [],
                    "characterRelations": [],
                },
                {
                    "title": "Fundação",
                    "authors": "Isaac Asimov",
                    "updatedAt": 1000,
                    "characters": [{"name": "Hari Seldon"}],
                    "characterRelations": [],
                },
            ],
        }
        uploaded = {}

        def fake_upload(_token, _file_id, payload):
            uploaded["payload"] = payload

        with (
            patch.object(self.sync, "_get_valid_access_token", return_value="tok"),
            patch.object(self.sync, "_download_backup", return_value=("file-1", backup)),
            patch.object(self.sync, "_upload_backup", side_effect=fake_upload),
        ):
            res = self.sync.sync_book_map(
                target_book_key="isbn:9788576573135",
                book_title="Duna",
                characters=[{"name": "Paul Atreides", "role": "PROTAGONIST"}],
                relations=[],
            )

        self.assertTrue(res["ok"])
        self.assertEqual(res["syncedBookKey"], "isbn:9788576573135")
        saved_books = uploaded["payload"]["books"]
        duna = next(b for b in saved_books if b["title"] == "Duna")
        fundacao = next(b for b in saved_books if b["title"] == "Fundação")
        self.assertEqual(len(duna["characters"]), 1)
        self.assertGreater(duna["characterMapUpdatedAt"], 1000)
        self.assertEqual(fundacao["characters"][0]["name"], "Hari Seldon")
        self.assertEqual(fundacao["updatedAt"], 1000)


if __name__ == "__main__":
    unittest.main()
