# Lycoming O-320

Open this ZIP or project folder in Artlab. Use the preview fullscreen button for the original desktop layout. The source application's 60 O-320 configurations, part identifiers and reference tables retain their original designations.

Start the engine with Space or an RPM preset. **Sound** beside the firing order toggles synthesized cylinder pops. The 1–3–2–4 sequence follows crank motion, including slow motion and magneto speed changes. At 2,400 RPM the rate is 80 pops per second at the default 1× or four at 0.05×. Magnetos OFF silences combustion. The sound illustrates firing events without simulating the exhaust system.

Toggle **Heat** beside Sound and run the engine. The readout shows the hottest cylinder and the sump in °C. Amber to yellow highlights show rising temperature. Hover and selection take priority. Each ignition heats its cylinder and exhaust bank, then heat spreads through connected pistons, case halves, sump and muffler. Removed parts cool separately. Switch magnetos OFF or stop the engine to watch heat soak and cooling. Artlab pause freezes both. Hiding Heat keeps the model running. Temperatures and warm-up rates are accelerated illustrations, unsuitable for operating or maintenance decisions.

Click the triangle beside the tree title to hide the panel. Click **▶ Tree** to reopen it with your search and expanded stages intact.

Use **Visible** beside **Isolate** in the inspector to toggle the selected part’s opacity. Check **Transparency** in the parts tree and click a component in the model or tree to fade it. Click again to restore it. Uncheck the box to select through faded surfaces, or use **Clear** to restore all faded parts. X-Ray still applies independently.

Drag to orbit, scroll to zoom, and select a part to inspect it. Click inside the viewer first for keyboard controls. Space toggles the engine, R restores the front camera, F focuses the selected part, Escape clears the selection, and Delete requests removal. The Artlab pause button freezes simulation time.

## Editing the scene

Edit the startup commands in main.ts, then press Run to change the model, camera, teardown stage, or animation. LycomingO320 extends Artlab Scene. Its Group named "Lycoming O-320" holds the rendered subscene and exposes the original control API through userData.viewer. The component advances on Artlab's update clock. The host group is invisible to the default camera to prevent a second render. The dedicated renderer draws the assembly with its original lighting, ambient occlusion and transparency passes.

engine.ts defines the component types and loads assets/engine.mjs from the package. This module was extracted from the supplied single-file application, converted to a mountable component, and adapted to use the Artlab clock, a scoped shadow root, and deterministic cleanup. It includes the model-building code, reference data, shaders, React and Three.js runtime. The original HTML and a remote website are not required. The source URL is in artlab.json.

For visualization only. The supplied specifications and disassembly sequence have not been independently verified for maintenance use.
