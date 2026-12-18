// SPDX-License-Identifier: GPL-3.0-or-later
import Gio from 'gi://Gio';
import Adw from 'gi://Adw?version=1';
import { assert } from './mockPlayer.js';

imports.package.init({name: 'gnome-shell', prefix: '/usr', libdir: '/usr/lib'});
Gio.resources_register(Gio.Resource.load(
    '/usr/share/gnome-shell/org.gnome.Shell.Extensions.src.gresource'));
const directory = Gio.File.new_for_path(ARGV[0]);
const [, bytes] = directory.get_child('metadata.json').load_contents(null);
const metadata = JSON.parse(new TextDecoder().decode(bytes));
const {default: Preferences} = await import(directory.get_child('prefs.js').get_uri());
Adw.init();
const preferences = new Preferences({...metadata, path: directory.get_path(), dir: directory});
const window = new Adw.PreferencesWindow();
preferences.fillPreferencesWindow(window);
assert(window.get_visible_page() !== null && window.search_enabled, 'Construct preferences pages');
const settings = preferences.getSettings();
settings.set_string('custom-header-text', 'Preferences test');
settings.set_int('cover-art-size', 240);
settings.set_string('slider-color', '#abcdef');
window.destroy();
print('PASS: GTK4/libadwaita preferences and settings bindings');
