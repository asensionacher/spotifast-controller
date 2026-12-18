// SPDX-License-Identifier: GPL-3.0-or-later
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import { MockPlayer, URI, assert, sleep, until } from './mockPlayer.js';

export const METRICS = {};
export async function run() {
    Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');
    const uuid = 'spotifast-controller@asensionacher';
    const extension = Main.extensionManager.lookup(uuid);
    assert(extension, 'Extension must be installed');
    assert(!extension.error, `Extension load: ${extension.error}`);
    await until(() => Main.panel.statusArea['spotifast-controller'], 'Panel indicator');
    let indicator = Main.panel.statusArea['spotifast-controller'];
    const player = new MockPlayer();
    try {
        await until(() => indicator.activeProxy, 'Spotifast detected in Shell');
        assert(indicator.visible, 'Show panel for paused track');
        assert(indicator.label.text.includes('Test Song'), 'Track label');
        indicator.menu.open();
        await sleep(150);
        const popup = indicator._popup;
        assert(popup.titleLabel.text === 'Test Song', 'Popup metadata');
        popup._lyricsClient.getLyrics = async () => [{time: 0, text: 'Test lyrics'}];
        popup._toggleLyricsView();
        await until(() => popup.hasLyrics(), 'Lyrics view');
        popup._toggleLyricsView();
        popup.likedBtn.emit('clicked', 1);
        assert(popup._playlistManager.isLiked(popup._lastTrackInfo), 'Like from popup');
        popup.setPopupMode('playlist');
        assert(popup._playlistUI.playlistMainPage.visible, 'Playlist page');
        const manager = popup._playlistManager;
        manager.createPlaylist('Shell test');
        manager.addTrack('Shell test', popup._lastTrackInfo);
        popup._playlistUI._currentDetailPlaylist = 'Shell test';
        popup._playlistUI.setMode('playlist');
        assert(popup._playlistUI.detailListContainer.get_n_children() === 1, 'Playlist detail');
        popup.setPopupMode('liked');
        assert(popup._playlistUI.likedSongsPage.visible, 'Favorites page');
        popup.setPopupMode('normal');
        popup._openUri(URI);
        popup.triggerNext();
        popup.triggerPrev();
        indicator.activeProxy.controls().seek(0.5);
        await until(() => player.calls.length === 4, 'Popup controls reach Spotifast');
        player.set('PlaybackStatus', 'Playing');
        await until(() => popup._isPlaying, 'Playing animation');
        player.seeked(60_000_000);
        await until(() => popup.slider._position >= 60, 'Seeked updates slider');
        player.set('PlaybackStatus', 'Paused');
        await until(() => !popup._isPlaying, 'Pause animation');
        indicator.menu.close();

        const settings = indicator._settings;
        for (const position of ['left', 'center-before', 'right']) {
            settings.set_string('position', position);
            await sleep(100);
            indicator = Main.panel.statusArea['spotifast-controller'];
            await until(() => indicator.activeProxy, 'Rebuild on panel move');
        }
        await Main.extensionManager.disableExtension(uuid);
        await sleep(100);
        assert(!Main.panel.statusArea['spotifast-controller'], 'Disable removes indicator');
        settings.set_int('cover-art-size', 240);
        settings.set_boolean('show-next', false);
        await Main.extensionManager.enableExtension(uuid);
        await until(() => Main.panel.statusArea['spotifast-controller']?.activeProxy, 'Re-enable');
        indicator = Main.panel.statusArea['spotifast-controller'];
        assert(!indicator.nextBtn.visible, 'Settings survive re-enable');
        print('PASS: GNOME Shell 50 popup, lyrics, favorites, playlists, controls and lifecycle');
        const prefsTest = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('prefs.js');
        const process = Gio.Subprocess.new(
            ['gjs', '-m', prefsTest.get_path(), extension.path],
            Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
        const timeout = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 10, () => {
            process.force_exit();
            return GLib.SOURCE_REMOVE;
        });
        const [stdout, stderr] = await process.communicate_utf8_async(null, null);
        GLib.source_remove(timeout);
        assert(process.get_successful(), `Preferences process failed: ${stdout}\n${stderr}`);
        assert(!stderr.includes('CRITICAL'), `Preferences warnings: ${stderr}`);
        print(stdout.trim());
        assert(Gio.DBus.session, 'Private test bus active');
    } finally {
        player.destroy();
        await Main.extensionManager.disableExtension(uuid);
    }
}
