import { setUpMusic } from './library/music.js';
import { setUpReader } from './library/reader.js';
import { setUpShelves } from './library/shelves.js';

const library = document.querySelector('[data-library]');
if (library) {
  setUpShelves(library, setUpReader(library));
  const music = library.querySelector('[data-music]');
  if (music) setUpMusic(music);
}
