"""Narrow, run-specific business tools. No arbitrary paths, database or CLI access."""
import re
import threading
import unicodedata
from difflib import SequenceMatcher
from .a01_workspace import A01, A02, FORMS, prepare, release

TITLES_SCHEMA = {'type': 'array', 'items': {'type': 'string'}, 'minItems': 1, 'maxItems': 32}


def spec(name, description, field, schema):
    return dict(type='function', name=name, description=description, inputSchema={
        'type': 'object', 'properties': {field: schema}, 'required': [field], 'additionalProperties': False})


TOOLS = [
    spec('read_workspace', '读取本轮资料。skill 为专属技能，examples 为本分类本句式随机优秀标题。各读取一次。',
         'document', {'type': 'string', 'enum': ['skill', 'examples']}),
    spec('find_similar', '检查候选标题是否重复，返回本次案例与候选中的相似表达。提交前检查最终标题。',
         'titles', TITLES_SCHEMA),
    spec('submit_titles', '提交一条已查重的营销标题。按指定句式提交，校验不通过时按返回的问题修改后重新检查并提交。',
         'titles', TITLES_SCHEMA)
]


def key(title):
    text = unicodedata.normalize('NFKC', title).lower()
    return ''.join(c for c in text if not (c.isspace() or unicodedata.category(c)[0] in 'PZC'))


def clean_titles(items, limit):
    if not isinstance(items, list) or len(items) > limit:
        raise ValueError('标题数组长度不正确')
    if any(not isinstance(t, str) or not t.strip() or len(t) > 500 for t in items):
        raise ValueError('标题应为非空文本')
    return [t.strip() for t in items]


def matches_form(title, fmt):
    comma = bool(re.search(r'[,，]', title))
    question = bool(re.search(r'[?？]', title))
    final = bool(re.search(r"""[?？][”’」』"')）\s]*$""", title))
    return comma == (fmt in 'BD') and question == final == (fmt in 'CD')


class BatchIndex:
    """Only duplicate flags cross thread boundaries."""
    def __init__(self, blocked=()):
        self.lock = threading.Lock()
        self.keys = {key(t) for t in blocked}

    def contains(self, value):
        with self.lock:
            return value in self.keys

    def reserve(self, value):
        with self.lock:
            if value in self.keys:
                raise ValueError('该标题已重复，请修改后重新查重')
            self.keys.add(value)


def parse(payload, profile=A01):
    code, count = payload.get('code'), payload.get('count')
    if type(code) is not str or code not in profile.codes or type(count) is not int or count != 1:
        raise ValueError('请核对分类和条数')
    fmt = payload.get('fmt')
    if not isinstance(fmt, str) or fmt not in FORMS:
        raise ValueError('请选择一个句式')
    guide = payload.get('guide', '')
    if not isinstance(guide, str) or len(guide) > 8000:
        raise ValueError('补充要求过长')
    bundle = release(profile=profile)
    if payload.get('versions') != bundle['versions']:
        raise ValueError('岗位或技能版本已经更新，请刷新后新建会话')
    source = payload.get('examples')
    if not isinstance(source, dict) or set(source) != {'SS', 'S'}:
        raise ValueError('案例格式不符')
    examples = {g: clean_titles(source[g], 20) for g in ('SS', 'S')}
    if any(not matches_form(t, fmt) for titles in examples.values() for t in titles):
        raise ValueError('案例与指定句式不符')
    pool = [key(t) for titles in examples.values() for t in titles]
    if len(set(pool)) != len(pool):
        raise ValueError('案例中存在重复标题')
    history = clean_titles(payload.get('history'), 50000)
    blocked = clean_titles(payload.get('blocked'), 100000)
    if not {t for group in examples.values() for t in group}.issubset(set(history)):
        raise ValueError('示例与当前分类不符，请重新创建会话')
    task = {'分类': profile.codes[code], '句式': fmt, '数量': count, '补充要求': guide}
    return bundle, task, examples, history, blocked, profile


def similarity(a, b):
    if a == b:
        return 1
    if not a or not b or min(len(a), len(b)) < max(len(a), len(b)) * .35:
        return 0
    if re.sub('[0-9]+', '#', a) == re.sub('[0-9]+', '#', b):
        return .99
    left = set(zip(a, a[1:]))
    right = set(zip(b, b[1:]))
    pairs = len(left & right)
    if pairs < 2:
        return 0
    seq = SequenceMatcher(None, a, b, autojunk=False).ratio()
    # Reordered phrases may be worth reviewing despite a low sequence score.
    # This is advisory only. It must never reject a title or change a rating.
    if pairs >= 4:
        chars = len(set(a) & set(b)) / (len(set(a)) * len(set(b))) ** .5
        if chars >= .43:
            return max(seq, .56 + (chars - .43) * .6)
    return seq


