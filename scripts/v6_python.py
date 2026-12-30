"""Secondary Python integration check. Answers are data for a numeric interpreter only."""
import ast
import collections
from hashlib import sha256
import json
import math
import operator
from pathlib import Path
import re
import sys
from types import FunctionType


ROOT = Path(__file__).resolve().parents[1] / "data" / "v6" / "py"
LICENSE = "3bb03003929be645f6557a66fcb9820f527df7ce2b51b491405d233cb191d517"
# These are the only trusted source transformations. The hook text is constant.
SITES = {
    "py-search": ("find_in_sorted", "b640b4bcb1b2c0f7875de8f13df191f4e61ddf7e6fbdcfc42d477ec60885d3c7",
                  "return binsearch(mid, end)", "return binsearch(step(mid, end), end)"),
    "py-lis": ("lis", "fe9e751f62674299be95f5026c30c778ec331eb449caaa9a13f6b2908e44a016",
               "longest = length + 1", "longest = step(longest, length)"),
    "py-root": ("sqrt", "e3623a160e6ada452b36ce0bd2370fc031943e2c1ae93aae5f0c82865e083ebf",
                "while abs(x - approx) > epsilon:", "while step(x, approx) > epsilon:"),
    "py-pack": ("knapsack", "ce8ab048641f73e89cf0f196237a0c13d1e78025f6c44f4e92e4fd834f10123b",
                "if weight < j:", "if step(weight, j):"),
}


class Rejected(Exception):
    """A bounded, non-sensitive reason code can be returned for a bad answer."""


BINARY = {ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
          ast.Div: operator.truediv, ast.Mod: math.fmod}
UNARY = {ast.UAdd: operator.pos, ast.USub: operator.neg}
FUNCTIONS = {"abs": abs, "floor": math.floor, "ceil": math.ceil, "min": min, "max": max}
ALLOWED = re.compile(r"(?:Math\.(?:abs|floor|ceil|min|max)\b|[xy0-9 \t(),+*/%-])+")


def bounded(value):
    if not math.isfinite(value) or abs(value) > 10**12:
        raise Rejected("arithmetic")
    return float(value)


def parse(text):
    """Build a data-only tree. Never compile or execute model-originated code."""
    text = text.strip(" \t\r\n")
    if (not 1 <= len(text) <= 192 or not ALLOWED.fullmatch(text)
            or any(token in text for token in ("//", "/*", "**", "++", "--"))):
        raise Rejected("expression")
    try:
        root = ast.parse(text, mode="eval").body
    except (SyntaxError, ValueError, RecursionError):
        raise Rejected("expression") from None
    if sum(1 for _ in ast.walk(root)) > 96:
        raise Rejected("expression")

    def visit(node, depth=0):
        if depth > 24:
            raise Rejected("expression")
        if isinstance(node, ast.Name) and node.id in ("x", "y"):
            return node.id
        if (isinstance(node, ast.Constant) and type(node.value) is int
                and re.fullmatch(r"0|[1-9][0-9]*", ast.get_source_segment(text, node))):
            return bounded(node.value)
        if isinstance(node, ast.UnaryOp) and type(node.op) in UNARY:
            return UNARY[type(node.op)], (visit(node.operand, depth+1),)
        if isinstance(node, ast.BinOp) and type(node.op) in BINARY:
            return BINARY[type(node.op)], (visit(node.left, depth+1), visit(node.right, depth+1))
        if (isinstance(node, ast.Call) and not node.keywords and isinstance(node.func, ast.Attribute)
                and isinstance(node.func.value, ast.Name) and node.func.value.id == "Math"
                and node.func.attr in FUNCTIONS):
            name = node.func.attr
            size = len(node.args)
            if not (1 <= size <= 8 if name in ("min", "max") else size == 1):
                raise Rejected("expression")
            args = tuple(visit(arg, depth+1) for arg in node.args)
            if size == 1 and name in ("min", "max"):
                return args[0]
            return FUNCTIONS[name], args
        raise Rejected("expression")

    return visit(root)


def calculate(tree, x, y):
    if isinstance(tree, float):
        return tree
    if isinstance(tree, str):
        return bounded(x if tree == "x" else y)
    op, args = tree
    try:
        return bounded(op(*(calculate(arg, x, y) for arg in args)))
    except (ArithmeticError, ValueError):
        raise Rejected("arithmetic") from None


class Step:
    def __init__(self, task, tree):
        self.task = task
        self.tree = tree
        self.remaining = {"py-search": 16, "py-lis": 16, "py-root": 48, "py-pack": 128}[task]

    def __call__(self, x, y):
        if self.remaining <= 0:
            raise Rejected("budget")
        self.remaining -= 1
        value = calculate(self.tree, x, y)
        if self.task == "py-root" and value >= 0:
            return value
        if self.task == "py-search" and value.is_integer() and x < value <= y:
            return int(value)
        if self.task == "py-lis" and value.is_integer() and 1 <= value <= max(x, y+1):
            return int(value)
        if self.task == "py-pack" and value in (0, 1):
            return bool(value)
        raise Rejected("contract")


