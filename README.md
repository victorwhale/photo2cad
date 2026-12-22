# Photo2CAD

[**Open the studio**](https://victorwhale.github.io/photo2cad/?v=0.2.0) · [Download the source](https://github.com/victorwhale/photo2cad/archive/refs/heads/main.zip)

Turn a photograph into editable SVG or DXF outlines in your browser. Open, drop or paste an image to see the first drawing. Your photos stay on your device.

![An Amsterdam facade, its automatically traced contours and a four-point perspective correction](demo.gif)

The dimensions in the animation illustrate the controls. They are example values.

## Get a drawing

1. Open a JPEG, PNG or WebP. Choose **Simple** for fewer lines or **Detailed** for finer edges. You can export immediately.
2. To correct perspective, choose **Rectify** and mark the four corners of one upright rectangle in the photo. The order is flexible. Zoom with the buttons and drag to pan.
3. For scale, enter the actual width and height of that rectangle in mm, cm or m. Both decimal points and commas work.
4. Add a door or window by clicking two opposite corners. Drag the handles to adjust it. Turn off **Contours** for a clean drawing of the reference and manual openings.
5. Export the drawing. The numbers and labels in the preview are guides. You can edit the underlying paths in a vector or CAD editor.

Use **Undo** or **Redo** to revisit edits. Escape cancels a point or an unfinished frame. Completing a replacement frame clears the previous measurements and openings. Undo restores them.

## Continue in 3D

**Pascal scene** turns the measured facade into a wall for [Pascal](https://github.com/pascalorg/editor), the open source building editor. In Pascal, open **Settings → Scene → Load build** and pick the file.

![The measured example in Photo2CAD, then the same wall with its two windows and its door in Pascal](pascal.png)

- An opening that reaches the bottom of the frame becomes a door. The others become windows.
- The button needs four corners and two measurements. Traced contours are not included.
- Loading a build replaces the current scene, so start from a new project.
- Wall thickness, frames and glazing are Pascal's defaults. A photo cannot tell them.

The picture uses the illustrated example and its sample dimensions.

## Units and geometry

| Input | SVG | DXF |
| --- | --- | --- |
| Photo or unmeasured frame | Pixels | Unitless drawing units |
| Four corners and two measurements | Millimetres | Millimetres |

A four-point homography maps a single plane to a rectangle. Before calibration the rectified dimensions are estimates in pixels. DXF uses open polylines on `CONTOURS` and closed polylines on `REFERENCE` and `OPENINGS`. SVG groups the polylines and gives each manual polygon its own ID.

The tracer detects changes in brightness. Shadows, reflections and texture can produce extra lines. It has no knowledge of objects, real-world scale or depth. The working image for tracing is sampled at up to 900 pixels along its longest side. Use the handles to define the geometry you care about.

Keep the camera level and use a flat surface. Openings should be aligned with the reference and on the same plane. Recesses, lens distortion and inaccurate clicks affect the results. Verify measurements on site before fabrication.

## Run locally

Serve the files from the repository root and open [localhost](http://127.0.0.1:8080).

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

The studio has no runtime dependencies. Run geometry and tracing tests with Node 20 or later using `node --test`.

Optional browser checks use Playwright. With the local server running and Playwright installed, run `node checks/studio.cjs` for Chromium or `node checks/studio.cjs --webkit` for WebKit. Each run covers desktop and simulated touch input.


## Credits

The [Amsterdam facade photograph](https://commons.wikimedia.org/wiki/File:Old_stone_facade_with_gate_and_windows,_Amsterdam_old_city_-_free_photo,_Fons_Heijnsbroek.jpg) is by Fons Heijnsbroek, CC0, via Wikimedia Commons. The measured storefront example is an illustration.

Code under MIT · [victorwhale](https://github.com/victorwhale)
