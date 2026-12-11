"""起動時処理とユーザーの IPython プロファイルの回帰テスト（0.0.6）

- プロファイルの startup ファイル・exec_lines は 1 回だけ実行される
  （以前は ipdb が import 時に使い捨ての IPython アプリを作り、2 回実行されていた）
- プロファイルの exec_lines / extensions は ipydesk の設定で消されず、ipydesk の起動行より先に動く
"""

import os
import subprocess
import sys
from pathlib import Path

PKG = Path(__file__).resolve().parents[1]

# 子プロセスの ipydesk は、デバッガ（IPython の TerminalPdb）が prompt_toolkit の画面を作る。
# 標準出力がパイプだと Windows ではコンソール画面が無く NoConsoleScreenBufferError で落ちるので、
# 出力だけダミーに差し替えてから `python -m ipydesk` と同じ入口を動かす。
# 入力は差し替えない（このテストは標準入力から IPython に行を送る）。
RUN_IPYDESK = (
    "import runpy\n"
    "from prompt_toolkit.application import create_app_session\n"
    "from prompt_toolkit.output import DummyOutput\n"
    "with create_app_session(output=DummyOutput()):\n"
    "    runpy.run_module('ipydesk', run_name='__main__', alter_sys=True)\n"
)


def test_profile_runs_once_and_is_kept(tmp_path):
    ipdir = tmp_path / "ipython"
    (ipdir / "profile_default" / "startup").mkdir(parents=True)
    (ipdir / "profile_default" / "startup" / "00-test.py").write_text(
        'print("MARK-STARTUP")\n', encoding="utf-8")
    (ipdir / "profile_default" / "ipython_config.py").write_text(
        'c.InteractiveShellApp.exec_lines = ["print(\\"MARK-EXEC\\")"]\n'
        'c.InteractiveShellApp.extensions = ["storemagic"]\n',
        encoding="utf-8")
    script = tmp_path / "s.py"
    script.write_text('print("MARK-SCRIPT")\n', encoding="utf-8")
    env = {**os.environ, "IPYTHONDIR": str(ipdir), "IPYDESK_MPL": "none",
           "PYTHONPATH": str(PKG),
           # 子プロセスの出力を UTF-8 に固定する（既定はロケール依存で、cp932 で読むと落ちる）
           "PYTHONIOENCODING": "utf-8"}
    env.pop("IPYDESK_SESSION_DIR", None)
    out = subprocess.run(
        [sys.executable, "-c", RUN_IPYDESK, str(script)],
        input="print('EXT', sorted(get_ipython().extension_manager.loaded))\nexit\n",
        capture_output=True, text=True, encoding="utf-8", errors="replace", env=env, cwd=tmp_path, timeout=120,
    ).stdout
    assert out.count("MARK-STARTUP") == 1
    assert out.count("MARK-EXEC") == 1
    assert out.index("MARK-EXEC") < out.index("MARK-SCRIPT"), "プロファイルの行が先"
    assert "'ipydesk.core'" in out and "storemagic'" in out
