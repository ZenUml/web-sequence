# Document surface integration

WebSequence uses published `@zenuml/core` 4.17.0. It sends the SoftDark frame and element palette when the document uses `theme-dark`; light documents use the core defaults. Diagrams made from a style template use Core's SVG-only themes (`theme-ws-blue`, `theme-ws-black-white`, `theme-ws-star-uml`) and always render as native SVG, in the editor too. The theme and palette reach the preview before its first render and remain consistent through later HTML renders, native SVG renders, and exports. Custom CSS was removed: stored `css` is kept in the data but never rendered.

The diagram's outer canvas is transparent by default. The preview iframe and its document remain transparent, allowing WebSequence's `--editor-canvas` workspace color to show around the frame. Core's `getSurface().backgroundColor` and `renderToSvg(...).surface.backgroundColor` report document paint but do not set the host workspace. An explicit palette value may paint the document canvas.

Exports preserve outer transparency by default. An explicit opaque `backingColor` paints behind the document once. PNG and SVG export are available for every diagram. Narrow editor viewports and template themes use native SVG mode. See [the outer-canvas contract](../../docs/outer-canvas-client-contract.md) for the preview and export boundary.
