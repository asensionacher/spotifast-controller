#!/usr/bin/env python3
"""Run integration tests with private D-Bus and temporary user data."""
import os
from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parent.parent
with tempfile.TemporaryDirectory(prefix="spotifast-controller-test-") as directory:
    env = dict(os.environ, XDG_CONFIG_HOME=f"{directory}/config",
               XDG_CACHE_HOME=f"{directory}/cache", XDG_DATA_HOME=f"{directory}/data",
               GSETTINGS_BACKEND="memory", GIO_USE_VFS="local")
    for script in ("core.js", "mpris.js"):
        subprocess.run(["dbus-run-session", "--", "gjs", "-m",
                        str(root / "tests" / script)], env=env, cwd=root,
                       check=True, timeout=40)
