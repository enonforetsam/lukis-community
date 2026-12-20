"""Reduce ballots to bounded settings. No text from a reviewer can enter the design guide."""
import copy
import json
from collections import Counter
from pathlib import Path

STYLES = ('swiss', 'editorial', 'gig', 'playful', 'minimal', 'deco')
AXES = ('layout', 'type', 'colour', 'space', 'hierarchy')
VOTES = {'win', 'loss', 'tie', 'neither', 'split'}


def eligible(train, test):
    if set(train) - (VOTES - {'split'}) or set(test) - VOTES:
        raise ValueError('Unknown vote')
    if sum(train.values()) != 3 or sum(test.values()) != 5:
        raise ValueError('Incomplete experiment')
    return (train.get('win', 0) >= 2 and test.get('win', 0) >= 4 and
            not test.get('loss') and not test.get('neither'))


def score(folder, date, knowledge):
    def load(file):
        return json.loads((Path(folder) / file).read_text(encoding='utf8'))
    rows = load('rows.json')
    result = copy.deepcopy(knowledge)
    groups = {}
    if set(result['styles']) != set(STYLES) or result['version'] != 1:
        raise ValueError('Unknown catalogue')
    if len(rows) != 48 or len({r['id'] for r in rows}) != 48:
        raise ValueError('Incomplete batch')
    train = {r['family'] for r in rows if r['split'] == 'train'}
    test = {r['family'] for r in rows if r['split'] == 'test'}
    if train & test:
        raise ValueError('Training and evaluation campaigns must stay separate')
    for split, filename in [('train', 'training-votes.json'), ('test', 'visual-votes.json')]:
        votes = load(filename)['results']
        batch = [r for r in rows if r['split'] == split]
        if {r['id'] for r in batch} != set(votes):
            raise ValueError('Ballot IDs do not match')
        for r in batch:
            vote = votes[r['id']]
            r['verdict'], r['reasons'] = vote['verdict'], vote['reasons']
    for style in STYLES:
        subset = [r for r in rows if r['style'] == style]
        axis = subset[0]['axis']
        if axis not in AXES:
            raise ValueError('Unknown attribute')
        current = result['styles'][style]['tuning']
        if set(current) != set(AXES) or any(type(n) is not int or n not in (0, 1) for n in current.values()):
            raise ValueError('Unsupported tuning')
        proposal = {**current, axis: 1 - current[axis]}
        for r in subset:
            if r['tuning'] != [current, proposal] or r['axis'] != axis:
                raise ValueError('Unexpected treatment')
            if len(r['cases']) != 2 or any(c['checks'] for c in r['cases']):
                raise ValueError('Failed proof')
        counts = {split: dict(Counter(r['verdict'] for r in subset if r['split'] == split))
                  for split in ('train', 'test')}
        accepted = eligible(**counts)
        groups[style] = dict(axis=axis, before=current[axis], proposed=proposal[axis],
                             accepted=accepted, **counts)
        if accepted:
            result['styles'][style]['tuning'] = proposal
    return result, dict(date=date, styles=groups, rows=rows)


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path)
    parser.add_argument('date')
    parser.add_argument('--knowledge', type=Path, default=Path('tools/design-knowledge.json'))
    args = parser.parse_args()
    new, summary = score(args.folder, args.date, json.loads(args.knowledge.read_text()))
    for name, data in [('design-knowledge.json', new), ('results.json', {k: summary[k] for k in ('date', 'styles')})]:
        (args.folder / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')
