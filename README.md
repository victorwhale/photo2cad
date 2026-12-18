# Photo2CAD

[**Open the tracing studio**](https://victorwhale.github.io/photo2cad/) · [Download the source](https://github.com/victorwhale/photo2cad/archive/refs/heads/main.zip)

Turn a measured rectangle in a photograph into a front elevation. Mark its corners, trace windows and doors, then export an editable SVG or DXF in millimetres. Everything runs in your browser.

![Tracing three openings on an illustrated storefront and viewing the rectified drawing](demo.gif)

## Try it in a minute

1. Open a JPEG, PNG or WebP of a flat facade. The built-in shop is a synthetic illustration.
2. Enter the measured width and height of a rectangular reference enclosing the openings.
3. Click top left, top right, bottom right and bottom left on the image.
4. Click two opposite corners per rectangular opening. Use Undo to adjust a point.
5. Export the drawing. The reference and openings are separate closed polylines in DXF. SVG polygons have individual IDs.

## What is measured?

The two reference dimensions come from you. The other dimensions are estimates from a planar homography calculated from four point pairs. This is a guided tracing tool. It does not infer scale from an unmeasured photo or detect objects automatically.

The drawing assumes that the openings are parallel to the reference axes and lie in the same plane. Recesses, lens distortion, an oblique angle or imprecise clicks can shift the result. Check all dimensions in the field before manufacturing anything.

## Run locally

Open `docs/index.html` in a browser, or serve the files from the repository root.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [localhost](http://127.0.0.1:8080). No upload, dependencies, sign-in or API key. Run the tests with Node 20+ using `node --test`.

MIT · [victorwhale](https://github.com/victorwhale)
