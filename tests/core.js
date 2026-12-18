// SPDX-License-Identifier: GPL-3.0-or-later
import { trackUri } from '../core/trackUri.js';
import { PlaylistManager } from '../core/playlist.js';
import { QueueManager } from '../core/queueManager.js';
import { URI, TRACK_PATH, assert } from './mockPlayer.js';

assert(trackUri(TRACK_PATH) === URI, 'Decode current Spotifast hexadecimal track IDs');
assert(trackUri('/com/spotify/track/abc123') === 'spotify:track:abc123', 'Legacy track IDs');
assert(trackUri('https://open.spotify.com/intl-es/track/abc123?si=abc') ===
    'spotify:track:abc123', 'Normalize web track URLs');
assert(trackUri('file:///tmp/song.ogg') === 'file:///tmp/song.ogg', 'Local music');
for (const invalid of [undefined, '/org/mpris/MediaPlayer2/TrackList/NoTrack',
    '/spotifast/Track/tzz', '/spotifast/Track/t123', 'javascript:alert(1)'])
    assert(trackUri(invalid) === '', `Reject invalid playback URI ${invalid}`);

const info = {title: 'Song', artist: 'Artist', length: 180_000_000, trackId: TRACK_PATH};
const playlists = new PlaylistManager();
assert(playlists.createPlaylist('Test'), 'Create playlist');
assert(playlists.addTrack('Test', info), 'Add Spotifast track');
assert(!playlists.addTrack('Test', {...info, uri: URI}), 'Deduplicate path and URI');
assert(playlists.getTracks('Test')[0].spotifyUri === URI, 'Persist playable URI');
assert(playlists.toggleLike(info), 'Like track');
assert(playlists.isLiked({...info, uri: URI}), 'Favorites use normalized identity');
assert(playlists.renamePlaylist('Test', 'Renamed'), 'Rename playlist');
const restored = new PlaylistManager();
assert(restored.getTracks('Renamed').length === 1 && restored.isLiked(info),
    'Playlists and favorites survive reload');

const played = [];
const queue = new QueueManager(uri => played.push(uri));
const second = {...restored.getTracks('Renamed')[0], id: 'spotify:track:second',
    spotifyUri: 'spotify:track:second'};
queue.startQueue([...restored.getTracks('Renamed'), second]);
assert(played[0] === URI, 'Queue opens Spotifast track URI');
queue.transitionEndTime = 0;
queue.checkTrackChange(TRACK_PATH, 179_000_000, 180_000_000);
queue.checkTrackChange('spotify:track:next', 0, 180_000_000);
assert(played[1] === second.spotifyUri, 'Advance local queue at end of track');
queue.transitionEndTime = 0;
queue.checkTrackChange('spotify:track:manual', 0, 180_000_000);
assert(!queue.isActive, 'Manual track change leaves local queue');
queue.startQueue([{spotifyUri: '/not/a/playable/uri'}]);
assert(!queue.isActive, 'Do not start a queue containing only invalid IDs');
print('PASS: Spotifast URI normalization, persistent favorites/playlists and local queue');