def verified(path, expected):
    data = path.read_bytes()
    if sha256(data).hexdigest() != expected:
        raise ValueError("Unverified QuixBugs fixture")
    return data.decode("utf8")


def sources(directory=ROOT):
    verified(directory / "LICENSE", LICENSE)
    programs = {}
    for task, (name, digest, original, replacement) in SITES.items():
        text = verified(directory / (name + ".py"), digest)
        if text.count(original) != 1:
            raise ValueError("Ambiguous patch site")
        # Only the SHA-256 checked source and a literal hook reach exec. The
        # model answer isn't read until every trusted program has been loaded.
        namespace = {"__builtins__": {}}
        exec(text.replace(original, replacement, 1), namespace)
        programs[task] = namespace[name].__code__
    return programs


def trusted_import(name, _globals, _locals, fromlist, level):
    if (name, fromlist, level) != ("collections", ("defaultdict",), 0):
        raise ValueError("Unexpected trusted import")
    return collections


def run_fixture(programs, task, tree, args):
    # Each new fixture has a clean counter. Only trusted functions can access
    # this namespace, and the interpreter accepts only numeric arguments.
    builtins = {"max": max, "len": len, "range": range, "enumerate": enumerate, "int": int,
                "__import__": trusted_import}
    namespace = {"__builtins__": builtins, "step": Step(task, tree)}
    return FunctionType(programs[task], namespace)(*args)


# Cases use full function inputs. Reference outputs are computed independently of
# the published implementations or candidate expressions.
def cases(task):
    if task == "py-search":
        for array, key in [([6], 9), ([], 2), ([1, 4], 4), ([-9, -4, -3, 8], -3),
                           ([2, 7, 11, 12], 9), ([1, 4, 8], 0), ([1, 4, 8], 8),
                           ([-3, -1, 0, 5, 12, 27, 31], 27)]:
            yield (array, key), array.index(key) if key in array else -1
    elif task == "py-lis":
        for array in [[2, 4, -1], [8], [4, 3, 2, 1], [-6, -5, 1, 7], [1, 7, 4, 8, 2],
                      [10, 3, 8, 16, 2, 4], [12, -1, -4, 11, 13, 10, 14], [6, 8, 1, 2, 3, 4]]:
            subsequences = [[v for j, v in enumerate(array) if mask & (1 << j)]
                            for mask in range(1 << len(array))]
            yield (array,), max(len(seq) for seq in subsequences if seq == sorted(seq))
    elif task == "py-root":
        for x, eps in [(3, .001), (1.25, .01), (7.5, .0001), (4, .01), (27, .001),
                       (121, .01), (196, .0001), (625, .001)]:
            yield (x, eps), math.sqrt(x)
    elif task == "py-pack":
        for capacity, items in [
                (7, [(7, 5)]), (3, [(5, 6)]), (2, [(1, 2), (1, 8)]), (10, [(3, 4), (8, 2)]),
                (6, [(3, 7), (2, 10), (4, 12)]), (9, [(2, 3), (8, 9), (5, 11), (2, 7)]),
                (5, [(6, 12), (4, 9), (5, 8)]), (17, [(9, 5), (8, 7), (3, 1), (4, 8)])]:
            subsets = [[v for j, v in enumerate(items) if mask & (1 << j)]
                       for mask in range(1 << len(items))]
            yield (capacity, items), max(sum(v for _, v in subset) for subset in subsets
                                         if sum(w for w, _ in subset) <= capacity)


def assess(programs, entry):
    tests = 0
    try:
        if (type(entry) is not dict or set(entry) != {"task", "answer"}
                or type(entry["task"]) is not str or entry["task"] not in SITES
                or type(entry["answer"]) is not str):
            raise Rejected("request")
        task = entry["task"]
        tree = parse(entry["answer"])
        for tests, (args, expected) in enumerate(cases(task), 1):
            actual = run_fixture(programs, task, tree, args)
            tolerance = args[1] if task == "py-root" else 0
            if abs(actual - expected) > tolerance:
                raise Rejected("result")
        if tests != 8:
            raise ValueError("Missing integration cases")
    except Rejected as error:
        return {"pass": False, "tests": tests, "reason": str(error)}
    return {"pass": True, "tests": tests, "reason": None}


def unique(pairs):
    data = dict(pairs)
    if len(pairs) != len(data):
        raise ValueError("Duplicate keys")
    return data


def main():
    programs = sources()
    stream = sys.stdin.buffer
    while line := stream.readline(8193):
        try:
            if len(line) > 8192:
                while line and not line.endswith(b"\n"):
                    line = stream.readline(8193)
                raise ValueError("Excess input")
            entry = json.loads(line.decode("utf8"), object_pairs_hook=unique)
        except (ValueError, RecursionError):
            entry = None
        print(json.dumps(assess(programs, entry)), flush=True)


if __name__ == "__main__":
    main()
