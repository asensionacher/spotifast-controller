UUID := spotifast-controller@asensionacher
INSTALL_DIR ?= $(HOME)/.local/share/gnome-shell/extensions/$(UUID)
BUNDLE := dist/$(UUID).shell-extension.zip

.PHONY: all build-schemas install pack check test test-shell

all: pack

build-schemas:
	glib-compile-schemas --strict schemas

check:
	@find . -path ./dist -prune -o -name '*.js' -type f -print | \
		while IFS= read -r file; do node --input-type=module --check < "$$file" || exit; done
	glib-compile-schemas --strict --dry-run schemas

test: check
	python3 tests/run.py

test-shell: pack
	python3 tests/run-shell.py

pack: build-schemas
	@mkdir -p dist
	gnome-extensions pack --force --out-dir=dist \
		--extra-source=core --extra-source=ui --extra-source=icons \
		--extra-source=LICENSE --extra-source=NOTICE .

install: build-schemas
	install -d "$(INSTALL_DIR)" "$(INSTALL_DIR)/core" "$(INSTALL_DIR)/ui" \
		"$(INSTALL_DIR)/schemas" "$(INSTALL_DIR)/icons"
	install -m 644 extension.js prefs.js stylesheet.css metadata.json LICENSE NOTICE "$(INSTALL_DIR)/"
	install -m 644 core/*.js "$(INSTALL_DIR)/core/"
	install -m 644 ui/*.js "$(INSTALL_DIR)/ui/"
	install -m 644 schemas/*.xml schemas/gschemas.compiled "$(INSTALL_DIR)/schemas/"
	install -m 644 icons/*.svg "$(INSTALL_DIR)/icons/"
	@echo "Installed. Log out, log back in, then run:"
	@echo "gnome-extensions enable $(UUID)"
