# Twelve Columns

Twelve Columns shows Bootstrap's grid as a room. The floor has twelve strips, and every piece of furniture is as wide as its classes say. Pull the wall, and at each breakpoint the furniture glides to its new place. You see how a page is put together at every width, and can copy the markup.

Open it: https://krrish41.github.io/twelve-columns/

![A pink room with a red floor of twelve numbered strips. A shelf, a plant, a piano, a sofa, a lamp, a table and a cat stand on them](.github/screenshot.png)

Carry a piece sideways, and the free strips of its row light up. That changes its offset. Click it to set columns and offset by number, or drag its right edge. A change counts for the breakpoint you are looking at. The room can be 360 to 1,600 px wide. The markup is below it, ready to copy.

## Where the positions come from

The page doesn't compute them itself. Bootstrap's breakpoints look at the width of the window, so a hidden frame as wide as the room holds the markup and loads Bootstrap's own grid file. `src/layout.js` reads where each box ends up, and the room puts the furniture there.

- `src/columns.js` turns columns and offsets into the shortest list of classes.
- `src/room.js` works out the ways. Across the room one piece starts after the other, along the room each waits behind those before it in the markup. So no two of them meet, and the room gets longer while they need space.
- `src/furniture.js` builds each piece for the width it gets. A wider sofa has more seats, a wider piano more keys, and a lamp with twelve columns becomes a row of lamps.
- `src/draw-webgl.js` draws the room in WebGL 2 without a library.
- `src/draw-flat.js` draws the same room without perspective on computers without a graphics card.

If your system asks for less motion, the furniture changes its place at once and nothing moves by itself.

## Run it

```bash
git clone https://github.com/Krrish41/twelve-columns.git
```

Open `index.html` in a browser, there is nothing to build. With Node.js 24, `node --test` checks the classes against Bootstrap's file, the ways of the furniture between all widths, and the camera.

This repo began in May 2025 as a Bootstrap exercise, the start page of an invented moving company. I rebuilt it in January 2027.

## License

[MIT](LICENSE). `vendor` holds the grid of Bootstrap 5.3.9 (MIT) and `fonts` the font Anybody (SIL Open Font License), each with its license text.
