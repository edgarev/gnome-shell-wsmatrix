UUID=wsmatrix@martin.zurowietz.de

default: clean schemas zip

clean:
	find -name 'gschemas.compiled' -o -name $(UUID).zip -delete

zip:
	cd $(UUID) && zip -r ../$(UUID).zip *

schemas:
	find -name 'schemas' -type d -exec glib-compile-schemas {} \;

# Never copy over the installed files. A running GNOME Shell has gschemas.compiled mapped
# into memory and crashes if its content changes. Moving a new directory into place leaves
# the old file intact until the shell exits.
DATA_DIR=$(or $(XDG_DATA_HOME),$(HOME)/.local/share)/gnome-shell
INSTALL_DIR=$(DATA_DIR)/extensions/$(UUID)

.PHONY: install
install: schemas
	rm -rf "$(DATA_DIR)/$(UUID).new" "$(DATA_DIR)/$(UUID).old"
	mkdir -p "$(DATA_DIR)/extensions"
	cp -r "$(UUID)" "$(DATA_DIR)/$(UUID).new"
	if [ -e "$(INSTALL_DIR)" ]; then mv -T "$(INSTALL_DIR)" "$(DATA_DIR)/$(UUID).old"; fi
	mv -T "$(DATA_DIR)/$(UUID).new" "$(INSTALL_DIR)"
	rm -rf "$(DATA_DIR)/$(UUID).old"
	@echo "Installed. Log out and back in to load it."
