import MouseDragNavigator from "./mouse/mouseDragNavigator.js";
import OverviewManager from "./overview/overviewManager.js";
import WorkspaceManagerOverride from "./workspacePopup/workspaceManagerOverride.js";
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

export default class WsmatrixExtension extends Extension {
    enable() {
        let settings = this.getSettings();
        let keybindings = this.getSettings(this.metadata['keybindings-schema']);
        this.overrideWorkspace = new WorkspaceManagerOverride(settings, keybindings);
        this.overrideWorkspace.enable();
        this.mouseDrag = new MouseDragNavigator(settings, this.overrideWorkspace);
        this.mouseDrag.enable();
        this.overrideOverview = new OverviewManager(settings);
        this.overrideOverview.enable();
    }

    disable() {
        // Must be first, because it still uses overrideWorkspace.
        this.mouseDrag.disable();
        this.mouseDrag = null;

        this.overrideWorkspace.disable();
        this.overrideWorkspace = null;

        this.overrideOverview.disable();
        this.overrideOverview = null;
    }
}
