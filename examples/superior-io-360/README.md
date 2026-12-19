# Superior Vantage IO-360

Open the project in Artlab. Select a part on the engine or in the tree to see its manual reference. Use Reference to browse the groups in PDF order or Injection to isolate the fuel system. Drag to orbit, scroll to zoom and press Space to run or pause.

Start the engine with Space or an RPM preset. **Sound** beside the firing order toggles synthesized cylinder pops. The 1–3–2–4 sequence follows crank motion, including slow motion and magneto speed changes. At 2,400 RPM the rate is 80 pops per second at the default 1× or four at 0.05×. Magnetos OFF silences combustion. The sound illustrates firing events without simulating the exhaust system.

Toggle **Heat**, choose 2,700 RPM and set **Load** to 100% for the full-power illustration. Load changes combustion heat at fixed shaft speed. Zero load retains idle combustion. The Heat strip shows each cylinder’s head, exhaust gas and pipe wall temperatures at the port in °C. Outlet is the collector metal temperature. The overlay shows metal temperatures from ambient through red, orange and yellow to white at 750°C. Hover and selection take priority. Use the underside view to follow the color down the pipes.

Switch magnetos OFF to see airflow cool the engine as the shaft turns. Stop the engine to see heat soak into the case and sump. Artlab pause freezes time. Hiding Heat leaves the model running. Temperatures and timing are accelerated illustrations, unsuitable for operating or maintenance decisions.

Click the triangle beside the tree title to hide the panel. Click **▶ Tree** to reopen it with your search and expanded stages intact.

Use **Visible** beside **Isolate** in the inspector to toggle the selected part’s opacity. Check **Transparency** in the parts tree and click a component in the model or tree to fade it. Click again to restore it. Uncheck the box to select through faded surfaces, or use **Clear** to restore all faded parts. X-Ray still applies independently.

## Parts source

The [Superior Air Parts Vantage O-360 and IO-360 Overhaul Manual, SVOHM01 Revision C](https://www.superiorairparts.com/downloads/vantageengine/SVOHM01.pdf) is the reference for this schematic. The model uses the injected, parallel-valve, 180 hp option on PDF page 23. The fixed-pitch display, No. 1 Dynafocal mount and retained wide-deck geometry illustrate one configuration.

The [comparison](crosscheck.csv) accounts for 76 original Lycoming O-320 groups. Four carburetor and installation groups drop out, and 15 injection groups are added. Of 87 selectable groups, 77 refer to Superior figures or text. Ten illustrate surrounding installation equipment. Similar group names do not establish parts compatibility.

Each figure has its own item numbering. For example, in 72-00-09.38 the fuel servo is item 10, the pump hose is 30 and the metered hose is 35. In 72-00-09.39 the divider is 15 and a nozzle is 90. Tube callouts 55 and 60 refer to the set. The inspector links to physical PDF pages. A drawing callout is not an orderable part number.

## Limits

This is a grouped visualization, not a complete inventory of individual fasteners. The model retains approximate case and accessory shapes, a 5.125-inch bore, 4.375-inch stroke and assumed 6.5-inch rod length from the earlier study. The interfaces, timing, line routing, assembly sequence and clearances are illustrative. Do not use for maintenance or parts selection.
