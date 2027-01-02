# V6 · Additional checks in Python programs

English · [Bahasa Indonesia](v6-python-integration.md)

> Translation of the checksum-locked protocol record v6-python-integration.md; the Indonesian original is authoritative.

## Purpose and decision time

These checks were composed after the main V6 protocol was frozen and before seeing the study scores. The results are reported separately. This procedure does not give feedback to the model, repeat inference, change answers or overwrite official scores. The additional checking time is outside the live measurement.

[Lin et al.](https://doi.org/10.1145/3135932.3135941) introduced QuixBugs to test cross-language code repair. [Ye et al.](https://doi.org/10.1016/j.jss.2020.110825) found that a patch passing one test suite can be wrong in general. The [main tasks](v6-py.en.md) assess local numerical operations. Here the question is whether the proposed operation produces correct output when used repeatedly inside the four Python functions that are the task sources.

## Execution flow

1. The [driver](../../scripts/v6_python.py) checks the SHA-256 of each Python file and license against fixed values from QuixBugs revision `4257f44b0ff1181dedaedee6a447e133219fcebf`. If there is a difference, the check stops. The original files are not overwritten.
2. Before reading answers, the driver replaces one known location in each trusted program with a call to the fixed function `step`. Only verified source with those constant changes is loaded as Python code. Each case gets a new context, budget and wrapper function. No answer text is pasted into the program.
3. For each JSON line, the driver accepts only two fields, `task` and `answer`. The Python function inputs, change location and call limits have been fixed separately. The answer does not determine the file name, dependency, command or test arguments.
4. The answer is checked as arithmetic text. The [Python 3.12 AST](https://docs.python.org/3.12/library/ast.html#ast.parse) parser produces a data structure. The interpreter reads a limited tree containing decimal integers, x, y, unary sign, five arithmetic operations and allowed Math functions. Only functions listed explicitly can be used. The remainder operator uses [math.fmod](https://docs.python.org/3.12/library/math.html#math.fmod) so its sign follows the dividend as in [JavaScript](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Remainder). There is no dynamic evaluation of the answer.
5. Each task has eight full-function cases, outside the transition assessment cases. Stop at the first failure. The JSON output contains `pass`, the number of cases that ran `tests` and the first reason `reason`. Text that fails to parse gets zero cases and fails. All final answers for the four Python tasks can be checked, including those that fail the main assessment.

| Task | Cases and independent comparator | Limit per case |
|---|---|---|
| py-search | The index from the search result is compared with linear search on a sorted array without duplicates | The new lower bound must be an integer that moves forward without passing the end. Maximum 16 calls |
| py-lis | Enumerate all subsequences then pick the largest increasing length | Maximum 16 calls. The record must not exceed the length available in the table so no index without a value appears |
| py-root | The final result is compared with the standard root within tolerance for positive input | Nonnegative residual and maximum 48 calls so a process that fails to reach tolerance stops |
| py-pack | Enumerate subsets of items that fit and compute the best total value | Only 0 and 1 are accepted. Maximum 128 calls |

For all cases, line length is limited to 8,192 bytes. Expressions are limited to 192 characters, 96 AST nodes, depth 24, eight arguments on min or max, and intermediate values with magnitude at most one trillion. The interpreter rejects non-finite results and division by zero. Some constructs legal in JavaScript can be rejected by these limits. Failure can come from arithmetic representation, the transition contract, the step budget or a result mismatch. The original programs have been reviewed and pinned with hashes. These safeguards do not give permission to run free Python programs from the model.

## Reproduction and limits of interpretation

Run `pixi run --locked python -B -m unittest discover -s tests -p test_v6_python.py -v` from the project root. The [tests](../../tests/test_v6_python.py) check that the four initial expressions fail and the four reference expressions pass on all 32 cases. Additional tests check source manipulation, expression limits, index errors, termination, negative number cases and rejection of input outside the contract. The standalone path uses `pixi run --locked python -I scripts/v6_python.py` with JSONL through standard input.

Full-function cases can call numerical transitions that also appear in the main study. Success on eight inputs does not guarantee correctness over the whole domain. Two test groups can differ in results because of inputs, interpreter restrictions, or because a wrong transition does not change the final output. This is an instrumented Python function integration test, without automatic bug localization or free changes in the repository. The results do not represent an official QuixBugs score.
