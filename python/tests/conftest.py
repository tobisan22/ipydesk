"""pytest 共通設定。

コンソールの無い環境（CI、パイプにリダイレクトされた実行）では、
IPython が作る prompt_toolkit の Windows 出力が NoConsoleScreenBufferError で
落ちる。標準出力が端末でないときだけ、prompt_toolkit にダミー入出力を使わせる。
本物のコンソールで実行したときの挙動は変えない。
"""
import sys

import pytest


@pytest.fixture(autouse=True)
def _prompt_toolkit_without_console():
    if sys.stdout is not None and sys.stdout.isatty():
        yield
        return
    from prompt_toolkit.application import create_app_session
    from prompt_toolkit.input import create_pipe_input
    from prompt_toolkit.output import DummyOutput

    with create_pipe_input() as inp:
        with create_app_session(input=inp, output=DummyOutput()):
            yield
