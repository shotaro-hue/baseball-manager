import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('archive_evidence', Path(__file__).with_name('archive_evidence.py'))
a = importlib.util.module_from_spec(spec)
spec.loader.exec_module(a)


class ArchiveEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root/'browser').mkdir()
        self.report = self.root/'browser/report.json'
        self.active = self.root/'browser/restored-active'
        self.backup = self.root/'browser/checkpoint-year-end'
        self.report.write_text(json.dumps(dict(activeProfile=str(self.active), restores=[dict(backup=str(self.backup))])))
        self.source = self.root/'browser/restored-old'
        self.source.mkdir()
        (self.source/'nested').mkdir()
        (self.source/'nested/data').write_bytes(b'full native store\0' * 1024)
        os.chmod(self.source/'nested/data', 0o640)
        os.utime(self.source/'nested/data', ns=(1234567890000000001, 1234567890000000001))

    def run_archive(self):
        return a.archive(self.source, self.root, self.report)

    def test_hold_refuses_archive_even_with_an_alternate_protection_report(self):
        (self.root/'browser/HOLD.json').write_text('{}')
        alternate=self.root/'alternate';alternate.mkdir();report=alternate/'report.json'
        report.write_text(self.report.read_text())
        with self.assertRaisesRegex(ValueError,'HOLD'):
            a.archive(self.source,self.root,report)
        self.assertTrue(self.source.exists())

    def test_real_extract_roundtrip_preserves_bytes_mode_and_ns(self):
        expected = a.tree(self.source)
        result = self.run_archive()
        self.assertFalse(self.source.exists())
        self.assertTrue(result['sourceCompacted'])
        receipt = json.loads(Path(result['receipt']).read_text())
        self.assertEqual(receipt['entries'], expected)
        destination = self.root/'recovered'
        destination.mkdir()
        restored = a.restore(Path(result['archive']), destination, receipt['entries'])
        self.assertEqual(a.tree(restored), expected)

    def test_active_backup_and_ancestor_rejected(self):
        self.active.mkdir()
        self.backup.mkdir()
        for source in [self.active, self.backup, self.root/'browser']:
            with self.subTest(source=source), self.assertRaises(ValueError):
                a.archive(source, self.root, self.report)
            self.assertTrue(source.exists())

    def test_compact_protection_manifest_preserves_report_and_latest_export(self):
        original = self.report
        protection = json.loads(original.read_text()) | dict(protectedReport=str(original), stages=[dict(year=2028, day=88, revision=451)])
        self.report = original.with_name('archive-protected.json')
        self.report.write_text(json.dumps(protection))
        current = self.root/'browser/inspected-world-2028-day-88-r451-attempt-9.json'
        current.write_text('latest world')
        for source in [original, current]:
            with self.subTest(source=source), self.assertRaises(ValueError):
                a.archive(source, self.root, self.report)
            self.assertTrue(source.exists())
        result = self.run_archive()
        self.assertTrue(result['sourceCompacted'])

    def test_symlink_and_hardlink_rejected(self):
        link = self.source/'link'
        link.symlink_to(self.source/'nested/data')
        with self.assertRaises(ValueError):
            self.run_archive()
        link.unlink()
        os.link(self.source/'nested/data', link)
        with self.assertRaises(ValueError):
            self.run_archive()
        self.assertTrue(self.source.exists())

    def test_open_descriptor_rejected(self):
        with (self.source/'nested/data').open('rb'), self.assertRaises(ValueError):
            self.run_archive()
        self.assertTrue(self.source.exists())

    def test_extract_failure_keeps_original(self):
        expected = a.tree(self.source)
        with patch.object(a, 'restore', side_effect=ValueError('corrupt archive')):
            with self.assertRaises(ValueError):
                self.run_archive()
        self.assertEqual(a.tree(self.source), expected)

    def test_mutation_during_verification_keeps_original(self):
        original = a.restore
        def mutate(*args):
            value = original(*args)
            (self.source/'added').write_text('new write')
            return value
        with patch.object(a, 'restore', side_effect=mutate), self.assertRaises(ValueError):
            self.run_archive()
        self.assertTrue((self.source/'added').exists())

    def test_space_reserve_failure_keeps_original(self):
        class LowSpace:
            free = a.RESERVE
        with patch.object(a.shutil, 'disk_usage', return_value=LowSpace()), self.assertRaises(ValueError):
            self.run_archive()
        self.assertTrue((self.source/'nested/data').exists())


if __name__ == '__main__':
    unittest.main()
