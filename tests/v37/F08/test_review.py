"""Focused negative controls. All mutations are in memory."""
import copy
import unittest
from unittest.mock import patch

import review


class Acceptance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.expected = review.snapshot()

    def test_no_release_by_default(self):
        report = review.read_json(review.OUT/'review.json')
        review.verify(report, self.expected)
        self.assertEqual((len(report['tasks']), len(report['checks'])), (87, 41))
        self.assertEqual(report['release'], 'BLOCKED')
        self.assertEqual(len(report['capabilities']), 8)
        for item in report['capabilities'].values():
            self.assertEqual(item['release'], 'BLOCKED')

    def test_graph_drift(self):
        tasks = copy.deepcopy(self.expected['tasks'])
        tasks['F08']['checks'] = ['V09']
        with self.assertRaisesRegex(ValueError, 'inverse'):
            review.validate_edges(tasks, self.expected['checks'])

    def test_fabricated_release(self):
        for key, field, value in [('V09', 'verdict', 'PASS'), ('KB06', 'release', 'PASS'),
                                  ('V10', 'humanReview', 'PASS'), ('V05', 'evidence', [])]:
            changed = copy.deepcopy(self.expected)
            changed['checks'][key][field] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                review.verify(changed, self.expected)

    def reject(self, path, change, reason):
        read = review.read_json

        def fake(name):
            record = read(name)
            if name == review.EV + path + '.json':
                change(record)
            return record

        with patch.object(review, 'read_json', side_effect=fake), self.assertRaisesRegex(ValueError, reason):
            review.validate_records()

    def test_missing_gate(self):
        self.reject('F05/release', lambda x: x['gates'].pop(), 'F05 gate')

    def test_unauthorized_character(self):
        self.reject('L12/results', lambda x: x.update(releaseAuthorized=True), 'L12 authorization')

    def test_withdrawal_missing_job(self):
        self.reject('K12/recheck', lambda x: x['loss'].pop('alpha'), 'K12 withdrawal')

    def test_cannot_overwrite_red(self):
        self.reject('K12/proof', lambda x: x.update(blocked=[]), 'K12 initial')

    def test_stale_write(self):
        self.reject('K12/recheck', lambda x: x['editor']['correction'].update(stale='OK'), 'K12 correction')

    def test_duplicate_job(self):
        self.reject('E08/report', lambda x: x['rounds'][1].update(duplicates=1), 'E08 recovery')

    def test_nonempty_billing_retry(self):
        read = review.Path.read_text

        def corrupt(path, *args, **kwargs):
            return read(path, *args, **kwargs).replace('replay=[]', 'replay=[8 bytes]')

        with patch.object(review.Path, 'read_text', corrupt), self.assertRaisesRegex(ValueError, 'billing'):
            review.validate_records()

    def test_rollback_data_loss(self):
        self.reject('R06/summary', lambda x: x['rollback'].update(files=27), 'R06 recovery')

    def test_missing_recording(self):
        self.reject('MX09/decode', lambda x: x['frames'].pop(), 'MX09 readback')
