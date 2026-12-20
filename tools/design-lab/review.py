"""Two isolated, counterbalanced image reviews for synthetic Lukis posters."""
import hashlib
import json
import os
from pathlib import Path
import random
import re
import signal
import subprocess
import tempfile

from PIL import Image, ImageDraw, ImageFont


CLI = '/usr/bin/codex'
CHOICES = ('A', 'B', 'tie', 'neither')
RUBRIC = TRAIN_RUBRIC = None  # Set by the experiment before judging.


def _require(condition, message='Malformed visual review'):
    if not condition:
        raise RuntimeError(message)


def _object(fields):
    return {'type': 'object', 'properties': fields, 'required': list(fields),
            'additionalProperties': False}


def _schema(ids):
    row = _object({'id': {'type': 'string', 'enum': ids},
                   'choice': {'type': 'string', 'enum': list(CHOICES)},
                   'reason': {'type': 'string'}})
    return _object({'votes': {'type': 'array', 'items': row}})


def _unique(pairs):
    result = dict(pairs)
    _require(len(result) == len(pairs), 'Duplicate field in visual review')
    return result


def parse_votes(raw_json_text, expected_ids):
    """Validate the complete ballot before it is allowed to affect any score."""
    _require(isinstance(raw_json_text, str) and 0 < len(raw_json_text) < 65536)
    try:
        doc = json.loads(raw_json_text, object_pairs_hook=_unique)
    except (ValueError, RecursionError):
        raise RuntimeError('Invalid visual review JSON') from None
    _require(type(doc) is dict and set(doc) == {'votes'} and type(doc['votes']) is list)
    expected_ids = list(expected_ids)
    _require(len(doc['votes']) == len(expected_ids) == len(set(expected_ids)),
             'Incomplete or duplicate visual review IDs')
    out = {}
    for row in doc['votes']:
        _require(type(row) is dict and set(row) == {'id', 'choice', 'reason'})
        key, choice, reason = row['id'], row['choice'], row['reason']
        _require(type(key) is str and key in expected_ids and key not in out,
                 'Duplicate or unexpected visual review ID')
        _require(choice in CHOICES and type(reason) is str and 0 < len(reason.strip()) <= 350)
        _require(reason.strip().isprintable())
        out[key] = {'choice': choice, 'reason': reason.strip()}
    return out


def _flip(letter):
    _require(letter in ('A', 'B'))
    return 'B' if letter == 'A' else 'A'


def merge_votes(first, second, order):
    """order[id] is the original's letter in pass one. Pass two is reversed."""
    _require(set(first) == set(second) == set(order), 'Mismatched visual ballots')
    def decode(choice, original):
        _require(choice in CHOICES)
        if choice in ('tie', 'neither'):
            return choice
        return 'loss' if choice == original else 'win'
    out = {}
    for key, side in order.items():
        left = decode(first[key]['choice'], side)
        right = decode(second[key]['choice'], _flip(side))
        out[key] = {'verdict': left if left == right else 'split',
                    'reasons': [first[key]['reason'], second[key]['reason']]}
    return out


def _sheets(pairs, order, directory):
    """Six pairs on one contact sheet. Preserve each proof's 240 px phone width."""
    fonts = '/usr/share/fonts/truetype/dejavu/'
    title = ImageFont.truetype(fonts + 'DejaVuSans-Bold.ttf', 15)
    body = ImageFont.truetype(fonts + 'DejaVuSans.ttf', 14)
    paths = []
    for start in range(0, len(pairs), 6):
        tiles = []
        for pair in pairs[start:start+6]:
            key = pair['id']
            sides = ['original', 'proposal'] if order[key] == 'A' else ['proposal', 'original']
            lines = []
            for word in pair['goal'].split():
                _require(body.getlength(word) <= 487, 'Oversized goal word')
                if not lines or body.getlength(lines[-1] + ' ' + word) > 487:
                    lines.append(word)
                else:
                    lines[-1] += ' ' + word
            _require(1 <= len(lines) <= 10, 'Goal will not fit on sheet')
            y = 55 + 18 * len(lines)
            images = []
            for side in sides:
                with Image.open(pair[side]) as src:
                    _require(src.format == 'PNG' and src.width == 240 and 160 <= src.height <= 500,
                             'Expected a 240 px PNG proof')
                    images.append(src.convert('RGB'))
            _require(images[0].size == images[1].size, 'Proof dimensions differ')
            tile = Image.new('RGB', (506, y + images[0].height + 9), '#ffffff')
            d = ImageDraw.Draw(tile)
            d.text((9, 4), key, fill='#123c37', font=title)
            for n, line in enumerate(lines):
                d.text((9, 26 + 18*n), line, fill='#18222b', font=body)
            for i, img in enumerate(images):
                x = 9 + 248*i
                d.text((x + 114, y - 22), 'AB'[i], fill='#18222b', font=title)
                tile.paste(img, (x, y))
            tiles.append(tile)
        rows = [tiles[j:j+2] for j in range(0, len(tiles), 2)]
        heights = [max(t.height for t in row) for row in rows]
        sheet = Image.new('RGB', (1036 if len(tiles) > 1 else 522,
                                sum(heights) + 8*(len(rows)+1)), '#c4cfd1')
        y = 8
        for row, height in zip(rows, heights):
            for i, tile in enumerate(row):
                sheet.paste(tile, (8 + 514*i, y))
            y += height + 8
        # Avoid putting the pass number or orientation in any attachment.
        p = directory / ('proof-%02d.png' % (1+len(paths)))
        sheet.save(p)
        paths.append(p)
    return paths


