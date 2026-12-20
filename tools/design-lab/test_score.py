import unittest
from score import eligible


class Gates(unittest.TestCase):
    def test_meaningful_wins(self):
        self.assertTrue(eligible({'win': 2, 'loss': 1}, {'win': 4, 'tie': 1}))
        self.assertTrue(eligible({'win': 3}, {'win': 5}))

    def test_fail_closed(self):
        self.assertFalse(eligible({'tie': 2, 'win': 1}, {'win': 5}))
        for votes in [{'win': 4, 'neither': 1}, {'win': 4, 'loss': 1}, {'win': 3, 'split': 2}]:
            self.assertFalse(eligible({'win': 3}, votes))
        with self.assertRaises(ValueError):
            eligible({'win': 2}, {'win': 5})
        with self.assertRaises(ValueError):
            eligible({'win': 3}, {'win': 4, 'pending': 1})


    def test_only_the_approved_setting_can_enter_the_guide(self):
        from score import score, STYLES, AXES
        from pathlib import Path
        from tempfile import TemporaryDirectory
        import json
        catalogue = json.loads((Path(__file__).parent.parent/'design-knowledge.json').read_text())
        rows, train, test = [], {}, {}
        for i, name in enumerate(STYLES):
            base = catalogue['styles'][name]['tuning']
            axis = AXES[i % 5]
            for j in range(8):
                key = f'{name}-{j}'
                batch = train if j < 3 else test
                batch[key] = dict(verdict='win' if i == 0 else 'tie', reasons=['private mock reason'])
                rows.append(dict(id=key, family=key, style=name, axis=axis,
                                 split='train' if j < 3 else 'test',
                                 tuning=[base, {**base, axis: 1-base[axis]}],
                                 cases=[{'checks': []}, {'checks': []}]))
        with TemporaryDirectory() as tmp:
            d = Path(tmp)
            (d/'rows.json').write_text(json.dumps(rows))
            (d/'training-votes.json').write_text(json.dumps({'results':train}))
            (d/'visual-votes.json').write_text(json.dumps({'results':test}))
            output, summary = score(d, '2026-12-20', catalogue)
            self.assertEqual([k for k, v in summary['styles'].items() if v['accepted']], ['swiss'])
            self.assertNotIn('private mock reason',json.dumps(output))
            catalogue['styles']['swiss']['tuning']['layout'] ^= 1
            self.assertEqual(output, catalogue)
            rows[-1]['cases'][1]['checks'] = ['clipped']
            (d/'rows.json').write_text(json.dumps(rows))
            with self.assertRaises(ValueError):
                score(d, '2026-12-20', catalogue)


if __name__ == '__main__':
    unittest.main()