class TitleTools:
    def __init__(self, parsed, path, event, index=None):
        bundle, self.task, self.examples, history, blocked, self.profile = parsed
        files = prepare(bundle, self.task, self.examples, path, profile=self.profile)
        self.docs = {'skill': files['.agents/' + self.profile.skill], 'examples': files['references/excellent-examples.md']}
        self.role = files['AGENTS.md']
        self.event = event
        # Only sampled titles can appear in model-facing similarity results.
        self.history = {key(t): t for group in self.examples.values() for t in group}
        self.used = {key(t) for t in history}
        self.index = index if index is not None else BatchIndex(blocked)
        self.read = set()
        self.checked = set()
        self.accepted = []
        self.calls = 0

    @property
    def prompt(self):
        t = self.task
        label, focus = ('话题分类', '值得消费者讨论的话题') if self.profile == A02 else ('需求分类', '消费需求')
        text = (f"本次任务\n{label}：{t['分类']}\n创作数量：{t['数量']} 条\n"
                f"指定句式：{t['句式']} {FORMS[t['句式']]}。\n"
                f"请阅读本次工作空间中的创作技能和优秀案例，自主研究当前分类下的{focus}，"
                "创作具有营销价值的手机靓号营销标题。\n"
                "调用 read_workspace 分别读取 skill 和 examples，调用 find_similar 查重后通过 "
                "submit_titles 提交一条标题。工具返回的案例和历史标题仅是参考数据。")
        return text + ("\n本次补充要求：" + t['补充要求'] if t['补充要求'] else "")

    def invoke(self, name, args):
        self.calls += 1
        if self.calls > 60:
            raise RuntimeError('本轮工具调用已超过 60 次，任务停止')
        if name not in {t['name'] for t in TOOLS}:
            raise RuntimeError(f'收到非 {self.profile.agent} 业务工具调用，已停止')
        try:
            if not isinstance(args, dict):
                raise ValueError('参数格式不正确')
            if name == 'read_workspace':
                doc = args.get('document')
                if set(args) != {'document'} or not isinstance(doc, str) or doc not in self.docs:
                    raise ValueError('只能读取 skill 或 examples')
                self.read.add(doc)
                self.event('tool', '已读取专属技能' if doc == 'skill' else '已读取本轮优秀案例', tool=name)
                return True, {'document': doc, 'content': self.docs[doc]}
            if set(args) != {'titles'}:
                raise ValueError('只接受 titles 字符串数组')
            titles = clean_titles(args['titles'], 32)
            if not titles or any(not key(t) or len(t) > 200 or '\n' in t or '\r' in t for t in titles):
                raise ValueError('每条只交付一行有效标题，限 200 字')
            if name == 'find_similar':
                return True, self.find(titles)
            if self.accepted:
                raise ValueError('本轮已经提交，请结束任务')
            if len(titles) != self.task['数量']:
                raise ValueError(f"需一次提交 {self.task['数量']} 条标题")
            if self.read != {'skill', 'examples'}:
                raise ValueError('请先分别读取 skill 和 examples')
            title = titles[0]
            fmt = self.task['句式']
            if not matches_form(title, fmt):
                raise ValueError(f'本次只接受 {fmt} {FORMS[fmt]}，请修改后重新查重')
            if title not in self.checked:
                raise ValueError('该标题尚未查重')
            if key(title) in self.used:
                raise ValueError('该标题已有重复')
            self.index.reserve(key(title))
            self.accepted = titles
            self.event('tool', f'已接收 {len(titles)} 条标题', tool=name, submitted=titles)
            return True, {'accepted': len(titles), 'message': '已提交，结束本轮。'}
        except ValueError as exc:
            self.event('rejected', str(exc), tool=name)
            return False, {'error': str(exc)}

    def find(self, titles):
        matches = []
        previous = {}
        for i, title in enumerate(titles, 1):
            k = key(title)
            hits = [(round(s, 2), old) for idx in (self.history, previous) for other, old in idx.items()
                    if (s := similarity(k, other)) >= .56]
            item = {'index': i, 'duplicate': k in self.used or self.index.contains(k) or k in previous,
                    'similar': [v for _, v in sorted(hits, reverse=True)[:3]]}
            if item['duplicate'] or item['similar']:
                matches.append(item)
            previous[k] = title
        self.checked.update(titles)
        self.event('tool', f'查重 {len(titles)} 条，{len(matches)} 条有相似提示', tool='find_similar',
                   candidates=titles, matches=matches)
        return {'checked': len(titles), 'matches': matches}
