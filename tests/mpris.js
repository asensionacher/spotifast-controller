// SPDX-License-Identifier: GPL-3.0-or-later
import { SpotifastProxy } from '../core/spotifastProxy.js';
import { MockPlayer, URI, TRACK_PATH, assert, sleep, until } from './mockPlayer.js';

let changes = 0;
const proxy = new SpotifastProxy(() => changes++);
let player;
const spotify = new MockPlayer('org.mpris.MediaPlayer2.spotify');
try {
    await proxy.init();
    assert(proxy.getInfo() === null, 'Must ignore the official Spotify client');
    proxy.controls().playPause();
    player = new MockPlayer();
    await until(() => proxy.getInfo()?.title === 'Test Song', 'Spotifast appears');
    await until(() => proxy.getInfo()?.position === 10_000_000, 'Initial position');
    assert(proxy.getInfo().uri === URI, 'Keep playback URI separate from seek object path');
    assert(proxy.getInfo().trackId === TRACK_PATH, 'Preserve seek object path');
    assert(proxy.client.Volume === 0, 'Muted volume must not become 100%');
    proxy.changeVolume(0.05);
    await until(() => player.Volume === 0.05, 'Volume scroll from mute');
    await until(() => proxy.client.Volume === 0.05, 'Volume property update');
    proxy.toggleShuffle();
    proxy.toggleRepeat();
    await until(() => player.Shuffle && player.LoopStatus === 'Playlist', 'Shuffle and repeat');
    proxy.controls().playPause();
    proxy.controls().next();
    proxy.controls().previous();
    proxy.controls().openUri(URI);
    proxy.controls().seek(0.5);
    await until(() => player.calls.length === 5, 'Playback commands');
    assert(JSON.stringify(player.calls) === JSON.stringify([
        ['PlayPause'], ['Next'], ['Previous'], ['OpenUri', URI],
        ['SetPosition', TRACK_PATH, 90_000_000],
    ]), 'Commands must target Spotifast with valid signatures');
    assert(spotify.calls.length === 0, 'No command may reach Spotify');

    let seeked;
    proxy.onSeeked(position => { seeked = position; });
    player.seeked(30_000_000);
    await until(() => seeked === 30_000_000, 'Seeked signal');
    assert(proxy.getInfo().position === 30_000_000, 'Position after seek');
    player.set('Rate', 2);
    player.set('PlaybackStatus', 'Playing');
    await until(() => proxy.getInfo().status === 'Playing', 'Playing status');
    const start = proxy.getInfo().position;
    await sleep(100);
    assert(proxy.getInfo().position > start + 150_000, 'Position follows playback rate');
    player.set('PlaybackStatus', 'Paused');
    await until(() => proxy.getInfo().status === 'Paused', 'Pause status');
    const paused = proxy.getInfo().position;
    await sleep(100);
    assert(proxy.getInfo().position === paused, 'Position freezes while paused');
    player.Position = 42_000_000;
    proxy.client._refreshPosition();
    await until(() => proxy.getInfo().position === 42_000_000, 'Read Position without PropertiesChanged');

    player.set('CanSeek', false);
    player.set('CanGoNext', false);
    await until(() => !proxy.getInfo().canSeek, 'Capabilities update');
    const count = player.calls.length;
    proxy.controls().seek(0.2);
    proxy.controls().next();
    await sleep(80);
    assert(player.calls.length === count, 'Do not invoke unavailable controls');
    player.set('CanControl', false);
    await until(() => !proxy.client._get('CanControl', true), 'Control disabled');
    proxy.controls().playPause();
    proxy.controls().openUri(URI);
    proxy.changeVolume(0.1);
    await sleep(80);
    assert(player.calls.length === count && player.Volume === 0.05, 'Respect CanControl');

    player.destroy();
    player = null;
    await until(() => proxy.getInfo() === null, 'Spotifast exits');
    player = new MockPlayer();
    await until(() => proxy.getInfo()?.title === 'Test Song', 'Spotifast reconnects');
    assert(changes > 5, 'Notify UI on state changes');
    const beforeDestroy = changes;
    proxy.destroy();
    player.set('PlaybackStatus', 'Playing');
    await sleep(80);
    assert(changes === beforeDestroy, 'Disconnect callbacks after destroy');
    print('PASS: Spotifast D-Bus lifecycle, controls, position, capabilities and isolation');
} finally {
    proxy.destroy();
    player?.destroy();
    spotify.destroy();
}

const cancelled = new SpotifastProxy(() => {});
const pending = cancelled.init().catch(() => {});
cancelled.destroy();
await pending;
print('PASS: Disable during asynchronous initialization');
