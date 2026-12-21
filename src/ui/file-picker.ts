import { loadFile } from './runtime';

/** Öffnet den Dateidialog für MIDI- und MusicXML-Dateien (ohne verstecktes Input im JSX). */
export function pickMidiFile(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept =
    '.mid,.midi,.musicxml,.mxl,.xml,audio/midi,audio/x-midi,application/vnd.recordare.musicxml+xml,application/vnd.recordare.musicxml';
  input.onchange = () => {
    const f = input.files?.[0];
    if (f) void loadFile(f);
  };
  input.click();
}
