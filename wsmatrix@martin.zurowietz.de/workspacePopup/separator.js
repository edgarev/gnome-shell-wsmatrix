import St from 'gi://St';

/**
 * The gap that is visible between two workspaces while they move.
 *
 * The color is set as inline style, because themes and other extensions (e.g. Blur my
 * Shell) make the regular background transparent. The real windows of the active workspace
 * would be visible through the gap in this case.
 */
export function getSeparator(settings) {
    const color = settings.get_string('separator-color');

    return {
        spacing: settings.get_int('separator-thickness') * St.ThemeContext.get_for_stage(global.stage).scale_factor,
        style: `background-color: ${/^#[0-9a-f]{6}$/i.test(color) ? color : '#000000'};`,
    };
}