def _call(args, cwd, prompt, seconds):
    # Only the host's existing subscription login is available. Never inherit provider keys.
    env = {'HOME': os.environ['HOME'], 'PATH': '/usr/local/bin:/usr/bin:/bin',
           'LANG': 'C.UTF-8', 'TERM': 'dumb'}
    proc = subprocess.Popen([CLI, *args], cwd=cwd, env=env, stdin=subprocess.PIPE,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
    try:
        out, err = proc.communicate(prompt.encode('utf-8'), timeout=seconds)
    except subprocess.TimeoutExpired:
        try:
            os.killpg(proc.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass
        proc.communicate()
        raise RuntimeError('Visual review timed out') from None
    if proc.returncode:
        tail = (out[-8192:]+err[-8192:]).lower()
        for terms, message in [
            ((b'usage limit', b'rate limit', b'quota', b'429'), 'Subscription limit reached'),
            ((b'unauthorized', b'401', b'log in', b'authentication'), 'Subscription login unavailable'),
            ((b'unexpected argument', b'invalid value'), 'Incompatible Codex CLI flags'),
            ((b'unsupported', b'not supported'), 'Unsupported review configuration'),
            ((b'connection', b'network', b'connect error'), 'Review connection failed'),
        ]:
            if any(t in tail for t in terms):
                raise RuntimeError(message)
        raise RuntimeError('Codex review exited with status %d' % proc.returncode)
    return out, err


def _judge(pairs, order, rubric):
    _require(bool(rubric), 'A review rubric is required')
    ids = [p['id'] for p in pairs]
    with tempfile.TemporaryDirectory(prefix='lukis-judge-') as tmp:
        directory = Path(tmp)
        sheets = _sheets(pairs, order, directory)
        schema, answer = directory / 'schema.json', directory / 'vote.json'
        schema.write_text(json.dumps(_schema(ids)), encoding='utf-8')
        args = ['exec', '--ignore-user-config', '--skip-git-repo-check', '--ephemeral', '--json',
                '-s', 'read-only', '-c', 'features.shell_tool=false', '-c', 'web_search="disabled"',
                '-c', 'model_reasoning_effort="low"', '-c', 'forced_login_method="chatgpt"',
                '--output-schema', str(schema), '--output-last-message', str(answer)]
        for p in sheets:
            args.extend(['-i', str(p)])
        args.append('-')
        out, _ = _call(args, directory, rubric + '\nIDs in sheet order: ' + ', '.join(ids), 210)
        for line in out.splitlines():
            if line.startswith(b'{'):
                try:
                    event = json.loads(line)
                except ValueError:
                    continue
                kind = (event.get('item') or {}).get('type')
                _require(kind not in ('command_execution','web_search','mcp_tool_call','file_change'),
                         'Unexpected tool activity in visual review')
        _require(answer.is_file() and answer.stat().st_size < 65536, 'No valid ballot returned')
        votes = parse_votes(answer.read_text(encoding='utf-8'), ids)
        return {'ids': ids, 'original': order, 'votes': votes,
                'proofSha256': [hashlib.sha256(p.read_bytes()).hexdigest() for p in sheets]}


def _review(pairs, folder, training):
    if not pairs:
        return {}
    try:
        pairs = list(pairs)
        ids = [p['id'] for p in pairs]
        _require(1 <= len(ids) <= (18 if training else 30) and len(set(ids)) == len(ids)
                 and all(re.fullmatch(r'[A-Za-z0-9_-]{1,32}', key) for key in ids),
                 'Invalid or duplicate review IDs')
        folder = Path(folder)
        folder.mkdir(exist_ok=True, parents=True, mode=0o700)
        out, err = _call(['login', 'status'], folder, '', 15)
        _require(b'logged in using chatgpt' in (out+err).lower(), 'ChatGPT login required')
        rng = random.SystemRandom()
        sides = ['A','B'] * (len(ids)//2) + ([rng.choice('AB')] if len(ids)%2 else [])
        rng.shuffle(sides)
        order = dict(zip(ids, sides))
        rng.shuffle(pairs)
        rubric = TRAIN_RUBRIC if training else RUBRIC
        first = _judge(pairs, order, rubric)
        passes = [first]
        if training:
            filename = 'training-votes.json'
            result = {}
            for key, v in first['votes'].items():
                verdict = v['choice']
                if verdict in ('A', 'B'):
                    verdict = 'loss' if verdict == order[key] else 'win'
                result[key] = {'verdict': verdict, 'reasons': [v['reason']]}
        else:
            filename = 'visual-votes.json'
            second = _judge(list(reversed(pairs)), {k: _flip(v) for k,v in order.items()}, rubric)
            passes.append(second)
            result = merge_votes(first['votes'], second['votes'], order)
        doc = {'version': 1, 'synthetic': True, 'training': training,
               'rubric': rubric, 'passes': passes, 'results': result}
        with tempfile.NamedTemporaryFile('w', dir=folder, encoding='utf-8', delete=False) as f:
            json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
            f.write('\n')
        os.replace(f.name, folder / filename)
        return result
    except RuntimeError:
        raise
    except Exception as exc:
        raise RuntimeError('Visual review failed (%s)' % type(exc).__name__) from None


def train(pairs, folder):
    """One pass over up to 18 training pairs. Never counts as held-out approval."""
    return _review(pairs, folder, training=True)


def run(pairs, folder):
    """Two opposite-order held-out reviews. No partial or simulated approvals."""
    return _review(pairs, folder, training=False)
