// linkedom has no HTMLDialogElement. Exercise the real panel buttons and
// simulate only native open/close, not the preset decision or receipt.
export function installPresetDialog(root, window) {
    const dialog = root.querySelector('.xb-agent-preset-delete');
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = value => {
        if (!dialog.open) throw new Error('Preset dialog was not opened');
        dialog.open = false;
        if (value !== undefined) dialog.returnValue = value;
        dialog.dispatchEvent(new window.Event('close'));
    };
    return dialog;
}
