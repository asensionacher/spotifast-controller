# Spotifast Controller

An extension for **GNOME Shell 50**, adapted from
[Spotify Controller by NarkAgni](https://github.com/NarkAgni/spotify-controller)
to control [Spotifast](https://github.com/crmne/spotifast) exclusively.
It preserves the original extension's popup player, ambient backgrounds,
and customization options.

## Features

- Playback controls in the panel and popup: previous, play/pause, next,
  shuffle, and repeat.
- Track title, artist, album, cover art, and an animated seekable progress bar.
- Volume control by scrolling over the panel indicator.
- Synchronized lyrics from LRCLIB when you click the cover art.
- Local favorites and playlists: create, rename, delete, search, and play.
- Configurable panel position, buttons, typography, colors, spacing,
  and spinning cover art.
- Automatic detection when Spotifast starts, exits, or restarts.

Controls use `org.mpris.MediaPlayer2.spotifast` on the session D-Bus.
The extension does not use the official client, `playerctl`, a local HTTP API,
or a Spotify token. The `spotify:` URIs identify tracks but are sent directly
to **Spotifast**, not to the system's default URI handler.

## Requirements

GNOME Shell 50, GJS, GLib/Gio, libsoup 3, and GdkPixbuf (usually included with
GNOME). Compiling the settings requires `glib-compile-schemas`, provided by
`libglib2.0-bin` on Debian/Ubuntu or `glib2` on Fedora/Arch.

Spotifast must be running and expose its MPRIS interface. To check:

```sh
gdbus introspect --session \
  --dest org.mpris.MediaPlayer2.spotifast \
  --object-path /org/mpris/MediaPlayer2
```

The extension hides when Spotifast is neither playing nor paused.
Actions depend on the capabilities reported by the client; seeking is
disabled when the client does not support it.

## Installation

From this directory:

```sh
make install
```

**Log out of GNOME and log back in** so Shell discovers the extension.
Then run:

```sh
gnome-extensions enable spotifast-controller@asensionacher
gnome-extensions prefs spotifast-controller@asensionacher
```

To build an installable package:

```sh
make pack
gnome-extensions install --force \
  dist/spotifast-controller@asensionacher.shell-extension.zip
```

The package declares support for GNOME 50. Later versions must be tested and
explicitly added to `shell-version` in `metadata.json`: GNOME does not support
an open-ended version range such as "50+".

## Usage and data

Click the panel title to open the player, and scroll to adjust the volume.
Click the cover art for lyrics, the heart to save a favorite (right-click
to open favorites), and `+` to manage playlists.
Mouse button actions can be reassigned in the preferences.

Playlists and favorites are **local to this extension**; they do not sync
with your Spotify library or Spotifast playlists. Local playlist queues are
managed while the extension is active; changing tracks manually in Spotifast
leaves the local queue.

Settings use `org.gnome.shell.extensions.spotifast-controller`.
Playlists are stored in
`$XDG_CONFIG_HOME/spotifast-controller@asensionacher/`
(default: `~/.config/spotifast-controller@asensionacher/`), and cover art is
stored in `$XDG_CACHE_HOME/spotifast-controller-art/`. The original extension's
data is neither reused nor modified.

Remote cover art is downloaded from the URL published by Spotifast.
Track title, artist, album, and duration are sent to `lrclib.net` only when
you open the lyrics view. Lyrics require an internet connection and may
not be available.

## Development

```sh
make test        # Syntax, schemas, and GJS/D-Bus integration in a private session
make test-shell  # Real headless GNOME Shell 50 test with a mock player
```

Tests do not require a Spotify account or modify your current GNOME session.
`make test` requires Node.js, Python 3, GJS, and `dbus-run-session`.
`make test-shell` also requires `gnome-shell-test-tool` and headless
compositor support.

## License and attribution

**GPL-3.0-or-later**. Original code by NarkAgni (2026), adapted for Spotifast.
See [LICENSE](LICENSE) and [NOTICE](NOTICE). An unofficial project, not
affiliated with Spotifast or Spotify AB.
