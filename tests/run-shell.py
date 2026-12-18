#!/usr/bin/env python3
"""Exercise a packaged extension without sharing session data or sockets."""
import os
from pathlib import Path
import re
import subprocess
import tempfile

root = Path(__file__).resolve().parent.parent
bundle = root / "dist/spotifast-controller@asensionacher.shell-extension.zip"
with tempfile.TemporaryDirectory(prefix="spotifast-shell-test-") as runtime, \
        tempfile.TemporaryFile(mode="w+") as log:
    env = dict(os.environ, XDG_RUNTIME_DIR=runtime, GIO_USE_VFS="local",
               LIBGL_ALWAYS_SOFTWARE="1", WAYLAND_DISPLAY="gnome-shell-test-display")
    env.pop("DISPLAY", None)
    result = subprocess.run(
        ["timeout", "--kill-after=5", "60", "dbus-run-session", "--",
         "gnome-shell-test-tool", "--headless",
         "--disable-animations", f"--extension={bundle}", str(root / "tests/shell.js")],
        cwd=root, env=env, text=True, stdout=log, stderr=subprocess.STDOUT)
    log.seek(0)
    output = log.read()
    # The portal's FUSE mount can briefly outlive its private session bus.
    subprocess.run(["fusermount3", "-uz", f"{runtime}/doc"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    if result.returncode or re.search(r"JS ERROR|Gjs-CRITICAL|St-WARNING", output):
        print(output)
        raise SystemExit(result.returncode or 1)
    for line in output.splitlines():
        if line.startswith("PASS:"):
            print(line)
