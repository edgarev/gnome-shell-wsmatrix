import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';
import {WorkspaceThumbnail} from 'resource:///org/gnome/shell/ui/workspaceThumbnail.js';

var SwitcherButton = GObject.registerClass(
class SwitcherButton extends St.Button {
    _init(width, height) {
        super._init({style_class: 'item-box', reactive: true});
        this._width = width;
        this._height = height;
    }

    setSize(width, height) {
        this._width = width;
        this._height = height;
    }

    vfunc_get_preferred_width(forHeight) {
        return [this._width, this._width];
    }

    vfunc_get_preferred_height(forWidth) {
        return [this._height, this._height];
    }
});

export default GObject.registerClass({
    Signals: {
        'item-activated': {param_types: [GObject.TYPE_INT]},
        'item-entered': {param_types: [GObject.TYPE_INT]},
        'item-removed': {param_types: [GObject.TYPE_INT]}
    },
}, class WorkspaceSwitcherPopupList extends St.BoxLayout {
    _init(thumbnails, workspaceName, options) {
        super._init({
            style_class: 'switcher-list wsmatrix-switcher',
            orientation: Clutter.Orientation.VERTICAL,
        });
        this._lists = [];
        this._scale = options.scale;
        this._showThumbnails = options.showThumbnails;
        this._showWorkspaceName = options.showWorkspaceNames;
        this._monitorIndex = options.monitorIndex;
        const spacing = `spacing: ${this._getItemSpacing(options.separatorThickness)}px`;
        this.style = spacing;

        for (let i = 0; i < this._rows; i++) {
            let workspacesRow = new St.BoxLayout({
                style_class: 'switcher-list-item-container',
                style: spacing,
            });

            this.spacing = 0;
            workspacesRow.spacing = 0;
            workspacesRow.connect('style-changed', () => {
                this.spacing = this.get_theme_node().get_length('spacing');
                workspacesRow.spacing = workspacesRow.get_theme_node().get_length('spacing');
                this.redisplay();
            });

            this.add_child(workspacesRow);
            this._lists.push(workspacesRow);
        }

        this._items = [];

        let workspaceManager = global.workspace_manager;
        this._activeWorkspaceChangedId =
            workspaceManager.connect('active-workspace-changed',
                () => this.highlight(workspaceManager.get_active_workspace_index()));

        for (let i = 0; i < thumbnails.length; i++) {
            this.addItem(thumbnails[i], workspaceName[i]);
        }
    }

    get _rows() {
        const workspaceManager = global.workspace_manager;
        return workspaceManager.layout_rows;
    }

    get _columns() {
        const workspaceManager = global.workspace_manager;
        return workspaceManager.layout_columns;
    }

    addItem(thumbnail, workspaceName) {
        // create a switcher thumbnail button and add a thumbnail in it
        let list = this._lists[Math.floor(this._items.length / this._columns)];
        let bbox = new SwitcherButton(this._childWidth, this._childHeight);
        let container = new St.Widget();

        if (this._showThumbnails) {
            container.add_child(thumbnail);
        }

        // The thumbnail covers the whole item, so the highlight has to be above it.
        container.add_child(new St.Widget({style_class: 'wsmatrix-switcher-highlight'}));

        if (this._showWorkspaceName) {
            let labelBox = new SwitcherButton(this._childWidth, this._childHeight);
            labelBox.set_child(new St.Label({
                style_class: "ws-switcher-label",
                text: workspaceName,
                x_expand: true,
                y_expand: true,
                x_align: Clutter.ActorAlign.CENTER,
                y_align: Clutter.ActorAlign.CENTER,
            }));
            container.add_child(labelBox);
        }

        bbox.add_style_class_name('wsmatrix-switcher-item');
        bbox.set_child(container);
        list.add_child(bbox);

        bbox.connect('clicked', () => this._onItemClicked(bbox));
        bbox.connect('motion-event', () => this._onItemEnter(bbox));

        this._items.push(bbox);
        return bbox;
    }

    // update width/height on spacing update
    redisplay() {
        // workaround to update width and height values
        this.vfunc_get_preferred_height();

        for (let i = 0; i < this._items.length; i++) {
            let bbox = this._items[i];
            bbox.setSize(this._childWidth, this._childHeight);

            let leftPadding = bbox.get_theme_node().get_padding(St.Side.LEFT);
            let rightPadding = bbox.get_theme_node().get_padding(St.Side.RIGHT);
            let topPadding = bbox.get_theme_node().get_padding(St.Side.TOP);
            let bottomPadding = bbox.get_theme_node().get_padding(St.Side.BOTTOM);

            for (let i = 0; i < bbox.get_child().get_children().length; i++) {
                let item = bbox.get_child().get_children()[i];
                if (item instanceof WorkspaceThumbnail) {
                    // setScale() only scales the content. Without an explicit size the thumbnail
                    // itself stays as large as the monitor, which becomes visible as soon as a
                    // theme or extension (e.g. Blur my Shell) gives it a background.
                    let width = this._childWidth - leftPadding - rightPadding;
                    let height = this._childHeight - topPadding - bottomPadding;
                    let workArea = Main.layoutManager.getWorkAreaForMonitor(this._monitorIndex);
                    item.set_size(width, height);
                    item.setScale(width / workArea.width, height / workArea.height);
                }
                if (item.has_style_class_name('wsmatrix-switcher-highlight')) {
                    item.set_size(this._childWidth - leftPadding - rightPadding, this._childHeight - topPadding - bottomPadding);
                }
                if (item instanceof SwitcherButton) {
                    item.setSize(this._childWidth - leftPadding - rightPadding, this._childHeight - topPadding - bottomPadding);
                    let label = item.get_child();
                    label.style = 'font-size: ' + Math.min(this._childHeight, this._childWidth) / 8 + 'px;';
                }
            }
        }

        let workspaceManager = global.workspace_manager;
        this.highlight(workspaceManager.get_active_workspace_index());
    }

    _onItemClicked(item) {
        this._itemActivated(this._items.indexOf(item));
    }

    _onItemEnter(item) {
        // Avoid reentrancy
        if (item !== this._items[this._highlighted]) {
            this._itemEntered(this._items.indexOf(item));
        }

        return Clutter.EVENT_PROPAGATE;
    }

    highlight(index, justOutline) {
        if (this._items[this._highlighted]) {
            this._items[this._highlighted].remove_style_pseudo_class('highlighted');
            this._items[this._highlighted].remove_style_pseudo_class('selected');
        }

        if (this._items[index]) {
            this._items[index].add_style_pseudo_class(justOutline ? 'highlighted' : 'selected');
        }

        this._highlighted = index;
    }

    // Column and row of a workspace.
    getCell(index) {
        return [index % this._columns, Math.floor(index / this._columns)];
    }

    // Area of all items relative to the parent. Only valid once the list is allocated.
    getGridBox() {
        const {x1, y1} = this.allocation;
        const first = this._lists[0].allocation;
        const last = this._lists[this._lists.length - 1].allocation;

        return new Clutter.ActorBox({x1: x1 + first.x1, y1: y1 + first.y1, x2: x1 + last.x2, y2: y1 + last.y2});
    }

    // Box of the first item relative to getGridBox() and the distance between items. Only
    // valid once the list is allocated.
    getGeometry() {
        const row = this._lists[0].allocation;
        const item = this._items[0].allocation;
        const nextItem = this._columns > 1 ? this._items[1]?.allocation : null;
        const nextRow = this._lists[1]?.allocation;
        const {x1: x, y1: y} = item;

        return {
            cell: new Clutter.ActorBox({x1: x, y1: y, x2: x + item.get_width(), y2: y + item.get_height()}),
            pitchX: nextItem ? nextItem.x1 - item.x1 : item.get_width() + this._lists[0].spacing,
            pitchY: nextRow ? nextRow.y1 - row.y1 : item.get_height() + this.spacing,
        };
    }

    _itemActivated(n) {
        this.emit('item-activated', n);
    }

    _itemEntered(n) {
        this.emit('item-entered', n);
    }

    // The gap between the workspaces at the scale of the thumbnails.
    _getItemSpacing(separatorThickness) {
        const workArea = Main.layoutManager.getWorkAreaForMonitor(this._monitorIndex);
        const spacing = separatorThickness * this.get_preferred_child_size().width / workArea.width;

        // Keep a thin separator visible.
        return separatorThickness > 0 ? Math.max(1, Math.round(spacing)) : 0;
    }

    get_preferred_child_size() {
        let workArea = Main.layoutManager.getWorkAreaForMonitor(this._monitorIndex);
        let ratio = workArea.width / workArea.height;

        if (this._rows > this._columns) {
            this._childHeight = this._scale * workArea.height / this._rows;
            this._childWidth = this._childHeight * ratio;
        } else {
            this._childWidth = this._scale * workArea.width / this._columns;
            this._childHeight = this._childWidth / ratio;
        }

        return {width: this._childWidth, height: this._childHeight};
    }

    vfunc_get_preferred_height(forWidth) {
        let padding = this.get_theme_node().get_padding(St.Side.TOP) + this.get_theme_node().get_padding(St.Side.BOTTOM);

        this._height = (this.get_preferred_child_size().height + this.spacing) * this._rows - this.spacing;
        return [this._height + padding, this._height + padding];
    }

    vfunc_get_preferred_width(forHeight) {
        let padding = this.get_theme_node().get_padding(St.Side.RIGHT) + this.get_theme_node().get_padding(St.Side.LEFT);

        this._width = (this.get_preferred_child_size().width + this._lists[0].spacing) * this._columns - this._lists[0].spacing;
        return [this._width + padding, this._width + padding];
    }

    destroy() {
        super.destroy();
        if (this._activeWorkspaceChangedId > 0) {
            let workspaceManager = global.workspace_manager;

            workspaceManager.disconnect(this._activeWorkspaceChangedId);
            this._activeWorkspaceChangedId = 0;
        }
    }
});
